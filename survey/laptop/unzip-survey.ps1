# Unpacks Photo survey zips found in "Annotated photos" (the folder above this one).
# One folder per project: each save overwrites the last one IN PLACE, so OneDrive keeps the older versions of every file.
# "<project> complete copy.zip" in that folder is the whole survey in one file. To go back: in OneDrive restore an older
# version of it, then copy it into "Annotated photos"; it is unpacked like any other save.
# Only zips holding survey-project.txt are touched. A zip goes to the Recycle Bin only after every file is checked.
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.IO.Compression.FileSystem
Add-Type -AssemblyName Microsoft.VisualBasic
$root = Split-Path $PSScriptRoot -Parent
$log  = Join-Path $PSScriptRoot 'unzip-log.txt'
function Say($t) { Add-Content -LiteralPath $log -Value ((Get-Date -Format 'yyyy-MM-dd HH:mm') + '  ' + $t) }
function Bin($p) { [Microsoft.VisualBasic.FileIO.FileSystem]::DeleteFile($p, 'OnlyErrorDialogs', 'SendToRecycleBin') }
function Same($a, $b) {
  if ((Get-Item -LiteralPath $a).Length -ne (Get-Item -LiteralPath $b).Length) { return $false }
  return (Get-FileHash -LiteralPath $a).Hash -eq (Get-FileHash -LiteralPath $b).Hash
}
function ProjectId($folder) {
  $f = Join-Path $folder 'survey-data.json'
  if (-not (Test-Path -LiteralPath $f)) { return '' }
  return [string]((Get-Content -LiteralPath $f -Raw -Encoding UTF8 | ConvertFrom-Json).project)
}
# the files a survey zip holds, as paths below its top folder
function Names($path) {
  $z = [IO.Compression.ZipFile]::OpenRead($path)
  try { foreach ($e in $z.Entries) { if ($e.Name) { $e.FullName.Substring($e.FullName.IndexOf('/') + 1) } } } finally { $z.Dispose() }
}

# oldest save first, so that the newest one ends up current
$jobs = foreach ($file in Get-ChildItem -LiteralPath $root -Filter '*.zip' -File) {
  $zip = $null
  try {
    $zip = [IO.Compression.ZipFile]::OpenRead($file.FullName)
    $mark = $zip.Entries | Where-Object { $_.Name -eq 'survey-project.txt' } | Select-Object -First 1
    if (-not $mark) { continue }
    [pscustomobject]@{ File = $file; Top = $mark.FullName.Split('/')[0]; When = $mark.LastWriteTime }
  } catch { Say "FAILED $($file.Name): $($_.Exception.Message)" } finally { if ($zip) { $zip.Dispose() } }
}
foreach ($job in ($jobs | Sort-Object When)) {
  $file = $job.File; $temp = Join-Path ([IO.Path]::GetTempPath()) ('survey-' + [guid]::NewGuid().ToString('N')); $zip = $null
  try {
    # 1. unpack to a temporary folder and check every size
    $base = [IO.Path]::GetFullPath($temp) + [IO.Path]::DirectorySeparatorChar; $list = @()
    $zip = [IO.Compression.ZipFile]::OpenRead($file.FullName)
    foreach ($e in $zip.Entries) {
      if (-not $e.Name) { continue }
      $rel = $e.FullName.Substring($job.Top.Length + 1)
      $out = [IO.Path]::GetFullPath((Join-Path $temp $rel))
      if (-not $out.StartsWith($base)) { throw "Unexpected path in zip: $($e.FullName)" }
      [IO.Directory]::CreateDirectory((Split-Path $out -Parent)) | Out-Null
      [IO.Compression.ZipFileExtensions]::ExtractToFile($e, $out, $false)
      if ((Get-Item -LiteralPath $out).Length -ne $e.Length) { throw "Size check failed: $rel" }
      $list += $rel
    }
    $zip.Dispose(); $zip = $null
    # 2. the project's folder: its name without the date. Another project of the same name gets "(2)"
    $name = $job.Top -replace ' \d{4}-\d\d-\d\d \d{4}$', ''; $id = ProjectId $temp; $dest = Join-Path $root $name; $n = 2
    while (Test-Path -LiteralPath $dest) {
      $has = ProjectId $dest
      if ((Test-Path -LiteralPath (Join-Path $dest 'survey-data.json')) -and (-not $has -or -not $id -or $has -eq $id)) { break }
      $dest = Join-Path $root "$name ($n)"; $n++
    }
    $new = -not (Test-Path -LiteralPath $dest)
    [IO.Directory]::CreateDirectory($dest) | Out-Null
    $whole = Join-Path $dest ((Split-Path $dest -Leaf) + ' complete copy.zip')
    # 3. write over the changed files only
    $changed = 0
    foreach ($rel in $list) {
      $from = Join-Path $temp $rel; $to = Join-Path $dest $rel
      if ((Test-Path -LiteralPath $to) -and (Same $from $to)) { continue }
      [IO.Directory]::CreateDirectory((Split-Path $to -Parent)) | Out-Null
      [IO.File]::Copy($from, $to, $true)
      if (-not (Same $from $to)) { throw "Copy check failed: $rel" }
      $changed++
    }
    # 4. files of the previous save that are no longer in the survey (never files you added yourself)
    $gone = 0
    if (Test-Path -LiteralPath $whole) {
      foreach ($rel in (Names $whole)) {
        $old = Join-Path $dest $rel
        if (($list -notcontains $rel) -and (Test-Path -LiteralPath $old)) { Bin $old; $gone++ }
      }
    }
    # 5. the complete copy last, so a failure above is simply tried again next time
    [IO.File]::Copy($file.FullName, $whole, $true)
    if (-not (Same $file.FullName $whole)) { throw 'Copy check failed: complete copy' }
    Bin $file.FullName
    if ($new) { Say "New: $($file.Name) to $dest" } else { Say "Updated $dest from $($file.Name): $changed changed, $gone removed" }
  } catch {
    Say "FAILED $($file.Name): $($_.Exception.Message)"
  } finally {
    if ($zip) { $zip.Dispose() }
    if (Test-Path -LiteralPath $temp) { Remove-Item -LiteralPath $temp -Recurse -Force }
  }
}

@echo off
title Photo survey viewer
cd /d "%~dp0App\Viewer"
echo The viewer opens in your browser. Leave this window open while you use it.
echo It closes by itself a few minutes after you close the page.
python viewer.py
if not errorlevel 1 exit /b 0
echo.
echo The viewer did not start. Send a screenshot of this window to Claude.
pause

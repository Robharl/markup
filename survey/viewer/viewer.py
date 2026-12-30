"""Photo survey viewer (view only). Python 3.9 or later, nothing to install.
Shows the surveys unpacked in "Annotated photos" in the browser, on this laptop only. It never changes a survey file."""
import datetime, http.server, json, mimetypes, os, re, secrets, socketserver, struct, sys, threading, time, urllib.parse, webbrowser

HERE = os.path.dirname(os.path.abspath(__file__))
_arg = [x for x in sys.argv[1:] if not x.startswith('--')]
ROOT = os.path.abspath(_arg[0]) if _arg else os.path.dirname(os.path.dirname(HERE))   # the Annotated photos folder
KEY = secrets.token_hex(12)                    # only the page this program opens can talk to it
APP = {'viewer.html', 'points.js', 'pdf.min.js', 'pdf.worker.min.js'}
MIME = {'.js': 'text/javascript', '.mov': 'video/mp4', '.mp4': 'video/mp4', '.heic': 'image/heic'}
OPENS = {'.mov', '.mp4', '.jpg', '.jpeg', '.png', '.heic', '.pdf'}
last = time.time()

def surveys():
    out = [d for d in os.listdir(ROOT) if os.path.isfile(os.path.join(ROOT, d, 'survey-data.json'))]
    return sorted(out, key=lambda d: os.path.getmtime(os.path.join(ROOT, d, 'survey-data.json')), reverse=True)

def inside(survey, rel=''):
    if survey not in surveys(): raise FileNotFoundError(survey)
    base = os.path.realpath(os.path.join(ROOT, survey)); p = os.path.realpath(os.path.join(base, rel))
    if p != base and not p.startswith(base + os.sep): raise FileNotFoundError(rel)
    return p

# ---- finding the full clip: the phone app keeps the film time and length; the Camera app's clip carries the same ----
def clip_places():
    home = os.path.expanduser('~'); up = os.path.dirname(ROOT)
    return [p for p in dict.fromkeys([up, os.path.join(home, 'OneDrive', 'Pictures'), os.path.join(home, 'OneDrive - Solution Station', 'Pictures')]) if os.path.isdir(p)]

def when(text):                                 # "2026-12-24T20:21:52+0200" or "...Z" to seconds, UTC
    m = re.match(r'(\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d)(Z|[+-]\d\d:?\d\d)$', text or '')
    if not m: return None
    return datetime.datetime.strptime(m[1] + ('+0000' if m[2] == 'Z' else m[2].replace(':', '')), '%Y-%m-%dT%H:%M:%S%z').timestamp()

def clip_info(path):                            # film time text and length in seconds, from the QuickTime header
    try:
        with open(path, 'rb') as f:
            end = os.path.getsize(path); at = 0
            while at + 16 <= end:
                f.seek(at); h = f.read(16); n, kind = struct.unpack('>I4s', h[:8])
                if n == 1: n = struct.unpack('>Q', h[8:])[0]
                if n == 0: n = end - at
                if n < 8: break
                if kind == b'moov':
                    f.seek(at); m = f.read(min(n, 30000000)); i = m.find(b'mvhd')
                    if i < 0: break
                    if m[i + 4] == 1: made, scale, dur = struct.unpack('>Q8xIQ', m[i + 8:i + 36])
                    else: made, scale, dur = struct.unpack('>I4xII', m[i + 8:i + 24])
                    t = re.search(rb'\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:Z|[+-]\d\d:?\d\d)', m)
                    text = t[0].decode() if t else datetime.datetime.fromtimestamp(made - 2082844800, datetime.timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ') if made > 2082844800 else ''
                    return text, dur / scale if scale else 0
                at += n
    except (OSError, struct.error): pass
    return '', 0

headers = {}
def find_clip(t, length, clips):                # clips: (path, size, mtime, in the cloud only)
    best = None
    for path, size, mtime, cloud in clips:
        m = re.search(r'(20\d{6})_(\d{6})\d{0,3}_iOS', os.path.basename(path), re.I)          # OneDrive camera upload: the name is the film time, UTC
        if m and abs(datetime.datetime.strptime(m[1] + m[2] + '+0000', '%Y%m%d%H%M%S%z').timestamp() - t) > 5: continue
        if cloud:                               # never download files just to look at them: a cloud-only file counts only on its name
            if m: best = best or path
            continue
        key = (path, size, mtime)
        if key not in headers: headers[key] = clip_info(path)
        ct, cl = headers[key]; cs = when(ct)
        if cs is not None and abs(cs - t) <= 3 and (not length or not cl or abs(cl - length) <= 1.0): return path
    return best

def all_clips():
    out = []
    for place in clip_places():
        for d, subs, names in os.walk(place):
            if os.path.abspath(d) == ROOT: subs[:] = [s for s in subs if s != 'App' and not os.path.isfile(os.path.join(d, s, 'survey-data.json'))]
            for n in names:
                if n.lower().endswith(('.mov', '.mp4')):
                    p = os.path.join(d, n)
                    try: st = os.stat(p)
                    except OSError: continue
                    out.append((p, st.st_size, st.st_mtime, bool(getattr(st, 'st_file_attributes', 0) & 0x441000)))
    return out

found = {}                                      # (survey, point id) to the clip to show
def info(survey):
    base = inside(survey)
    with open(os.path.join(base, 'survey-data.json'), encoding='utf-8') as f: data = json.load(f)
    names = {s: (os.listdir(os.path.join(base, s)) if os.path.isdir(os.path.join(base, s)) else []) for s in ('Photos', 'Videos', 'Plan')}
    def pick(sub, stem, tails=('.jpg', ' copy.jpg', '.png')):                        # the copy the browser can show: jpg first, then png
        for tail in tails:
            if stem + tail in names[sub]: return sub + '/' + stem + tail
    files, clips, seen = [], {}, None
    for p in data['points']:
        no = 'P%02d' % p['n']
        want = [(p['id'], 'Photos', no), (p['id'] + '|s', 'Videos', no + ' still')] + [(p['id'] + '|' + k['id'], 'Photos', '%s-D%d' % (no, i + 1)) for i, k in enumerate(p.get('kids', []))] + [(p['id'] + '|' + m['id'], 'Photos', '%s-M%d' % (no, m['n'])) for m in p.get('mp', [])]
        files += [{'id': i, 'path': f} for i, sub, stem in want for f in [pick(sub, stem)] if f]
        kept = pick('Videos', no, ('.mov', '.mp4')); c = p.get('clip')
        if kept or c:
            t, d = (c.get('t', ''), c.get('d', 0)) if c else clip_info(os.path.join(base, kept))
            if seen is None: seen = all_clips()
            full = find_clip(when(t), d, seen) if when(t) else None; show = full or (kept and os.path.join(base, kept))
            clips[p['id']] = {'t': t, 'd': d, 'kept': bool(kept), 'full': full}
            if show: found[survey, p['id']] = show; files.append({'id': p['id'] + '|v', 'clip': p['id']})
            else: found.pop((survey, p['id']), None)
    plan = [n for n in names['Plan'] if n.endswith(' plan.pdf') and n != 'original plan.pdf'] or ['original plan.pdf']
    return {'data': data, 'files': files, 'clips': clips, 'plan': 'Plan/' + plan[0]}

class Handler(http.server.BaseHTTPRequestHandler):
    protocol_version = 'HTTP/1.1'
    def log_message(self, *a): pass
    def answer(self, code, body=b'', kind='text/plain'):
        self.send_response(code); self.send_header('Content-Type', kind); self.send_header('Content-Length', str(len(body))); self.send_header('Cache-Control', 'no-store'); self.end_headers(); self.wfile.write(body)
    def send(self, path):
        n = os.path.getsize(path); a, b, code = 0, n - 1, 200
        m = re.match(r'bytes=(\d*)-(\d*)$', self.headers.get('Range', ''))
        if m and (m[1] or m[2]):
            if m[1]: a, b = int(m[1]), min(int(m[2] or n - 1), n - 1)
            else: a = max(0, n - int(m[2]))
            if a > b: return self.answer(416)
            code = 206
        kind = MIME.get(os.path.splitext(path)[1].lower()) or mimetypes.guess_type(path)[0] or 'application/octet-stream'
        self.send_response(code); self.send_header('Content-Type', kind); self.send_header('Content-Length', str(b - a + 1)); self.send_header('Accept-Ranges', 'bytes'); self.send_header('Cache-Control', 'no-cache')
        if code == 206: self.send_header('Content-Range', 'bytes %d-%d/%d' % (a, b, n))
        self.end_headers()
        with open(path, 'rb') as f:
            f.seek(a); left = b - a + 1
            while left > 0:
                part = f.read(min(1 << 18, left))
                if not part: break
                self.wfile.write(part); left -= len(part)
    def handle_any(self, post):
        global last; last = time.time()
        u = urllib.parse.urlsplit(self.path); q = dict(urllib.parse.parse_qsl(u.query)); parts = [urllib.parse.unquote(x) for x in u.path.strip('/').split('/')]
        try:
            if self.headers.get('Host') != '127.0.0.1:%d' % self.server.server_address[1]: return self.answer(403)
            if not post and len(parts) == 1 and parts[0] in APP: return self.send(os.path.join(HERE, parts[0]))
            if not post and len(parts) == 2 and parts[0] == 'fonts' and parts[1] in os.listdir(os.path.join(HERE, 'fonts')): return self.send(os.path.join(HERE, 'fonts', parts[1]))
            if q.get('k') != KEY: return self.answer(403)
            js = lambda o: self.answer(200, json.dumps(o).encode(), 'application/json')
            if post:
                if parts == ['open']:
                    p = found[q['s'], q['id']] if 'id' in q else inside(q['s'], q.get('f', ''))
                    if os.path.isdir(p) or os.path.splitext(p)[1].lower() in OPENS: os.startfile(p); return js(True)
            elif parts == ['ping']: return js(True)
            elif parts == ['list']: return js(surveys())
            elif parts == ['info']: return js(info(q['s']))
            elif parts == ['clip']: return self.send(found[q['s'], q['id']])
            elif parts[0] == 'survey' and len(parts) > 2: return self.send(inside(parts[1], os.path.join(*parts[2:])))
            self.answer(404)
        except (ConnectionError, BrokenPipeError): pass
        except (FileNotFoundError, KeyError): self.answer(404)
        except Exception as e: self.answer(500, str(e).encode())
    def do_GET(self): self.handle_any(False)
    def do_POST(self): self.handle_any(True)

class Server(socketserver.ThreadingMixIn, http.server.HTTPServer): daemon_threads = True

if __name__ == '__main__':
    s = Server(('127.0.0.1', 0), Handler); url = 'http://127.0.0.1:%d/viewer.html?k=%s' % (s.server_address[1], KEY)
    threading.Thread(target=s.serve_forever, daemon=True).start()
    print('Photo survey viewer: ' + url, flush=True)
    if '--no-browser' not in sys.argv: webbrowser.open(url)
    while time.time() - last < 300: time.sleep(5)        # stops by itself 5 minutes after the page is closed

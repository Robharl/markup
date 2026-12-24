"""Photo survey viewer (view only). Python 3.9 or later, nothing to install.
Shows the surveys unpacked in "Annotated photos" in the browser, on this laptop only. It never changes a survey file."""
import http.server, json, mimetypes, os, re, secrets, socketserver, sys, threading, time, urllib.parse, webbrowser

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

def info(survey):
    base = inside(survey)
    with open(os.path.join(base, 'survey-data.json'), encoding='utf-8') as f: data = json.load(f)
    names = {s: (os.listdir(os.path.join(base, s)) if os.path.isdir(os.path.join(base, s)) else []) for s in ('Photos', 'Videos', 'Plan')}
    def pick(sub, stem):                        # the copy the browser can show: jpg first, then png
        for tail in ('.jpg', ' copy.jpg', '.png', '.mp4', '.mov'):
            if stem + tail in names[sub]: return sub + '/' + stem + tail
    files = []
    for p in data['points']:
        no = 'P%02d' % p['n']
        want = [(p['id'], 'Photos', no), (p['id'] + '|v', 'Videos', no)] + [(p['id'] + '|' + k['id'], 'Photos', '%s-D%d' % (no, i + 1)) for i, k in enumerate(p.get('kids', []))]
        files += [{'id': i, 'path': f} for i, sub, stem in want for f in [pick(sub, stem)] if f]
    plan = [n for n in names['Plan'] if n.endswith(' plan.pdf') and n != 'original plan.pdf'] or ['original plan.pdf']
    return {'data': data, 'files': files, 'plan': 'Plan/' + plan[0]}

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
                    p = inside(q['s'], q.get('f', ''))
                    if os.path.isdir(p) or os.path.splitext(p)[1].lower() in OPENS: os.startfile(p); return js(True)
            elif parts == ['ping']: return js(True)
            elif parts == ['list']: return js(surveys())
            elif parts == ['info']: return js(info(q['s']))
            elif parts[0] == 'survey' and len(parts) > 2: return self.send(inside(parts[1], os.path.join(*parts[2:])))
            self.answer(404)
        except (ConnectionError, BrokenPipeError): pass
        except FileNotFoundError: self.answer(404)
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

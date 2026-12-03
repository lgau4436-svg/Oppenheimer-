# Раздаём ОДИН файл (public/index.html) и запрещаем кэш — чтобы телефон не смешивал старые и новые модули.
import http.server, socketserver, os
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'public')
class H(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *a, **k): super().__init__(*a, directory=ROOT, **k)
    def end_headers(self):
        self.send_header('Cache-Control', 'no-store, max-age=0')
        super().end_headers()
    def log_message(self, *a): pass
socketserver.ThreadingTCPServer.allow_reuse_address = True
with socketserver.ThreadingTCPServer(('0.0.0.0', 8000), H) as s:
    print('serving', ROOT, 'on :8000', flush=True)
    s.serve_forever()

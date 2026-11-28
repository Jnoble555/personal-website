"""Loopback development preview; synthetic/draft HTML is never written into the site."""
import argparse
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import importlib.util
import json
from pathlib import Path
from urllib.parse import unquote, urlsplit

ROOT = Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location('update_running', ROOT / '_qa/update-running.py')
renderer = importlib.util.module_from_spec(spec)
spec.loader.exec_module(renderer)


class Handler(SimpleHTTPRequestHandler):
    def log_message(self, *_):
        pass

    def list_directory(self, _):
        self.send_error(403)

    def do_GET(self):
        path = unquote(urlsplit(self.path).path)
        if path == '/running/':
            host = self.headers.get('Host', '')
            if (host not in {f'127.0.0.1:{self.server.server_port}', f'localhost:{self.server.server_port}'}
                    or self.headers.get('Origin') not in (None, f'http://{host}')
                    or self.headers.get('Sec-Fetch-Site') == 'cross-site'):
                self.send_error(403)
                return
            data = json.loads((ROOT / 'running/training.json').read_text(encoding='utf-8'))
            if self.server.synthetic:
                data['current'] = json.loads((ROOT / '_qa/fixtures/running.synthetic.json').read_text(encoding='utf-8'))
            else:
                data = json.loads(self.server.draft.read_text(encoding='utf-8'))
            result = renderer.render(data, private=True).encode('utf-8')
            self.send_response(200)
            self.send_header('Content-Type', 'text/html; charset=utf-8')
            self.send_header('Cache-Control', 'no-store')
            self.send_header('Content-Length', str(len(result)))
            self.end_headers()
            self.wfile.write(result)
            return
        if '.private-preview' in path.split('/'):
            self.send_error(404)
            return
        super().do_GET()


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--port', type=int, default=8002)
    choice = parser.add_mutually_exclusive_group(required=True)
    choice.add_argument('--synthetic', action='store_true')
    choice.add_argument('--draft', type=Path)
    args = parser.parse_args()
    if args.draft and (args.draft.resolve() == ROOT or args.draft.resolve().is_relative_to(ROOT)):
        raise ValueError('Private drafts must stay outside the website checkout')
    server = ThreadingHTTPServer(('127.0.0.1', args.port), partial(Handler, directory=str(ROOT)))
    server.synthetic, server.draft = args.synthetic, args.draft
    print(f'Local training preview: http://127.0.0.1:{args.port}/running/', flush=True)
    server.serve_forever()

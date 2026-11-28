"""Serve a fresh publishing artifact for browser QA."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from subprocess import run
import sys
from tempfile import TemporaryDirectory

with TemporaryDirectory() as temp:
    site = Path(temp) / 'site'
    run([sys.executable, '-B', str(Path(__file__).with_name('build-release.py')), str(site)], check=True)
    handler = partial(SimpleHTTPRequestHandler, directory=str(site))
    with ThreadingHTTPServer(('127.0.0.1', 4174), handler) as server:
        server.serve_forever()

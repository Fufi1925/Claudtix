"""Check real AAC frame output and seeking against a local FFmpeg fixture."""
import functools
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import json
import os
import subprocess
from threading import Thread


class AudioHandler(SimpleHTTPRequestHandler):
    def do_GET(self):
        if self.path != '/lookup':
            return super().do_GET()
        body = json.dumps({'url': f'http://127.0.0.1:{self.server.server_port}/index.m3u8'}).encode()
        self.send_response(200)
        self.send_header('Content-type', 'application/json')
        self.send_header('Content-length', str(len(body)))
        self.end_headers()
        self.wfile.write(body)


def check_aac(work):
    fixture = work / 'fixture'
    fixture.mkdir()
    subprocess.run(['ffmpeg', '-hide_banner', '-loglevel', 'error', '-f', 'lavfi', '-i',
                    'sine=frequency=340:duration=9', '-c:a', 'aac', '-hls_time', '2',
                    '-hls_playlist_type', 'vod', '-hls_segment_type', 'fmp4', 'index.m3u8'], cwd=fixture, check=True)
    handler = functools.partial(AudioHandler, directory=fixture)
    with ThreadingHTTPServer(('127.0.0.1', 0), handler) as server:
        thread = Thread(target=server.serve_forever, daemon=True)
        thread.start()
        try:
            classpath = os.pathsep.join(map(str, [work / 'classes', work / 'deps' / '*']))
            subprocess.run(['java', '-cp', classpath, 'Probe', f'http://127.0.0.1:{server.server_port}'],
                           check=True, timeout=22)
        finally:
            server.shutdown()
            thread.join()

"""Run the real standalone dashboard with synthetic API/OAuth configuration only."""
import argparse
import contextlib
import http.cookiejar
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import importlib.util
import json
import os
from pathlib import Path
import re
import signal
import subprocess
import tempfile
import threading
import time
import urllib.error
import urllib.parse
import urllib.request
from unittest.mock import patch


class MockAPI(BaseHTTPRequestHandler):
    def do_GET(self):
        data = {'bot_ready': True, 'bot_responsive': True, 'guild_count': 2} if self.path == '/health' else {'guilds': [], 'users': 0, 'servers': 2, 'maintenance': False}
        if self.path == '/api/v1/dashboard-settings/oauth-policy':
            data = {'scopes': ['identify', 'connections', 'guilds', 'guilds.members.read']}
        raw = json.dumps(data).encode()
        self.send_response(200); self.send_header('Content-Type', 'application/json'); self.send_header('Content-Length',str(len(raw))); self.end_headers(); self.wfile.write(raw)
    def log_message(self, *args): pass


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args): return None


def main():
    parser = argparse.ArgumentParser(); parser.add_argument('--dashboard', type=Path, required=True); parser.add_argument('--node', required=True); args = parser.parse_args()
    root = args.dashboard.resolve()
    assert (root/'.next/standalone/server.js').is_file()
    assert (root/'.next/standalone/.next/BUILD_ID').is_file()
    assert (root/'.next/standalone/public').is_dir()
    spec = importlib.util.spec_from_file_location('pc_runtime_smoke', Path(__file__).parent/'host/runtime.py')
    runtime = importlib.util.module_from_spec(spec); spec.loader.exec_module(runtime)
    api = ThreadingHTTPServer(('127.0.0.1',8081), MockAPI)
    threading.Thread(target=api.serve_forever, daemon=True).start()
    process = None
    checks = []
    try:
        with tempfile.TemporaryDirectory(prefix='cloudtix-website-smoke-') as tmp:
            temp = Path(tmp)
            guard = temp/'network.cjs'
            guard.write_text("const net=require('node:net');const original=net.Socket.prototype.connect;net.Socket.prototype.connect=function(...args){const options=net._normalizeArgs(args)[0];if(!options.path&&!['localhost','127.0.0.1','::1'].includes(options.host||'localhost'))throw Error('External network forbidden in PC website smoke test');return original.apply(this,args)};")
            values = {'TOKEN':'unused-fixture-token', 'DISCORD_CLIENT_ID':'123456789012345678', 'DISCORD_CLIENT_SECRET':'fixture-client-secret', 'NEXTAUTH_SECRET':'fixture-session-secret-not-production', 'DASHBOARD_API_KEY':'fixture-private-api-key', 'NEXTAUTH_URL':'https://stale.invalid', 'RAILWAY_PUBLIC_DOMAIN':'stale.invalid'}
            safe = {'PATH':str(Path(args.node).resolve().parent)+os.pathsep+os.defpath, 'LANG':'C.UTF-8'}
            with patch.dict(os.environ, safe, clear=True):
                runtime.configure_environment(values, True)
                environment = dict(os.environ, PORT='3000', HOSTNAME='127.0.0.1', NODE_OPTIONS='--require='+str(guard))
            with (temp/'next.log').open('w+') as log:
                process = subprocess.Popen([args.node,'.next/standalone/server.js'], cwd=root, env=environment, stdout=log, stderr=log, start_new_session=True)
                opener = urllib.request.build_opener(urllib.request.ProxyHandler({}), urllib.request.HTTPCookieProcessor(http.cookiejar.CookieJar()))
                origin = 'http://localhost:3000'
                deadline = time.monotonic()+60
                while True:
                    try:
                        with opener.open(origin+'/api/auth/providers',timeout=3) as response: providers = json.load(response)
                        break
                    except (OSError,ValueError):
                        if process.poll() is not None or time.monotonic()>deadline:
                            log.seek(0); raise AssertionError('Standalone start failed: '+log.read()[-2500:])
                        time.sleep(.2)
                assert providers['discord']['callbackUrl'] == origin+'/api/auth/callback/discord'
                checks.append('local OAuth callback')
                with opener.open(origin+'/',timeout=20) as response:
                    assert response.status == 200; html = response.read().decode()
                checks.append('homepage HTTP 200')
                asset = re.search(r'(?:src|href)="(/_next/static/[^" ]+)"',html)
                assert asset, 'missing bundled assets'
                with opener.open(origin+asset.group(1),timeout=5) as response: assert response.status == 200 and response.read()
                checks.append('compiled asset HTTP 200')
                for path in ('/logo.png',):
                    if (root/'.next/standalone/public'/path.lstrip('/')).is_file():
                        with opener.open(origin+path,timeout=5) as response: assert response.status == 200
                no_redirect = urllib.request.build_opener(urllib.request.ProxyHandler({}),NoRedirect())
                try: no_redirect.open(origin+'/dashboard',timeout=5); raise AssertionError('anonymous dashboard was not protected')
                except urllib.error.HTTPError as error:
                    assert error.code in (302,303,307,308)
                    target = urllib.parse.urljoin(origin,error.headers['Location'])
                    assert urllib.parse.urlparse(target).netloc == 'localhost:3000'
                checks.append('dashboard auth protection and local redirect')
                try: opener.open(origin+'/api/bot/bot/guilds',timeout=5); raise AssertionError('anonymous private API accepted')
                except urllib.error.HTTPError as error: assert error.code == 401
                checks.append('private API 401')
                with opener.open(origin+'/api/auth/csrf',timeout=5) as response: csrf = json.load(response)['csrfToken']
                data = urllib.parse.urlencode({'csrfToken':csrf, 'callbackUrl':origin+'/dashboard', 'json':'true'}).encode()
                request = urllib.request.Request(origin+'/api/auth/signin/discord', data=data,headers={'Content-Type':'application/x-www-form-urlencoded'})
                with opener.open(request,timeout=5) as response: url = json.load(response)['url']
                parsed = urllib.parse.urlparse(url); query = urllib.parse.parse_qs(parsed.query)
                assert parsed.hostname == 'discord.com', url
                assert query['redirect_uri'] == [origin+'/api/auth/callback/discord']
                assert query['client_id'] == ['123456789012345678'] and query.get('state')
                checks.append('real NextAuth authorization URL and CSRF/state, no Discord request')
                with patch.object(runtime, 'event') as event:
                    runtime.check_health(True)
                    assert event.call_args.kwargs['dashboard_ready'] and event.call_args.kwargs['bot_ready']
                checks.append('combined bot/website readiness against local services')
                print(json.dumps({'status':'passed','checks':checks,'boundary':'synthetic API/OAuth; external Node network blocked; no Discord callback or production data'},indent=2))
    finally:
        if process is not None and process.poll() is None:
            os.killpg(process.pid,signal.SIGTERM)
            try: process.wait(timeout=10)
            except subprocess.TimeoutExpired: os.killpg(process.pid,signal.SIGKILL); process.wait(timeout=5)
        api.shutdown(); api.server_close()


if __name__ == '__main__': main()

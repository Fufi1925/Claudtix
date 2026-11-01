"""Actual status HTTPS -> actual website route -> signed backend fixture.

No Discord login, no production keys, no main-bot source changes required.
"""
from __future__ import annotations

import argparse
import asyncio
import base64
import hashlib
import hmac
import http.server
import json
import os
from pathlib import Path
import socket
import ssl
import subprocess
import sys
import tempfile
import threading
import time
from urllib.parse import urlsplit, parse_qs

ROOT = Path(__file__).resolve().parents[2]
sys.path[:0] = [str(ROOT / "statusbot"), str(ROOT / "bot/utils")]
import aiohttp
import status_bot as sb
from lookup_requests import LookupRequests
from service_errors import MainServiceError
from tls import prepare_local_tls


def port():
    with socket.socket() as handle:
        handle.bind(("127.0.0.1", 0))
        return handle.getsockname()[1]


async def probe(output):
    with tempfile.TemporaryDirectory(prefix="cloudtix-lookup-") as temporary:
        folder = Path(temporary)
        monitor_port, website_port = port(), port()
        files = prepare_local_tls(folder, f"https://127.0.0.1:{monitor_port}")
        api_key, actor_secret = "synthetic-lookup-api-key", "synthetic-actor-secret-" + "x" * 48
        guild, actor, denied, missing = 1530378233579704370, 1303627964734246944, 12345678901234567, 99999999999999999
        calls = []
        backend_error = False

        class Handler(http.server.BaseHTTPRequestHandler):
            def log_message(self, *_args):
                pass

            def do_GET(self):
                try:
                    assert self.headers['Authorization'] == 'Bearer ' + api_key
                    raw, signature = self.headers['X-Cloudtix-Actor'].split('.')
                    decode = lambda value: base64.urlsafe_b64decode(value + '=' * (-len(value) % 4))
                    expected = hmac.new(actor_secret.encode(), ('cloudtix:actor:v1.' + raw).encode(), hashlib.sha256).digest()
                    assert hmac.compare_digest(decode(signature), expected)
                    claim = json.loads(decode(raw))
                    path = urlsplit(self.path)
                    assert claim['service'] == 'bff' and claim['owner'] is False
                    assert claim['method'] == 'GET' and claim['path'] == path.path and claim['query'] == path.query
                    assert claim['iat'] <= time.time() <= claim['exp']
                    assert claim['actor'] == parse_qs(path.query)['actor_id'][0]
                    calls.append(claim)
                    if backend_error:
                        body, code = {'detail': 'private upstream error ' + api_key}, 500
                    elif claim['actor'] == str(denied):
                        body, code = {'detail': 'Permission denied'}, 403
                    elif path.path.endswith('/' + str(missing)):
                        body, code = {'detail': {'code': 'bot_not_in_guild', 'invite_url': 'https://discord.com/oauth2/authorize?client_id=123&permissions=8'}}, 404
                    else:
                        assert path.path == '/api/v1/admin/status-lookup/' + str(guild)
                        body, code = {'id': str(guild), 'name': 'Synthetic guild', 'members': 10, 'roles': 3, 'channels': 4,
                                      'entries': [{'table': 'settings', 'count': 7, 'private': 'not public'}], 'total': 7,
                                      'unavailable_databases': 0, 'private_secret': api_key}, 200
                except Exception:
                    body, code = {'detail': 'Invalid assertion'}, 401
                raw = json.dumps(body).encode()
                self.send_response(code)
                self.send_header('Content-Type', 'application/json')
                self.send_header('Content-Length', str(len(raw)))
                self.end_headers()
                self.wfile.write(raw)

        backend = http.server.ThreadingHTTPServer(('127.0.0.1', 0), Handler)
        threading.Thread(target=backend.serve_forever, daemon=True).start()
        previous = {name: os.environ.get(name) for name in ('PORT', 'STATUS_SSL_CERTFILE', 'STATUS_SSL_KEYFILE', 'STATUS_PUBLIC_URL')}
        os.environ.update(PORT=str(monitor_port), STATUS_SSL_CERTFILE=files['certificate'], STATUS_SSL_KEYFILE=files['key'])
        os.environ.pop('STATUS_PUBLIC_URL', None)
        sb.WEBSITE_URL = f'https://127.0.0.1:{website_port}'
        bot = sb.StatusBot.__new__(sb.StatusBot)
        bot.lookup_requests = LookupRequests()
        runner = await sb.start_web(bot)
        env = {**os.environ, 'STATUS_BOT_URL': f'https://127.0.0.1:{monitor_port}', 'STATUS_BOT_TLS_CA_CERT': Path(files['ca']).read_text(),
               'API_BASE_URL': f'http://127.0.0.1:{backend.server_port}/api/v1', 'DASHBOARD_API_KEY': api_key,
               'INTERNAL_ACTOR_SECRET': actor_secret, 'FIXTURE_CERT': files['certificate'], 'FIXTURE_KEY': files['key'],
               'FIXTURE_PORT': str(website_port), 'VERCEL': '0'}
        output.mkdir(parents=True, exist_ok=True)
        process = None
        try:
            with (output / 'website.log').open('wb') as log:
                process = subprocess.Popen(['node', str(ROOT / 'hosting/tests/status_lookup_relay.cjs')], env=env, cwd=ROOT, stdout=log, stderr=subprocess.STDOUT)
            context = ssl.create_default_context(cafile=files['ca'])
            async with aiohttp.ClientSession(connector=aiohttp.TCPConnector(ssl=context)) as session:
                bot.session = session
                url = sb.WEBSITE_URL + '/api/status/lookup'
                for _ in range(100):
                    if process.poll() is not None:
                        raise AssertionError('Website fixture exited; inspect website.log')
                    try:
                        async with session.post(url, data='invalid') as response:
                            if response.status == 400:
                                break
                    except aiohttp.ClientError:
                        pass
                    await asyncio.sleep(.1)
                else:
                    raise AssertionError('Website fixture not ready')

                for invalid in ('0' * 64, json.dumps({'actor_id': str(actor), 'guild_id': str(guild)}), 'x' * 4096):
                    async with session.post(url, data=invalid, headers={'X-Firewall-Actor': str(actor)}) as response:
                        assert response.status in (400, 401)
                assert not calls, 'Unconfirmed HTTP callers must not reach the backend'
                result = await bot.lookup_server(guild, actor)
                assert result['members'] == 10 and result['entries'] == [{'table': 'settings', 'count': 7}]
                assert api_key not in json.dumps(result) and 'private' not in json.dumps(result)
                assert calls[-1]['actor'] == str(actor)
                assert not bot.lookup_requests.pending

                bot.lookup_requests = LookupRequests()
                proof = bot.lookup_requests.issue(guild, actor)
                async with session.post(url, data=proof) as response:
                    assert response.status == 200
                before = len(calls)
                async with session.post(url, data=proof) as response:
                    assert response.status == 401
                assert len(calls) == before

                for target, user, expected_status in ((guild, denied, 403), (missing, actor, 404)):
                    bot.lookup_requests = LookupRequests()
                    try:
                        await bot.lookup_server(target, user)
                        raise AssertionError('Expected lookup rejection')
                    except MainServiceError as error:
                        assert error.status == expected_status, str(error)
                        if expected_status == 404:
                            assert error.code == 'bot_not_in_guild' and error.invite_url.startswith('https://discord.com/oauth2/authorize')
                backend_error = True
                bot.lookup_requests = LookupRequests()
                try:
                    await bot.lookup_server(guild, actor)
                    raise AssertionError('Expected upstream failure')
                except MainServiceError as error:
                    assert error.status == 503 and api_key not in str(error)
                result = {'real_statusbot_lookup_method': True, 'real_https_proof_consumption': True, 'real_website_route': True,
                          'real_bff_signature_verified': True, 'unconfirmed_and_forged_actor_requests_rejected': True,
                          'proof_reuse_rejected': True, 'guild_permission_denial_preserved': True, 'bot_not_in_guild_invitation_preserved': True,
                          'private_upstream_fields_removed': True, 'upstream_errors_sanitized': True, 'production_credentials_used': False,
                          'discord_login_performed': False, 'status_host_main_api_key_required': False}
                (output / 'result.json').write_text(json.dumps(result, indent=2) + '\n')
                print(json.dumps(result))
        finally:
            if process:
                process.terminate()
                await asyncio.to_thread(process.wait, 10)
            await runner.cleanup()
            await asyncio.to_thread(backend.shutdown)
            backend.server_close()
            for name, value in previous.items():
                if value is None:
                    os.environ.pop(name, None)
                else:
                    os.environ[name] = value


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--output', type=Path, required=True)
    asyncio.run(probe(parser.parse_args().output))

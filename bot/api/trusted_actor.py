"""Authenticated internal actor context; HTTP identity headers alone mean nothing."""
import asyncio
import hashlib
import hmac
import ipaddress
import os
import re
import sqlite3
import time
from pathlib import Path
from starlette.requests import Request
from starlette.responses import JSONResponse
from database import api_security
from utils.signed_claims import verify
from utils.security_keys import require_key

HEADER = 'x-cloudtix-actor'
MAX_JSON = 24 * 1024 * 1024
DB_PATH = 'db/security_actions.db'


def _owned(actor):
    return actor in {item.strip() for item in os.getenv('OWNER_IDS', '').split(',') if item.strip()}


def service_allowed(path, method):
    return method == 'POST' and (re.fullmatch(r'/api/v1/bot/account/[1-9][0-9]{0,19}/session', path) is not None
        or path in {'/api/v1/access/logins', '/api/v1/owner-louckup/oauth-snapshot', '/api/v1/admin/oauth-error', '/api/v1/firewall/check', '/api/v1/verify/oauth/complete', '/api/v1/verify/oauth/security/view', '/api/v1/verify/oauth/security/solve',
            '/api/v1/social/push/youtube', '/api/v1/social/push/twitch', '/api/v1/social/connected'})


def sensitive(request):
    path = request.url.path.removeprefix('/api/v1')
    return request.method not in {'GET', 'HEAD', 'OPTIONS'} or (path.startswith('/guilds/') and '/config/transfer/' in path) or (path.startswith('/guild-access/') and path.endswith('/ownership')) or (path.startswith(('/admin/', '/backup/', '/owner-louckup/')) and path not in {'/admin/config', '/admin/session-policy'})


def consume(claim):
    """Record an assertion at most once in shared storage."""
    now = time.time()
    if DB_PATH == api_security.ASSERTIONS and api_security.enabled():
        return api_security.consume(claim['jti'], claim['exp'], now)
    Path(DB_PATH).parent.mkdir(parents=True, exist_ok=True)
    with sqlite3.connect(DB_PATH, timeout=10) as db:
        db.execute('BEGIN IMMEDIATE')
        db.execute('CREATE TABLE IF NOT EXISTS used_assertions(jti TEXT PRIMARY KEY, expires REAL NOT NULL)')
        db.execute('DELETE FROM used_assertions WHERE expires < ?', (now - 10,))
        try:
            db.execute('INSERT INTO used_assertions VALUES(?,?)', (claim['jti'], claim['exp']))
        except sqlite3.IntegrityError:
            return False
    return True


def authorize_sensitive(request: Request):
    from fastapi import HTTPException
    claim = getattr(request.state, 'trusted_actor', None)
    from api.dependencies import _is_partner_request
    if _is_partner_request(request) or not sensitive(request):
        return
    if not claim:
        raise HTTPException(401, 'A verified internal actor assertion is required')
    if claim.get('service') not in {'bff', 'public'} and not service_allowed(request.url.path, request.method):
        raise HTTPException(403, 'Internal service scope does not allow this action')
    full_backup = request.url.path.startswith('/api/v1/admin/backups/') and (request.url.path.endswith(('/download', '/restore')) or request.url.path.endswith(('/export-all', '/import-all')))
    if full_backup or request.url.path in {'/api/v1/admin/umzug/download', '/api/v1/admin/umzug/einspielen'}:
        from utils import owner_louckup, maintenance_security
        if claim.get('service') != 'bff' or not _owned(claim.get('actor', '')):
            raise HTTPException(403, 'Configured owner required')
        code = request.headers.get('x-dashboard-maintenance-totp', '')
        try:
            owner_louckup.unlock(claim['actor'], 'backup:' + claim['jti'], code)
        except owner_louckup.AuthError as error:
            raise HTTPException(error.status, 'Owner two-factor confirmation required', headers={'Retry-After': str(error.retry)} if error.retry else None)
        maintenance_security.audit(claim['actor'], '', 'backup_authorized', request.url.path)
    # The website's firewall question changes nothing, so a repeat is harmless.
    # Its signature still expires; only the database write per page view is gone.
    if claim.get('service') == 'oauth' and request.url.path == '/api/v1/firewall/check':
        return
    if not consume(claim):
        raise HTTPException(409, 'Internal assertion was already used; retry with a fresh request')


def trusted_peer_ip(scope):
    peer = (scope.get('client') or ('unknown', 0))[0]
    try:
        address = ipaddress.ip_address(peer)
    except ValueError:
        return 'unknown'
    ranges = os.getenv('TRUSTED_PROXY_CIDRS', '').split(',')
    trusted = False
    for value in ranges:
        if value.strip():
            try:
                trusted = trusted or address in ipaddress.ip_network(value.strip(), strict=True)
            except ValueError:
                raise RuntimeError('TRUSTED_PROXY_CIDRS contains an invalid network') from None
    if trusted:
        header = dict(scope.get('headers', [])).get(b'x-forwarded-for', b'').decode('ascii', 'ignore').strip()
        # Only a configured ingress which overwrites this header may supply it.
        if ',' not in header:
            try:
                return str(ipaddress.ip_address(header))
            except ValueError:
                pass
    return str(address)


class TrustedActorMiddleware:
    def __init__(self, app):
        self.app = app

    async def __call__(self, scope, receive, send):
        if scope['type'] != 'http':
            return await self.app(scope, receive, send)
        request = Request(scope, receive)
        incoming = request.headers
        token = incoming.get(HEADER)
        claim = None
        body = b''
        try:
            if token:
                claim = verify(token, 'INTERNAL_ACTOR_SECRET', 'cloudtix:actor:v1')
                if (claim.get('method') != request.method or claim.get('path') != request.url.path
                        or claim.get('query') != scope.get('query_string', b'').decode('ascii')):
                    raise ValueError('Assertion target mismatch')
                if not isinstance(claim.get('headers', {}), dict):
                    raise ValueError('Invalid assertion headers')
                actor = str(claim.get('actor', ''))
                if claim.get('service') == 'bff':
                    if not re.fullmatch(r'[1-9][0-9]{0,19}', actor) or int(actor) >= 2**64:
                        raise ValueError('Invalid actor')
                    if request.query_params.get('actor', actor) != actor:
                        raise ValueError('Actor mismatch')
                elif not (claim.get('service') == 'oauth' and service_allowed(request.url.path, request.method)
                          or claim.get('service') == 'public' and request.method == 'POST' and request.url.path in {'/api/v1/cookies/consent', '/api/v1/bot/visitor-map', '/api/v1/dashboard-ai/device'}):
                    raise ValueError('Unsupported service scope')
                if claim.get('body') == 'stream' and (request.url.path not in {'/api/v1/admin/umzug/pruefen', '/api/v1/admin/umzug/einspielen'} or request.method != 'POST' or 'zip' not in incoming.get('content-type', '').lower()):
                    raise ValueError('Streaming assertion on unsupported action')
                if request.method not in {'GET', 'HEAD', 'OPTIONS'} and claim.get('body') != 'stream':
                    if int(incoming.get('content-length', '0')) > MAX_JSON:
                        return await JSONResponse({'detail': 'Request body is too large'}, status_code=413)(scope, receive, send)
                    chunks, size = [], 0
                    async with asyncio.timeout(30):
                        while True:
                            message = await receive()
                            if message['type'] != 'http.request':
                                raise ValueError('Incomplete request')
                            chunk = message.get('body', b'')
                            size += len(chunk)
                            if size > MAX_JSON:
                                return await JSONResponse({'detail': 'Request body is too large'}, status_code=413)(scope, receive, send)
                            chunks.append(chunk)
                            if not message.get('more_body'):
                                break
                    body = b''.join(chunks)
                    if not hmac.compare_digest(str(claim.get('body', '')), hashlib.sha256(body).hexdigest()):
                        raise ValueError('Assertion body mismatch')
                    consumed = False
                    original_receive = receive
                    async def replay():
                        nonlocal consumed
                        if not consumed:
                            consumed = True
                            return {'type': 'http.request', 'body': body, 'more_body': False}
                        return await original_receive()
                    receive = replay
        except (ValueError, RuntimeError, TimeoutError):
            return await JSONResponse({'detail': 'Invalid or expired internal assertion'}, status_code=401)(scope, receive, send)
        # Never pass unproved identity/proxy headers through to route handlers.
        blocked = (b'x-firewall-', b'x-dashboard-', b'x-account-', b'x-louckup-', b'cf-connecting-ip', b'x-real-ip', b'x-forwarded-for')
        clean = [(name, value) for name, value in scope.get('headers', []) if not any(name.startswith(prefix) for prefix in blocked)]
        ip = trusted_peer_ip(scope)
        if claim:
            try:
                ip = str(ipaddress.ip_address(claim.get('ip', '')))
            except ValueError:
                pass
            actor = str(claim.get('actor', ''))
            if claim.get('service') == 'bff':
                clean.append((b'x-firewall-actor', actor.encode()))
                if claim.get('owner') is True and _owned(actor):
                    clean.append((b'x-firewall-owner', b'1'))
            for name, value in (claim.get('headers') or {}).items():
                if (re.fullmatch(r'x-(?:dashboard|account|louckup)-[a-z0-9-]{1,60}', name)
                        and isinstance(value, str) and len(value) <= 2048 and '\r' not in value and '\n' not in value):
                    clean.append((name.encode(), value.encode()))
            country = str(claim.get('country', ''))
            if re.fullmatch(r'[A-Z]{2}', country):
                clean.append((b'x-firewall-country', country.encode()))
        clean.append((b'x-firewall-client-ip', ip.encode()))
        scope['headers'] = clean
        scope.setdefault('state', {})['trusted_actor'] = claim
        scope['state']['trusted_client_ip'] = ip
        if not claim or 'x-dashboard-via' not in (claim.get('headers') or {}):
            return await self.app(scope, receive, send)
        status = 500
        async def observed(message):
            nonlocal status
            if message['type'] == 'http.response.start':
                status = message['status']
            await send(message)
        try:
            await self.app(scope, receive, observed)
        finally:
            from utils import cloudy_audit
            await cloudy_audit.record(claim, request.method, request.url.path, body, status)

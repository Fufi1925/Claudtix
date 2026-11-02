"""Stream the fixed internal dashboard hop without trusting public proxy headers."""
import asyncio
import os
from urllib.parse import urlsplit
import httpx
from fastapi import HTTPException
from starlette.responses import StreamingResponse
from utils.links import PUBLIC_WEBSITE_URL, normalize_public_url

class UpstreamResponse(StreamingResponse):
    def __init__(self, upstream, client):
        self.upstream, self.client = upstream, client
        super().__init__(upstream.aiter_bytes(), status_code=upstream.status_code)
        excluded = {b'content-encoding', b'content-length', b'transfer-encoding', b'connection'}
        self.raw_headers = [(k,v) for k,v in upstream.headers.raw if k.lower() not in excluded]
    async def __call__(self, scope, receive, send):
        try: await super().__call__(scope, receive, send)
        finally:
            await self.upstream.aclose()
            await self.client.aclose()

async def forward(request, target_url):
    public = urlsplit(normalize_public_url(os.getenv('NEXTAUTH_URL'), origin_only=True) or PUBLIC_WEBSITE_URL)
    if public.scheme not in ('https','http') or not public.hostname or public.username or public.password:
        raise RuntimeError('NEXTAUTH_URL must define the canonical public origin')
    headers = {k:v for k,v in request.headers.items() if not k.lower().startswith(('x-forwarded-', 'x-firewall-', 'x-cloudtix-', 'x-account-', 'x-dashboard-', 'x-louckup-')) and k.lower() not in {'host','connection','transfer-encoding'}}
    headers['x-forwarded-host'] = public.netloc
    headers['x-forwarded-proto'] = public.scheme
    headers['x-forwarded-port'] = str(public.port or (443 if public.scheme == 'https' else 80))
    cookies = request.headers.getlist('cookie')
    if cookies: headers['cookie'] = '; '.join(cookies)
    limit = 256*1024*1024 if request.url.path.startswith('/api/bot/admin/umzug/') and 'zip' in request.headers.get('content-type','') else 24*1024*1024
    try: declared = int(request.headers.get('content-length','0'))
    except ValueError: raise HTTPException(400, 'Invalid Content-Length')
    if not 0 <= declared <= limit: raise HTTPException(413, 'Request exceeds upload limit')
    async def chunks():
        size = 0
        async with asyncio.timeout(120):
            async for chunk in request.stream():
                size += len(chunk)
                if size > limit: raise HTTPException(413, 'Request exceeds upload limit')
                yield chunk
    client = httpx.AsyncClient(timeout=125, follow_redirects=False)
    try:
        upstream = await client.send(client.build_request(request.method, target_url, headers=headers, content=chunks(), params=request.query_params), stream=True)
    except BaseException:
        await client.aclose()
        raise
    return UpstreamResponse(upstream, client)

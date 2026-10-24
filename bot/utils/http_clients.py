"""Loop-local, bounded provider connections; headers/timeouts remain per call."""
import asyncio
from contextlib import asynccontextmanager
from weakref import WeakKeyDictionary

import httpx

_clients = WeakKeyDictionary()
_PROVIDERS = frozenset({"groq", "roblox"})


class _RequestScope:
    def __init__(self, client, timeout):
        self.client, self.timeout = client, timeout

    async def request(self, method, url, **kwargs):
        kwargs.setdefault("timeout", self.timeout)
        return await self.client.request(method, url, **kwargs)

    async def get(self, url, **kwargs):
        kwargs.setdefault("timeout", self.timeout)
        return await self.client.get(url, **kwargs)

    async def post(self, url, **kwargs):
        kwargs.setdefault("timeout", self.timeout)
        return await self.client.post(url, **kwargs)


@asynccontextmanager
async def provider_client(provider, *, timeout):
    if provider not in _PROVIDERS:
        raise ValueError("Unknown HTTP provider")
    loop = asyncio.get_running_loop()
    clients = _clients.setdefault(loop, {})
    client = clients.get(provider)
    if client is None or client.is_closed:
        client = clients[provider] = httpx.AsyncClient(
            follow_redirects=False,
            limits=httpx.Limits(max_connections=16, max_keepalive_connections=4, keepalive_expiry=30),
        )
    # No bearer credentials/default headers or mutable timeout on the client.
    yield _RequestScope(client, timeout)


async def close_provider_clients():
    clients = _clients.pop(asyncio.get_running_loop(), {})
    if clients:
        await asyncio.gather(*(client.aclose() for client in clients.values()))

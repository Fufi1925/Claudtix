"""Keep the complete API middleware stack on one loop, with server-owned I/O."""
import asyncio
import re
import threading
import time
from starlette.types import ASGIApp, Scope, Receive, Send


class BotLoopMiddleware:
    def __init__(self, app: ASGIApp, loop_provider):
        self.app = app
        self.loop_provider = loop_provider

    async def __call__(self, scope: Scope, receive: Receive, send: Send):
        server_loop = asyncio.get_running_loop()
        bot_loop = self.loop_provider()
        # These routes use storage or cached Discord metadata, never Discord
        # HTTP/gateway operations. Keep authentication and all middleware, but
        # do not make the website wait for cog startup or a busy Discord loop.
        path = scope.get('path', '').removeprefix('/api/v1').rstrip('/')
        independent = (path == '/health' and scope.get('method') == 'GET') or path in {
            '/firewall/check', '/cookies/consent',
            '/bot/numbers', '/bot/featured-servers', '/bot/status', '/bot/info',
        } or (path == '/dashboard-settings/oauth-policy' and scope.get('method') == 'GET') or bool(re.fullmatch(
            r'/access/check/[0-9]+|/bot/account/[0-9]+/(session|session-valid|preferences|companion)', path,
        ))
        if (scope['type'] != 'http' or independent or bot_loop is None or
                bot_loop.is_closed() or not bot_loop.is_running() or
                bot_loop is server_loop):
            await self.app(scope, receive, send)
            return

        # Only socket I/O crosses loops. call_next, task groups, events and
        # streaming/background work all stay together on the bot loop.
        async def server_receive():
            return await asyncio.wrap_future(
                asyncio.run_coroutine_threadsafe(receive(), server_loop))

        async def server_send(message):
            await asyncio.wrap_future(
                asyncio.run_coroutine_threadsafe(send(message), server_loop))

        pending = asyncio.run_coroutine_threadsafe(
            self.app(scope, server_receive, server_send), bot_loop)
        try:
            await asyncio.wrap_future(pending)
        finally:
            if not pending.done():
                pending.cancel()


class CrossLoopGate:
    """Bound concurrent work across the API and bot event loops."""

    def __init__(self, limit: int):
        self._slots = threading.BoundedSemaphore(limit)

    async def acquire(self, timeout: float = 2) -> bool:
        deadline = time.monotonic() + timeout
        while True:
            if self._slots.acquire(blocking=False):
                return True
            remaining = deadline - time.monotonic()
            if remaining <= 0:
                return False
            await asyncio.sleep(min(0.02, remaining))

    def release(self):
        self._slots.release()

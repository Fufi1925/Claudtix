"""Cancellation-safe guards shared by the Discord and API event loops."""
import asyncio
import threading


class CrossLoopLock:
    def __init__(self):
        self._lock = threading.Lock()

    async def acquire(self):
        # Never block an event loop or leave an executor waiter that can acquire
        # the lock after its owning coroutine was cancelled.
        while not self._lock.acquire(blocking=False):
            await asyncio.sleep(.01)
        return True

    def release(self):
        self._lock.release()

    def locked(self):
        return self._lock.locked()

    async def __aenter__(self):
        await self.acquire()
        return self

    async def __aexit__(self, *exc):
        self.release()

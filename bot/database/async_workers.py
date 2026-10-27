"""Bound short-lived aiosqlite worker bursts across the API and Discord loops.

Keep aiosqlite's dedicated threads, transaction ownership and SQLite affinity.
Only context-managed connection lifetimes wait for admission. Persistent cog
connections remain persistent. Related nested work, including awaited child
tasks, shares a reference-counted admission scope to avoid self-deadlocks.
No database operation runs on an event loop.
"""
import asyncio
from collections import deque
from contextvars import ContextVar
import threading


class Admission:
    def __init__(self, limit=8):
        self.limit = limit
        self._guard = threading.Lock()
        self._owners = {}
        self._queue = deque()
        self._scope = ContextVar('cloudtix_database_admission', default=None)

    async def acquire(self):
        owner = self._scope.get()
        ticket = object()
        with self._guard:
            if owner in self._owners:
                self._owners[owner] += 1
                return owner
            self._queue.append(ticket)
        try:
            while True:
                with self._guard:
                    if self._queue[0] is ticket and len(self._owners) < self.limit:
                        self._queue.popleft()
                        owner = object()
                        self._owners[owner] = 1
                        self._scope.set(owner)
                        return owner
                await asyncio.sleep(.01)
        except BaseException:
            with self._guard:
                self._queue.remove(ticket)
            raise

    def release(self, owner):
        with self._guard:
            self._owners[owner] -= 1
            if not self._owners[owner]:
                del self._owners[owner]


admission = Admission()
_installed = False


async def _finish_close(connection, close):
    try:
        await close(connection)
    finally:
        # close() can resolve just before the worker actually exits. Do not
        # replace it with a new thread until its stop sentinel has completed.
        worker = getattr(connection, '_thread', connection)
        while hasattr(worker, 'is_alive') and worker.is_alive():
            await asyncio.sleep(.001)


async def _shielded_close(connection, close):
    pending = asyncio.create_task(_finish_close(connection, close))
    cancelled = False
    while not pending.done():
        try:
            await asyncio.shield(pending)
        except asyncio.CancelledError:
            cancelled = True
    pending.result()
    if cancelled:
        raise asyncio.CancelledError


def install():
    global _installed
    if _installed:
        return
    import aiosqlite
    enter = aiosqlite.Connection.__aenter__
    close = aiosqlite.Connection.close

    async def bounded_enter(connection):
        owner = await admission.acquire()
        try:
            result = await enter(connection)
        except BaseException:
            try:
                await _shielded_close(connection, close)
            finally:
                admission.release(owner)
            raise
        connection._cloudtix_admission_owner = owner
        return result

    async def bounded_exit(connection, *exc):
        try:
            await _shielded_close(connection, close)
        finally:
            owner = getattr(connection, '_cloudtix_admission_owner', None)
            if owner is not None:
                connection._cloudtix_admission_owner = None
                admission.release(owner)

    aiosqlite.Connection.__aenter__ = bounded_enter
    aiosqlite.Connection.__aexit__ = bounded_exit
    _installed = True

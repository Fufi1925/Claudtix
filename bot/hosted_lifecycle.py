"""Graceful POSIX stop for the split Python host, without a restart loop."""
import asyncio
import signal
import threading
import weakref

_connections = weakref.WeakSet()
_connection_lock = threading.Lock()
_tracking_installed = False


async def wait_for_api_startup(server, thread, *, timeout=600):
    """Finish API schema/preload transactions before Discord cog startup.

    The bot loop is already registered and remains responsive. No DB lock is
    weakened and no competing coroutine is allowed to block this loop in wait().
    """
    loop = asyncio.get_running_loop()
    deadline = loop.time() + timeout
    print("[startup] Waiting for API schema/preloads before bot features...", flush=True)
    while True:
        worker = thread()
        api = server()
        if worker is None or not worker.is_alive():
            raise RuntimeError("API startup stopped; Discord login cancelled.")
        if api is not None and api.started:
            print("[startup] API initialization complete; continuing bot startup.", flush=True)
            return
        if loop.time() >= deadline:
            raise RuntimeError("API startup deadline exceeded; Discord login cancelled.")
        await asyncio.sleep(.1)


def track_sqlite_connections():
    """Retain normal aiosqlite objects; close leftover workers after cog unload.

    Cogs own their connection lifetimes while running. This shutdown-only safety
    net does not commit pending writes, close active handles early, or alter
    connection factories/permissions. It also captures imported connect aliases.
    """
    global _tracking_installed
    import aiosqlite
    from database.async_workers import install
    install()
    if not _tracking_installed:
        original = aiosqlite.Connection.__init__
        def initialize(connection, *args, **kwargs):
            original(connection, *args, **kwargs)
            with _connection_lock:
                _connections.add(connection)
        aiosqlite.Connection.__init__ = initialize
        _tracking_installed = True
    async def close_remaining():
        with _connection_lock:
            connections = list(_connections)
        await asyncio.gather(*(connection.close() for connection in connections))
        from database import store
        await asyncio.to_thread(store.shutdown)
        print("[hosted] Remaining database workers closed.", flush=True)
    return close_remaining


async def run_with_shutdown(operation, shutdown, cleanup=None):
    loop = asyncio.get_running_loop()
    stopped = asyncio.Event()
    for signum in (signal.SIGTERM, signal.SIGINT):
        loop.add_signal_handler(signum, stopped.set)
    task = asyncio.create_task(operation())
    waiter = asyncio.create_task(stopped.wait())
    try:
        await asyncio.wait((task, waiter), return_when=asyncio.FIRST_COMPLETED)
        print("[hosted] Draining API requests before shutdown.", flush=True)
        # Drain API requests while the Discord loop is still alive. Then the
        # bot's existing async context manager closes cogs/voice/clients.
        await asyncio.wait_for(shutdown(), timeout=11)
        print("[hosted] API stopped; closing bot tasks and voice clients.", flush=True)
        if not task.done():
            task.cancel()
        try:
            await task
        except asyncio.CancelledError:
            if not stopped.is_set():
                raise
        print("[hosted] Bot closed.", flush=True)
    finally:
        waiter.cancel()
        if not task.done():
            task.cancel()
        await asyncio.gather(task, waiter, return_exceptions=True)
        # Some existing cog unloaders schedule cleanup rather than awaiting it.
        # Let cancellation finish before closing the shared SQLite registry;
        # otherwise two simultaneous aiosqlite.close() calls can strand a stop
        # future behind an already terminated worker thread.
        remaining = [pending for pending in asyncio.all_tasks() if pending is not asyncio.current_task() and not pending.done()]
        for pending in remaining:
            pending.cancel()
        if remaining:
            await asyncio.gather(*remaining, return_exceptions=True)
        if cleanup:
            await cleanup()
        for signum in (signal.SIGTERM, signal.SIGINT):
            loop.remove_signal_handler(signum)

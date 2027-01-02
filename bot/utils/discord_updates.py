"""Share conservative pacing across background writers in the same channel."""
from collections import OrderedDict
from contextlib import asynccontextmanager
from contextvars import ContextVar
import asyncio
import threading
from time import monotonic as _clock
from weakref import WeakValueDictionary, ref
from utils.async_locks import CrossLoopLock

_guard = threading.Lock()
_locks = WeakValueDictionary()
_after = OrderedDict()
_held = ContextVar("cloudtix_message_update_held", default=())


@asynccontextmanager
async def message_update(channel_id):
    key = int(channel_id)
    task = asyncio.current_task()
    if any(channel == key and owner() is task for channel, owner in _held.get()):
        yield
        return
    with _guard:
        lock = _locks.setdefault(key, CrossLoopLock())
    async with lock:
        with _guard:
            wait = _after.get(key, 0) - _clock()
        if wait > 0:
            await asyncio.sleep(wait)
        # Reserve before sending, so failed or cancelled requests don't burst.
        def reserve():
            with _guard:
                _after[key] = _clock() + 2.1
                _after.move_to_end(key)
                while len(_after) > 4096:
                    _after.popitem(last=False)
        reserve()
        token = _held.set((*_held.get(), (key, ref(task))))
        try:
            yield
        finally:
            reserve()  # A slow HTTP retry must not release a burst afterwards.
            _held.reset(token)


async def rename_counter(channel, wanted, *, reason, spacing=0):
    if channel.name == wanted:
        return False
    from utils.server_stats_store import reserve_rename
    if not await reserve_rename(channel.id, spacing=spacing):
        return False
    await channel.edit(name=wanted, reason=reason)
    return True

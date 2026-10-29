"""Share conservative pacing across background writers in the same channel."""
from collections import OrderedDict
from contextlib import asynccontextmanager
import asyncio
import threading
from time import monotonic as _clock
from weakref import WeakValueDictionary
from utils.async_locks import CrossLoopLock

_guard = threading.Lock()
_locks = WeakValueDictionary()
_after = OrderedDict()


@asynccontextmanager
async def message_update(channel_id):
    key = int(channel_id)
    with _guard:
        lock = _locks.setdefault(key, CrossLoopLock())
    async with lock:
        wait = _after.get(key, 0) - _clock()
        if wait > 0:
            await asyncio.sleep(wait)
        # Reserve before sending, so failed or cancelled requests don't burst.
        _after[key] = _clock() + 2.1
        _after.move_to_end(key)
        while len(_after) > 4096:
            _after.popitem(last=False)
        yield


async def rename_counter(channel, wanted, *, reason):
    if channel.name == wanted:
        return False
    from utils.server_stats_store import reserve_rename
    if not await reserve_rename(channel.id):
        return False
    await channel.edit(name=wanted, reason=reason)
    return True

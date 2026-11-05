"""Bounded Lavalink searches with a small, five-minute, per-node result cache."""
import asyncio
from collections import OrderedDict
from copy import deepcopy
import time
from weakref import WeakKeyDictionary

import wavelink
from utils.lavalink_config import limit

_states = WeakKeyDictionary()
_DEFAULT = object()
SEARCH_TIMEOUT = 12


async def search(query, *, source=_DEFAULT, node=None):
    loop = asyncio.get_running_loop()
    if loop not in _states:
        _states[loop] = (asyncio.Semaphore(limit('MUSIC_SEARCH_CONCURRENCY', 2, 1, 8)), OrderedDict())
    semaphore, cache = _states[loop]
    if node is None:
        try: node = wavelink.Pool.get_node()
        except wavelink.InvalidNodeException: pass
    key = (getattr(node, 'identifier', None), str(query), str(source))
    cached = cache.get(key)
    if cached and cached[0] > time.monotonic():
        cache.move_to_end(key)
        return deepcopy(cached[1])
    async with asyncio.timeout(SEARCH_TIMEOUT), semaphore:
        kwargs = {} if source is _DEFAULT else {'source': source}
        if node is not None: kwargs['node'] = node
        result = await wavelink.Playable.search(query, **kwargs)
    if result and node is not None:
        cache[key] = (time.monotonic() + 300, deepcopy(result))
        cache.move_to_end(key)
        while len(cache) > 128: cache.popitem(last=False)
    return result


def queue_limit():
    return limit('MUSIC_MAX_QUEUE_TRACKS', 500, 1, 2000)


def invalidate(node_id):
    """A new Lavalink session/plugin version must not reuse old encoded results."""
    for _semaphore, cache in list(_states.values()):
        for key in list(cache):
            if key[0] == node_id: cache.pop(key, None)

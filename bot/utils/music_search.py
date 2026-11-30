"""Bounded Lavalink searches with a small, five-minute, per-node result cache."""
import asyncio
from collections import OrderedDict
from copy import deepcopy
import logging
import re
import time
from urllib.parse import parse_qs, urlsplit
from weakref import WeakKeyDictionary

import wavelink
from utils.lavalink_config import limit

_states = WeakKeyDictionary()
_DEFAULT = object()
SEARCH_TIMEOUT = 12


def unsupported_soundcloud_format(error):
    return 'did not detect any supported format' in str(error).casefold()


def youtube_video_id(value):
    """Recognise video links without collapsing a requested playlist into a song."""
    try:
        url = urlsplit(str(value).strip())
        if (url.scheme not in ('https', 'http') or url.username or url.password
                or url.port not in (None, 80, 443)):
            return None
        query = parse_qs(url.query)
        if query.get('list'):
            return None
        if url.hostname in ('youtu.be', 'www.youtu.be'):
            identifier = url.path.strip('/')
        elif url.hostname in ('youtube.com', 'www.youtube.com', 'm.youtube.com', 'music.youtube.com'):
            if url.path.rstrip('/') == '/watch':
                values = query.get('v', [])
                identifier = values[0] if len(values) == 1 else ''
            else:
                match = re.fullmatch(r'/(?:shorts|live|embed)/([A-Za-z0-9_-]{11})/?', url.path)
                identifier = match[1] if match else ''
        else:
            return None
    except ValueError:
        return None
    return identifier if re.fullmatch(r'[A-Za-z0-9_-]{11}', identifier) else None


async def _load(query, kwargs):
    """Authenticated TV playback can work while anonymous URL metadata fails.

    A native load error gets one ordinary search by video ID, on the same node.
    Only that exact YouTube ID is accepted. Playback still goes through the
    node's normal authorization and availability checks.
    """
    native_error = None
    try:
        result = await wavelink.Playable.search(query, **kwargs)
    except wavelink.LavalinkLoadException as error:
        if kwargs.get('source') == 'scsearch' and unsupported_soundcloud_format(error):
            # Lavaplayer aborts a whole search page when one result has no
            # decoder. Query individual positions to keep supported results.
            tracks = []
            for offset in range(5):
                try:
                    result = await wavelink.Playable.search(query, **{**kwargs, 'source': f'scsearch[{offset},1]'})
                except wavelink.LavalinkLoadException as track_error:
                    if not unsupported_soundcloud_format(track_error):
                        if tracks:
                            break
                        raise
                else:
                    tracks.extend(result)
            if tracks:
                return tracks
            raise
        identifier = youtube_video_id(query)
        if identifier is None:
            raise
        native_error = error
        result = []
    if result:
        return result
    identifier = youtube_video_id(query)
    if identifier is not None:
        fallback = await wavelink.Playable.search('ytsearch:' + identifier, **{**kwargs, 'source': None})
        for track in getattr(fallback, 'tracks', fallback) or []:
            if getattr(track, 'identifier', None) == identifier and getattr(track, 'source', None) == 'youtube':
                logging.getLogger('cloudtix.music').info(
                    'event=youtube_link_resolved node=%s guild=none mode=exact_video_id',
                    getattr(kwargs.get('node'), 'identifier', 'selected'))
                return [track]
    if native_error is not None:
        raise native_error
    return result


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
        result = await _load(query, kwargs)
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

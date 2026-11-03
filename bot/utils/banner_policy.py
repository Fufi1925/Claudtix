"""Server-wide advertising opt-out; cached, bounded and paid-server scoped."""
import asyncio
import threading
import time

_cache={}
_lock=threading.Lock()
_generation={}


def invalidate(gid,state=None):
    gid=int(gid)
    with _lock:
        _generation[gid]=_generation.get(gid,0)+1
        _cache.pop(gid,None)
        if state is not None:
            seconds=30
            if state.get('expires_at'):seconds=max(0,min(seconds,state['expires_at']-time.time()))
            _cache[gid]=(time.monotonic()+seconds,bool(state['effective']))


def _visible(gid):
    from utils import premium_membership
    now=time.monotonic()
    with _lock:
        cached=_cache.get(gid);generation=_generation.get(gid,0)
        if cached and cached[0]>now:return cached[1]
    try:state=premium_membership.branding_state(gid)
    except Exception:return True
    seconds=30
    if state.get('expires_at'):seconds=max(0,min(seconds,state['expires_at']-time.time()))
    with _lock:
        if generation!=_generation.get(gid,0):return _cache.get(gid,(0,True))[1]
        if len(_cache)>=2048:
            old=next(iter(_cache));_cache.pop(old,None);_generation.pop(old,None)
        _cache[gid]=(time.monotonic()+seconds,bool(state['effective']))
    return bool(state['effective'])


async def visible(gid):
    if not gid:return True
    # The common path never schedules a thread or touches SQLite.
    with _lock:cached=_cache.get(int(gid))
    if cached and cached[0]>time.monotonic():return cached[1]
    return await asyncio.to_thread(_visible,int(gid))

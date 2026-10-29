"""Reclaim idle native buffers and log real container pressure off the bot loop."""
import logging
import threading
import time

from utils.self_test_process import memory_snapshot, release_diagnostic_memory

log = logging.getLogger(__name__)
_started = False
_lock = threading.Lock()


def maintain():
    from database import runtime
    before = memory_snapshot()
    limit,headroom = before.get('limit_bytes'),before.get('headroom_bytes')
    pressure = limit is not None and headroom is not None and headroom<max(128*1024*1024,limit//5)
    if pressure:
        runtime.release_image_cache()
    release_diagnostic_memory(collect=pressure)
    return before,memory_snapshot(),pressure


def start():
    global _started
    with _lock:
        if _started:
            return
        _started = True
    def watch():
        next_log = 0
        while True:
            try:
                before,after,pressure = maintain()
                now = time.monotonic()
                if pressure or now>=next_log:
                    import os
                    import psutil
                    rss = psutil.Process(os.getpid()).memory_info().rss
                    log.warning('[resources] pressure=%s bot_rss=%s before=%s after=%s',pressure,rss,before,after) if pressure else log.debug(
                        '[resources] bot_rss=%s container=%s',rss,after)
                    next_log = now+300
            except Exception:
                log.exception('[resources] Memory maintenance failed; bot continues')
            time.sleep(30)
    threading.Thread(target=watch,name='cloudtix-memory-maintenance',daemon=True).start()

"""Keep awaited Discord callbacks alive until completion or cancellation."""
import asyncio
from contextlib import contextmanager
import threading

_guard = threading.Lock()
_running = {}


@contextmanager
def retain_current_task():
    task = asyncio.current_task()
    if task is None:
        yield
        return
    with _guard:
        _running[task] = _running.get(task, 0) + 1
    try:
        yield
    finally:
        with _guard:
            count = _running[task] - 1
            if count:
                _running[task] = count
            else:
                del _running[task]

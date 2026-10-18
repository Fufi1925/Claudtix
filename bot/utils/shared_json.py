"""Small synchronous JSON transactions shared by the hosted bot processes."""
from contextlib import contextmanager
import fcntl
import json
import os
from pathlib import Path
import tempfile
import threading

_locks = {}
_held = threading.local()


@contextmanager
def transaction(path):
    key = str(Path(path).resolve())
    lock = _locks.setdefault(key, threading.RLock())
    with lock:
        held = getattr(_held, "paths", set())
        if key in held:
            yield
            return
        Path(key).parent.mkdir(parents=True, exist_ok=True)
        from database.runtime import file_write_gate
        with file_write_gate(key):
            with open(key + ".lock", "a") as handle:
                fcntl.flock(handle, fcntl.LOCK_EX)
                _held.paths = held | {key}
                try:
                    yield
                finally:
                    _held.paths = held
                    fcntl.flock(handle, fcntl.LOCK_UN)


def write(path, data):
    with transaction(path):
        path = Path(path).resolve()
        temporary = None
        try:
            with tempfile.NamedTemporaryFile(mode="w", encoding="utf-8", dir=path.resolve().parent, prefix=".json-", delete=False) as handle:
                temporary = handle.name
                json.dump(data, handle, indent=4, ensure_ascii=False)
                handle.flush()
                os.fsync(handle.fileno())
            from database.runtime import write_file_before_local
            write_file_before_local(path, Path(temporary).read_bytes())
            os.replace(temporary, path)
        finally:
            if temporary and os.path.exists(temporary):
                os.unlink(temporary)

"""Bound temporary disk jobs per container, including validation/restore time."""
import threading
from fastapi import HTTPException
_slots = threading.BoundedSemaphore(2)

async def archive_job():
    if not _slots.acquire(blocking=False):
        raise HTTPException(429, 'Archive jobs are busy', headers={'Retry-After': '10'})
    try:
        yield
    finally:
        _slots.release()


from starlette.responses import FileResponse
import os

class TemporaryArchiveResponse(FileResponse):
    """Cleanup even when response headers or the body cannot be delivered."""
    async def __call__(self, scope, receive, send):
        try:
            await super().__call__(scope, receive, send)
        finally:
            try: os.unlink(self.path)
            except FileNotFoundError: pass

"""Bound transient database contention without bypassing access checks."""
import json
import logging
import sqlite3
import threading
import time
import uuid
from starlette.responses import Response
from psycopg_pool import PoolTimeout

LOG=logging.getLogger('api_request_logs')
_lock=threading.Lock()
_next_warning=0.0
_suppressed=0


def is_busy(error):
    return isinstance(error,PoolTimeout) or isinstance(error,sqlite3.OperationalError) and any(text in str(error).lower() for text in ('database is locked','database table is locked','database is busy'))


def busy_response():
    global _next_warning,_suppressed
    with _lock:
        now=time.monotonic()
        if now>=_next_warning:
            LOG.warning('Storage contention: returning HTTP 503; %s repeated busy errors suppressed. Access checks remain enforced.',_suppressed)
            _suppressed=0;_next_warning=now+30
        else:_suppressed+=1
    return Response(content=json.dumps({'detail':'The database is busy. Please retry shortly.','code':'storage_busy','incident':uuid.uuid4().hex[:8]}),
        status_code=503,media_type='application/json',headers={'Retry-After':'2','Cache-Control':'no-store'})

"""Bound pool recovery without replaying writes or serving stale local data."""
import logging
import math
import select
import sqlite3
import threading
import time
from dataclasses import dataclass

import psycopg
from psycopg_pool import ConnectionPool, PoolClosed, PoolTimeout, TooManyRequests

LOG = logging.getLogger('cloudtix.storage')
_notice_lock = threading.Lock()
_notice_after = 0.0


class StorageUnavailable(sqlite3.OperationalError):
    def __init__(self, retry_after=2):
        super().__init__('PostgreSQL temporarily unavailable; retry after recovery')
        self.retry_after = max(1, math.ceil(retry_after))


def connection_failure(error):
    if isinstance(error, StorageUnavailable):
        return True
    if isinstance(error, (PoolClosed, PoolTimeout, TooManyRequests)):
        return False  # Queue saturation is not proof that PostgreSQL is down.
    if isinstance(error, psycopg.InterfaceError):
        return any(text in str(error).lower() for text in ('connection is closed', 'connection is lost', 'connection is bad'))
    state = getattr(error, 'sqlstate', None)
    if state:
        return state.startswith('08') or state in {'57P01', '57P02', '57P03'}
    return isinstance(error, psycopg.OperationalError) and not _connection_capacity(error)


def _connection_capacity(error):
    if getattr(error, 'sqlstate', None) == '53300':
        return True
    if not isinstance(error, psycopg.OperationalError) or getattr(error, 'sqlstate', None):
        return False
    message = str(error).lower()
    return any(marker in message for marker in (
        'too many connections', 'too many clients already',
        'remaining connection slots are reserved', 'max_client_conn',
    ))


def unavailable(error):
    return connection_failure(error) or _connection_capacity(error) or isinstance(error, (PoolClosed, PoolTimeout, TooManyRequests)) or getattr(error, 'sqlstate', None) in {'55P03', '40001', '40P01', '57014'} or (
        isinstance(error, sqlite3.OperationalError) and any(
            text in str(error).lower() for text in ('database is locked', 'database table is locked', 'database is busy')))


def report_unavailable():
    global _notice_after
    with _notice_lock:
        now = time.monotonic()
        if now < _notice_after:
            return
        _notice_after = now + 30
    LOG.warning('PostgreSQL temporarily unavailable or busy; bounded recovery is active. No local write fallback. Repeated notices suppressed for 30s.')


@dataclass(frozen=True)
class Permit:
    generation: int
    probe: bool = False


class OutageGate:
    """One recovery probe across general, read and routing pools per process."""
    def __init__(self, clock=time.monotonic):
        self.clock = clock
        self.lock = threading.Lock()
        self.generation = 0
        self.healthy = True
        self.probing = False
        self.failures = 0
        self.retry_at = 0.0

    def enter(self):
        with self.lock:
            if self.healthy:
                return Permit(self.generation)
            remaining = self.retry_at - self.clock()
            if remaining > 0 or self.probing:
                raise StorageUnavailable(max(1, remaining))
            self.probing = True
            return Permit(self.generation, True)

    def failed(self, permit):
        with self.lock:
            if permit.generation != self.generation:
                return  # A late failure from an older outage cannot undo recovery.
            self.generation += 1
            self.healthy = False
            self.probing = False
            self.failures = min(6, self.failures + 1)
            self.retry_at = self.clock() + min(30, 2 ** (self.failures - 1))
        report_unavailable()

    def transport_failed(self):
        # Pool workers report actual connect/idle-socket failures independently
        # of logging. Background retries cannot keep extending an open circuit.
        with self.lock:
            if not self.healthy:
                return
            permit = Permit(self.generation)
        self.failed(permit)

    def succeeded(self, permit):
        recovered = False
        with self.lock:
            if permit.generation == self.generation and permit.probe and not self.healthy:
                self.healthy = True
                self.probing = False
                self.failures = 0
                recovered = True
        if recovered:
            LOG.info('PostgreSQL connection recovered; authoritative storage access resumed.')

    def cancelled(self, permit):
        with self.lock:
            if permit.probe and permit.generation == self.generation:
                self.probing = False


GATE = OutageGate()


def check_connection(db):
    """Let the pool replace expired idle sockets while other leases continue."""
    if db.closed or db.broken:
        raise psycopg.OperationalError('Pooled PostgreSQL connection is closed')
    try:
        readable, _, _ = select.select([db.pgconn.socket], [], [], 0)
    except (OSError, ValueError):
        raise psycopg.OperationalError('Pooled PostgreSQL socket is unavailable') from None
    if readable:
        ConnectionPool.check_connection(db)


class RecoveryConnection(psycopg.Connection):
    @classmethod
    def connect(cls, *args, **kwargs):
        try:
            return super().connect(*args, **kwargs)
        except Exception as error:
            if connection_failure(error):
                GATE.transport_failed()
            raise


class RecoveryPool(ConnectionPool):
    def __init__(self, *args, **kwargs):
        self.abandoned_wait_queue = False
        self._permits = {}
        self._permits_lock = threading.Lock()
        kwargs.setdefault('connection_class', RecoveryConnection)
        super().__init__(*args, **kwargs)

    def getconn(self, timeout=None):
        permit = GATE.enter()
        wait = self.timeout if timeout is None or permit.probe else min(timeout, self.timeout)
        db = None
        try:
            db = super().getconn(timeout=wait)
            if permit.probe:
                # Only the recovery probe incurs a mandatory empty-query roundtrip.
                # No application statement, mutation or commit is replayed here.
                ConnectionPool.check_connection(db)
                GATE.succeeded(permit)
            with self._permits_lock:
                self._permits[id(db)] = permit
            return db
        except BaseException as error:
            if isinstance(error, TooManyRequests) and self.get_stats().get("pool_size") == 0:
                # A failed reconnect can leave expired waiters behind. Once
                # the queue fills, no caller can trigger new connections.
                self.abandoned_wait_queue = True
            if connection_failure(error):
                GATE.failed(permit)
            else:
                GATE.cancelled(permit)
            if db is not None:
                try:
                    db.close()
                finally:
                    super().putconn(db)
            raise

    def putconn(self, db):
        with self._permits_lock:
            permit = self._permits.pop(id(db), None)
        try:
            if permit and db.broken:
                GATE.failed(permit)
        finally:
            super().putconn(db)


class DriverNoiseFilter(logging.Filter):
    """Redact/deduplicate known transport warnings, retaining unknown SQL bugs."""
    def __init__(self):
        super().__init__()
        self.lock = threading.Lock()
        self.after = {}

    def filter(self, record):
        message = record.getMessage().lower()
        category = next((prefix for prefix in (
            'error connecting in', 'discarding closed connection',
            'error ignored terminating', 'reconnection attempt in pool',
            'connection failed check',
        ) if message.startswith(prefix)), None)
        if category is None:
            return True
        with self.lock:
            now = time.monotonic()
            if now < self.after.get(category, 0):
                return False
            self.after[category] = now + 60
        record.msg = 'PostgreSQL transport interrupted; driver is recovering. Repeated %s notices suppressed for 60s.'
        record.args = (category,)
        record.exc_info = None
        record.exc_text = None
        return True


_driver_filter = DriverNoiseFilter()


def configure_driver_logging():
    for name in ('psycopg', 'psycopg.pool'):
        logger = logging.getLogger(name)
        if _driver_filter not in logger.filters:
            logger.addFilter(_driver_filter)

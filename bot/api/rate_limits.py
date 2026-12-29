"""Bounded, atomic rate limits for the active storage backend."""
import hashlib
import os
import threading
import re
import sqlite3
import time
from pathlib import Path
from database import api_security

DB_PATH = 'db/security_limits.db'
MAX_BUCKETS = 8192


# These are already charged requests, never cached permission decisions.
# Losing the process can waste up to three slots, never issue new ones.
_probe_lock = threading.Lock()
_probe_slots = {}
_probe_refills = tuple(threading.Lock() for _ in range(32))


def _take_probe(window, keys):
    identity = (os.getpid(), api_security.store.scope(), window, tuple(keys), MAX_BUCKETS)
    # Serialize refills for the same key without blocking unrelated API routes.
    with _probe_refills[hash(identity) % len(_probe_refills)]:
        with _probe_lock:
            remaining = _probe_slots.pop(identity, 0)
        if not remaining:
            remaining = api_security.reserve_probes(window, keys, MAX_BUCKETS)
        if remaining > 1:
            with _probe_lock:
                if len(_probe_slots) >= 128:
                    _probe_slots.clear()
                _probe_slots[identity] = remaining - 1
        return remaining > 0


_read_lock = threading.Lock()
_reads = {}
_read_window = 0


def take_read(ip, actor, method, path, limit=60, now=None):
    """Count reads in memory. The public API runs in exactly one process.

    Reads are most of the traffic. Counting each in PostgreSQL made every page
    wait for one shared lock. Changes and codes keep the shared counters.
    """
    global _read_window
    now = time.time() if now is None else now
    window = int(now // 60)
    route = re.sub(r'/[0-9]{1,20}(?=/|$)', '/{id}', path)[:200]
    keys = ((('ip', ip), max(120, limit * 4)), (('action', ip, actor, method, route), limit))
    with _read_lock:
        if window != _read_window:
            _reads.clear()
            _read_window = window
        full = len(_reads) + sum(key not in _reads for key, _ in keys) > MAX_BUCKETS
        if full or any(_reads.get(key, 0) >= cap for key, cap in keys):
            return max(1, 60 - int(now % 60))
        for key, _ in keys:
            _reads[key] = _reads.get(key, 0) + 1
    return 0


def take(ip, actor, method, path, limit=60, now=None):
    now = time.time() if now is None else now
    window = int(now // 60)
    route = re.sub(r'/[0-9]{1,20}(?=/|$)', '/{id}', path)[:200]
    # Aggregate IP prevents a caller evading a limit by choosing many routes/actors.
    identities = [(f'ip:{ip}', max(120, limit * 4)),
                  (f'action:{ip}:{actor}:{method}:{route}', limit)]
    keys = [(hashlib.sha256(value.encode()).hexdigest(), cap) for value, cap in identities]
    retry_after = max(1, 60 - int(now % 60))
    if DB_PATH == api_security.LIMITS and api_security.enabled():
        if method == 'GET' and path == '/api/v1/health' and not actor:
            return 0 if _take_probe(window, keys) else retry_after
        return 0 if api_security.take(window, keys, MAX_BUCKETS) else retry_after
    Path(DB_PATH).parent.mkdir(parents=True, exist_ok=True)
    with sqlite3.connect(DB_PATH, timeout=5) as db:
        db.execute('BEGIN IMMEDIATE')
        db.execute('CREATE TABLE IF NOT EXISTS rate_buckets(k TEXT PRIMARY KEY, window INTEGER, count INTEGER)')
        db.execute('DELETE FROM rate_buckets WHERE window<?', (window,))
        count = db.execute('SELECT COUNT(*) FROM rate_buckets').fetchone()[0]
        existing = {key: db.execute('SELECT count FROM rate_buckets WHERE k=?', (key,)).fetchone() for key, _ in keys}
        if count + sum(row is None for row in existing.values()) > MAX_BUCKETS:
            return retry_after
        if any(existing[key] and existing[key][0] >= cap for key, cap in keys):
            return retry_after
        for key, _ in keys:
            db.execute('INSERT INTO rate_buckets VALUES(?,?,1) ON CONFLICT(k) DO UPDATE SET count=count+1', (key, window))
    return 0

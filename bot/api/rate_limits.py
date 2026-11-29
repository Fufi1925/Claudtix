"""Bounded, atomic rate limits for the active storage backend."""
import hashlib
import re
import sqlite3
import time
from pathlib import Path
from database import api_security

DB_PATH = 'db/security_limits.db'
MAX_BUCKETS = 8192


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

"""Account session history and revocation for the stateless NextAuth JWTs.

No IP address and no browser fingerprint are stored. A shortened User-Agent is
used only to produce a human-readable device label and to warn when the broad
device class changes (for example mobile to desktop).
"""

from __future__ import annotations

import os
import re
import sqlite3
import time
import threading
from contextlib import contextmanager
from typing import Any

DB_PATH = os.path.join("db", "account_security.db")
HISTORY_LIMIT = 200
HISTORY_SECONDS = 90 * 86400


@contextmanager
def _connect():
    os.makedirs(os.path.dirname(DB_PATH), exist_ok=True)
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    try:
        with conn:yield conn
    finally:conn.close()


_schema_key=None
_schema_lock=threading.RLock()


def ensure(*,force=False) -> None:
    global _schema_key
    key=(os.path.realpath(DB_PATH),os.getenv('DATA_DIR',''),sqlite3.connect,_connect)
    with _schema_lock:
        if force or key!=_schema_key:
            _initialize()
            _schema_key=key


def _initialize() -> None:
    with _connect() as conn:
        # Serialize migrations with the API's background retention worker.
        conn.execute("BEGIN IMMEDIATE")
        conn.execute(
            "CREATE TABLE IF NOT EXISTS account_sessions ("
            " id INTEGER PRIMARY KEY AUTOINCREMENT, user_id TEXT NOT NULL,"
            " device TEXT NOT NULL DEFAULT '', device_class TEXT NOT NULL DEFAULT '',"
            " user_agent TEXT NOT NULL DEFAULT '', created_at INTEGER NOT NULL,"
            " unusual INTEGER NOT NULL DEFAULT 0)"
        )
        conn.execute(
            "CREATE INDEX IF NOT EXISTS account_sessions_user_time"
            " ON account_sessions(user_id, created_at DESC)"
        )
        conn.execute(
            "CREATE TABLE IF NOT EXISTS account_revocations ("
            " user_id TEXT PRIMARY KEY, revoked_before_ms INTEGER NOT NULL DEFAULT 0)"
        )
        columns = {row[1] for row in conn.execute('PRAGMA table_info(account_sessions)')}
        for name, declaration in (("session_issued_at_ms", "INTEGER NOT NULL DEFAULT 0"),
                                  ("entry_path", "TEXT NOT NULL DEFAULT ''")):
            if name not in columns:
                conn.execute(f'ALTER TABLE account_sessions ADD COLUMN {name} {declaration}')
        conn.execute("CREATE UNIQUE INDEX IF NOT EXISTS account_sessions_login ON account_sessions(user_id,session_issued_at_ms) WHERE session_issued_at_ms>0")
        conn.execute("CREATE INDEX IF NOT EXISTS account_sessions_retention ON account_sessions(created_at)")


def purge_expired() -> int:
    """Retention is background work; authentication checks only read data."""
    ensure()
    with _connect() as conn:
        return conn.execute("DELETE FROM account_sessions WHERE created_at<?",(int(time.time())-HISTORY_SECONDS,)).rowcount or 0


def describe_device(user_agent: str) -> tuple[str, str]:
    ua = (user_agent or "").strip()
    low = ua.lower()
    if "iphone" in low or "ipad" in low:
        device_class, system = "mobile", "iPhone/iPad"
    elif "android" in low:
        device_class, system = "mobile", "Android"
    elif "windows" in low:
        device_class, system = "desktop", "Windows"
    elif "macintosh" in low or "mac os" in low:
        device_class, system = "desktop", "macOS"
    elif "linux" in low:
        device_class, system = "desktop", "Linux"
    else:
        device_class, system = "unknown", "Unbekanntes Gerät"

    if "edg/" in low:
        browser = "Edge"
    elif "opr/" in low or "opera" in low:
        browser = "Opera"
    elif "firefox/" in low:
        browser = "Firefox"
    elif "chrome/" in low or "crios/" in low:
        browser = "Chrome"
    elif "safari/" in low:
        browser = "Safari"
    else:
        browser = "Browser"
    return f"{browser} auf {system}", device_class


def record_session(user_id: str, user_agent: str, *, issued_at_ms: int = 0, entry_path: str = "") -> dict[str, Any]:
    ensure()
    uid = str(user_id)
    now = int(time.time())
    device, device_class = describe_device(user_agent)
    path = entry_path if isinstance(entry_path, str) and re.fullmatch(r'/[A-Za-z0-9_/-]{0,199}', entry_path) else ''
    issued_at_ms = issued_at_ms if type(issued_at_ms) is int and 0 < issued_at_ms <= int(time.time() * 1000) + 60_000 else 0
    with _connect() as conn:
        if issued_at_ms:
            existing = conn.execute("SELECT * FROM account_sessions WHERE user_id=? AND session_issued_at_ms=?", (uid, issued_at_ms)).fetchone()
            if existing:
                if path and not existing['entry_path']:
                    conn.execute("UPDATE account_sessions SET entry_path=? WHERE id=?", (path, existing['id']))
                return {**dict(existing), 'entry_path': existing['entry_path'] or path}
        previous = conn.execute(
            "SELECT * FROM account_sessions WHERE user_id=? ORDER BY created_at DESC LIMIT 1",
            (uid,),
        ).fetchone()
        # React Strict Mode or a reload of /auth/success must not create two
        # alleged logins for the same browser within a few seconds.
        if not issued_at_ms and previous and previous["device"] == device and now - int(previous["created_at"]) < 30:
            return dict(previous)
        unusual = bool(
            previous
            and device_class != "unknown"
            and previous["device_class"] not in ("", "unknown", device_class)
        )
        cursor = conn.execute(
            "INSERT OR IGNORE INTO account_sessions(user_id,device,device_class,user_agent,created_at,unusual,session_issued_at_ms,entry_path)"
            " VALUES(?,?,?,?,?,?,?,?)",
            # The readable device label is sufficient. Do not retain the raw user agent.
            (uid, device, device_class, "", now, int(unusual), issued_at_ms, path),
        )
        # Bounded security history; the account view still defaults to 20 entries.
        conn.execute(
            "DELETE FROM account_sessions WHERE user_id=? AND id NOT IN ("
            " SELECT id FROM account_sessions WHERE user_id=? ORDER BY created_at DESC,id DESC LIMIT ?)",
            (uid, uid, HISTORY_LIMIT),
        )
        row = (conn.execute("SELECT * FROM account_sessions WHERE user_id=? AND session_issued_at_ms=?", (uid, issued_at_ms)).fetchone()
               if issued_at_ms else conn.execute("SELECT * FROM account_sessions WHERE id=?", (cursor.lastrowid,)).fetchone())
    return dict(row) if row else {}


def sessions_for(user_id: str, limit: int = 20) -> list[dict[str, Any]]:
    ensure()
    with _connect() as conn:
        rows = conn.execute(
            "SELECT id,device,device_class,created_at,unusual,session_issued_at_ms,entry_path FROM account_sessions"
            " WHERE user_id=? AND created_at>=? ORDER BY created_at DESC,id DESC LIMIT ?",
            (str(user_id),int(time.time())-HISTORY_SECONDS, max(1, min(HISTORY_LIMIT, int(limit)))),
        ).fetchall()
    return [dict(row) for row in rows]


def forget_sessions(user_id: str) -> int:
    """Delete history only; existing session revocations must remain effective."""
    ensure()
    with _connect() as conn:
        return conn.execute("DELETE FROM account_sessions WHERE user_id=?", (str(user_id),)).rowcount or 0


def revoke_all(user_id: str) -> int:
    from utils import owner_oauth
    owner_oauth.erase(str(user_id))
    ensure()
    value = int(time.time() * 1000)
    with _connect() as conn:
        conn.execute(
            "INSERT INTO account_revocations(user_id,revoked_before_ms) VALUES(?,?)"
            " ON CONFLICT(user_id) DO UPDATE SET revoked_before_ms=excluded.revoked_before_ms",
            (str(user_id), value),
        )
    return value


def revoked_before(user_id: str) -> int:
    ensure()
    with _connect() as conn:
        row = conn.execute(
            "SELECT revoked_before_ms FROM account_revocations WHERE user_id=?",
            (str(user_id),),
        ).fetchone()
    return int(row[0]) if row else 0


def erase_subject(user_id: str) -> int:
    from utils import owner_oauth
    owner_oauth.erase(str(user_id))
    ensure()
    with _connect() as conn:
        cursor = conn.execute("DELETE FROM account_sessions WHERE user_id=?", (str(user_id),))
        conn.execute("INSERT INTO account_revocations(user_id,revoked_before_ms) VALUES(?,?) ON CONFLICT(user_id) DO UPDATE SET revoked_before_ms=excluded.revoked_before_ms", (str(user_id), int(time.time()*1000)))
    return cursor.rowcount or 0

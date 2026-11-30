"""Server-bound Custom Bot grants and encrypted credentials; never export tokens."""
from __future__ import annotations

import base64
import asyncio
from concurrent.futures import ThreadPoolExecutor
import hashlib
import logging
import os
import re
import sqlite3
import time
import threading
from contextlib import contextmanager

from cryptography.fernet import Fernet, InvalidToken
from psycopg import Error as PostgresError
from psycopg_pool import PoolTimeout, TooManyRequests
from database.resilience import report_unavailable, unavailable

DB = "db/custom_bots.db"
WORKER_GUILD = int(os.getenv("CUSTOM_BOT_GUILD_ID", "0"))
WORKER = bool(WORKER_GUILD)
SNOWFLAKE = re.compile(r"^[1-9][0-9]{16,19}$")


_schema_key = None
_schema_lock = threading.Lock()


@contextmanager
def connection():
    global _schema_key
    os.makedirs("db", exist_ok=True)
    db = sqlite3.connect(DB, timeout=10)
    db.row_factory = sqlite3.Row
    try:
        key = (os.path.realpath(DB), os.getenv("DATA_DIR", ""), sqlite3.connect)
        with _schema_lock:
            if key != _schema_key:
                db.execute("PRAGMA journal_mode=WAL")
                db.execute("BEGIN")
                _initialize(db)
                db.commit()
                _schema_key = key
        # Group each operation under one remote lease, instead of repeating
        # lock/revision round trips for every SELECT/schema statement.
        db.execute("BEGIN")
        yield db
        db.commit()
    finally:
        db.close()


def _initialize(db):
    db.execute("""CREATE TABLE IF NOT EXISTS music_bots (
        application_id TEXT PRIMARY KEY, bot_name TEXT NOT NULL,
        token_encrypted TEXT NOT NULL, enabled INTEGER NOT NULL DEFAULT 1,
        revision INTEGER NOT NULL DEFAULT 1, created_by TEXT NOT NULL,
        updated_at REAL NOT NULL)""")
    db.execute("""CREATE TABLE IF NOT EXISTS custom_bots (
        guild_id TEXT PRIMARY KEY, user_id TEXT NOT NULL,
        token_encrypted TEXT, application_id TEXT UNIQUE, bot_name TEXT,
        revision INTEGER NOT NULL DEFAULT 0, active_bot_id TEXT,
        lease_until REAL NOT NULL DEFAULT 0, status TEXT NOT NULL DEFAULT 'main',
        detail TEXT NOT NULL DEFAULT '', updated_at REAL NOT NULL DEFAULT 0,
        granted_by TEXT NOT NULL, panel_report TEXT NOT NULL DEFAULT '{}', runtime_id TEXT,
        installation_stage INTEGER NOT NULL DEFAULT 0, error_code TEXT NOT NULL DEFAULT '',
        retry_at REAL NOT NULL DEFAULT 0, error_origin TEXT NOT NULL DEFAULT '')""")
    if "runtime_id" not in {row[1] for row in db.execute("PRAGMA table_info(custom_bots)")}:
        db.execute("ALTER TABLE custom_bots ADD COLUMN runtime_id TEXT")
    if "installation_stage" not in {row[1] for row in db.execute("PRAGMA table_info(custom_bots)")}:
        db.execute("ALTER TABLE custom_bots ADD COLUMN installation_stage INTEGER NOT NULL DEFAULT 0")
    for name, definition in (("error_code", "TEXT NOT NULL DEFAULT ''"), ("retry_at", "REAL NOT NULL DEFAULT 0"),
                             ("error_origin", "TEXT NOT NULL DEFAULT ''")):
        if name not in {row[1] for row in db.execute("PRAGMA table_info(custom_bots)")}:
            db.execute(f"ALTER TABLE custom_bots ADD COLUMN {name} {definition}")
    db.execute("""CREATE TABLE IF NOT EXISTS custom_bot_panel_moves (
        guild_id TEXT NOT NULL, old_message_id TEXT NOT NULL,
        channel_id TEXT NOT NULL, target_bot_id TEXT NOT NULL,
        new_message_id TEXT, state TEXT NOT NULL DEFAULT 'pending',
        PRIMARY KEY(guild_id,old_message_id,target_bot_id))""")
    db.execute("""CREATE TABLE IF NOT EXISTS custom_bot_identities (
        guild_id TEXT NOT NULL, bot_id TEXT NOT NULL, PRIMARY KEY(guild_id,bot_id))""")


def _encryption_secret():
    return "CUSTOM_BOT_ENCRYPTION_KEY", os.getenv("CUSTOM_BOT_ENCRYPTION_KEY", "").strip()


def hosting_configuration():
    """Safe diagnostics from the actual hosting process; never expose a key."""
    source, secret = _encryption_secret()
    error = None
    if not os.getenv("DASHBOARD_API_KEY", "").strip():
        error = "api_key_missing"
    elif not secret:
        error = "encryption_key_missing"
    elif len(secret) < 32:
        error = "encryption_key_too_short"
    else:
        from utils.security_keys import require_key
        try: require_key("CUSTOM_BOT_ENCRYPTION_KEY")
        except RuntimeError: error = "encryption_key_invalid"
    return {"hosting_configured": error is None, "hosting_error": error,
            "hosting_key_source": source}


def cipher():
    config = hosting_configuration()
    if config["hosting_error"] == "api_key_missing":
        raise ValueError("Set DASHBOARD_API_KEY in the main bot service and redeploy that service.")
    if not config["hosting_configured"]:
        raise ValueError("The encryption key is missing or too short. Set CUSTOM_BOT_ENCRYPTION_KEY to at least 32 random characters in the main bot service and redeploy.")
    from utils.security_keys import require_key
    secret = require_key("CUSTOM_BOT_ENCRYPTION_KEY")
    return Fernet(base64.urlsafe_b64encode(hashlib.sha256(("cloudtix-custom-bot-v1:" + secret).encode()).digest()))


def encrypt(token):
    return cipher().encrypt(token.encode()).decode()


def decrypt(blob):
    from utils.security_keys import legacy_keys
    candidates = [cipher()]
    candidates += [Fernet(base64.urlsafe_b64encode(hashlib.sha256(("cloudtix-custom-bot-v1:" + key).encode()).digest()))
                   for key in legacy_keys("CUSTOM_BOT_LEGACY_KEYS")]
    for candidate in candidates:
        try:
            return candidate.decrypt(blob.encode()).decode()
        except InvalidToken:
            continue
    raise ValueError("Stored token cannot be decrypted. Supply its previous identity via CUSTOM_BOT_LEGACY_KEYS; data was not changed.")


def rows():
    with connection() as db:
        return [dict(row) for row in db.execute("SELECT * FROM custom_bots ORDER BY updated_at DESC")]


def get(guild_id):
    with connection() as db:
        row = db.execute("SELECT * FROM custom_bots WHERE guild_id=?", (str(guild_id),)).fetchone()
        return dict(row) if row else None


def public(row):
    if not row:
        return {"allowed": False}
    return {"allowed": True, **{key: row[key] for key in (
        "guild_id", "user_id", "application_id", "bot_name", "status", "detail", "updated_at", "panel_report", "installation_stage", "error_code", "retry_at")},
        "has_token": bool(row["token_encrypted"]),
        "custom_active": bool(row["active_bot_id"] and row["active_bot_id"] != "switching"
                              and row["lease_until"] > time.time())}


_cached = {}
_cached_until = 0.0
_cached_at = 0.0
_cache_valid = False
_cache_generation = 0
_cache_lock = threading.Lock()
_refresh = None
# A single dedicated reader cannot flood the shared PostgreSQL pool, even
# when thousands of gateway events arrive while that pool is saturated.
_reader = ThreadPoolExecutor(max_workers=1, thread_name_prefix="custom-bot-routing")


def invalidate():
    global _cached_until, _cache_valid, _cache_generation
    with _cache_lock:
        _cached_until = 0
        _cache_valid = False
        _cache_generation += 1


def _read_assignments(generation):
    global _cached, _cached_until, _cached_at, _cache_valid
    try:
        # The PostgreSQL adapter may wait for a connection here. This must
        # never run in Discord's synchronous dispatch/HTTP guards.
        from database import runtime, store
        if runtime.enabled():
            managed = runtime.managed_path(DB)
            if managed is None:
                raise RuntimeError("Routing database must use authoritative PostgreSQL storage")
            payload = store.routing_image(managed[0])
            db = runtime.native_connect(":memory:")
            db.deserialize(payload)
        else:
            db = sqlite3.connect(f"file:{DB}?mode=ro", uri=True, timeout=.1)
        try:
            rows = {str(g): (str(a or ""), float(lease), runtime) for g, a, lease, runtime in db.execute(
                "SELECT guild_id,active_bot_id,lease_until,runtime_id FROM custom_bots")}
        finally:
            db.close()
    except (sqlite3.Error, PostgresError, PoolTimeout, TooManyRequests, RuntimeError) as exc:
        if unavailable(exc):
            report_unavailable()
        else:
            logging.getLogger(__name__).warning("Custom Bot routing refresh failed (%s)", type(exc).__name__)
        rows = None
    with _cache_lock:
        if generation == _cache_generation:
            if rows is not None:
                _cached = rows
                _cache_valid = True
                _cached_at = time.monotonic()
            # Preserve known assignments during transient failures. An
            # explicit handover invalidation stays closed until verified.
            _cached_until = time.monotonic() + (2 if rows is None else .25)


def initialize_assignments():
    """Create/preload routing before the gateway can dispatch guild events."""
    global _refresh
    with connection():
        pass
    invalidate()
    with _cache_lock:
        _refresh = _reader.submit(_read_assignments, _cache_generation)
        pending = _refresh
    pending.result()
    with _cache_lock:
        if not _cache_valid:
            raise RuntimeError("Custom Bot routing could not be loaded")


def assignments():
    global _refresh
    try:
        asyncio.get_running_loop()
        asynchronous = True
    except RuntimeError:
        asynchronous = False
    with _cache_lock:
        if time.monotonic() >= _cached_until:
            if _refresh is None or _refresh.done():
                _refresh = _reader.submit(_read_assignments, _cache_generation)
            pending = _refresh
        else:
            pending = None
    if pending is not None and not asynchronous:
        pending.result()
    with _cache_lock:
        return _cached.copy()


async def refresh_assignments():
    """Keep routing fresh even during synchronous extension loading."""
    stop = threading.Event()
    worker = threading.Thread(target=_poll_assignments, args=(stop,), daemon=True,
                              name="custom-bot-routing-poll")
    worker.start()
    try:
        await asyncio.Future()
    finally:
        stop.set()
        await asyncio.to_thread(worker.join, 1)


def _poll_assignments(stop):
    global _refresh
    failures = 0
    while not stop.is_set():
        with _cache_lock:
            if _refresh is None or _refresh.done():
                _refresh = _reader.submit(_read_assignments, _cache_generation)
            pending = _refresh
        try:
            pending.result()
        except Exception as exc:
            logging.getLogger(__name__).warning("Custom Bot routing reader failed (%s)", type(exc).__name__)
        with _cache_lock:
            fresh = _cache_valid and time.monotonic() - _cached_at < .5
        failures = 0 if fresh else min(failures + 1, 4)
        # Stay below the existing 1s ownership freshness limit on success.
        # Failures never extend that limit; active owns_async still refreshes.
        stop.wait(.5 if not failures else min(5, .5 * 2 ** failures))


async def owns_async(guild_id, bot_id=None):
    """Await a fresh assignment for actions rather than misreporting ownership."""
    global _refresh
    for _ in range(3):
        assignments()
        with _cache_lock:
            if _cache_valid and time.monotonic() - _cached_at <= 1:
                break
            if _refresh is None or _refresh.done():
                _refresh = _reader.submit(_read_assignments, _cache_generation)
            pending = _refresh
        await asyncio.wait_for(asyncio.shield(asyncio.wrap_future(pending)), 5)
    with _cache_lock:
        if not _cache_valid or time.monotonic() - _cached_at > 1:
            raise RuntimeError("Server assignment is temporarily unavailable; please retry shortly")
    return owns(guild_id, bot_id)


def owns(guild_id, bot_id=None):
    guild_id = str(guild_id)
    if WORKER and guild_id != str(WORKER_GUILD):
        return False
    assignments()
    with _cache_lock:
        # Never route using unknown or indefinitely stale assignments. Pool
        # exhaustion closes access rather than giving both bots ownership.
        if not _cache_valid or time.monotonic() - _cached_at > 1:
            return False
        active, lease, runtime = _cached.get(guild_id, ("", 0, None))
    if lease <= time.time():
        active = ""
    return (active == str(bot_id) and runtime == os.getenv("CUSTOM_BOT_RUNTIME_ID")) if WORKER else not active


def set_runtime(guild_id, *, active=None, status=None, detail=None, lease=0, revision=None, stage=None, error_code=None, retry_at=None):
    fields, values = ["active_bot_id=?", "lease_until=?", "updated_at=?"], [active, lease, time.time()]
    for name, value in (("status", status), ("detail", detail), ("installation_stage", stage),
                        ("error_code", error_code), ("retry_at", retry_at)):
        if value is not None:
            fields.append(name + "=?")
            values.append(value)
    where = "guild_id=?"
    values.append(str(guild_id))
    if revision is not None:
        where += " AND revision=?"
        values.append(revision)
    with connection() as db:
        db.execute("UPDATE custom_bots SET " + ",".join(fields) + " WHERE " + where, values)
    invalidate()


def rotate_encrypted_token(blob):
    """Return ciphertext under the current identity; callers persist only on success."""
    return encrypt(decrypt(blob))

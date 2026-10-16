"""Server-bound Custom Bot grants and encrypted credentials; never export tokens."""
from __future__ import annotations

import base64
import hashlib
import os
import re
import sqlite3
import time
from contextlib import contextmanager

from cryptography.fernet import Fernet, InvalidToken

DB = "db/custom_bots.db"
WORKER_GUILD = int(os.getenv("CUSTOM_BOT_GUILD_ID", "0"))
WORKER = bool(WORKER_GUILD)
SNOWFLAKE = re.compile(r"^[1-9][0-9]{16,19}$")


@contextmanager
def connection():
    os.makedirs("db", exist_ok=True)
    db = sqlite3.connect(DB, timeout=10)
    db.row_factory = sqlite3.Row
    try:
        db.execute("PRAGMA journal_mode=WAL")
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
        yield db
        db.commit()
    finally:
        db.close()


def _encryption_secret():
    # Ignore empty/whitespace-only bindings, but never silently replace a
    # nonempty invalid dedicated key with a different encryption identity.
    for name in ("CUSTOM_BOT_ENCRYPTION_KEY", "OAUTH_TOKEN_SECRET", "DASHBOARD_API_KEY"):
        secret = os.getenv(name, "").strip()
        if secret:
            return name, secret
    return None, ""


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
    return {"hosting_configured": error is None, "hosting_error": error,
            "hosting_key_source": source}


def cipher():
    config = hosting_configuration()
    if config["hosting_error"] == "api_key_missing":
        raise ValueError("Set DASHBOARD_API_KEY in the main bot service and redeploy that service.")
    if not config["hosting_configured"]:
        raise ValueError("The encryption key is missing or too short. Set CUSTOM_BOT_ENCRYPTION_KEY to at least 32 random characters in the main bot service and redeploy.")
    _, secret = _encryption_secret()
    return Fernet(base64.urlsafe_b64encode(hashlib.sha256(("cloudtix-custom-bot-v1:" + secret).encode()).digest()))


def encrypt(token):
    return cipher().encrypt(token.encode()).decode()


def decrypt(blob):
    try:
        return cipher().decrypt(blob.encode()).decode()
    except InvalidToken:
        raise ValueError("The stored token cannot be decrypted. Restore the encryption key or reconnect the bot.") from None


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


def invalidate():
    global _cached_until
    _cached_until = 0


def assignments():
    global _cached, _cached_until
    if time.monotonic() >= _cached_until:
        # Reads are cheap WAL snapshots. No schema mutation on the hot path.
        try:
            with sqlite3.connect(f"file:{DB}?mode=ro", uri=True, timeout=.1) as db:
                _cached = {str(g): (str(a or ""), float(lease), runtime) for g, a, lease, runtime in db.execute(
                    "SELECT guild_id,active_bot_id,lease_until,runtime_id FROM custom_bots")}
        except sqlite3.Error:
            # Preserve known assignments on a transient lock; leases expire.
            pass
        _cached_until = time.monotonic() + .25
    return _cached


def owns(guild_id, bot_id=None):
    guild_id = str(guild_id)
    if WORKER and guild_id != str(WORKER_GUILD):
        return False
    active, lease, runtime = assignments().get(guild_id, ("", 0, None))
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

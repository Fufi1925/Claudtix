"""Everything CloudTIX remembers about a server's jail.

Three tables in one file:

  * jail_settings  which role and channel a server uses
  * jailed         who is inside right now, with the roles taken away
  * jail_history   finished stays, removed after HISTORY_DAYS

The roles in `jailed` are the only copy. They are written before Discord takes
them away and removed only after Discord confirmed that the member has them
back. Every function here is synchronous; callers use asyncio.to_thread.
"""
from __future__ import annotations

from contextlib import contextmanager
from datetime import datetime, timezone
import os
from pathlib import Path
import sqlite3
import time
from typing import Any

DB_PATH = "db/jail.db"
HISTORY_DAYS = 180
ROLE_KEYS = ("jail_role", "mod_role")
CHANNEL_KEYS = ("jail_channel", "log_channel")
SWITCHES = ("notify_member", "notify_channel")

# Columns added after the first version. Existing rows keep working without them.
_ADDED = {
    "jail_settings": {"notify_member": "INTEGER NOT NULL DEFAULT 1", "notify_channel": "INTEGER NOT NULL DEFAULT 1"},
    "jailed": {"roles": "TEXT", "ends_at": "INTEGER", "jail_role": "TEXT", "state": "TEXT",
               "closed": "TEXT"},
}
_ready: set[tuple] = set()


def _create(db) -> None:
    db.execute("CREATE TABLE IF NOT EXISTS jail_settings (guild_id TEXT PRIMARY KEY, jail_role TEXT,"
               " jail_channel TEXT, mod_role TEXT, log_channel TEXT)")
    db.execute("CREATE TABLE IF NOT EXISTS jailed (guild_id TEXT, user_id TEXT, mod_id TEXT, reason TEXT,"
               " jailed_at TEXT, duration INTEGER, roles TEXT, PRIMARY KEY (guild_id, user_id))")
    db.execute("CREATE TABLE IF NOT EXISTS jail_history (id INTEGER PRIMARY KEY AUTOINCREMENT, guild_id TEXT NOT NULL,"
               " user_id TEXT NOT NULL, mod_id TEXT, reason TEXT, started_at INTEGER NOT NULL, ends_at INTEGER,"
               " released_at INTEGER NOT NULL, released_by TEXT, outcome TEXT NOT NULL)")
    db.execute("CREATE INDEX IF NOT EXISTS jail_history_guild ON jail_history(guild_id, released_at)")


@contextmanager
def connect(*, write=True):
    Path(DB_PATH).parent.mkdir(parents=True, exist_ok=True)
    db = sqlite3.connect(DB_PATH, timeout=10)
    try:
        key = (os.path.realpath(DB_PATH), sqlite3.connect)
        # One transaction means one lease with the central database. Writers
        # queue up at the start instead of failing halfway.
        db.execute("BEGIN IMMEDIATE" if write or key not in _ready else "BEGIN")
        if key not in _ready or not db.execute(
                "SELECT 1 FROM sqlite_master WHERE type='table' AND name='jail_history'").fetchone():
            _create(db)
            for table, columns in _ADDED.items():
                known = {row[1] for row in db.execute(f"PRAGMA table_info({table})")}
                for name, kind in columns.items():
                    if name not in known:
                        db.execute(f"ALTER TABLE {table} ADD COLUMN {name} {kind}")
        yield db
        db.commit()
        _ready.add(key)
    finally:
        db.close()


def ensure() -> None:
    with connect():
        pass


def _number(value) -> int | None:
    return int(value) if str(value or "").isdigit() and int(value) > 0 else None


def _epoch(value) -> int:
    """Older rows hold a UTC time without a zone."""
    try:
        moment = datetime.fromisoformat(str(value))
    except ValueError:
        return int(time.time())
    return int((moment if moment.tzinfo else moment.replace(tzinfo=timezone.utc)).timestamp())


_SETTINGS = (*ROLE_KEYS, *CHANNEL_KEYS, *SWITCHES)


def _settings(row) -> dict[str, Any]:
    values = dict(zip(_SETTINGS, row)) if row else {}
    return {**{key: _number(values.get(key)) for key in (*ROLE_KEYS, *CHANNEL_KEYS)},
            **{key: bool(values.get(key, 1)) for key in SWITCHES}}


_ENTRY = "guild_id,user_id,mod_id,reason,jailed_at,duration,roles,ends_at,jail_role,state,closed"


def _ids(value) -> list[int]:
    return [int(part) for part in str(value or "").split(",") if part.isdigit()]


def _entry(row) -> dict[str, Any]:
    guild_id, user_id, mod_id, reason, jailed_at, duration, roles, ends_at, jail_role, state, closed = row
    started = _epoch(jailed_at)
    return {
        "guild_id": int(guild_id), "user_id": int(user_id), "mod_id": _number(mod_id),
        # The former bot stored this sentence when nobody gave a reason.
        "reason": "" if reason in (None, "No reason provided") else str(reason),
        "started_at": started,
        "ends_at": int(ends_at) if ends_at else (started + int(duration) if duration else None),
        "roles": _ids(roles),
        # Channels hidden from this one member because another role would open them.
        "closed": _ids(closed),
        "jail_role": _number(jail_role),
        # Rows of the former bot were written even when Discord refused.
        "state": state or "legacy",
    }


def settings(guild_id: int) -> dict[str, Any]:
    with connect(write=False) as db:
        return _settings(db.execute(f"SELECT {','.join(_SETTINGS)} FROM jail_settings WHERE guild_id=?",
                                    (str(guild_id),)).fetchone())


def save_settings(guild_id: int, updates: dict[str, Any]) -> dict[str, Any]:
    """Change only the given keys. None or an empty value clears a role or channel."""
    values = {key: _number(updates[key]) for key in (*ROLE_KEYS, *CHANNEL_KEYS) if key in updates}
    values = {key: str(value) if value else None for key, value in values.items()}
    values.update({key: int(bool(updates[key])) for key in SWITCHES if key in updates})
    with connect() as db:
        db.execute("INSERT INTO jail_settings(guild_id) VALUES(?) ON CONFLICT(guild_id) DO NOTHING", (str(guild_id),))
        for key, value in values.items():
            db.execute(f"UPDATE jail_settings SET {key}=? WHERE guild_id=?", (value, str(guild_id)))
    return settings(guild_id)


def snapshot() -> tuple[dict[int, dict], dict[tuple[int, int], dict]]:
    """All settings and all current stays, read together for the bot's memory."""
    with connect(write=False) as db:
        rows = db.execute(f"SELECT guild_id,{','.join(_SETTINGS)} FROM jail_settings").fetchall()
        entries = [_entry(row) for row in db.execute(f"SELECT {_ENTRY} FROM jailed").fetchall()]
    return ({int(row[0]): _settings(row[1:]) for row in rows},
            {(entry["guild_id"], entry["user_id"]): entry for entry in entries})


def get(guild_id: int, user_id: int) -> dict[str, Any] | None:
    with connect(write=False) as db:
        row = db.execute(f"SELECT {_ENTRY} FROM jailed WHERE guild_id=? AND user_id=?",
                         (str(guild_id), str(user_id))).fetchone()
    return _entry(row) if row else None


def inmates(guild_id: int) -> list[dict[str, Any]]:
    with connect(write=False) as db:
        rows = db.execute(f"SELECT {_ENTRY} FROM jailed WHERE guild_id=?", (str(guild_id),)).fetchall()
    return sorted((_entry(row) for row in rows), key=lambda entry: -entry["started_at"])


def begin(guild_id: int, user_id: int, *, mod_id, reason: str, ends_at: int | None, roles, jail_role: int) -> dict:
    """Remember the roles before Discord removes them. Never replaces a running stay."""
    now = int(time.time())
    started = datetime.fromtimestamp(now, timezone.utc).replace(tzinfo=None).isoformat()
    with connect() as db:
        db.execute("INSERT INTO jailed(guild_id,user_id,mod_id,reason,jailed_at,duration,roles,ends_at,jail_role,state)"
                   " VALUES(?,?,?,?,?,?,?,?,?,'pending')",
                   (str(guild_id), str(user_id), str(mod_id or ""), reason, started, ends_at - now if ends_at else None,
                    ",".join(str(role) for role in roles), ends_at, str(jail_role)))
    return get(guild_id, user_id)


def change(guild_id: int, user_id: int, **values) -> dict[str, Any] | None:
    allowed = {"mod_id", "reason", "ends_at", "roles", "jail_role", "state", "closed"}
    if not values or set(values) - allowed:
        raise ValueError("invalid")
    for key in ("roles", "closed"):
        if key in values:
            values[key] = ",".join(str(item) for item in dict.fromkeys(values[key]))
    if "ends_at" in values:
        # The former column would otherwise bring back an end that was lifted.
        values["duration"] = None
    for key in ("mod_id", "jail_role"):
        if key in values:
            values[key] = str(values[key] or "")
    with connect() as db:
        db.execute(f"UPDATE jailed SET {','.join(key + '=?' for key in values)} WHERE guild_id=? AND user_id=?",
                   (*values.values(), str(guild_id), str(user_id)))
    return get(guild_id, user_id)


def drop(guild_id: int, user_id: int) -> None:
    """Forget a stay that never took effect."""
    with connect() as db:
        db.execute("DELETE FROM jailed WHERE guild_id=? AND user_id=?", (str(guild_id), str(user_id)))


def finish(entry: dict[str, Any], *, released_by=None, outcome: str) -> None:
    """Move a stay to the history in one step, so it is never lost or counted twice."""
    with connect() as db:
        removed = db.execute("DELETE FROM jailed WHERE guild_id=? AND user_id=?",
                             (str(entry["guild_id"]), str(entry["user_id"]))).rowcount
        if removed:
            db.execute("INSERT INTO jail_history(guild_id,user_id,mod_id,reason,started_at,ends_at,released_at,"
                       "released_by,outcome) VALUES(?,?,?,?,?,?,?,?,?)",
                       (str(entry["guild_id"]), str(entry["user_id"]), str(entry["mod_id"] or ""), entry["reason"],
                        entry["started_at"], entry["ends_at"], int(time.time()), str(released_by or ""), outcome))


def history(guild_id: int, user_id: int | None = None, *, limit: int = 30) -> list[dict[str, Any]]:
    where, params = "guild_id=?", [str(guild_id)]
    if user_id:
        where, params = where + " AND user_id=?", [*params, str(user_id)]
    with connect(write=False) as db:
        rows = db.execute("SELECT user_id,mod_id,reason,started_at,ends_at,released_at,released_by,outcome"
                          f" FROM jail_history WHERE {where} ORDER BY released_at DESC, id DESC LIMIT ?",
                          (*params, int(limit))).fetchall()
    return [{"user_id": int(row[0]), "mod_id": _number(row[1]), "reason": row[2] or "", "started_at": int(row[3]),
             "ends_at": int(row[4]) if row[4] else None, "released_at": int(row[5]),
             "released_by": _number(row[6]), "outcome": row[7]} for row in rows]


def starts_since(guild_id: int, since: int) -> list[int]:
    """Start times of every stay since a moment, running and finished."""
    with connect(write=False) as db:
        finished = [int(row[0]) for row in db.execute(
            "SELECT started_at FROM jail_history WHERE guild_id=? AND started_at>=?", (str(guild_id), int(since)))]
        running = [_epoch(row[0]) for row in db.execute("SELECT jailed_at FROM jailed WHERE guild_id=?", (str(guild_id),))]
    return sorted(finished + [moment for moment in running if moment >= since])


def purge_history(now: float | None = None) -> int:
    with connect() as db:
        return db.execute("DELETE FROM jail_history WHERE released_at<?",
                          (int((now or time.time()) - HISTORY_DAYS * 86400),)).rowcount

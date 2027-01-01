"""Everything CloudTIX stores about honeypots.

A honeypot is one channel nobody should write in. Spam bots and hijacked
accounts do it anyway, so a message there gives them away. What happens next is
up to the server: softban, kick, timeout, ban, or only watching.

Tables in db/honeypot.db:

  * honeypot            settings and the total of one server
  * honeypot_daily      numbers per day and server, without any person
  * honeypot_events     latest incidents with the account, for EVENT_DAYS days
  * honeypot_tracking   since when which number is counted

The store never holds message texts. Rules and Discord calls live in
utils/honeypot_service.py and cogs/commands/honeypot.py.
"""

from __future__ import annotations

import time
from datetime import datetime, timedelta, timezone

import aiosqlite

from utils.schema_once import SchemaOnce

DB_PATH = "db/honeypot.db"

#: Requested spelling. Discord may normalize ASCII text-channel names to lowercase.
DEFAULT_CHANNEL_NAME = "D0NT-S3NT-H3R3"
LEGACY_CHANNEL_NAMES = frozenset({
    "dont-sent-here", "dont-send-here", "dont-write-here",
    "don't-send-here", "don't-write-here",
})


def is_default_channel_name(name: str) -> bool:
    return name.casefold() == DEFAULT_CHANNEL_NAME.casefold() or name.casefold() in LEGACY_CHANNEL_NAMES


#: softban: ban, remove recent messages, lift the ban at once.
#: observe: nothing happens to the account, the incident is only recorded.
ACTIONS = ("softban", "kick", "timeout", "ban", "observe")
DEFAULT_ACTION = "softban"

#: Discord allows 256 characters in a title and 4000 in a message.
MAX_TITLE = 200
MAX_TEXT = 1500
#: Discord deletes messages of up to seven days with a ban.
DEFAULT_DELETE_DAYS = 1
MAX_DELETE_DAYS = 7
#: Discord ends a timeout after 28 days at the latest.
DEFAULT_TIMEOUT_MINUTES = 1440
MAX_TIMEOUT_MINUTES = 28 * 1440
MAX_ROLES = 50
MAX_USERS = 50
EVENT_DAYS = 30
EVENTS_SHOWN = 25
HISTORY_DAYS = 90

#: One list for new and existing tables. `title` and `text` are leftovers of a
#: version whose texts are no longer used; `notice_*` holds the current ones.
COLUMNS: tuple[tuple[str, str], ...] = (
    ("enabled", "INTEGER DEFAULT 0"),
    ("channel_id", "INTEGER"),
    ("message_id", "INTEGER"),
    ("custom_channel_id", "INTEGER"),
    ("log_channel_id", "INTEGER"),
    ("title", "TEXT"),
    ("text", "TEXT"),
    ("kicks", "INTEGER DEFAULT 0"),
    ("delete_days", f"INTEGER DEFAULT {DEFAULT_DELETE_DAYS}"),
    ("whitelist_roles", "TEXT"),
    ("updated_at", "REAL DEFAULT 0"),
    ("action", f"TEXT DEFAULT '{DEFAULT_ACTION}'"),
    ("timeout_minutes", f"INTEGER DEFAULT {DEFAULT_TIMEOUT_MINUTES}"),
    ("whitelist_users", "TEXT"),
    ("protect_staff", "INTEGER DEFAULT 1"),
    ("notify_member", "INTEGER DEFAULT 1"),
    ("ping_role_id", "INTEGER"),
    ("notice_title", "TEXT"),
    ("notice_text", "TEXT"),
)
_DAILY = (("detections", "INTEGER NOT NULL DEFAULT 0"), ("messages", "INTEGER NOT NULL DEFAULT 0"))
_IDS = ("channel_id", "message_id", "custom_channel_id", "log_channel_id", "ping_role_id")
_LISTS = {"whitelist_roles": MAX_ROLES, "whitelist_users": MAX_USERS}
_SWITCHES = ("enabled", "protect_staff", "notify_member")

#: What a new honeypot uses, and what "reset to defaults" restores. Channel,
#: switch and numbers are not settings of this kind.
DEFAULTS: dict = {
    "action": DEFAULT_ACTION,
    "timeout_minutes": DEFAULT_TIMEOUT_MINUTES,
    "delete_days": DEFAULT_DELETE_DAYS,
    "whitelist_roles": [],
    "whitelist_users": [],
    "protect_staff": True,
    "notify_member": True,
    "log_channel_id": None,
    "ping_role_id": None,
    "notice_title": None,
    "notice_text": None,
}

_schema = SchemaOnce()

#: guild -> (bait channel or None, read at). Every message on every server asks
#: this question, so it must not reach the database each time.
_bait: dict[int, tuple[int | None, float]] = {}
BAIT_SECONDS = 60


async def ensure_schema(db: aiosqlite.Connection) -> None:
    async with db.execute("PRAGMA database_list") as cursor:
        path = next((row[2] for row in await cursor.fetchall() if row[1] == "main"), "") or DB_PATH
    await _schema.ensure(db, path, _migrate)


async def _add_columns(db, table: str, columns) -> None:
    async with db.execute(f"PRAGMA table_info({table})") as cursor:
        known = {row[1] for row in await cursor.fetchall()}
    for name, kind in columns:
        if name not in known:
            await db.execute(f"ALTER TABLE {table} ADD COLUMN {name} {kind}")


async def _migrate(db: aiosqlite.Connection) -> None:
    await db.execute("CREATE TABLE IF NOT EXISTS honeypot (guild_id INTEGER PRIMARY KEY)")
    await _add_columns(db, "honeypot", COLUMNS)
    await db.execute("""CREATE TABLE IF NOT EXISTS honeypot_daily (
        day TEXT NOT NULL, guild_id INTEGER NOT NULL, moderations INTEGER NOT NULL DEFAULT 0,
        PRIMARY KEY(day, guild_id))""")
    await _add_columns(db, "honeypot_daily", _DAILY)
    await db.execute("""CREATE TABLE IF NOT EXISTS honeypot_events (
        id INTEGER PRIMARY KEY AUTOINCREMENT, guild_id INTEGER NOT NULL, user_id INTEGER NOT NULL,
        user_name TEXT, at INTEGER NOT NULL, action TEXT NOT NULL, result TEXT NOT NULL,
        messages INTEGER NOT NULL DEFAULT 1)""")
    await db.execute("CREATE INDEX IF NOT EXISTS honeypot_events_guild ON honeypot_events(guild_id, at)")
    await db.execute("CREATE TABLE IF NOT EXISTS honeypot_tracking (id INTEGER PRIMARY KEY, started_at REAL NOT NULL)")
    # 1: punishments per day. 2: incidents and messages, counted since a later version.
    for kind in (1, 2):
        await db.execute("INSERT OR IGNORE INTO honeypot_tracking VALUES (?, ?)", (kind, time.time()))
    await db.commit()


def _ids(raw) -> list[int]:
    """Stored text or a given list as unique IDs in the same order."""
    parts = raw if isinstance(raw, (list, tuple, set)) else str(raw or "").split(",")
    return list(dict.fromkeys(int(part) for part in (str(item).strip() for item in parts)
                              if part.isdigit() and int(part) > 0))


def _bounded(value, low: int, high: int, default: int) -> int:
    try:
        return max(low, min(int(value), high))
    except (TypeError, ValueError):
        return default


def _settings(guild_id: int, row: dict) -> dict:
    """Always complete. A server without a row simply has no honeypot."""
    action = row.get("action")
    return {
        "guild_id": guild_id,
        "enabled": bool(row.get("enabled")),
        **{key: row.get(key) or None for key in _IDS},
        "kicks": int(row.get("kicks") or 0),
        "action": action if action in ACTIONS else DEFAULT_ACTION,
        "timeout_minutes": _bounded(row.get("timeout_minutes"), 1, MAX_TIMEOUT_MINUTES, DEFAULT_TIMEOUT_MINUTES),
        "delete_days": _bounded(row.get("delete_days"), 0, MAX_DELETE_DAYS, DEFAULT_DELETE_DAYS),
        "whitelist_roles": _ids(row.get("whitelist_roles")),
        "whitelist_users": _ids(row.get("whitelist_users")),
        "protect_staff": row.get("protect_staff") != 0,
        "notify_member": row.get("notify_member") != 0,
        "notice_title": row.get("notice_title") or None,
        "notice_text": row.get("notice_text") or None,
        "updated_at": float(row.get("updated_at") or 0),
    }


async def get(db: aiosqlite.Connection, guild_id: int) -> dict:
    db.row_factory = aiosqlite.Row
    async with db.execute("SELECT * FROM honeypot WHERE guild_id = ?", (guild_id,)) as cursor:
        row = await cursor.fetchone()
    return _settings(guild_id, dict(row) if row else {})


def _clean(key: str, value):
    if key in _SWITCHES:
        return 1 if value else 0
    if key in _IDS:
        return int(value) if value not in (None, "", 0, "0") else None
    if key in _LISTS:
        return ",".join(map(str, _ids(value)[:_LISTS[key]]))
    if key == "action":
        return value if value in ACTIONS else DEFAULT_ACTION
    if key == "delete_days":
        return _bounded(value, 0, MAX_DELETE_DAYS, DEFAULT_DELETE_DAYS)
    if key == "timeout_minutes":
        return _bounded(value, 1, MAX_TIMEOUT_MINUTES, DEFAULT_TIMEOUT_MINUTES)
    if key in ("notice_title", "notice_text"):
        return str(value or "").strip()[:MAX_TITLE if key == "notice_title" else MAX_TEXT] or None
    return _bounded(value, 0, 2**53, 0)  # kicks


async def save(db: aiosqlite.Connection, guild_id: int, **fields) -> dict:
    """Change single fields; everything else stays."""
    known = {name for name, _ in COLUMNS} - {"title", "text", "updated_at"}
    changes = {key: _clean(key, value) for key, value in fields.items() if key in known}
    if changes:
        changes["updated_at"] = time.time()
        await db.execute("INSERT OR IGNORE INTO honeypot (guild_id) VALUES (?)", (guild_id,))
        await db.execute(f"UPDATE honeypot SET {', '.join(f'{name} = ?' for name in changes)} WHERE guild_id = ?",
                         (*changes.values(), guild_id))
        await db.commit()
        _bait.pop(guild_id, None)
    return await get(db, guild_id)


async def bait_channel(db: aiosqlite.Connection, guild_id: int) -> int | None:
    """The active bait channel. Templates and backups write the table directly,
    so an answer is only trusted for BAIT_SECONDS."""
    known = _bait.get(guild_id)
    now = time.monotonic()
    if known and now - known[1] < BAIT_SECONDS:
        return known[0]
    async with db.execute("SELECT channel_id FROM honeypot WHERE guild_id = ? AND enabled = 1", (guild_id,)) as cursor:
        row = await cursor.fetchone()
    channel_id = int(row[0]) if row and row[0] else None
    _bait[guild_id] = (channel_id, now)
    return channel_id


# ── incidents ───────────────────────────────────────────────────────


def _today() -> str:
    return datetime.now(timezone.utc).date().isoformat()


async def record_hit(db: aiosqlite.Connection, guild_id: int, user_id: int, user_name: str | None,
                     action: str, result: str) -> dict:
    """One incident. Only `done` counts as a punishment.

    The numbers are raised in SQL: two accounts writing in the same moment would
    otherwise overwrite each other and count once.
    """
    done = int(result == "done")
    now = int(time.time())
    try:
        await db.execute("INSERT OR IGNORE INTO honeypot (guild_id) VALUES (?)", (guild_id,))
        await db.execute("UPDATE honeypot SET kicks = COALESCE(kicks, 0) + ? WHERE guild_id = ?", (done, guild_id))
        await db.execute("""INSERT INTO honeypot_daily(day, guild_id, moderations, detections, messages)
            VALUES (?, ?, ?, 1, 1) ON CONFLICT(day, guild_id) DO UPDATE SET
            moderations = moderations + excluded.moderations, detections = detections + 1, messages = messages + 1""",
            (_today(), guild_id, done))
        cursor = await db.execute(
            "INSERT INTO honeypot_events(guild_id, user_id, user_name, at, action, result) VALUES (?, ?, ?, ?, ?, ?)",
            (guild_id, user_id, (user_name or "")[:64] or None, now, action, result))
        await db.execute("DELETE FROM honeypot_events WHERE at < ?", (now - EVENT_DAYS * 86400,))
        await db.commit()
    except Exception:
        await db.rollback()
        raise
    return {"event_id": cursor.lastrowid, "kicks": (await get(db, guild_id))["kicks"]}


async def add_message(db: aiosqlite.Connection, guild_id: int, event_id: int) -> None:
    """Another message of an incident that is already recorded."""
    await db.execute("UPDATE honeypot_events SET messages = messages + 1 WHERE id = ? AND guild_id = ?", (event_id, guild_id))
    await db.execute("""INSERT INTO honeypot_daily(day, guild_id, messages) VALUES (?, ?, 1)
        ON CONFLICT(day, guild_id) DO UPDATE SET messages = messages + 1""", (_today(), guild_id))
    await db.commit()


async def purge_events(db: aiosqlite.Connection) -> None:
    await db.execute("DELETE FROM honeypot_events WHERE at < ?", (int(time.time()) - EVENT_DAYS * 86400,))
    await db.commit()


async def events(db: aiosqlite.Connection, guild_id: int, limit: int = EVENTS_SHOWN) -> list[dict]:
    async with db.execute("""SELECT id, user_id, user_name, at, action, result, messages FROM honeypot_events
        WHERE guild_id = ? AND at >= ? ORDER BY at DESC, id DESC LIMIT ?""",
            (guild_id, int(time.time()) - EVENT_DAYS * 86400, limit)) as cursor:
        rows = await cursor.fetchall()
    return [{"id": row[0], "user_id": row[1], "name": row[2], "at": row[3],
             "action": row[4], "result": row[5], "messages": row[6]} for row in rows]


# ── numbers ─────────────────────────────────────────────────────────


async def _since(db) -> tuple[datetime, datetime]:
    async with db.execute("SELECT id, started_at FROM honeypot_tracking") as cursor:
        known = {row[0]: datetime.fromtimestamp(row[1], timezone.utc) for row in await cursor.fetchall()}
    return known[1], known[2]


async def _history(db, days: int, guild_id: int | None = None) -> list[dict]:
    """One entry per day. Days before the counting began are unknown, not zero."""
    punished, detailed = await _since(db)
    today = datetime.now(timezone.utc).date()
    start = today - timedelta(days=days - 1)
    where, values = ("AND guild_id = ?", (guild_id,)) if guild_id else ("", ())
    async with db.execute(f"""SELECT day, SUM(moderations), COUNT(DISTINCT guild_id), SUM(detections), SUM(messages)
        FROM honeypot_daily WHERE day >= ? AND day <= ? {where} GROUP BY day""",
            (start.isoformat(), today.isoformat(), *values)) as cursor:
        found = {row[0]: [int(value or 0) for value in row[1:]] for row in await cursor.fetchall()}
    result = []
    for offset in range(days):
        day = start + timedelta(days=offset)
        moderations, servers, detections, messages = found.get(day.isoformat(), (0, 0, 0, 0))
        counted, known = day >= punished.date(), day >= detailed.date()
        result.append({"day": day.isoformat(), "moderations": moderations if counted else None,
                       "servers": servers if counted else None, "detections": detections if known else None,
                       "messages": messages if known else None})
    return result


async def statistics(db: aiosqlite.Connection) -> dict:
    async with db.execute("SELECT COALESCE(SUM(kicks), 0), COALESCE(SUM(enabled), 0) FROM honeypot") as cursor:
        softbans, active = await cursor.fetchone()
    return {"softbans": int(softbans), "active": int(active)}


async def guild_statistics(db: aiosqlite.Connection, guild_id: int) -> dict:
    """The numbers of one server for its own dashboard."""
    history = await _history(db, 30, guild_id)
    async with db.execute("SELECT COALESCE(SUM(detections), 0), COALESCE(SUM(messages), 0) FROM honeypot_daily WHERE guild_id = ?",
                          (guild_id,)) as cursor:
        detections, messages = await cursor.fetchone()
    punished, detailed = await _since(db)
    total = lambda key, days: sum(point[key] or 0 for point in history[-days:])  # noqa: E731
    return {"total": (await get(db, guild_id))["kicks"], "detections": int(detections), "messages": int(messages),
            "moderations_7d": total("moderations", 7), "detections_7d": total("detections", 7),
            "moderations_30d": total("moderations", 30),
            "history": [{key: point[key] for key in ("day", "moderations", "detections", "messages")} for point in history],
            "tracking_since": punished.isoformat(), "details_since": detailed.isoformat()}


async def live_statistics(db: aiosqlite.Connection, *, total_servers: int) -> dict:
    """Public numbers of all servers together. Never a server or a person."""
    totals = await statistics(db)
    history = await _history(db, HISTORY_DAYS)
    today = datetime.now(timezone.utc).date()
    async with db.execute("SELECT COUNT(DISTINCT guild_id) FROM honeypot_daily WHERE day >= ? AND day <= ?",
                          ((today - timedelta(days=6)).isoformat(), today.isoformat())) as cursor:
        week_servers = (await cursor.fetchone())[0]
    async with db.execute("SELECT COALESCE(SUM(detections), 0), COALESCE(SUM(messages), 0) FROM honeypot_daily") as cursor:
        detections, messages = await cursor.fetchone()
    punished, detailed = await _since(db)
    return {"total_moderations": totals["softbans"], "active_honeypots": totals["active"],
            "total_servers": int(total_servers), "total_detections": int(detections), "total_messages": int(messages),
            "moderations_7d": sum(point["moderations"] or 0 for point in history[-7:]),
            "triggered_servers_7d": int(week_servers), "history": history,
            "tracking_since": punished.isoformat(), "details_since": detailed.isoformat(),
            "updated_at": datetime.now(timezone.utc).isoformat()}

"""Speicher der Beta Ticket-KI. Haelt keine Gespraechsinhalte fest.

Gespeichert werden Einstellungen, der Zustand je Ticket, die Uebergabe an das
Team und Zaehler. Nachrichten bleiben in Discord und werden bei Bedarf dort
gelesen. Die Datenbankschicht uebertraegt bei jedem Zugriff den ganzen Stand,
deshalb laeuft immer nur ein Zugriff und Einstellungen liegen im Arbeitsspeicher.
"""
from __future__ import annotations

import asyncio
from contextlib import closing
import json
import os
import sqlite3
import threading
import time

from utils.official_server import OFFICIAL_SUPPORT_GUILD_ID, is_official

DB = "db/support_ai.db"
RETENTION = 30 * 86400
EVENT_RETENTION = 180 * 86400
DEFAULTS = {
    "enabled": False, "answer_opening": True, "read_images": True, "send_guides": True, "category_ids": [],
    "support_info": True, "info_channel_id": "", "ping_team": True, "ask_rating": True,
    "auto_close": False, "auto_close_hours": 24, "max_answers": 20, "hourly_limit": 30, "knowledge_version": "",
}
LIMITS = {"auto_close_hours": (2, 168), "max_answers": (3, 40), "hourly_limit": (5, 60)}
EVENTS = frozenset({"opened", "answer", "cached", "smalltalk", "off_topic", "clarify", "escalated", "solved", "auto_closed", "rating", "error", "image", "guide", "taken_over", "settings", "rollback"})
_lock = threading.Lock()
_settings: dict | None = None
_settings_at = 0.0
_schema_for = None


def _connect():
    os.makedirs(os.path.dirname(DB), exist_ok=True)
    db = sqlite3.connect(DB, timeout=10)
    db.row_factory = sqlite3.Row
    return db


def _ensure(db):
    global _schema_for
    if _schema_for == os.path.abspath(DB) and db.execute("SELECT 1 FROM sqlite_master WHERE name='support_ai_tickets'").fetchone():
        return
    for statement in (
        "CREATE TABLE IF NOT EXISTS support_ai_settings(id INTEGER PRIMARY KEY CHECK(id=1), config TEXT NOT NULL, updated_at INTEGER NOT NULL, updated_by TEXT NOT NULL DEFAULT '')",
        """CREATE TABLE IF NOT EXISTS support_ai_tickets(
            channel_id TEXT PRIMARY KEY, creator_id TEXT NOT NULL, ticket_number INTEGER NOT NULL DEFAULT 0, category TEXT NOT NULL DEFAULT '',
            language TEXT NOT NULL DEFAULT '', status TEXT NOT NULL DEFAULT 'active', opened_at INTEGER NOT NULL, updated_at INTEGER NOT NULL,
            answers INTEGER NOT NULL DEFAULT 0, server_id TEXT NOT NULL DEFAULT '', escalation TEXT NOT NULL DEFAULT '', summary TEXT NOT NULL DEFAULT '',
            causes TEXT NOT NULL DEFAULT '[]', snapshot TEXT NOT NULL DEFAULT '', snapshot_at INTEGER NOT NULL DEFAULT 0,
            asked_at INTEGER NOT NULL DEFAULT 0, warned_at INTEGER NOT NULL DEFAULT 0, rating INTEGER NOT NULL DEFAULT 0, closed_at INTEGER NOT NULL DEFAULT 0)""",
        "CREATE TABLE IF NOT EXISTS support_ai_events(id INTEGER PRIMARY KEY AUTOINCREMENT, kind TEXT NOT NULL, at INTEGER NOT NULL, value INTEGER NOT NULL DEFAULT 0, detail TEXT NOT NULL DEFAULT '')",
        "CREATE INDEX IF NOT EXISTS idx_support_ai_events ON support_ai_events(kind,at)",
        "CREATE INDEX IF NOT EXISTS idx_support_ai_creator ON support_ai_tickets(creator_id)",
    ):
        db.execute(statement)
    db.commit()
    _schema_for = os.path.abspath(DB)


def _run(callback):
    with _lock, closing(_connect()) as db:
        _ensure(db)
        with db:
            return callback(db)


async def run(callback):
    return await asyncio.to_thread(_run, callback)


# ── Einstellungen ───────────────────────────────────────────────────


def clean(changes: dict) -> dict:
    if not isinstance(changes, dict):
        raise ValueError("invalid_settings")
    result = {}
    for key, value in changes.items():
        if key not in DEFAULTS or key == "knowledge_version":
            raise ValueError("unknown_setting")
        default = DEFAULTS[key]
        if isinstance(default, bool):
            if not isinstance(value, bool):
                raise ValueError("invalid_value")
        elif key in LIMITS:
            low, high = LIMITS[key]
            if isinstance(value, bool) or not isinstance(value, int) or not low <= value <= high:
                raise ValueError("invalid_value")
        elif key == "category_ids":
            if not isinstance(value, list) or len(value) > 100 or any(isinstance(item, bool) or not str(item).isdigit() for item in value):
                raise ValueError("invalid_value")
            value = sorted({int(item) for item in value})
        elif key == "info_channel_id":
            value = str(value or "")
            if value and not (value.isdigit() and len(value) <= 20):
                raise ValueError("invalid_value")
        result[key] = value
    return result


def cached() -> dict | None:
    return _settings


async def settings(*, fresh: bool = False) -> dict:
    global _settings, _settings_at
    if _settings is not None and not fresh and time.monotonic() - _settings_at < 300:
        return _settings

    def read(db):
        row = db.execute("SELECT config,updated_at,updated_by FROM support_ai_settings WHERE id=1").fetchone()
        saved = json.loads(row[0]) if row else {}
        return DEFAULTS | {key: value for key, value in saved.items() if key in DEFAULTS} | {"updated_at": row[1] if row else 0}
    value = await run(read)
    _settings, _settings_at = value, time.monotonic()
    return value


async def save(changes: dict, actor: str) -> dict:
    global _settings, _settings_at
    now = int(time.time())

    def write(db):
        row = db.execute("SELECT config FROM support_ai_settings WHERE id=1").fetchone()
        value = {key: item for key, item in (DEFAULTS | (json.loads(row[0]) if row else {}) | changes).items() if key in DEFAULTS}
        db.execute("INSERT INTO support_ai_settings VALUES(1,?,?,?) ON CONFLICT(id) DO UPDATE SET config=excluded.config,updated_at=excluded.updated_at,updated_by=excluded.updated_by",
                   (json.dumps(value), now, str(actor)))
        db.execute("INSERT INTO support_ai_events(kind,at,detail) VALUES(?,?,?)", ("rollback" if "knowledge_version" in changes else "settings", now, ",".join(sorted(changes))[:200]))
        return value | {"updated_at": now}
    value = await run(write)
    _settings, _settings_at = value, time.monotonic()
    return value


async def active(guild_id) -> bool:
    """Nur auf dem Support-Server und nur eingeschaltet. Bei einem Speicherfehler
    gilt die bisherige Ticket-KI, damit nie beide antworten."""
    if not is_official(guild_id):
        return False
    try:
        return bool((await settings())["enabled"])
    except Exception:
        return bool(_settings and _settings["enabled"])


# ── Tickets und Ereignisse ──────────────────────────────────────────

FIELDS = frozenset({"language", "status", "answers", "server_id", "escalation", "summary", "causes", "snapshot", "snapshot_at", "asked_at", "warned_at", "rating", "closed_at", "category", "ticket_number"})


def _event(db, kind, value=0, detail=""):
    if kind not in EVENTS:
        raise ValueError("unknown_event")
    db.execute("INSERT INTO support_ai_events(kind,at,value,detail) VALUES(?,?,?,?)", (kind, int(time.time()), int(value), str(detail)[:120]))


async def ticket(channel_id) -> dict | None:
    def read(db):
        row = db.execute("SELECT * FROM support_ai_tickets WHERE channel_id=?", (str(channel_id),)).fetchone()
        return dict(row) if row else None
    return await run(read)


async def open_ticket(channel_id, creator_id, *, number=0, category="", language="") -> dict:
    now = int(time.time())

    def write(db):
        fresh = db.execute("INSERT OR IGNORE INTO support_ai_tickets(channel_id,creator_id,ticket_number,category,language,opened_at,updated_at) VALUES(?,?,?,?,?,?,?)",
                           (str(channel_id), str(creator_id), int(number or 0), str(category)[:100], language, now, now)).rowcount
        if fresh:
            _event(db, "opened")
        return dict(db.execute("SELECT * FROM support_ai_tickets WHERE channel_id=?", (str(channel_id),)).fetchone())
    return await run(write)


async def update(channel_id, *, events=(), only_status: tuple[str, ...] = (), add_answers: int = 0, **values) -> bool:
    """Aendert ein Ticket und zaehlt Ereignisse in einem Vorgang."""
    unknown = set(values) - FIELDS
    if unknown:
        raise ValueError("unknown_field")
    columns = [f"{key}=?" for key in values] + ["updated_at=?"] + (["answers=answers+?"] if add_answers else [])
    arguments = [*values.values(), int(time.time())] + ([add_answers] if add_answers else [])

    def write(db):
        guard = f" AND status IN ({','.join('?' * len(only_status))})" if only_status else ""
        changed = db.execute(f"UPDATE support_ai_tickets SET {','.join(columns)} WHERE channel_id=?{guard}", (*arguments, str(channel_id), *only_status)).rowcount
        if changed or not only_status:
            for event in events:
                _event(db, *event) if isinstance(event, tuple) else _event(db, event)
        return bool(changed)
    return await run(write)


async def event(kind, value=0, detail=""):
    await run(lambda db: _event(db, kind, value, detail))


async def waiting() -> list[dict]:
    """Tickets, bei denen die KI auf eine Bestaetigung wartet."""
    return await run(lambda db: [dict(row) for row in db.execute("SELECT * FROM support_ai_tickets WHERE status='ask' AND closed_at=0 ORDER BY asked_at LIMIT 50")])


async def states(limit: int = 300) -> list[dict]:
    """Zustaende offener Tickets fuer den Start nach einem Neustart."""
    return await run(lambda db: [dict(row) for row in db.execute("SELECT * FROM support_ai_tickets WHERE closed_at=0 ORDER BY updated_at DESC LIMIT ?", (limit,))])


async def listing(limit: int = 50) -> list[dict]:
    keys = "channel_id,creator_id,ticket_number,category,language,status,opened_at,updated_at,answers,server_id,rating,closed_at,escalation"

    def read(db):
        rows = []
        for row in db.execute(f"SELECT {keys} FROM support_ai_tickets ORDER BY closed_at>0, updated_at DESC LIMIT ?", (limit,)):
            item = dict(row)
            details = json.loads(item.pop("escalation") or "{}")
            item["reason"] = details.get("reason", "")
            rows.append(item)
        return rows
    return await run(read)


async def statistics(days: int = 30) -> dict:
    since = int(time.time()) - days * 86400

    def read(db):
        counts = dict(db.execute("SELECT kind,COUNT(*) FROM support_ai_events WHERE at>=? GROUP BY kind", (since,)).fetchall())
        rating = db.execute("SELECT COUNT(*),AVG(value) FROM support_ai_events WHERE kind='rating' AND at>=?", (since,)).fetchone()
        speed = [row[0] for row in db.execute("SELECT value FROM support_ai_events WHERE kind='answer' AND value>0 AND at>=? ORDER BY value", (since,))]
        daily = [{"day": row[0], "answers": row[1], "escalated": row[2], "solved": row[3]} for row in db.execute(
            "SELECT strftime('%Y-%m-%d',at,'unixepoch') d, SUM(kind IN ('answer','cached','smalltalk','clarify')), SUM(kind='escalated'), SUM(kind IN ('solved','auto_closed')) "
            "FROM support_ai_events WHERE at>=? GROUP BY d ORDER BY d", (since,))]
        last = db.execute("SELECT kind,at,detail FROM support_ai_events WHERE kind IN ('answer','cached','error') ORDER BY id DESC LIMIT 1").fetchone()
        reasons = [{"reason": row[0], "count": row[1]} for row in db.execute("SELECT detail,COUNT(*) c FROM support_ai_events WHERE kind='escalated' AND at>=? GROUP BY detail ORDER BY c DESC LIMIT 6", (since,))]
        answers = sum(counts.get(key, 0) for key in ("answer", "cached", "smalltalk", "clarify", "off_topic"))
        return {"days": days, "answers": answers, "cached": counts.get("cached", 0), "opened": counts.get("opened", 0), "solved": counts.get("solved", 0) + counts.get("auto_closed", 0),
                "escalated": counts.get("escalated", 0), "errors": counts.get("error", 0), "images": counts.get("image", 0), "guides": counts.get("guide", 0), "off_topic": counts.get("off_topic", 0),
                "ratings": rating[0], "rating": round(rating[1], 2) if rating[0] else None, "median_ms": speed[len(speed) // 2] if speed else None, "daily": daily, "reasons": reasons,
                "last": dict(last) if last else None}
    return await run(read)


async def forget(channel_id):
    """Beim endgueltigen Loeschen des Tickets verschwindet auch der Eintrag."""
    await run(lambda db: db.execute("DELETE FROM support_ai_tickets WHERE channel_id=?", (str(channel_id),)))


async def purge():
    now = int(time.time())

    def write(db):
        db.execute("DELETE FROM support_ai_tickets WHERE closed_at>0 AND closed_at<?", (now - RETENTION,))
        db.execute("DELETE FROM support_ai_tickets WHERE updated_at<?", (now - 3 * RETENTION,))
        db.execute("DELETE FROM support_ai_events WHERE at<?", (now - EVENT_RETENTION,))
    await run(write)


__all__ = ["OFFICIAL_SUPPORT_GUILD_ID", "is_official"]

"""Durable voice-support cases. Message identities are never replaced on updates."""
from __future__ import annotations

import json
import secrets
import time

import aiosqlite

from utils.support_queue import DB_PATH


async def setup():
    async with aiosqlite.connect(DB_PATH) as db:
        await db.executescript("""
        CREATE TABLE IF NOT EXISTS support_cases (
            id TEXT PRIMARY KEY, guild_id INTEGER NOT NULL, user_id INTEGER NOT NULL,
            created_at REAL NOT NULL, status TEXT NOT NULL DEFAULT 'waiting',
            supporter_id INTEGER, voice_channel_id INTEGER, started_at REAL, ended_at REAL,
            channel_id INTEGER NOT NULL, message_id INTEGER, send_attempted INTEGER DEFAULT 0,
            language TEXT NOT NULL DEFAULT 'en', comments TEXT NOT NULL DEFAULT '[]',
            dm_channel_id INTEGER, dm_message_id INTEGER, dm_attempted INTEGER DEFAULT 0,
            rating INTEGER, review TEXT NOT NULL DEFAULT '', updated_at REAL NOT NULL,
            rendered_at REAL NOT NULL DEFAULT 0
        );
        CREATE UNIQUE INDEX IF NOT EXISTS support_case_active_user
        ON support_cases(guild_id,user_id) WHERE status IN ('waiting','active');
        CREATE INDEX IF NOT EXISTS support_case_guild ON support_cases(guild_id,status);
        """)
        names = {r[1] for r in await (await db.execute("PRAGMA table_info(support_cases)")).fetchall()}
        for name, kind in (("notify_users", "TEXT DEFAULT '[]'"), ("notify_role_id", "INTEGER"),
                           ("notification_ready", "INTEGER DEFAULT 0"), ("notes_thread_id", "INTEGER"),
                           ("owned_voice_channel_id", "INTEGER"), ("room_name", "TEXT DEFAULT 'Support'"),
                           ("topic_id", "TEXT DEFAULT ''"), ("topic_name", "TEXT DEFAULT ''"), ("topic_role_id", "INTEGER"),
                           ("banner_visible", "INTEGER DEFAULT 1"), ("dm_banner_visible", "INTEGER DEFAULT 1"),
                           ("ping_attempted", "INTEGER NOT NULL DEFAULT 0"), ("ping_message_id", "INTEGER"),
                           ("banner_revision", "TEXT NOT NULL DEFAULT ''"), ("dm_banner_revision", "TEXT NOT NULL DEFAULT ''")):
            if name not in names:
                try:
                    await db.execute(f"ALTER TABLE support_cases ADD COLUMN {name} {kind}")
                    if name == "ping_attempted":
                        # Existing cards already had their notification attempt.
                        # An upgrade must never ping every old waiting case.
                        await db.execute("UPDATE support_cases SET ping_attempted=1 WHERE message_id IS NOT NULL OR send_attempted=1 OR status!='waiting'")
                except aiosqlite.OperationalError as exc:
                    if "duplicate column name" not in str(exc).lower():
                        raise
        await db.commit()
        await db.executescript("""
            CREATE TABLE IF NOT EXISTS support_owned_rooms (
                channel_id INTEGER PRIMARY KEY, guild_id INTEGER NOT NULL, case_id TEXT NOT NULL
            );
            INSERT OR IGNORE INTO support_owned_rooms(channel_id,guild_id,case_id)
            SELECT owned_voice_channel_id,guild_id,id FROM support_cases WHERE owned_voice_channel_id IS NOT NULL;
        """)
        await db.commit()


async def rows(sql, args=()):
    async with aiosqlite.connect(DB_PATH, timeout=15) as db:
        db.row_factory = aiosqlite.Row
        async with db.execute(sql, args) as cursor:
            return [dict(r) for r in await cursor.fetchall()]


async def get(case_id):
    found = await rows("SELECT * FROM support_cases WHERE id=?", (case_id,))
    return found[0] if found else None


async def reserve_ping(case_id):
    """Exactly one dispatcher may attempt the first notification of this case."""
    async with aiosqlite.connect(DB_PATH, timeout=15) as db:
        cursor = await db.execute("UPDATE support_cases SET ping_attempted=1 WHERE id=? AND ping_attempted=0 AND status='waiting' AND message_id IS NOT NULL", (case_id,))
        await db.commit()
        return cursor.rowcount == 1


async def active(guild_id):
    return await rows("SELECT * FROM support_cases WHERE guild_id=? AND status IN ('waiting','active') ORDER BY created_at", (guild_id,))


async def maintenance_guilds():
    """Fresh discovery, including closed cards needing updates and owned rooms.

    This is not a persistent cache. Direct voice/interaction paths still read
    their guild immediately; maintenance rediscovers work on every tick.
    """
    found = await rows("SELECT guild_id FROM support_cases UNION SELECT guild_id FROM support_owned_rooms")
    return {int(row["guild_id"]) for row in found}


async def update(case_id, **fields):
    allowed = {"status", "supporter_id", "voice_channel_id", "started_at", "ended_at", "message_id",
               "send_attempted", "comments", "dm_channel_id", "dm_message_id", "dm_attempted", "rating", "review", "language",
               "notify_users", "notify_role_id", "notification_ready", "topic_id", "topic_name", "topic_role_id", "notes_thread_id", "owned_voice_channel_id", "room_name",
               "ping_attempted", "ping_message_id"}
    if not fields or fields.keys() - allowed:
        raise ValueError("Unsupported case update")
    fields["updated_at"] = time.time()
    async with aiosqlite.connect(DB_PATH, timeout=15) as db:
        await db.execute(f"UPDATE support_cases SET {','.join(k+'=?' for k in fields)} WHERE id=?", (*fields.values(), case_id))
        if fields.get("owned_voice_channel_id"):
            await db.execute("INSERT OR IGNORE INTO support_owned_rooms(channel_id,guild_id,case_id) SELECT ?,guild_id,id FROM support_cases WHERE id=?",
                             (fields["owned_voice_channel_id"], case_id))
        await db.commit()
    return await get(case_id)


async def create(guild_id, user_id, channel_id, language, room_name="Support"):
    case_id = "S-" + secrets.token_hex(5).upper()
    now = time.time()
    async with aiosqlite.connect(DB_PATH, timeout=15) as db:
        await db.execute("INSERT OR IGNORE INTO support_cases(id,guild_id,user_id,channel_id,created_at,updated_at,language,room_name) VALUES(?,?,?,?,?,?,?,?)",
                         (case_id, guild_id, user_id, channel_id, now, now, language, room_name))
        await db.commit()
    found = await rows("SELECT * FROM support_cases WHERE guild_id=? AND user_id=? AND status IN ('waiting','active')", (guild_id, user_id))
    return found[0]


def comments(case):
    return json.loads(case["comments"] or "[]")


async def rendered(case):
    async with aiosqlite.connect(DB_PATH, timeout=15) as db:
        await db.execute("UPDATE support_cases SET rendered_at=? WHERE id=?", (case["updated_at"], case["id"]))
        await db.commit()


async def presentation(case_id, *, banner_visible=None, dm_banner_visible=None,
                       banner_revision=None, dm_banner_revision=None):
    """Save delivery metadata without making unchanged message content dirty again."""
    fields = {key: int(value) for key, value in {"banner_visible": banner_visible, "dm_banner_visible": dm_banner_visible}.items() if value is not None}
    fields.update({key: str(value) for key, value in {"banner_revision": banner_revision,
                  "dm_banner_revision": dm_banner_revision}.items() if value is not None})
    if not fields:
        return
    async with aiosqlite.connect(DB_PATH, timeout=15) as db:
        await db.execute(f"UPDATE support_cases SET {','.join(key+'=?' for key in fields)} WHERE id=?", (*fields.values(), case_id))
        await db.commit()


async def owned_rooms(guild_id):
    return await rows("SELECT r.channel_id AS owned_voice_channel_id,r.case_id AS id,COALESCE(c.status,'closed') AS status "
                      "FROM support_owned_rooms r LEFT JOIN support_cases c ON c.id=r.case_id WHERE r.guild_id=?", (guild_id,))


async def release_room(case_id, channel_id):
    async with aiosqlite.connect(DB_PATH, timeout=15) as db:
        await db.execute("DELETE FROM support_owned_rooms WHERE channel_id=? AND case_id=?", (channel_id, case_id))
        await db.execute("UPDATE support_cases SET owned_voice_channel_id=NULL WHERE id=? AND owned_voice_channel_id=?", (case_id, channel_id))
        await db.commit()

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


async def rows(sql, args=()):
    async with aiosqlite.connect(DB_PATH, timeout=15) as db:
        db.row_factory = aiosqlite.Row
        async with db.execute(sql, args) as cursor:
            return [dict(r) for r in await cursor.fetchall()]


async def get(case_id):
    found = await rows("SELECT * FROM support_cases WHERE id=?", (case_id,))
    return found[0] if found else None


async def active(guild_id):
    return await rows("SELECT * FROM support_cases WHERE guild_id=? AND status IN ('waiting','active') ORDER BY created_at", (guild_id,))


async def update(case_id, **fields):
    allowed = {"status", "supporter_id", "voice_channel_id", "started_at", "ended_at", "message_id",
               "send_attempted", "comments", "dm_channel_id", "dm_message_id", "dm_attempted", "rating", "review", "language"}
    if not fields or fields.keys() - allowed:
        raise ValueError("Unsupported case update")
    fields["updated_at"] = time.time()
    async with aiosqlite.connect(DB_PATH, timeout=15) as db:
        await db.execute(f"UPDATE support_cases SET {','.join(k+'=?' for k in fields)} WHERE id=?", (*fields.values(), case_id))
        await db.commit()
    return await get(case_id)


async def create(guild_id, user_id, channel_id, language):
    case_id = "S-" + secrets.token_hex(5).upper()
    now = time.time()
    async with aiosqlite.connect(DB_PATH, timeout=15) as db:
        await db.execute("INSERT OR IGNORE INTO support_cases(id,guild_id,user_id,channel_id,created_at,updated_at,language) VALUES(?,?,?,?,?,?,?)",
                         (case_id, guild_id, user_id, channel_id, now, now, language))
        await db.commit()
    found = await rows("SELECT * FROM support_cases WHERE guild_id=? AND user_id=? AND status IN ('waiting','active')", (guild_id, user_id))
    return found[0]


def comments(case):
    return json.loads(case["comments"] or "[]")


async def rendered(case):
    async with aiosqlite.connect(DB_PATH, timeout=15) as db:
        await db.execute("UPDATE support_cases SET rendered_at=? WHERE id=?", (case["updated_at"], case["id"]))
        await db.commit()

"""Global bot-ID denylist. Human accounts can never be inserted by the API."""
import time
from pathlib import Path

import aiosqlite

DB_PATH = "db/bot_bans.db"


async def connect():
    Path(DB_PATH).parent.mkdir(parents=True, exist_ok=True)
    db = await aiosqlite.connect(DB_PATH, timeout=30)
    db.row_factory = aiosqlite.Row
    await db.execute("""CREATE TABLE IF NOT EXISTS bot_bans (
        bot_id TEXT PRIMARY KEY, name TEXT NOT NULL, reason TEXT NOT NULL,
        added_by TEXT NOT NULL, added_at INTEGER NOT NULL)""")
    await db.execute("""CREATE TABLE IF NOT EXISTS bot_ban_events (
        id INTEGER PRIMARY KEY AUTOINCREMENT, bot_id TEXT NOT NULL, guild_id TEXT,
        kind TEXT NOT NULL, detail TEXT NOT NULL, created_at INTEGER NOT NULL)""")
    await db.execute("""CREATE TABLE IF NOT EXISTS bot_ban_cleanup (
        bot_id TEXT PRIMARY KEY, status TEXT NOT NULL, channels INTEGER NOT NULL DEFAULT 0,
        deleted INTEGER NOT NULL DEFAULT 0, errors INTEGER NOT NULL DEFAULT 0,
        updated_at INTEGER NOT NULL)""")
    await db.commit()
    return db


async def snapshot():
    db = await connect()
    try:
        async with db.execute("SELECT * FROM bot_bans ORDER BY added_at DESC") as cursor:
            bans = [dict(row) for row in await cursor.fetchall()]
        async with db.execute("SELECT * FROM bot_ban_events ORDER BY id DESC LIMIT 50") as cursor:
            events = [dict(row) for row in await cursor.fetchall()]
        async with db.execute("SELECT * FROM bot_ban_cleanup") as cursor:
            jobs = {row["bot_id"]: dict(row) for row in await cursor.fetchall()}
        return {"bots": [{**entry, "cleanup": jobs.get(entry["bot_id"])} for entry in bans], "events": events}
    finally:
        await db.close()


async def add(bot_id, name, reason, actor):
    db = await connect()
    try:
        await db.execute("""INSERT INTO bot_bans VALUES (?,?,?,?,?)
            ON CONFLICT(bot_id) DO UPDATE SET name=excluded.name,reason=excluded.reason""",
            (str(bot_id), name[:100], reason[:500], str(actor), int(time.time())))
        await db.commit()
    finally:
        await db.close()


async def remove(bot_id):
    db = await connect()
    try:
        await db.execute("DELETE FROM bot_bans WHERE bot_id=?", (str(bot_id),))
        await db.commit()
    finally:
        await db.close()


async def event(bot_id, guild_id, kind, detail=""):
    db = await connect()
    try:
        await db.execute("INSERT INTO bot_ban_events(bot_id,guild_id,kind,detail,created_at) VALUES (?,?,?,?,?)",
                         (str(bot_id), str(guild_id) if guild_id else None, kind, str(detail)[:500], int(time.time())))
        await db.execute("DELETE FROM bot_ban_events WHERE created_at<?", (int(time.time()) - 30 * 86400,))
        await db.commit()
    finally:
        await db.close()


async def job(bot_id, status, channels=0, deleted=0, errors=0):
    db = await connect()
    try:
        await db.execute("""INSERT INTO bot_ban_cleanup VALUES (?,?,?,?,?,?)
            ON CONFLICT(bot_id) DO UPDATE SET status=excluded.status,channels=excluded.channels,
            deleted=excluded.deleted,errors=excluded.errors,updated_at=excluded.updated_at""",
            (str(bot_id), status, channels, deleted, errors, int(time.time())))
        await db.commit()
    finally:
        await db.close()

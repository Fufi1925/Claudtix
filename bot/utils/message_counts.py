"""Durable per-message counts without synchronous database work on Discord."""
from datetime import datetime, timezone
import aiosqlite
from utils.schema_once import SchemaOnce

DB_PATH = 'db/messages.db'
_schema = SchemaOnce()


async def _initialize(db):
    await db.execute('BEGIN IMMEDIATE')
    await db.execute('CREATE TABLE IF NOT EXISTS messages(guild_id INTEGER,user_id INTEGER,date TEXT,count INTEGER)')
    await db.execute('CREATE INDEX IF NOT EXISTS messages_lookup ON messages(guild_id,user_id,date)')
    await db.commit()


async def increment(guild_id, user_id, day=None):
    day = day or datetime.now(timezone.utc).strftime('%Y-%m-%d')
    async with aiosqlite.connect(DB_PATH) as db:
        await _schema.ensure(db, DB_PATH, _initialize)
        await db.execute('BEGIN IMMEDIATE')
        # Preserve legacy rows. Do not delete or rebuild the message history.
        cursor = await db.execute('UPDATE messages SET count=count+1 WHERE guild_id=? AND user_id=? AND date=?', (guild_id, user_id, day))
        if cursor.rowcount == 0:
            await db.execute('INSERT INTO messages VALUES(?,?,?,1)', (guild_id, user_id, day))
        await cursor.close()
        await db.commit()


async def summary(guild_id, user_id, day=None):
    day = day or datetime.now(timezone.utc).strftime('%Y-%m-%d')
    async with aiosqlite.connect(DB_PATH) as db:
        await _schema.ensure(db, DB_PATH, _initialize)
        async with db.execute('SELECT date,count FROM messages WHERE guild_id=? AND user_id=?', (guild_id, user_id)) as cursor:
            rows = await cursor.fetchall()
    total = sum(row[1] for row in rows)
    today = sum(row[1] for row in rows if row[0] == day)
    days = len({row[0] for row in rows})
    return total, today, round(total / days, 2) if days else 0

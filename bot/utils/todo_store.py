"""Persistent per-guild task configuration and restart-safe completion records."""
from __future__ import annotations

import json
import time
import aiosqlite
from utils import db_paths

DB_PATH = "db/todo.db"
DEFAULTS = {"channel_id": None, "color": "#9CACE1", "delete_completed": False,
            "custom_embed": False, "title": "Neue Aufgabe", "description": "{task}", "mappings": []}


async def ensure(db):
    await db.execute("CREATE TABLE IF NOT EXISTS todo_settings (guild_id TEXT PRIMARY KEY, settings TEXT NOT NULL)")
    await db.execute("CREATE TABLE IF NOT EXISTS todo_tasks (message_id TEXT PRIMARY KEY, guild_id TEXT NOT NULL, channel_id TEXT NOT NULL, department_id TEXT NOT NULL, creator_id TEXT NOT NULL, task TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'open', created_at INTEGER NOT NULL, completed_by TEXT, completed_at INTEGER)")
    await db.execute("CREATE INDEX IF NOT EXISTS todo_guild_tasks ON todo_tasks(guild_id, status, created_at)")
    await db.commit()


async def settings(guild_id):
    async with db_paths.connect(DB_PATH) as db:
        await ensure(db)
        async with db.execute("SELECT settings FROM todo_settings WHERE guild_id = ?", (str(guild_id),)) as cursor:
            row = await cursor.fetchone()
    return {**DEFAULTS, **(json.loads(row[0]) if row else {})}


async def save(guild_id, values):
    async with db_paths.connect(DB_PATH) as db:
        await ensure(db)
        await db.execute("INSERT INTO todo_settings VALUES (?, ?) ON CONFLICT(guild_id) DO UPDATE SET settings=excluded.settings", (str(guild_id), json.dumps(values)))
        await db.commit()
    return values


async def add(message, department_id, creator_id, task):
    async with db_paths.connect(DB_PATH) as db:
        await ensure(db)
        await db.execute("INSERT INTO todo_tasks (message_id,guild_id,channel_id,department_id,creator_id,task,created_at) VALUES (?,?,?,?,?,?,?)", (str(message.id), str(message.guild.id), str(message.channel.id), str(department_id), str(creator_id), task, int(time.time())))
        await db.commit()


async def get(message_id):
    async with db_paths.connect(DB_PATH) as db:
        await ensure(db)
        db.row_factory = aiosqlite.Row
        async with db.execute("SELECT * FROM todo_tasks WHERE message_id = ?", (str(message_id),)) as cursor:
            row = await cursor.fetchone()
    return dict(row) if row else None


async def claim(message_id, guild_id, actor_id):
    async with db_paths.connect(DB_PATH) as db:
        await ensure(db)
        cursor = await db.execute("UPDATE todo_tasks SET status='completing',completed_by=?,completed_at=? WHERE message_id=? AND guild_id=? AND status='open'", (str(actor_id), int(time.time()), str(message_id), str(guild_id)))
        await db.commit()
        return cursor.rowcount == 1


async def finish(message_id, *, deleted=False, failed=False):
    async with db_paths.connect(DB_PATH) as db:
        await ensure(db)
        if deleted:
            await db.execute("DELETE FROM todo_tasks WHERE message_id=? AND status='completing'", (str(message_id),))
        else:
            await db.execute("UPDATE todo_tasks SET status=?,completed_by=CASE WHEN ? THEN NULL ELSE completed_by END,completed_at=CASE WHEN ? THEN NULL ELSE completed_at END WHERE message_id=? AND status='completing'", ("open" if failed else "done", failed, failed, str(message_id)))
        await db.commit()


async def recover():
    # An interrupted Discord write is uncertain: allow the button to be used again;
    # it only edits/deletes the same task message, and cannot create duplicates.
    async with db_paths.connect(DB_PATH) as db:
        await ensure(db)
        await db.execute("UPDATE todo_tasks SET status='open',completed_by=NULL,completed_at=NULL WHERE status='completing'")
        await db.commit()

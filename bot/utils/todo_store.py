"""Persistent per-guild task configuration and restart-safe completion records."""
from __future__ import annotations

import json
import time
import aiosqlite
from utils import db_paths
from utils.schema_once import SchemaOnce

DB_PATH = "db/todo.db"
_schema = SchemaOnce()
DEFAULTS = {"channel_id": None, "color": "#9CACE1", "delete_completed": False,
            "delete_delay_minutes": 0, "card": None, "custom_embed": False, "title": "Neue Aufgabe", "description": "{task}", "mappings": []}


async def ensure(db):
    await _schema.ensure(db, DB_PATH, _initialize_schema)


async def _initialize_schema(db):
    await db.execute("BEGIN IMMEDIATE")
    await db.execute("CREATE TABLE IF NOT EXISTS todo_settings (guild_id TEXT PRIMARY KEY, settings TEXT NOT NULL)")
    await db.execute("CREATE TABLE IF NOT EXISTS todo_tasks (message_id TEXT PRIMARY KEY, guild_id TEXT NOT NULL, channel_id TEXT NOT NULL, department_id TEXT NOT NULL, creator_id TEXT NOT NULL, task TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'open', created_at INTEGER NOT NULL, completed_by TEXT, completed_at INTEGER)")
    async with db.execute("PRAGMA table_info(todo_tasks)") as cursor:
        columns = {row[1] for row in await cursor.fetchall()}
    for column, definition in {"context_json": "TEXT NOT NULL DEFAULT '{}'", "card_json": "TEXT NOT NULL DEFAULT '{}'", "delete_at": "INTEGER NOT NULL DEFAULT 0"}.items():
        if column not in columns:
            try:
                await db.execute(f"ALTER TABLE todo_tasks ADD COLUMN {column} {definition}")
            except aiosqlite.OperationalError as exc:
                if "duplicate column name" not in str(exc).lower():
                    raise
    await db.execute("CREATE TABLE IF NOT EXISTS todo_send_jobs (request_id TEXT NOT NULL, actor_id TEXT NOT NULL, guild_id TEXT NOT NULL, fingerprint TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'pending', message_id TEXT, channel_id TEXT, created_at INTEGER NOT NULL, PRIMARY KEY(request_id, actor_id, guild_id))")
    await db.execute("CREATE INDEX IF NOT EXISTS todo_deletion_due ON todo_tasks(status, delete_at)")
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


async def add(message, department_id, creator_id, task, context=None, card=None):
    async with db_paths.connect(DB_PATH) as db:
        await ensure(db)
        await db.execute("INSERT INTO todo_tasks (message_id,guild_id,channel_id,department_id,creator_id,task,created_at,context_json,card_json) VALUES (?,?,?,?,?,?,?,?,?)", (str(message.id), str(message.guild.id), str(message.channel.id), str(department_id), str(creator_id), task, int(time.time()), json.dumps(context or {}), json.dumps(card or {})))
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


async def finish(message_id, *, deleted=False, failed=False, delete_at=0):
    async with db_paths.connect(DB_PATH) as db:
        await ensure(db)
        if deleted:
            await db.execute("DELETE FROM todo_tasks WHERE message_id=? AND status='completing'", (str(message_id),))
        else:
            await db.execute("UPDATE todo_tasks SET status=?,delete_at=?,completed_by=CASE WHEN ? THEN NULL ELSE completed_by END,completed_at=CASE WHEN ? THEN NULL ELSE completed_at END WHERE message_id=? AND status='completing'", ("open" if failed else "done", int(delete_at), failed, failed, str(message_id)))
        await db.commit()


async def recover():
    # An interrupted Discord write is uncertain: allow the button to be used again;
    # it only edits/deletes the same task message, and cannot create duplicates.
    async with db_paths.connect(DB_PATH) as db:
        await ensure(db)
        await db.execute("UPDATE todo_tasks SET status='open',completed_by=NULL,completed_at=NULL WHERE status='completing'")
        await db.commit()


async def due():
    async with db_paths.connect(DB_PATH) as db:
        await ensure(db)
        db.row_factory = aiosqlite.Row
        async with db.execute("SELECT * FROM todo_tasks WHERE status='done' AND delete_at > 0 AND delete_at <= ? ORDER BY delete_at LIMIT 50", (int(time.time()),)) as cursor:
            return [dict(row) for row in await cursor.fetchall()]


async def deletion_result(message_id, success):
    async with db_paths.connect(DB_PATH) as db:
        await ensure(db)
        if success:
            await db.execute("DELETE FROM todo_tasks WHERE message_id=? AND status='done'", (str(message_id),))
        else:
            await db.execute("UPDATE todo_tasks SET delete_at=? WHERE message_id=? AND status='done'", (int(time.time()) + 300, str(message_id)))
        await db.commit()


async def begin_send(request_id, actor_id, guild_id, fingerprint):
    async with db_paths.connect(DB_PATH) as db:
        await ensure(db)
        cursor = await db.execute("INSERT OR IGNORE INTO todo_send_jobs(request_id,actor_id,guild_id,fingerprint,created_at) VALUES(?,?,?,?,?)", (str(request_id), str(actor_id), str(guild_id), fingerprint, int(time.time())))
        fresh = cursor.rowcount == 1
        db.row_factory = aiosqlite.Row
        async with db.execute("SELECT * FROM todo_send_jobs WHERE request_id=? AND actor_id=? AND guild_id=?", (str(request_id), str(actor_id), str(guild_id))) as query:
            row = await query.fetchone()
        await db.commit()
        return fresh, dict(row)


async def finish_send(request_id, actor_id, guild_id, status, message=None):
    async with db_paths.connect(DB_PATH) as db:
        await ensure(db)
        await db.execute("UPDATE todo_send_jobs SET status=?,message_id=?,channel_id=? WHERE request_id=? AND actor_id=? AND guild_id=?", (status, str(message.id) if message else None, str(message.channel.id) if message else None, str(request_id), str(actor_id), str(guild_id)))
        await db.commit()

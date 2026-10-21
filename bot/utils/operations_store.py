"""Durable planning records alongside the existing shift database.

All mutations use BEGIN IMMEDIATE and version checks. Discord IDs are strings
at the API boundary; no record from another server is accepted by ID alone.
"""

from __future__ import annotations

from contextlib import asynccontextmanager
import json
import time
import uuid

from utils import team_operations as shifts

SCHEMA = """
CREATE TABLE IF NOT EXISTS operation_items (
 id TEXT PRIMARY KEY,guild_id INTEGER NOT NULL,kind TEXT NOT NULL,
 owner_id TEXT NOT NULL,status TEXT NOT NULL,data TEXT NOT NULL,
 version INTEGER NOT NULL DEFAULT 1,created_at REAL NOT NULL,updated_at REAL NOT NULL);
CREATE UNIQUE INDEX IF NOT EXISTS operation_topic_choice ON operation_items(guild_id,owner_id) WHERE kind='topic_choice';
CREATE UNIQUE INDEX IF NOT EXISTS operation_handover_session ON operation_items(guild_id,json_extract(data,'$.session_id')) WHERE kind='handover';
CREATE UNIQUE INDEX IF NOT EXISTS operation_appeal_case ON operation_items(guild_id,json_extract(data,'$.case_id')) WHERE kind='appeal';
CREATE UNIQUE INDEX IF NOT EXISTS operation_active_swap ON operation_items(guild_id,json_extract(data,'$.booking_id')) WHERE kind='swap' AND status IN ('open','pending');
CREATE INDEX IF NOT EXISTS operation_slot_due ON operation_items(kind,status,json_extract(data,'$.start')) WHERE kind IN ('shift_slot','appointment');
CREATE UNIQUE INDEX IF NOT EXISTS operation_open_probation ON operation_items(guild_id,json_extract(data,'$.user_id')) WHERE kind='probation' AND status='open';
CREATE INDEX IF NOT EXISTS operation_scope ON operation_items(guild_id,kind,status);
CREATE TABLE IF NOT EXISTS operation_bookings (
 id TEXT PRIMARY KEY,guild_id INTEGER NOT NULL,slot_id TEXT NOT NULL,
 user_id TEXT NOT NULL,status TEXT NOT NULL DEFAULT 'booked',reminder TEXT NOT NULL DEFAULT '',
 created_at REAL NOT NULL,FOREIGN KEY(slot_id) REFERENCES operation_items(id));
CREATE UNIQUE INDEX IF NOT EXISTS operation_booking_person
 ON operation_bookings(slot_id,user_id) WHERE status='booked';
CREATE INDEX IF NOT EXISTS operation_booking_scope ON operation_bookings(guild_id,user_id,status);
CREATE TABLE IF NOT EXISTS operation_audit (
 id INTEGER PRIMARY KEY AUTOINCREMENT,guild_id INTEGER NOT NULL,actor_id TEXT NOT NULL,
 item_id TEXT NOT NULL,action TEXT NOT NULL,created_at REAL NOT NULL);
CREATE TABLE IF NOT EXISTS operation_goals (
 guild_id INTEGER NOT NULL,role_id TEXT NOT NULL,minutes INTEGER NOT NULL,
 PRIMARY KEY(guild_id,role_id));
"""


@asynccontextmanager
async def connection(*, write=False):
    async with shifts.connection() as db:
        await db.executescript(SCHEMA)
        if write:
            await db.execute("BEGIN IMMEDIATE")
        try:
            yield db
            if write:
                await db.commit()
        except BaseException:
            if write:
                await db.rollback()
            raise


def decode(row):
    if row is None:
        raise ValueError("Record not found.")
    value = dict(row)
    value["data"] = json.loads(value["data"])
    return value


async def get(db, guild_id, item_id, kind=None):
    row = await (
        await db.execute(
            "SELECT * FROM operation_items WHERE guild_id=? AND id=?",
            (guild_id, item_id),
        )
    ).fetchone()
    value = decode(row)
    if kind is not None and value["kind"] != kind:
        raise ValueError("Unexpected record type.")
    return value


async def items(db, guild_id, kind, *, limit=500):
    rows = await (
        await db.execute(
            "SELECT * FROM operation_items WHERE guild_id=? AND kind=? ORDER BY created_at DESC LIMIT ?",
            (guild_id, kind, limit),
        )
    ).fetchall()
    return [decode(row) for row in rows]


async def audit(db, guild_id, actor, item_id, action):
    await db.execute(
        "INSERT INTO operation_audit(guild_id,actor_id,item_id,action,created_at) VALUES(?,?,?,?,?)",
        (guild_id, str(actor), item_id, action, time.time()),
    )
    from utils import shift_logs
    await shift_logs.planning_event(db,guild_id,actor,item_id,action)


async def create(db, guild_id, kind, actor, data, status="open"):
    item_id, now = uuid.uuid4().hex, time.time()
    await db.execute(
        "INSERT INTO operation_items VALUES(?,?,?,?,?,?,1,?,?)",
        (item_id, guild_id, kind, str(actor), status, json.dumps(data), now, now),
    )
    await audit(db, guild_id, actor, item_id, "create")
    return await get(db, guild_id, item_id)


async def update(db, row, actor, *, data=None, status=None):
    cursor = await db.execute(
        "UPDATE operation_items SET data=?,status=?,version=version+1,updated_at=? WHERE id=? AND guild_id=? AND version=?",
        (
            json.dumps(row["data"] if data is None else data),
            status or row["status"],
            time.time(),
            row["id"],
            row["guild_id"],
            row["version"],
        ),
    )
    if cursor.rowcount != 1:
        raise ValueError("This record changed. Refresh and try again.")
    await audit(db, row["guild_id"], actor, row["id"], status or "update")
    return await get(db, row["guild_id"], row["id"])


async def record_moderation(event):
    """Capture confirmed actions even when the channel logging module is off."""
    moderator = getattr(event.moderator, "id", event.moderator)
    moderator = str(moderator) if str(moderator).isdigit() else ""
    async with connection(write=True) as db:
        recent = await items(db, event.guild.id, "moderation_case", limit=100)
        for row in recent:
            data = row["data"]
            same_audit = event.audit_id and data.get("audit_id") == event.audit_id
            new_source = event.source not in data.get("sources", [])
            compatible = (
                not moderator
                or not data["moderator_id"]
                or moderator == data["moderator_id"]
                or (
                    event.source == "audit"
                    and event.guild.me
                    and moderator == str(event.guild.me.id)
                )
            )
            if (
                data["user_id"] == str(event.user_id)
                and data["action"] == event.action
                and abs(data["occurred_at"] - event.stamp) < 10
                and (same_audit or (new_source and compatible))
            ):
                merged = {
                    **data,
                    "sources": list(set(data.get("sources", []) + [event.source])),
                    "audit_id": event.audit_id or data.get("audit_id"),
                }
                if not data["moderator_id"] and moderator:
                    merged["moderator_id"] = moderator
                await update(db, row, "system", data=merged)
                return row["id"]
        row = await create(
            db,
            event.guild.id,
            "moderation_case",
            moderator or "system",
            {
                "user_id": str(event.user_id),
                "moderator_id": moderator,
                "action": event.action,
                "reason": str(event.reason or "")[:1000],
                "occurred_at": event.stamp,
                "sources": [event.source],
                "audit_id": event.audit_id,
                "until": event.until.timestamp() if event.until else None,
            },
        )
        return row["id"]

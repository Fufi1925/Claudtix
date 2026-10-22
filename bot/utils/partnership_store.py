"""Atomic, cross-server partnerships in the existing authoritative SQLite store.

Only committed transitions enqueue notifications. Discord delivery happens after
commit, never while holding the database's write gate.
"""
from __future__ import annotations

import json
import time
import uuid
from contextlib import asynccontextmanager

import aiosqlite
from utils import db_paths
from utils.async_locks import CrossLoopLock

DB_PATH = "db/partnerships.db"
_schema_lock = CrossLoopLock()
_initialized: set[str] = set()
OPEN_STATES = ("pending", "accepted", "active")
DEFAULTS = {"enabled": False, "receive_requests": False, "invite_url": "", "description": "", "channel_id": None}


class Conflict(ValueError):
    """An invalid/stale transition or an intentionally unavailable target."""


@asynccontextmanager
async def connection():
    async with db_paths.connect(DB_PATH, timeout=15) as db:
        db.row_factory = aiosqlite.Row
        async with _schema_lock:
            if DB_PATH not in _initialized:
                await db.executescript("""
                    CREATE TABLE IF NOT EXISTS partnership_settings (
                        guild_id TEXT PRIMARY KEY, settings TEXT NOT NULL);
                    CREATE TABLE IF NOT EXISTS partnership_requests (
                        id TEXT PRIMARY KEY, source_id TEXT NOT NULL, target_id TEXT NOT NULL,
                        pair_a TEXT NOT NULL, pair_b TEXT NOT NULL, state TEXT NOT NULL,
                        message TEXT NOT NULL, source_name TEXT NOT NULL, target_name TEXT NOT NULL,
                        source_invite TEXT NOT NULL, target_invite TEXT NOT NULL,
                        source_channel TEXT, target_channel TEXT,
                        created_by TEXT NOT NULL, created_at REAL NOT NULL, updated_at REAL NOT NULL);
                    CREATE UNIQUE INDEX IF NOT EXISTS partnership_open_pair ON partnership_requests(pair_a,pair_b)
                        WHERE state IN ('pending','accepted','active');
                    CREATE INDEX IF NOT EXISTS partnership_source ON partnership_requests(source_id,updated_at);
                    CREATE INDEX IF NOT EXISTS partnership_target ON partnership_requests(target_id,updated_at);
                    CREATE TABLE IF NOT EXISTS partnership_audit (
                        id INTEGER PRIMARY KEY AUTOINCREMENT, request_id TEXT,
                        source_id TEXT NOT NULL, target_id TEXT NOT NULL,
                        action TEXT NOT NULL, actor_id TEXT NOT NULL, created_at REAL NOT NULL);
                    CREATE TABLE IF NOT EXISTS partnership_notifications (
                        id TEXT PRIMARY KEY, request_id TEXT NOT NULL, guild_id TEXT NOT NULL,
                        event TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'pending',
                        attempts INTEGER NOT NULL DEFAULT 0, detail TEXT NOT NULL DEFAULT '',
                        destination TEXT NOT NULL DEFAULT 'owner', channel_id TEXT,
                        claimed_at REAL, created_at REAL NOT NULL);
                """)
                await db.commit()
                _initialized.add(DB_PATH)
        yield db


async def _settings(db, guild_id):
    row = await (await db.execute("SELECT settings FROM partnership_settings WHERE guild_id=?", (str(guild_id),))).fetchone()
    return DEFAULTS | (json.loads(row[0]) if row else {})


async def settings(guild_id):
    async with connection() as db:
        return await _settings(db, guild_id)


async def save_settings(guild_id, value, actor):
    async with connection() as db:
        await db.execute("BEGIN IMMEDIATE")
        await db.execute("INSERT INTO partnership_settings VALUES(?,?) ON CONFLICT(guild_id) DO UPDATE SET settings=excluded.settings",
                         (str(guild_id), json.dumps(value)))
        await _audit(db, None, str(guild_id), str(guild_id), "settings", actor)
        await db.commit()
    return value


async def _audit(db, request_id, source, target, action, actor):
    await db.execute("INSERT INTO partnership_audit(request_id,source_id,target_id,action,actor_id,created_at) VALUES(?,?,?,?,?,?)",
                     (request_id, source, target, action, str(actor), time.time()))


async def _notify(db, row, event, guild_ids):
    for gid in set(guild_ids):
        selected = row["source_channel" if gid == row["source_id"] else "target_channel"]
        for destination, channel_id in [("owner", None)] + ([("channel", selected)] if selected else []):
            await db.execute("INSERT INTO partnership_notifications(id,request_id,guild_id,event,destination,channel_id,created_at) VALUES(?,?,?,?,?,?,?)",
                             (uuid.uuid4().hex, row["id"], gid, event, destination, channel_id, time.time()))


async def create(source, target, actor, message):
    source_id, target_id = str(source.id), str(target.id)
    if source_id == target_id:
        raise Conflict("self_request")
    now = time.time()
    async with connection() as db:
        await db.execute("BEGIN IMMEDIATE")
        own, other = await _settings(db, source_id), await _settings(db, target_id)
        if not own["enabled"]:
            raise Conflict("module_disabled")
        if not other["enabled"] or not other["receive_requests"] or not other["invite_url"]:
            raise Conflict("target_unavailable")
        if not own["invite_url"]:
            raise Conflict("invite_required")
        pair_a, pair_b = sorted((source_id, target_id))
        previous = await (await db.execute("SELECT state,updated_at FROM partnership_requests WHERE pair_a=? AND pair_b=? ORDER BY updated_at DESC LIMIT 1", (pair_a, pair_b))).fetchone()
        if previous and previous["state"] in OPEN_STATES:
            raise Conflict("already_exists")
        if previous and previous["updated_at"] > now - 86400:
            raise Conflict("pair_cooldown")
        count = await (await db.execute("SELECT count(*) FROM partnership_requests WHERE source_id=? AND created_at>?", (source_id, now-3600))).fetchone()
        if count[0] >= 10:
            raise Conflict("rate_limit")
        row = {"id": uuid.uuid4().hex, "source_id": source_id, "target_id": target_id,
               "pair_a": pair_a, "pair_b": pair_b, "state": "pending", "message": message,
               "source_name": source.name[:100], "target_name": target.name[:100],
               "source_invite": own["invite_url"], "target_invite": other["invite_url"],
               "source_channel": own["channel_id"], "target_channel": other["channel_id"],
               "created_by": str(actor), "created_at": now, "updated_at": now}
        columns = ",".join(row)
        await db.execute(f"INSERT INTO partnership_requests ({columns}) VALUES ({','.join('?' for _ in row)})", tuple(row.values()))
        await _audit(db, row["id"], source_id, target_id, "requested", actor)
        await _notify(db, row, "requested", [target_id])
        await db.commit()
        return row


async def transition(guild_id, request_id, action, actor, *, channel_id=None):
    gid = str(guild_id)
    async with connection() as db:
        await db.execute("BEGIN IMMEDIATE")
        found = await (await db.execute("SELECT * FROM partnership_requests WHERE id=? AND (source_id=? OR target_id=?)", (request_id, gid, gid))).fetchone()
        if not found:
            raise Conflict("not_found")
        row = dict(found)
        source = gid == row["source_id"]
        expected = {"accept": (False, "pending", "accepted"), "reject": (False, "pending", "rejected"),
                    "confirm": (True, "accepted", "active")}
        if action in expected:
            side, state, next_state = expected[action]
            if source != side or row["state"] != state:
                raise Conflict("stale_state")
        elif action == "cancel" and source and row["state"] in {"pending", "accepted"}:
            next_state = "cancelled"
        elif action == "end" and row["state"] == "active":
            next_state = "ended"
        else:
            raise Conflict("stale_state")
        if action in {"accept", "confirm"}:
            for participant in (row["source_id"], row["target_id"]):
                if not (await _settings(db, participant))["enabled"]:
                    raise Conflict("module_disabled")
            current = await _settings(db, gid)
            row["source_invite" if source else "target_invite"] = current["invite_url"]
        if action == "accept":
            row["target_channel"] = channel_id
        row["state"], row["updated_at"] = next_state, time.time()
        await db.execute("UPDATE partnership_requests SET state=?,updated_at=?,target_channel=?,source_invite=?,target_invite=? WHERE id=?",
                         (next_state, row["updated_at"], row["target_channel"], row["source_invite"], row["target_invite"], request_id))
        await _audit(db, request_id, row["source_id"], row["target_id"], next_state, actor)
        await _notify(db, row, next_state, [row["source_id"], row["target_id"]])
        await db.commit()
        return row


async def overview(guild_id, *, offset=0, limit=25):
    gid = str(guild_id)
    async with connection() as db:
        # One consistent snapshot / remote lease for the whole dashboard read.
        await db.execute("BEGIN")
        result = {"settings": await _settings(db, gid), "incoming": [], "outgoing": [], "partners": []}
        for key, clause in (("incoming", "target_id=? AND state!='active'"), ("outgoing", "source_id=? AND state!='active'"), ("partners", "(source_id=? OR target_id=?) AND state='active'")):
            params = (gid, gid) if key == "partners" else (gid,)
            result[key] = [dict(row) for row in await (await db.execute(f"SELECT * FROM partnership_requests WHERE {clause} ORDER BY updated_at DESC LIMIT ? OFFSET ?", (*params, limit, offset))).fetchall()]
            result[key + "_total"] = (await (await db.execute(f"SELECT count(*) FROM partnership_requests WHERE {clause}", params)).fetchone())[0]
        result["attention"] = (await (await db.execute("SELECT count(*) FROM partnership_requests WHERE (target_id=? AND state='pending') OR (source_id=? AND state='accepted')", (gid, gid))).fetchone())[0]
        result["audit"] = [dict(row) for row in await (await db.execute("SELECT * FROM partnership_audit WHERE source_id=? OR target_id=? ORDER BY id DESC LIMIT ? OFFSET ?", (gid, gid, limit, offset))).fetchall()]
        result["audit_total"] = (await (await db.execute("SELECT count(*) FROM partnership_audit WHERE source_id=? OR target_id=?", (gid, gid))).fetchone())[0]
        result["delivery"] = [dict(row) for row in await (await db.execute("SELECT id,request_id,event,destination,status,detail,created_at FROM partnership_notifications WHERE guild_id=? ORDER BY created_at DESC LIMIT 25", (gid,))).fetchall()]
        return result


async def claim_notifications(request_id):
    # Claim before sending: concurrent requests cannot send the same DM twice.
    async with connection() as db:
        await db.execute("BEGIN IMMEDIATE")
        rows = [dict(row) for row in await (await db.execute("SELECT n.*,r.source_id,r.target_id,r.source_name,r.target_name,r.source_invite,r.target_invite,r.message FROM partnership_notifications n JOIN partnership_requests r ON r.id=n.request_id WHERE n.request_id=? AND n.status='pending'", (request_id,))).fetchall()]
        for row in rows:
            await db.execute("UPDATE partnership_notifications SET status='sending',attempts=attempts+1,claimed_at=? WHERE id=?", (time.time(), row["id"]))
        await db.commit()
        return rows


async def delivery_result(notification_id, status, detail=""):
    async with connection() as db:
        await db.execute("UPDATE partnership_notifications SET status=?,detail=? WHERE id=?", (status, detail[:200], notification_id))
        await db.commit()


async def pending_deliveries():
    """Recover committed work after restart, without duplicating uncertain sends."""
    async with connection() as db:
        await db.execute("BEGIN IMMEDIATE")
        await db.execute("UPDATE partnership_notifications SET status='unknown',detail='delivery_uncertain' WHERE status='sending' AND claimed_at<?", (time.time() - 120,))
        rows = await (await db.execute("SELECT DISTINCT request_id FROM partnership_notifications WHERE status='pending' LIMIT 20")).fetchall()
        await db.commit()
        return [row[0] for row in rows]

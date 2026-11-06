"""Self-service absences, audit and a transactional DM outbox.

Independent of approval-based team planning; optional role changes use an outbox.
"""
from __future__ import annotations

import json
import re
import time
import uuid
from contextlib import asynccontextmanager
import aiosqlite
from utils import db_paths
from utils.async_locks import CrossLoopLock

DB_PATH = "db/absences.db"
_schema_lock = CrossLoopLock()
_initialized: set[str] = set()
DEFAULTS = {"enabled": False, "channel_id": None, "ask_reason": True, "ask_duration": True,
            "log_in_chat": False, "show_banner": True, "panel_title": "", "panel_text": "",
            "sync_shifts": False, "absent_role_id": None}


class Conflict(ValueError):
    pass


@asynccontextmanager
async def connection():
    async with db_paths.connect(DB_PATH, timeout=15) as db:
        db.row_factory = aiosqlite.Row
        async with _schema_lock:
            if DB_PATH not in _initialized:
                await db.executescript("""
                    CREATE TABLE IF NOT EXISTS absence_settings(guild_id TEXT PRIMARY KEY, settings TEXT NOT NULL);
                    CREATE TABLE IF NOT EXISTS absence_panels(guild_id TEXT PRIMARY KEY, channel_id TEXT,
                        message_id TEXT, status TEXT NOT NULL DEFAULT 'ready', operation TEXT, claimed_at REAL);
                    CREATE TABLE IF NOT EXISTS absence_panel_aliases(guild_id TEXT NOT NULL, message_id TEXT NOT NULL,
                        channel_id TEXT NOT NULL, created_at REAL NOT NULL, PRIMARY KEY(guild_id,message_id));
                    CREATE TABLE IF NOT EXISTS absence_chat_logs(entry_id TEXT PRIMARY KEY, guild_id TEXT NOT NULL,
                        user_id TEXT NOT NULL, channel_id TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'pending',
                        message_id TEXT, detail TEXT NOT NULL DEFAULT '', claimed_at REAL, created_at REAL NOT NULL);
                    CREATE INDEX IF NOT EXISTS absence_chat_work ON absence_chat_logs(guild_id,status,created_at);
                    CREATE TABLE IF NOT EXISTS absence_entries(id TEXT PRIMARY KEY, guild_id TEXT NOT NULL,
                        user_id TEXT NOT NULL, user_name TEXT NOT NULL, reason TEXT NOT NULL,
                        started_at REAL NOT NULL, ends_at REAL, ended_at REAL, state TEXT NOT NULL DEFAULT 'active');
                    CREATE UNIQUE INDEX IF NOT EXISTS absence_one_active ON absence_entries(guild_id,user_id) WHERE state='active';
                    CREATE INDEX IF NOT EXISTS absence_guild_time ON absence_entries(guild_id,started_at);
                    CREATE INDEX IF NOT EXISTS absence_user_history ON absence_entries(guild_id,user_id,started_at);
                    CREATE INDEX IF NOT EXISTS absence_due ON absence_entries(ends_at) WHERE state='active';
                    CREATE TABLE IF NOT EXISTS absence_audit(id INTEGER PRIMARY KEY AUTOINCREMENT, guild_id TEXT NOT NULL,
                        entry_id TEXT, user_id TEXT, actor_id TEXT NOT NULL, action TEXT NOT NULL, created_at REAL NOT NULL);
                    CREATE INDEX IF NOT EXISTS absence_audit_guild ON absence_audit(guild_id,id);
                    CREATE TABLE IF NOT EXISTS absence_notifications(id TEXT PRIMARY KEY, guild_id TEXT NOT NULL,
                        entry_id TEXT NOT NULL, user_id TEXT NOT NULL, event TEXT NOT NULL,
                        status TEXT NOT NULL DEFAULT 'pending', detail TEXT NOT NULL DEFAULT '', claimed_at REAL,
                        created_at REAL NOT NULL);
                    CREATE TABLE IF NOT EXISTS absence_shift_jobs(id INTEGER PRIMARY KEY AUTOINCREMENT,
                        guild_id TEXT NOT NULL, entry_id TEXT NOT NULL, event TEXT NOT NULL,
                        done INTEGER NOT NULL DEFAULT 0, UNIQUE(entry_id,event));
                    CREATE INDEX IF NOT EXISTS absence_shift_pending ON absence_shift_jobs(guild_id,done,id);
                    CREATE TABLE IF NOT EXISTS absence_role_jobs(guild_id TEXT,user_id TEXT,
                        version INTEGER NOT NULL DEFAULT 1,next_at REAL NOT NULL DEFAULT 0,
                        detail TEXT NOT NULL DEFAULT '',PRIMARY KEY(guild_id,user_id));
                    CREATE TABLE IF NOT EXISTS absence_role_assignments(guild_id TEXT,user_id TEXT,
                        role_id TEXT,owned INTEGER NOT NULL DEFAULT 0,PRIMARY KEY(guild_id,user_id,role_id));
                """)
                from utils.absence_special_store import SCHEMA
                await db.executescript(SCHEMA)
                await db.commit()
                _initialized.add(DB_PATH)
        yield db


async def _settings(db, gid):
    row = await (await db.execute("SELECT settings FROM absence_settings WHERE guild_id=?", (str(gid),))).fetchone()
    return DEFAULTS | (json.loads(row[0]) if row else {})


async def settings(gid):
    async with connection() as db:
        return await _settings(db, gid)


async def _audit(db, gid, action, actor, *, entry=None, user=None):
    await db.execute("INSERT INTO absence_audit(guild_id,entry_id,user_id,actor_id,action,created_at) VALUES(?,?,?,?,?,?)",
                     (str(gid), entry, str(user) if user is not None else None, str(actor), action, time.time()))


async def save_settings(gid, value, actor):
    async with connection() as db:
        await db.execute("BEGIN IMMEDIATE")
        old = await _settings(db,gid)
        await db.execute("INSERT INTO absence_settings VALUES(?,?) ON CONFLICT(guild_id) DO UPDATE SET settings=excluded.settings", (str(gid), json.dumps(value)))
        await _audit(db, gid, "settings", actor)
        if old.get('absent_role_id') != value.get('absent_role_id'):
            users=await (await db.execute("SELECT user_id FROM absence_entries WHERE guild_id=? AND state='active' UNION SELECT user_id FROM absence_role_assignments WHERE guild_id=?",(str(gid),str(gid)))).fetchall()
            for row in users:await _queue_role(db,gid,row[0])
        await db.commit()
    return value


async def _queue_role(db,gid,user_id):
    await db.execute('''INSERT INTO absence_role_jobs(guild_id,user_id) VALUES(?,?)
        ON CONFLICT(guild_id,user_id) DO UPDATE SET version=version+1,next_at=0,detail='' ''', (str(gid),str(user_id)))


def duration_seconds(value):
    """Bounded explicit units, in either server language; never guess a date."""
    value = value.strip().lower()
    units = {"m":60,"min":60,"minute":60,"minuten":60,"minutes":60,
             "h":3600,"std":3600,"stunde":3600,"stunden":3600,"hour":3600,"hours":3600,
             "d":86400,"tag":86400,"tage":86400,"tagen":86400,"day":86400,"days":86400,
             "w":604800,"woche":604800,"wochen":604800,"week":604800,"weeks":604800}
    parts = list(re.finditer(r"([0-9]{1,6})\s*([a-z]+)", value))
    if not parts or len(parts) > 8:
        raise Conflict("invalid_duration")
    cursor, total = 0, 0
    for part in parts:
        if value[cursor:part.start()].strip() or part[2] not in units:
            raise Conflict("invalid_duration")
        total += int(part[1]) * units[part[2]]
        cursor = part.end()
    if value[cursor:].strip() or not 60 <= total <= 365 * 86400:
        raise Conflict("invalid_duration")
    return total


async def _notify(db, row, event):
    from utils import absence_special_store as special
    request=await (await db.execute('SELECT id FROM absence_special_requests WHERE entry_id=?',(row['id'],))).fetchone()
    if request:
        await special.queue(db,request['id'],decision=False)
    else:
        await db.execute("INSERT INTO absence_notifications(id,guild_id,entry_id,user_id,event,created_at) VALUES(?,?,?,?,?,?)",
                         (uuid.uuid4().hex, row["guild_id"], row["id"], row["user_id"], event, time.time()))
    # Persist before touching the separate shift database. Retries are idempotent.
    enabled = (await _settings(db, row['guild_id'])).get('sync_shifts', False)
    linked = await (await db.execute("SELECT 1 FROM absence_shift_jobs WHERE entry_id=? AND event='started'", (row['id'],))).fetchone()
    if (event == 'started' and enabled) or (event != 'started' and linked):
        await db.execute("INSERT OR IGNORE INTO absence_shift_jobs(guild_id,entry_id,event) VALUES(?,?,?)",
                         (row['guild_id'], row['id'], event))
    role = (await _settings(db,row['guild_id'])).get('absent_role_id')
    if role or await (await db.execute('SELECT 1 FROM absence_role_assignments WHERE guild_id=? AND user_id=?', (row['guild_id'],row['user_id']))).fetchone():
        await _queue_role(db,row['guild_id'],row['user_id'])


async def _finish(db, row, actor, state, at):
    await db.execute("UPDATE absence_entries SET state=?,ended_at=? WHERE id=? AND state='active'", (state, at, row["id"]))
    row = dict(row) | {"state": state, "ended_at": at}
    await _audit(db, row["guild_id"], state, actor, entry=row["id"], user=row["user_id"])
    await _notify(db, row, state)
    if await (await db.execute('SELECT 1 FROM absence_special_requests WHERE entry_id=?',(row['id'],))).fetchone():row['is_special']=True
    return row


async def start(gid, user_id, name, reason, duration, *, panel_message=None, panel_channel=None, chat_eligible=False):
    now = time.time()
    async with connection() as db:
        await db.execute("BEGIN IMMEDIATE")
        config = await _settings(db, gid)
        if not config["enabled"]:
            raise Conflict("disabled")
        panel = await (await db.execute("SELECT * FROM absence_panels WHERE guild_id=?", (str(gid),))).fetchone()
        if panel_message is not None:
            current=bool(panel and panel["message_id"]==str(panel_message) and panel["channel_id"]==str(panel_channel))
            # Only modals opened before our own successful rotation may finish
            # against a retired panel. Normal old button clicks remain rejected.
            alias=await (await db.execute("SELECT 1 FROM absence_panel_aliases WHERE guild_id=? AND message_id=? AND channel_id=? AND created_at>?",
                (str(gid),str(panel_message),str(panel_channel),now-600))).fetchone()
            if not panel or panel["channel_id"]!=str(panel_channel) or config["channel_id"]!=str(panel_channel) or not (current or alias):
                raise Conflict("old_panel")
        clean_reason = reason.strip() if config["ask_reason"] else ""
        if config["ask_reason"] and not clean_reason:
            raise Conflict("reason_required")
        if len(clean_reason) > 1000:
            raise Conflict("reason_length")
        seconds = duration_seconds(duration) if config["ask_duration"] else None
        from utils import absence_special_store as special
        if await (await db.execute("SELECT 1 FROM absence_special_requests WHERE guild_id=? AND user_id=? AND status='pending'",(str(gid),str(user_id)))).fetchone():
            raise Conflict('special_pending')
        previous = await (await db.execute("SELECT * FROM absence_entries WHERE guild_id=? AND user_id=? AND state='active'", (str(gid), str(user_id)))).fetchone()
        if previous:
            if previous["ends_at"] is not None and previous["ends_at"] <= now:
                await _finish(db, dict(previous), "system", "expired", previous["ends_at"])
            else:
                raise Conflict("already_absent")
        # Bound repeated start/return clicks while allowing genuine corrections.
        count = (await (await db.execute("SELECT count(*) FROM (SELECT id FROM absence_entries WHERE guild_id=? AND user_id=? AND started_at>? UNION SELECT id FROM absence_special_requests WHERE guild_id=? AND user_id=? AND created_at>?)", (str(gid),str(user_id),now-3600,str(gid),str(user_id),now-3600))).fetchone())[0]
        if count >= 10:
            raise Conflict("rate_limit")
        special_config=await special.settings_in(db,gid)
        if special_config['enabled'] and (seconds is None or seconds>=special_config['threshold_days']*86400):
            row=await special.create(db,gid,user_id,name,clean_reason,seconds,special_config)
            await db.commit()
            return row
        row = {"id": uuid.uuid4().hex, "guild_id": str(gid), "user_id": str(user_id),
               "user_name": name[:100], "reason": clean_reason, "started_at": now,
               "ends_at": now + seconds if seconds else None, "ended_at": None, "state": "active"}
        await db.execute(f"INSERT INTO absence_entries({','.join(row)}) VALUES({','.join('?' for _ in row)})", tuple(row.values()))
        await _audit(db, gid, "started", user_id, entry=row["id"], user=user_id)
        await _notify(db, row, "started")
        if chat_eligible and config.get("log_in_chat",False) and panel and panel["message_id"] and panel["channel_id"]==config["channel_id"]:
            await db.execute("INSERT INTO absence_chat_logs(entry_id,guild_id,user_id,channel_id,created_at) VALUES(?,?,?,?,?)",
                (row["id"],str(gid),str(user_id),panel["channel_id"],now))
        await db.commit()
        return row


async def end(gid, actor, *, entry_id=None, user_id=None):
    async with connection() as db:
        await db.execute("BEGIN IMMEDIATE")
        clause, value = ("id", entry_id) if entry_id else ("user_id", str(user_id))
        row = await (await db.execute(f"SELECT * FROM absence_entries WHERE guild_id=? AND {clause}=? AND state='active'", (str(gid), value))).fetchone()
        if not row:
            raise Conflict("not_active")
        expired = row["ends_at"] is not None and row["ends_at"] <= time.time()
        result = await _finish(db, dict(row), "system" if expired else actor, "expired" if expired else "returned", row["ends_at"] if expired else time.time())
        await db.commit()
        return result


async def expire(gid):
    async with connection() as db:
        await db.execute("BEGIN IMMEDIATE")
        rows = await (await db.execute("SELECT * FROM absence_entries WHERE guild_id=? AND state='active' AND ends_at<=? ORDER BY ends_at LIMIT 200", (str(gid), time.time()))).fetchall()
        for row in rows:
            await _finish(db, dict(row), "system", "expired", row["ends_at"])
        await db.commit()
        return len(rows)


async def panel(gid):
    async with connection() as db:
        row = await (await db.execute("SELECT * FROM absence_panels WHERE guild_id=?", (str(gid),))).fetchone()
        return dict(row) if row else None


async def reserve_panel(gid):
    async with connection() as db:
        await db.execute("BEGIN IMMEDIATE")
        row = await (await db.execute("SELECT * FROM absence_panels WHERE guild_id=?", (str(gid),))).fetchone()
        if row and row["status"] == "publishing" and row["claimed_at"] > time.time() - 60:
            raise Conflict("publishing")
        operation = uuid.uuid4().hex
        await db.execute("INSERT INTO absence_panels(guild_id,status,operation,claimed_at) VALUES(?,'publishing',?,?) ON CONFLICT(guild_id) DO UPDATE SET status='publishing',operation=excluded.operation,claimed_at=excluded.claimed_at", (str(gid), operation, time.time()))
        await db.commit()
        return operation, dict(row) if row else None


async def finish_panel(gid, operation, actor, *, channel_id=None, message_id=None, status="ready", remember_previous=False):
    async with connection() as db:
        await db.execute("BEGIN IMMEDIATE")
        if status == "ready":
            if remember_previous:
                await db.execute("INSERT OR REPLACE INTO absence_panel_aliases SELECT guild_id,message_id,channel_id,? FROM absence_panels WHERE guild_id=? AND operation=? AND channel_id=? AND message_id IS NOT NULL",
                    (time.time(),str(gid),operation,str(channel_id)))
            cursor = await db.execute("UPDATE absence_panels SET channel_id=?,message_id=?,status='ready' WHERE guild_id=? AND operation=?", (str(channel_id), str(message_id), str(gid), operation))
            if cursor.rowcount:
                await _audit(db, gid, "panel", actor)
        else:
            await db.execute("UPDATE absence_panels SET status=? WHERE guild_id=? AND operation=?", (status, str(gid), operation))
        await db.commit()


async def guild_ids():
    async with connection() as db:
        return [int(row[0]) for row in await (await db.execute("SELECT guild_id FROM absence_settings UNION SELECT guild_id FROM absence_entries WHERE state='active'")).fetchall()]


async def runtime_state():
    async with connection() as db:
        # A cancelled request/process may have sent a message before dying.
        # Expose the uncertainty; never automatically publish a second panel.
        # Most polls have nothing to reclaim. Avoid an authoritative writer
        # lease/image serialization for a pair of no-op UPDATE/DELETEs. The
        # write transaction rechecks both predicates, so concurrent publication
        # or alias changes cannot be overwritten using this read snapshot.
        now = time.time()
        stale = await (await db.execute(
            "SELECT 1 FROM absence_panels WHERE status='publishing' AND claimed_at<? "
            "UNION ALL SELECT 1 FROM absence_panel_aliases WHERE created_at<? LIMIT 1",
            (now-60, now-600),
        )).fetchone()
        if stale:
            await db.execute("BEGIN IMMEDIATE")
            await db.execute("UPDATE absence_panels SET status='uncertain' WHERE status='publishing' AND claimed_at<?", (now-60,))
            await db.execute("DELETE FROM absence_panel_aliases WHERE created_at<?", (now-600,))
            await db.commit()
        configured = [dict(row) for row in await (await db.execute("SELECT s.guild_id,s.settings,p.channel_id,p.message_id,p.status,ss.settings AS special_settings FROM absence_settings s LEFT JOIN absence_panels p ON s.guild_id=p.guild_id LEFT JOIN absence_special_settings ss ON ss.guild_id=s.guild_id")).fetchall()]
        work = {int(row[0]) for row in await (await db.execute("SELECT guild_id FROM absence_notifications WHERE status='pending' OR (status='sending' AND claimed_at<?) UNION SELECT guild_id FROM absence_entries WHERE state='active' AND ends_at<=?", (time.time()-120,time.time()))).fetchall()}
        work.update(int(row[0]) for row in await (await db.execute("SELECT DISTINCT guild_id FROM absence_chat_logs WHERE status IN ('pending','posted') OR (status IN ('sending','moving') AND claimed_at<?)",(time.time()-120,))).fetchall())
        work.update(int(row[0]) for row in await (await db.execute("SELECT DISTINCT guild_id FROM absence_special_requests WHERE channel_state='pending' OR dm_state='pending' OR ping_state='pending' OR (channel_state='sending' AND channel_claimed_at<?) OR (dm_state='sending' AND dm_claimed_at<?) OR (ping_state='sending' AND ping_claimed_at<?)",(time.time()-120,)*3)).fetchall())
        return configured, work


async def overview(gid, *, offset=0, query="", active_only=False):
    now, params = time.time(), [str(gid)]
    active = "state='active' AND (ends_at IS NULL OR ends_at>?)"
    condition = "guild_id=?"
    if active_only:
        condition += " AND " + active
        params.append(now)
    if query:
        condition += " AND (user_id LIKE ? ESCAPE '\\' OR user_name LIKE ? ESCAPE '\\')"
        pattern = "%" + query.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_") + "%"
        params.extend((pattern, pattern))
    async with connection() as db:
        await db.execute("BEGIN")
        special_flag="EXISTS(SELECT 1 FROM absence_special_requests s WHERE s.entry_id=absence_entries.id) AS is_special"
        rows = [dict(row) for row in await (await db.execute(f"SELECT *,{special_flag},CASE WHEN state='active' AND ends_at<=? THEN 'expired' ELSE state END AS display_state FROM absence_entries WHERE {condition} ORDER BY is_special DESC,started_at DESC LIMIT 25 OFFSET ?", (now, *params, offset))).fetchall()]
        total = (await (await db.execute(f"SELECT count(*) FROM absence_entries WHERE {condition}", params)).fetchone())[0]
        live = [dict(row) for row in await (await db.execute(f"SELECT *,{special_flag} FROM absence_entries WHERE guild_id=? AND {active} ORDER BY is_special DESC,ends_at IS NULL,ends_at LIMIT 100", (str(gid), now))).fetchall()]
        counts = await (await db.execute(f"SELECT count(*) total,count(DISTINCT user_id) users,coalesce(sum({active}),0) active,coalesce(sum(started_at>=?),0) started_7d,coalesce(sum(state='returned'),0) returned,coalesce(sum(state='expired' OR (state='active' AND ends_at<=?)),0) expired FROM absence_entries WHERE guild_id=?", (now, now-7*86400, now, str(gid)))).fetchone()
        users = [dict(row) for row in await (await db.execute("SELECT user_id,count(*) count,max(started_at) last_at FROM absence_entries WHERE guild_id=? GROUP BY user_id ORDER BY count(*) DESC,user_id LIMIT 25 OFFSET ?", (str(gid), offset))).fetchall()]
        audit = [dict(row) for row in await (await db.execute("SELECT * FROM absence_audit WHERE guild_id=? ORDER BY id DESC LIMIT 25 OFFSET ?", (str(gid), offset))).fetchall()]
        audit_total = (await (await db.execute("SELECT count(*) FROM absence_audit WHERE guild_id=?", (str(gid),))).fetchone())[0]
        deliveries = [dict(row) for row in await (await db.execute("SELECT id,entry_id,user_id,event,status,detail,created_at FROM absence_notifications WHERE guild_id=? ORDER BY created_at DESC LIMIT 25", (str(gid),))).fetchall()]
        chat_deliveries=[dict(row) for row in await (await db.execute("SELECT * FROM absence_chat_logs WHERE guild_id=? ORDER BY created_at DESC LIMIT 25",(str(gid),))).fetchall()]
        config = await _settings(db, gid)
        configured_panel = await (await db.execute("SELECT * FROM absence_panels WHERE guild_id=?", (str(gid),))).fetchone()
        return {"settings": config, "entries": rows, "entries_total": total, "active": live,
                "stats": dict(counts), "users": users, "audit": audit, "audit_total": audit_total,
                "delivery": deliveries, "chat_delivery":chat_deliveries, "panel": dict(configured_panel) if configured_panel else None,
                "server_time": now}


async def claim_notifications(gid):
    async with connection() as db:
        await db.execute("BEGIN IMMEDIATE")
        await db.execute("UPDATE absence_notifications SET status='unknown',detail='uncertain' WHERE guild_id=? AND status='sending' AND claimed_at<?", (str(gid), time.time()-120))
        rows = [dict(row) for row in await (await db.execute("SELECT n.*,e.reason,e.started_at,e.ends_at,e.ended_at FROM absence_notifications n JOIN absence_entries e ON e.id=n.entry_id WHERE n.guild_id=? AND n.status='pending' ORDER BY n.created_at LIMIT 20", (str(gid),))).fetchall()]
        for row in rows:
            await db.execute("UPDATE absence_notifications SET status='sending',claimed_at=? WHERE id=?", (time.time(), row["id"]))
        await db.commit()
        return rows


async def notification_result(nid, status, detail=""):
    async with connection() as db:
        await db.execute("UPDATE absence_notifications SET status=?,detail=? WHERE id=?", (status, detail, nid))
        await db.commit()


async def claim_chat_log(gid,entry_id=None):
    """At most one public post in flight per guild, including after restarts."""
    async with connection() as db:
        await db.execute('BEGIN IMMEDIATE')
        await db.execute("UPDATE absence_chat_logs SET status='unknown',detail='uncertain' WHERE guild_id=? AND status IN ('sending','moving') AND claimed_at<?",(str(gid),time.time()-120))
        if await (await db.execute("SELECT 1 FROM absence_chat_logs WHERE guild_id=? AND status IN ('sending','moving')",(str(gid),))).fetchone():
            await db.commit()
            return None
        row=await (await db.execute("SELECT c.*,e.user_name,e.reason,e.started_at,e.ends_at,e.ended_at,e.state,EXISTS(SELECT 1 FROM absence_special_requests s WHERE s.entry_id=e.id) AS is_special FROM absence_chat_logs c JOIN absence_entries e ON e.id=c.entry_id WHERE c.guild_id=? AND c.status IN ('pending','posted')"+(' AND c.entry_id=?' if entry_id else '')+" ORDER BY c.created_at,c.entry_id LIMIT 1",(str(gid),entry_id) if entry_id else (str(gid),))).fetchone()
        if row:
            await db.execute("UPDATE absence_chat_logs SET status=?,claimed_at=? WHERE entry_id=?",('moving' if row['message_id'] else 'sending',time.time(),row['entry_id']))
        await db.commit()
        return dict(row) if row else None


async def chat_result(entry_id,status,*,message_id=None,detail=''):
    async with connection() as db:
        await db.execute("UPDATE absence_chat_logs SET status=?,message_id=coalesce(?,message_id),detail=? WHERE entry_id=?",(status,str(message_id) if message_id is not None else None,detail,entry_id))
        await db.commit()


async def restore_panel(gid,operation,previous):
    async with connection() as db:
        await db.execute("UPDATE absence_panels SET status=?,operation=NULL,claimed_at=NULL WHERE guild_id=? AND operation=?",(previous['status'],str(gid),operation))
        await db.commit()

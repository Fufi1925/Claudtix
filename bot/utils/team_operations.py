"""Persistent activity rosters, acknowledgements and shift sessions."""
from __future__ import annotations

import asyncio
import json
from contextlib import asynccontextmanager
from pathlib import Path
import time
import threading
import uuid
from weakref import WeakValueDictionary

import aiosqlite
from utils import teamlist_store, team_update_store, shift_logs
from utils.async_locks import CrossLoopLock

DB_PATH = "db/team_operations.db"
_locks = WeakValueDictionary()
_locks_guard = threading.Lock()
_schema_lock = CrossLoopLock()
_schema_key = None


def lock(guild_id):
    # API and Discord use different event loops. Active holders/waiters keep
    # a strong reference; unused guild locks disappear instead of accumulating.
    with _locks_guard:
        key = int(guild_id)
        guard = _locks.get(key)
        if guard is None:
            guard = CrossLoopLock()
            _locks[key] = guard
        return guard


@asynccontextmanager
async def connection():
    global _schema_key
    Path(DB_PATH).parent.mkdir(parents=True, exist_ok=True)
    async with aiosqlite.connect(DB_PATH, timeout=20) as db:
        db.row_factory = aiosqlite.Row
        await db.execute("PRAGMA foreign_keys=ON")
        async with _schema_lock:
            async with db.execute("PRAGMA schema_version") as cursor:
                version = (await cursor.fetchone())[0]
            from database import store as storage
            key = (str(Path(DB_PATH).resolve()), storage.scope(), version)
            if key != _schema_key:
                await _initialize_schema(db)
                async with db.execute("PRAGMA schema_version") as cursor:
                    version = (await cursor.fetchone())[0]
                _schema_key = (*key[:2], version)
        yield db


async def _initialize_schema(db):
    # One transaction/remote lease for the complete idempotent migration.
    # Failed/cancelled initialization is rolled back by connection teardown.
    await db.executescript("""BEGIN IMMEDIATE;
                CREATE TABLE IF NOT EXISTS team_tool_settings (
                    guild_id INTEGER NOT NULL, kind TEXT NOT NULL, settings TEXT NOT NULL,
                    PRIMARY KEY(guild_id,kind));
                CREATE TABLE IF NOT EXISTS activity_checks (
                    id TEXT PRIMARY KEY, guild_id INTEGER NOT NULL, channel_id INTEGER NOT NULL,
                    message_id INTEGER, creator_id INTEGER NOT NULL, title TEXT NOT NULL,
                    deadline REAL NOT NULL, state TEXT NOT NULL DEFAULT 'open', created_at REAL NOT NULL, language TEXT NOT NULL DEFAULT 'de');
                CREATE TABLE IF NOT EXISTS activity_members (
                    check_id TEXT NOT NULL, user_id INTEGER NOT NULL, responded_at REAL,
                    PRIMARY KEY(check_id,user_id));
                CREATE TABLE IF NOT EXISTS activity_reports (
                    check_id TEXT NOT NULL, page INTEGER NOT NULL, message_id INTEGER NOT NULL,
                    PRIMARY KEY(check_id,page));
                CREATE TABLE IF NOT EXISTS activity_role_actions (
                    check_id TEXT NOT NULL,user_id INTEGER NOT NULL,status TEXT NOT NULL DEFAULT 'pending',
                    detail TEXT NOT NULL DEFAULT '', PRIMARY KEY(check_id,user_id));
                CREATE TABLE IF NOT EXISTS shift_sessions (
                    id INTEGER PRIMARY KEY AUTOINCREMENT, guild_id INTEGER NOT NULL,
                    user_id INTEGER NOT NULL, started_at REAL NOT NULL, ended_at REAL);
                CREATE UNIQUE INDEX IF NOT EXISTS one_active_shift
                    ON shift_sessions(guild_id,user_id) WHERE ended_at IS NULL;
                CREATE INDEX IF NOT EXISTS shift_member_history ON shift_sessions(guild_id,user_id,started_at);
                CREATE INDEX IF NOT EXISTS shift_archive_start ON shift_sessions(guild_id,started_at);
                CREATE INDEX IF NOT EXISTS shift_user_servers ON shift_sessions(user_id,guild_id);
                CREATE TABLE IF NOT EXISTS shift_breaks (
                    id INTEGER PRIMARY KEY AUTOINCREMENT, session_id INTEGER NOT NULL REFERENCES shift_sessions(id) ON DELETE CASCADE,
                    guild_id INTEGER NOT NULL, user_id INTEGER NOT NULL, started_at REAL NOT NULL, ended_at REAL);
                CREATE UNIQUE INDEX IF NOT EXISTS one_active_shift_break ON shift_breaks(session_id) WHERE ended_at IS NULL;
                CREATE INDEX IF NOT EXISTS shift_break_member ON shift_breaks(guild_id,user_id,session_id);
                CREATE TABLE IF NOT EXISTS shift_absences (
                    absence_id TEXT PRIMARY KEY, guild_id INTEGER NOT NULL, user_id INTEGER NOT NULL,
                    session_id INTEGER NOT NULL, break_id INTEGER NOT NULL,
                    resume_on_return INTEGER NOT NULL, ended_at REAL);
                CREATE INDEX IF NOT EXISTS shift_absences_live ON shift_absences(guild_id,break_id,ended_at);
                CREATE TABLE IF NOT EXISTS shift_week_closures (
                    guild_id INTEGER NOT NULL, week_start TEXT NOT NULL, week_end TEXT NOT NULL,
                    timezone TEXT NOT NULL, closed_at REAL NOT NULL, PRIMARY KEY(guild_id,week_start));
                CREATE TABLE IF NOT EXISTS shift_week_stats (
                    guild_id INTEGER NOT NULL, week_start TEXT NOT NULL, user_id INTEGER NOT NULL,
                    active_seconds REAL NOT NULL, pause_seconds REAL NOT NULL, completed_count INTEGER NOT NULL,
                    session_count INTEGER NOT NULL, days_json TEXT NOT NULL, PRIMARY KEY(guild_id,week_start,user_id));
                CREATE TABLE IF NOT EXISTS shift_panels (
                    guild_id INTEGER PRIMARY KEY, channel_id INTEGER NOT NULL, message_id INTEGER NOT NULL);
                CREATE TABLE IF NOT EXISTS shift_roles (
                    guild_id INTEGER NOT NULL, role_id INTEGER NOT NULL, PRIMARY KEY(guild_id,role_id));
            """ + shift_logs.SCHEMA)
    async with db.execute("PRAGMA table_info(activity_checks)") as cursor:
        columns={row[1] for row in await cursor.fetchall()}
    if "config_json" not in columns:
        await db.execute("ALTER TABLE activity_checks ADD COLUMN config_json TEXT NOT NULL DEFAULT '{}'")
    await db.commit()


async def team_role_ids(guild_id):
    # Reuse the roles already configured for this server.
    settings = await team_update_store.get_settings(guild_id)
    ids = {int(value) for value in settings.get("team_roles", [])}
    async with teamlist_store.connection() as db:
        ids.update(int(group["role_id"]) for group in await teamlist_store.get_groups(db, guild_id))
    return ids


async def eligible(member):
    async with connection() as db:
        async with db.execute("SELECT role_id FROM shift_roles WHERE guild_id=?", (member.guild.id,)) as cursor:
            ids = {int(row[0]) for row in await cursor.fetchall()}
    ids = ids or await team_role_ids(member.guild.id)
    return not member.bot and any(role.id in ids for role in member.roles)


async def manager(member):
    from utils.owner_commands import is_owner_actor
    from utils import guild_owner
    if is_owner_actor(member) or guild_owner.is_owner(member.guild,member.id) or member.guild_permissions.administrator or member.guild_permissions.manage_guild:
        return True
    settings = await team_update_store.get_settings(member.guild.id)
    return bool(settings.get("enabled") and team_update_store.may_use(settings, member))


async def start_check(guild_id, channel_id, creator_id, title, minutes, roster, language, config=None):
    check_id = uuid.uuid4().hex
    async with lock(guild_id), connection() as db:
        async with db.execute("SELECT COUNT(*) FROM activity_checks WHERE guild_id=? AND state IN ('open','closing')", (guild_id,)) as cursor:
            if (await cursor.fetchone())[0] >= 3:
                raise ValueError("Es können höchstens drei Aktivitäts-Checks gleichzeitig laufen.")
        now = time.time()
        await db.execute("INSERT INTO activity_checks (id,guild_id,channel_id,message_id,creator_id,title,deadline,state,created_at,language,config_json) VALUES (?,?,?,NULL,?,?,?,'open',?,?,?)", (check_id,guild_id,channel_id,creator_id,title,now + minutes*60,now,language,json.dumps(config or {})))
        await db.executemany("INSERT INTO activity_members VALUES (?,?,NULL)", [(check_id, user_id) for user_id in roster])
        await db.commit()
    return check_id


async def get_check(check_id=None, *, message_id=None):
    async with connection() as db:
        if message_id is not None:
            query, params = "SELECT * FROM activity_checks WHERE message_id=?", (message_id,)
        else:
            query, params = "SELECT * FROM activity_checks WHERE id=?", (check_id,)
        async with db.execute(query, params) as cursor:
            row = await cursor.fetchone()
        return dict(row) if row else None


async def confirm(check_id, guild_id, user_id):
    async with lock(guild_id), connection() as db:
        async with db.execute("SELECT state,deadline FROM activity_checks WHERE id=? AND guild_id=?", (check_id,guild_id)) as cursor:
            check = await cursor.fetchone()
        if check is None or check["state"] != "open" or check["deadline"] <= time.time():
            raise ValueError("Dieser Aktivitäts-Check ist bereits beendet.")
        async with db.execute("SELECT responded_at FROM activity_members WHERE check_id=? AND user_id=?", (check_id,user_id)) as cursor:
            member = await cursor.fetchone()
        if member is None:
            raise ValueError("Du gehörst nicht zur Teilnehmerliste dieses Checks.")
        if member[0] is not None:
            return False
        await db.execute("UPDATE activity_members SET responded_at=? WHERE check_id=? AND user_id=?", (time.time(),check_id,user_id))
        await db.commit()
        return True


async def result(check_id):
    async with connection() as db:
        async with db.execute("SELECT user_id,responded_at FROM activity_members WHERE check_id=? ORDER BY user_id", (check_id,)) as cursor:
            rows = await cursor.fetchall()
    return ([row[0] for row in rows if row[1] is not None], [row[0] for row in rows if row[1] is None])


async def set_shift(member, active):
    guild_id = member.guild.id
    eligible_member = await eligible(member) if active else False
    async with lock(guild_id), connection() as db:
        await db.execute("BEGIN IMMEDIATE")
        async with db.execute("SELECT id,started_at FROM shift_sessions WHERE guild_id=? AND user_id=? AND ended_at IS NULL", (guild_id, member.id)) as cursor:
            current = await cursor.fetchone()
        if active:
            if current:
                return False, current["started_at"]
            if not eligible_member:
                raise ValueError("Nur Mitglieder der konfigurierten Teamrollen können eine Schicht starten.")
            now = time.time()
            cursor = await db.execute("INSERT INTO shift_sessions(guild_id,user_id,started_at) VALUES (?,?,?)", (guild_id,member.id,now))
            await shift_logs.session_event(db,cursor.lastrowid,"shift_start",now)
        else:
            if current is None:
                return False, None
            now = current["started_at"]
            await _finish_shift(db, current, time.time())
        await db.commit()
        return True, now


async def _finish_shift(db, current, now, *, reason="manual"):
    ended = max(float(current["started_at"]), now)
    pause = await db.execute("UPDATE shift_breaks SET ended_at=MAX(started_at,?) WHERE session_id=? AND ended_at IS NULL", (ended,current["id"]))
    if pause.rowcount:
        await shift_logs.session_event(db,current["id"],"break_end",ended,reason=reason if reason in {"left","role_lost"} else "shift_end")
    cursor = await db.execute("UPDATE shift_sessions SET ended_at=? WHERE id=? AND ended_at IS NULL", (ended,current["id"]))
    if cursor.rowcount:
        await shift_logs.session_event(db,current["id"],"shift_end",ended,reason=reason)


async def end_shift(guild_id, user_id, *, reason="left"):
    """Also used when a member leaves, so an open break always closes with it."""
    async with lock(guild_id), connection() as db:
        await db.execute("BEGIN IMMEDIATE")
        current = await (await db.execute("SELECT id,started_at FROM shift_sessions WHERE guild_id=? AND user_id=? AND ended_at IS NULL", (guild_id,user_id))).fetchone()
        if current:
            await _finish_shift(db,current,time.time(),reason=reason)
        await db.commit()


async def set_pause(guild_id, user_id, active):
    async with lock(guild_id), connection() as db:
        await db.execute("BEGIN IMMEDIATE")
        session = await (await db.execute("SELECT id,started_at FROM shift_sessions WHERE guild_id=? AND user_id=? AND ended_at IS NULL", (guild_id,user_id))).fetchone()
        if not session:
            raise ValueError("Starte zuerst eine Schicht.")
        pause = await (await db.execute("SELECT id,started_at FROM shift_breaks WHERE session_id=? AND ended_at IS NULL", (session["id"],))).fetchone()
        if bool(pause) == bool(active):
            return False
        now = max(time.time(), float(session["started_at"]))
        if active:
            await db.execute("INSERT INTO shift_breaks(session_id,guild_id,user_id,started_at) VALUES (?,?,?,?)", (session["id"],guild_id,user_id,now))
        else:
            await db.execute("UPDATE shift_breaks SET ended_at=MAX(started_at,?) WHERE id=? AND ended_at IS NULL", (now,pause["id"]))
        await shift_logs.session_event(db,session["id"],"break_start" if active else "break_end",now)
        await db.commit()
        return True


async def active_shifts(guild_id):
    async with connection() as db:
        async with db.execute("SELECT s.user_id,s.started_at,b.started_at AS paused_at,a.absence_id FROM shift_sessions s LEFT JOIN shift_breaks b ON b.session_id=s.id AND b.ended_at IS NULL LEFT JOIN shift_absences a ON a.break_id=b.id AND a.ended_at IS NULL WHERE s.guild_id=? AND s.ended_at IS NULL ORDER BY s.started_at,s.user_id", (guild_id,)) as cursor:
            return [dict(row) for row in await cursor.fetchall()]


async def clear_shift_data(guild_id):
    """Erase this guild's shift records atomically, without end events or notices.

    Settings, panels, team roles and weekly targets remain configured. Planning
    records belonging to other modules (support, absences, moderation) survive.
    The outbox lock also drains any delivery already in flight before erasure.
    """
    from utils import operations_store

    async with shift_logs._delivery_lock, lock(guild_id), operations_store.connection(write=True) as db:
        active = await (await db.execute(
            "SELECT COUNT(*),COUNT(b.id) FROM shift_sessions s LEFT JOIN shift_breaks b "
            "ON b.session_id=s.id AND b.ended_at IS NULL "
            "WHERE s.guild_id=? AND s.ended_at IS NULL", (guild_id,)
        )).fetchone()
        counts = {"active": active[0], "paused": active[1]}
        # Bookings and their audit entries must be removed before their slots.
        shift_items = "SELECT id FROM operation_items WHERE guild_id=? AND kind IN ('shift_slot','swap','handover')"
        shift_bookings = "SELECT id FROM operation_bookings WHERE guild_id=? AND slot_id IN (" + shift_items + ")"
        audit = await db.execute(
            "DELETE FROM operation_audit WHERE guild_id=? AND (item_id IN (" + shift_items + ") "
            "OR item_id IN (" + shift_bookings + "))", (guild_id, guild_id, guild_id, guild_id)
        )
        counts["planning_audit"] = audit.rowcount
        bookings = await db.execute(
            "DELETE FROM operation_bookings WHERE guild_id=? AND slot_id IN (" + shift_items + ")",
            (guild_id, guild_id)
        )
        counts["bookings"] = bookings.rowcount
        items = await db.execute(
            "DELETE FROM operation_items WHERE guild_id=? AND kind IN ('shift_slot','swap','handover')",
            (guild_id,)
        )
        counts["planning"] = items.rowcount
        await db.execute("DELETE FROM shift_absences WHERE guild_id=?", (guild_id,))
        for table, key in (
            ("shift_breaks", "breaks"), ("shift_sessions", "sessions"),
            ("shift_week_stats", "weekly_stats"), ("shift_week_closures", "weekly_archives"),
            ("shift_log_events", "pending_logs"),
        ):
            cursor = await db.execute(f"DELETE FROM {table} WHERE guild_id=?", (guild_id,))
            counts[key] = cursor.rowcount
        return counts


def error_text(error, language):
    text=str(error)
    if str(language).startswith("de"):
        return text
    return {
        "Das Modul ist deaktiviert.": "This module is disabled.",
        "Starte zuerst eine Schicht.": "Start a shift first.",
        "Bitte einen vorhandenen Textkanal auswählen.": "Please select an existing text channel.",
        "Die Teilnehmer konnten nicht vollständig geladen werden. Bitte erneut versuchen; es wurde kein Check gestartet.": "Could not load all participants. Please try again; no check was started.",
        "Statusrollen müssen unter der Bot-Rolle stehen und dürfen keine verwalteten Rollen sein.": "Status roles must be below the bot role and cannot be managed roles.",
        "Der Bot benötigt Rollen verwalten für die Statusrollen.": "The bot needs Manage Roles for status role assignments.",
        "Bitte mindestens eine Statusrolle auswählen.": "Select at least one status role.",
        "Aktiv- und Inaktiv-Rolle müssen verschieden sein.": "The active and inactive roles must be different.",
        "Der Bot benötigt Kanal ansehen, Nachrichten senden, Links einbetten und Nachrichtenverlauf anzeigen.": "The bot needs View Channel, Send Messages, Embed Links and Read Message History.",
        "Es können höchstens drei Aktivitäts-Checks gleichzeitig laufen.": "Up to three activity checks can run at the same time.",
        "Dieser Aktivitäts-Check ist bereits beendet.": "This activity check has already ended.",
        "Du gehörst nicht zur Teilnehmerliste dieses Checks.": "You are not on this check's participant list.",
        "Nur Mitglieder der konfigurierten Teamrollen können eine Schicht starten.": "Only members with a configured team role can start a shift.",
        "Bitte eine Teamrolle außer @everyone auswählen.": "Please select a team role other than @everyone.",
        "Keine Teammitglieder gefunden. Bitte eine Rolle angeben oder die Teamrollen konfigurieren.": "No team members found. Select a role or configure the team roles first.",
        "Ein Aktivitäts-Check unterstützt höchstens 1000 Teammitglieder.": "An activity check supports up to 1000 team members.",
        "Dieser Check gehört nicht zu diesem Server.": "This check does not belong to this server.",
        "Dieser Check wurde abgebrochen.": "This check was cancelled.",
        "Der Ergebniskanal ist nicht erreichbar.": "The results channel is unavailable.",
        "Die gespeicherte Nachricht gehört nicht diesem Bot.": "The saved message belongs to another bot.",
        "Die Mitgliederliste konnte nicht vollständig geladen werden. Bitte den Server Members Intent prüfen und erneut versuchen.": "Could not load all members. Check Server Members Intent and try again.",
        "Die Mitgliederliste ist noch unvollständig. Bitte später erneut versuchen.": "The member list is still incomplete. Please try again later.",
    }.get(text,text)


DEFAULTS = {
    "activity-check": {"channel_id": None, "role_ids": [], "minutes": 1440, "title": "Team activity", "language": "en",
        "message": "", "result_text": "", "image_url": "", "color": "#83c8a1", "confirm_label": "",
        "result_roles_enabled": False, "active_role_id": None, "inactive_role_id": None},
    "shifts": {"channel_id": None, "log_channel_id": None, "role_ids": [], "title": "On-Shift", "language": "en",
        "message": "", "image_url": "", "color": "#83c8a1", "on_label": "On-Shift", "off_label": "Off-Shift"},
}


async def settings(guild_id, kind):
    async with connection() as db:
        async with db.execute("SELECT settings FROM team_tool_settings WHERE guild_id=? AND kind=?", (guild_id,kind)) as cursor:
            row = await cursor.fetchone()
        config = {**DEFAULTS[kind], **(json.loads(row[0]) if row else {})}
        from utils import guild_locale
        config["language"] = guild_locale.language(guild_id)
        if kind == "shifts":
            async with db.execute("SELECT role_id FROM shift_roles WHERE guild_id=?", (guild_id,)) as cursor:
                config["role_ids"] = [str(item[0]) for item in await cursor.fetchall()]
            if not config["channel_id"]:
                async with db.execute("SELECT channel_id FROM shift_panels WHERE guild_id=?", (guild_id,)) as cursor:
                    panel = await cursor.fetchone()
                config["channel_id"] = str(panel[0]) if panel else None
    return config


async def save_settings(guild_id, kind, config, *, actor_id=None):
    async with lock(guild_id), connection() as db:
        await db.execute("INSERT OR REPLACE INTO team_tool_settings VALUES (?,?,?)", (guild_id,kind,json.dumps(config)))
        if kind == "shifts":
            await db.execute("DELETE FROM shift_roles WHERE guild_id=?", (guild_id,))
            await db.executemany("INSERT INTO shift_roles VALUES (?,?)", [(guild_id,int(role)) for role in config["role_ids"]])
            await shift_logs.queue(db,guild_id,"settings_update",{"actor_id":str(actor_id or "")})
        await db.commit()
    return await settings(guild_id,kind)


def check_config(check):
    try: return json.loads(check.get("config_json") or "{}")
    except (ValueError,TypeError): return {}


async def role_progress(check_id):
    async with connection() as db:
        async with db.execute("SELECT status,COUNT(*) FROM activity_role_actions WHERE check_id=? GROUP BY status",(check_id,)) as cursor:
            return {row[0]:row[1] for row in await cursor.fetchall()}


def validate_status_roles(guild,config):
    if not config.get("result_roles_enabled"): return
    values=[config.get("active_role_id"),config.get("inactive_role_id")]
    if not any(values): raise ValueError("Bitte mindestens eine Statusrolle auswählen.")
    if values[0] and values[0]==values[1]: raise ValueError("Aktiv- und Inaktiv-Rolle müssen verschieden sein.")
    me=guild.me
    if not me or not (me.guild_permissions.administrator or me.guild_permissions.manage_roles):
        raise ValueError("Der Bot benötigt Rollen verwalten für die Statusrollen.")
    for value in values:
        if not value: continue
        role=guild.get_role(int(value))
        if role is None or role.is_default() or role.managed or role>=me.top_role:
            raise ValueError("Statusrollen müssen unter der Bot-Rolle stehen und dürfen keine verwalteten Rollen sein.")

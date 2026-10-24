"""Persistent support settings, weekly hours and in-memory queue state."""
from __future__ import annotations

import json
import time
import threading
from datetime import datetime, timedelta, timezone
from zoneinfo import ZoneInfo
import aiosqlite

DB_PATH = "db/support_queue.db"
MAX_TRACK_SECONDS = 600
SILENCE_SECONDS = 30
PING_COOLDOWN = 120
REMINDER_SECONDS = 300
MAX_REMINDERS = 3
PING_WHEN_STAFF_PRESENT = False
COLUMNS = (
    ("channel_id", "INTEGER"), ("enabled", "INTEGER DEFAULT 0"),
    ("notify_channel_id", "INTEGER"), ("staff_role_id", "INTEGER"),
    ("updated_at", "REAL DEFAULT 0"), ("schedule_enabled", "INTEGER DEFAULT 0"),
    ("timezone", "TEXT DEFAULT 'Europe/Berlin'"), ("opening_hours", "TEXT DEFAULT '{}'"),
    ("volume", "INTEGER DEFAULT 35"), ("audio_open", "TEXT DEFAULT '{}'"),
    ("audio_closed", "TEXT DEFAULT '{}'"), ("panel_channel_id", "INTEGER"),
    ("panel_message_id", "INTEGER"),
    ("language", "TEXT DEFAULT 'en'"),
    ("room_name", "TEXT DEFAULT 'Support'"), ("channel_prefix", "TEXT DEFAULT ''"),
    ("ping_role_id", "INTEGER"), ("duty_only", "INTEGER DEFAULT 0"),
    ("notes_enabled", "INTEGER DEFAULT 0"), ("use_existing_channels", "INTEGER DEFAULT 1"),
    ("support_category_id", "INTEGER"),
    ("show_banner", "INTEGER DEFAULT 1"),
)
JSON_FIELDS = {"opening_hours", "audio_open", "audio_closed"}
# An invalidation epoch, not a TTL cache. Maintenance snapshots must never
# overwrite a newer settings save in this process (API and bot use two loops).
_settings_epoch = 0
_epoch_lock = threading.Lock()


def settings_epoch():
    with _epoch_lock:
        return _settings_epoch


def invalidate_settings():
    global _settings_epoch
    with _epoch_lock:
        _settings_epoch += 1

async def ensure_schema(db):
    await db.execute("CREATE TABLE IF NOT EXISTS support_queue (guild_id INTEGER PRIMARY KEY)")
    async with db.execute("PRAGMA table_info(support_queue)") as c:
        names = {r[1] for r in await c.fetchall()}
    for name, typ in COLUMNS:
        if name not in names:
            try:
                await db.execute(f"ALTER TABLE support_queue ADD COLUMN {name} {typ}")
                if name == "ping_role_id":
                    # Preserve the previous staff-role ping for configured servers.
                    await db.execute("UPDATE support_queue SET ping_role_id=staff_role_id")
            except aiosqlite.OperationalError as exc:
                if "duplicate column name" not in str(exc).lower():
                    raise
    await db.commit()

async def get(db, guild_id):
    async with db.execute("SELECT * FROM support_queue WHERE guild_id = ?", (guild_id,)) as c:
        row = await c.fetchone()
        names = [d[0] for d in c.description]
    return normalize(guild_id, dict(zip(names, row)) if row else {})


def normalize(guild_id, result):
    result = {k: result.get(k) for k, _ in COLUMNS} | {"guild_id": guild_id}
    for name in JSON_FIELDS:
        try:
            result[name] = json.loads(result[name] or "{}")
        except (ValueError, TypeError):
            result[name] = {}
    for name in ("enabled", "schedule_enabled", "duty_only", "notes_enabled"):
        result[name] = bool(result[name])
    result["use_existing_channels"] = result["use_existing_channels"] is None or bool(result["use_existing_channels"])
    result["show_banner"] = result["show_banner"] is None or bool(result["show_banner"])
    result["room_name"] = result["room_name"] or "Support"
    result["channel_prefix"] = result["channel_prefix"] or ""
    result["timezone"] = result["timezone"] or "Europe/Berlin"
    from utils import guild_locale
    result["language"] = guild_locale.language(guild_id)
    result["volume"] = 35 if result["volume"] is None else result["volume"]
    result["updated_at"] = result["updated_at"] or 0
    return result


async def get_many(db, guild_ids):
    """One fresh authoritative read per maintenance cycle, including defaults.

    No persisted cache: direct reads, voice checks and permissions remain fresh.
    Fixed batches also stay within SQLite's parameter limit on large bots.
    """
    ids = list(dict.fromkeys(int(value) for value in guild_ids))
    found = {}
    for start in range(0, len(ids), 500):
        batch = ids[start:start + 500]
        async with db.execute("SELECT * FROM support_queue WHERE guild_id IN (" + ",".join("?" for _ in batch) + ")", batch) as cursor:
            names = [column[0] for column in cursor.description]
            for row in await cursor.fetchall():
                value = dict(zip(names, row))
                found[int(value['guild_id'])] = value
    return {gid: normalize(gid, found.get(gid, {})) for gid in ids}

async def save(db, guild_id, **fields):
    invalidate_settings()
    allowed = {n for n, _ in COLUMNS}
    fields = {k: v for k, v in fields.items() if k in allowed}
    for key in list(fields):
        if key in JSON_FIELDS:
            fields[key] = json.dumps(fields[key], separators=(",", ":"))
        elif key in ("enabled", "schedule_enabled", "duty_only", "notes_enabled", "use_existing_channels", "show_banner"):
            fields[key] = int(bool(fields[key]))
        elif key.endswith("_id"):
            fields[key] = int(fields[key]) if fields[key] else None
    fields["updated_at"] = time.time()
    await db.execute("INSERT OR IGNORE INTO support_queue (guild_id) VALUES (?)", (guild_id,))
    await db.execute(f"UPDATE support_queue SET {', '.join(k + ' = ?' for k in fields)} WHERE guild_id = ?",
                     (*fields.values(), guild_id))
    await db.commit()
    invalidate_settings()
    return await get(db, guild_id)


def banner_customizable(guild_id):
    """This branding setting requires the server's own active Premium entitlement."""
    from utils.feature_gates import can_configure_premium_guild
    return can_configure_premium_guild(guild_id)


def banner_enabled(record):
    return bool(record.get("show_banner", True)) or not banner_customizable(record["guild_id"])

def validate_hours(value):
    if not isinstance(value, dict) or set(value) - set(map(str, range(7))):
        raise ValueError("Die Öffnungszeiten müssen die Wochentage 0 bis 6 enthalten.")
    result = {}
    for day in map(str, range(7)):
        slots = value.get(day, [])
        if not isinstance(slots, list) or len(slots) > 4:
            raise ValueError("Pro Tag sind höchstens vier Zeitfenster möglich.")
        result[day] = []
        for slot in slots:
            if not isinstance(slot, dict):
                raise ValueError("Ungültiges Zeitfenster.")
            start, end = slot.get("start"), slot.get("end")
            def minutes(v, is_end=False):
                if not isinstance(v, str) or len(v) != 5 or v[2] != ":":
                    raise ValueError("Zeiten bitte als HH:MM angeben.")
                h, m = int(v[:2]), int(v[3:])
                if not (0 <= h <= 23 and 0 <= m <= 59) and not (is_end and h == 24 and m == 0):
                    raise ValueError("Ungültige Uhrzeit.")
                return h * 60 + m
            if minutes(start) == minutes(end, True):
                raise ValueError("Beginn und Ende dürfen nicht gleich sein. Für ganztägig 00:00–24:00 wählen.")
            result[day].append({"start": start, "end": end})
    return result

def opening_state(record, now=None):
    now = now or datetime.now(timezone.utc)
    zone = ZoneInfo(record.get("timezone") or "Europe/Berlin")
    if not record.get("schedule_enabled"):
        return {"is_open": True, "next_change": None, "timezone": str(zone)}
    local = now.astimezone(zone)
    intervals = []
    for offset in range(-1, 9):
        day = local.date() + timedelta(days=offset)
        for slot in record.get("opening_hours", {}).get(str(day.weekday()), []):
            start = int(slot["start"][:2]) * 60 + int(slot["start"][3:])
            end = int(slot["end"][:2]) * 60 + int(slot["end"][3:])
            if end <= start:
                end += 1440
            midnight = datetime.combine(day, datetime.min.time(), tzinfo=zone)
            # Wall-clock schedule follows the selected zone, including DST.
            intervals.append(((midnight + timedelta(minutes=start)).timestamp(),
                              (midnight + timedelta(minutes=end)).timestamp()))
    stamp = now.timestamp()
    def opened(t):
        return any(a <= t < b for a, b in intervals)
    active = opened(stamp)
    horizon = datetime.combine(local.date() + timedelta(days=8), datetime.min.time(), tzinfo=zone).timestamp()
    boundaries = sorted({t for pair in intervals for t in pair if stamp < t < horizon})
    change = next((t for t in boundaries if opened(t - .01) != opened(t + .01)), None)
    return {"is_open": active, "next_change": change, "timezone": str(zone)}

_waiting: dict[int, dict[int, float]] = {}

#: guild_id -> Zeitpunkt der letzten Meldung.
_last_ping: dict[int, float] = {}

#: guild_id -> Zahl der bereits geschickten Erinnerungen.
_reminders: dict[int, int] = {}


def mark_waiting(guild_id: int, user_id: int) -> None:
    _waiting.setdefault(guild_id, {})[user_id] = time.time()


def clear_waiting(guild_id: int, user_id: int) -> None:
    if guild_id in _waiting:
        _waiting[guild_id].pop(user_id, None)
        if not _waiting[guild_id]:
            _waiting.pop(guild_id, None)


def waiting(guild_id: int) -> dict[int, float]:
    return dict(_waiting.get(guild_id, {}))


def reset(guild_id: int | None = None) -> None:
    """Alles vergessen -- fuer einen Server oder ueberall.

    Nimmt den Ping-Zustand mit: der naechste Wartende soll sofort
    gemeldet werden und nicht in einem Cooldown haengen, der noch dem
    Vorgaenger galt.
    """
    if guild_id is None:
        _waiting.clear()
        _last_ping.clear()
        _reminders.clear()
        return
    _waiting.pop(guild_id, None)
    _last_ping.pop(guild_id, None)
    _reminders.pop(guild_id, None)


# ── Das Ping-System ──────────────────────────────────────────────────

def may_ping(guild_id: int, *, now: float | None = None) -> bool:
    """Darf jetzt gemeldet werden?

    Einzige Bedingung ist der Cooldown. Er verhindert die Lawine bei
    wackliger Verbindung: wer zweimal hintereinander verbindet, loest
    sonst zwei Meldungen aus.
    """
    jetzt = time.time() if now is None else now
    zuletzt = _last_ping.get(guild_id)
    if zuletzt is None:
        return True
    return (jetzt - zuletzt) >= PING_COOLDOWN


def mark_pinged(guild_id: int, *, now: float | None = None) -> None:
    """Festhalten, dass gerade gemeldet wurde.

    Setzt den Erinnerungszaehler zurueck: die Erinnerungen zaehlen ab
    der letzten Meldung, nicht ab dem Serverstart.
    """
    _last_ping[guild_id] = time.time() if now is None else now
    _reminders[guild_id] = 0


def due_for_reminder(guild_id: int, *, now: float | None = None) -> bool:
    """Ist eine Erinnerung faellig?

    Drei Bedingungen, und alle drei muessen stimmen:
      * es gab ueberhaupt eine erste Meldung
      * seit der letzten sind REMINDER_SECONDS vergangen
      * die Obergrenze ist noch nicht erreicht
    """
    jetzt = time.time() if now is None else now

    zuletzt = _last_ping.get(guild_id)
    if zuletzt is None:
        # Ohne erste Meldung gibt es nichts zu erinnern.
        return False

    if _reminders.get(guild_id, 0) >= MAX_REMINDERS:
        return False

    return (jetzt - zuletzt) >= REMINDER_SECONDS


def mark_reminded(guild_id: int, *, now: float | None = None) -> None:
    """Eine Erinnerung ist raus.

    Der Zeitstempel wird mitgesetzt, damit die naechste Erinnerung
    wieder den vollen Abstand hat -- sonst kaemen nach der ersten alle
    weiteren im Takt der Pruefschleife.
    """
    _reminders[guild_id] = _reminders.get(guild_id, 0) + 1
    _last_ping[guild_id] = time.time() if now is None else now


def reminders_sent(guild_id: int) -> int:
    return _reminders.get(guild_id, 0)

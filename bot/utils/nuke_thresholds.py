"""Optional per-actor rolling Anti-Nuke thresholds; legacy mode stays immediate."""
from collections import OrderedDict
from datetime import datetime, timezone
import logging
import time

import aiosqlite

DB_PATH = "db/anti.db"
ACTIONS = frozenset(("ban", "kick", "prune", "botadd", "serverup", "memup", "chcr", "chdl", "chup", "rlcr", "rlup", "rldl", "meneve", "mngweb"))
DEFAULTS = {"advanced": False, "limit": 2, "window_seconds": 30, "revision": 0}
MAX_BUCKETS = 4096
# Cover a full burst beyond the maximum configurable limit of 100.
AUDIT_LIMIT = 200
MAX_AUDIT_AGE = 30
MAX_EVENTS = AUDIT_LIMIT + 1
_buckets = OrderedDict()
_log = logging.getLogger(__name__)
_last_error = 0.0


async def ensure_schema(db):
    await db.execute("""CREATE TABLE IF NOT EXISTS antinuke_thresholds (
        guild_id INTEGER NOT NULL, action TEXT NOT NULL,
        advanced INTEGER NOT NULL DEFAULT 0 CHECK(advanced IN (0,1)),
        action_limit INTEGER NOT NULL DEFAULT 2 CHECK(action_limit BETWEEN 0 AND 100),
        window_seconds INTEGER NOT NULL DEFAULT 30 CHECK(window_seconds BETWEEN 1 AND 3600),
        revision INTEGER NOT NULL DEFAULT 1,
        PRIMARY KEY(guild_id,action))""")


def _value(row):
    if row is None:
        return dict(DEFAULTS)
    advanced, limit, window, revision = row
    if advanced not in (0, 1) or not 0 <= limit <= 100 or not 1 <= window <= 3600:
        return dict(DEFAULTS)
    return {"advanced": bool(advanced), "limit": int(limit), "window_seconds": int(window), "revision": int(revision)}


async def snapshot(db, guild_id):
    async with db.execute("SELECT action,advanced,action_limit,window_seconds,revision FROM antinuke_thresholds WHERE guild_id=?", (int(guild_id),)) as cursor:
        return {row[0]: _value(row[1:]) for row in await cursor.fetchall()}


async def get(guild_id, action):
    global _last_error
    try:
        async with aiosqlite.connect(DB_PATH) as db:
            async with db.execute("SELECT advanced,action_limit,window_seconds,revision FROM antinuke_thresholds WHERE guild_id=? AND action=?", (int(guild_id), str(action))) as cursor:
                return _value(await cursor.fetchone())
    except Exception as exc:
        # Old installations need no migration before their first dashboard visit.
        if "no such table" not in str(exc) and time.monotonic() - _last_error > 60:
            _last_error = time.monotonic()
            _log.warning("Anti-Nuke threshold unavailable; immediate protection retained (%s)", type(exc).__name__)
        return dict(DEFAULTS)


def reached(guild_id, action, executor_id, *, settings, event_id=None, created_at=None):
    """Allow N matching actions; the N+1st triggers the existing protection.

    Called on the bot loop after all exemptions, before any ban or repair.
    Only short-lived counters are in memory; settings remain persistent.
    """
    key = (int(guild_id), str(action), int(executor_id))
    if not settings["advanced"]:
        _buckets.pop(key, None)
        return True
    now = time.monotonic()
    event_time = now
    if isinstance(created_at, datetime):
        age = (datetime.now(timezone.utc) - created_at.astimezone(timezone.utc)).total_seconds()
        event_time -= max(0, age)
    if now - event_time > MAX_AUDIT_AGE:
        return False
    signature = (settings["revision"], settings["limit"], settings["window_seconds"])
    old = _buckets.get(key)
    previous = old[1] if old and old[0] == signature else []
    # Use the action time, so a delayed gateway/audit response does not hide a burst.
    anchor = max([event_time, *(stamp for stamp, _ in previous)])
    cutoff = anchor - settings["window_seconds"]
    if event_time <= cutoff:
        return False
    _buckets.pop(key, None)
    events = [(stamp, identifier) for stamp, identifier in previous if stamp > cutoff]
    identifier = str(event_id) if event_id is not None else None
    duplicate = identifier is not None and any(value == identifier for _, value in events)
    if not duplicate:
        events.append((event_time, identifier))
    events = sorted(events, key=lambda item: item[0])[-MAX_EVENTS:]
    _buckets[key] = (signature, events, now)
    while _buckets and (len(_buckets) > MAX_BUCKETS or next(iter(_buckets.values()))[2] <= now - 3600):
        _buckets.popitem(last=False)
    return not duplicate and len(events) > settings["limit"]


def webhook_channels(entry):
    def channel_id(container):
        return getattr(getattr(container, "channel", None), "id", None)
    return {getattr(getattr(entry, "target", None), "channel_id", None),
            channel_id(getattr(entry, "extra", None)),
            channel_id(getattr(entry, "before", None)),
            channel_id(getattr(entry, "after", None))} - {None}


async def audit_entry(guild, audit_action, rule, *, target_id=None, channel_id=None):
    """Find a recent matching event during bursts; never reuse one already counted."""
    from datetime import timedelta
    try:
        async for entry in guild.audit_logs(action=audit_action, limit=AUDIT_LIMIT,
                after=datetime.now(timezone.utc)-timedelta(seconds=MAX_AUDIT_AGE), oldest_first=False):
            if target_id is not None and getattr(entry.target, "id", None) != target_id:
                continue
            if channel_id is not None:
                if channel_id not in webhook_channels(entry):
                    continue
            bucket = _buckets.get((guild.id, rule, entry.user.id))
            if bucket and any(identifier == str(entry.id) for _, identifier in bucket[1]):
                continue
            return entry
    except Exception as exc:
        _log.debug("Anti-Nuke audit lookup failed guild=%s action=%s error=%s", guild.id, rule, type(exc).__name__)
    return None


def audit_budget(cog, guild_id, event_name, max_requests, interval, cooldown_duration):
    """The legacy per-cog audit budget, shared without changing its timings."""
    now = datetime.now()
    timestamps = cog.event_limits.setdefault(guild_id, {}).setdefault(event_name, [])
    timestamps.append(now)
    cog.event_limits[guild_id][event_name] = [stamp for stamp in timestamps if (now-stamp).total_seconds() <= interval]
    cooldowns = cog.cooldowns.setdefault(guild_id, {})
    if event_name in cooldowns:
        if (now-cooldowns[event_name]).total_seconds() < cooldown_duration:
            return False
        del cooldowns[event_name]
    if len(cog.event_limits[guild_id][event_name]) > max_requests:
        cooldowns[event_name] = now
        return False
    return True

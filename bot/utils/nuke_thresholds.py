"""How often one person may do something before Anti-Nuke steps in.

Only short-lived counters are kept in memory. The limits themselves are stored
by utils/antinuke_store.py.
"""
from collections import OrderedDict
from datetime import datetime, timezone
import time

DEFAULTS = {"advanced": False, "limit": 2, "window_seconds": 30, "revision": 0}
MAX_BUCKETS = 4096
MAX_EVENTS = 201
# Discord can deliver an entry late. Older ones belong to the past.
MAX_AUDIT_AGE = 60
SCHEMA = """CREATE TABLE IF NOT EXISTS antinuke_thresholds (
    guild_id INTEGER NOT NULL, action TEXT NOT NULL,
    advanced INTEGER NOT NULL DEFAULT 0 CHECK(advanced IN (0,1)),
    action_limit INTEGER NOT NULL DEFAULT 2 CHECK(action_limit BETWEEN 0 AND 100),
    window_seconds INTEGER NOT NULL DEFAULT 30 CHECK(window_seconds BETWEEN 1 AND 3600),
    revision INTEGER NOT NULL DEFAULT 1,
    PRIMARY KEY(guild_id,action))"""
_buckets = OrderedDict()


def value(row) -> dict:
    """One stored row. A damaged one acts on the first change, never on none."""
    if row is None:
        return dict(DEFAULTS)
    advanced, limit, window, revision = row
    if advanced not in (0, 1) or not 0 <= limit <= 100 or not 1 <= window <= 3600:
        return dict(DEFAULTS)
    return {"advanced": bool(advanced), "limit": int(limit), "window_seconds": int(window), "revision": int(revision)}


def age(created_at) -> float:
    if not isinstance(created_at, datetime):
        return 0.0
    return max(0.0, (datetime.now(timezone.utc) - created_at.astimezone(timezone.utc)).total_seconds())


def reached(guild_id, area, person, *, limit, window, revision=0, event_id=None, created_at=None) -> bool:
    """``limit`` actions are allowed, the next one is not. None allows nothing."""
    key = (int(guild_id), str(area), int(person))
    old = age(created_at)
    if old > MAX_AUDIT_AGE:
        return False
    if limit is None:
        _buckets.pop(key, None)
        return True
    now = time.monotonic()
    event_time = now - old
    signature = (revision, limit, window)
    saved = _buckets.pop(key, None)
    previous = saved[1] if saved and saved[0] == signature else []
    # Use the time of the action, so a late delivery does not hide a burst.
    anchor = max([event_time, *(stamp for stamp, _ in previous)])
    events = [item for item in previous if item[0] > anchor - window]
    identifier = str(event_id) if event_id is not None else None
    counts = event_time > anchor - window and not (identifier and any(known == identifier for _, known in events))
    if counts:
        events = sorted([*events, (event_time, identifier)], key=lambda item: item[0])[-MAX_EVENTS:]
    if events:
        _buckets[key] = (signature, events, now)
    while _buckets and (len(_buckets) > MAX_BUCKETS or next(iter(_buckets.values()))[2] <= now - 3600):
        _buckets.popitem(last=False)
    return counts and len(events) > limit

"""Voice connection intervals. Discord names and audio are never stored."""
from __future__ import annotations

from collections import defaultdict
from contextlib import closing
from pathlib import Path
import sqlite3
from typing import NamedTuple

DB_PATH = "db/voice_stats.db"
HOUR = 3_600_000
DAY = 24 * HOUR
RETENTION = 366 * DAY
PERIODS = {"day": DAY, "week": 7 * DAY, "month": 30 * DAY, "year": 365 * DAY}


class Session(NamedTuple):
    user_id: int
    channel_id: int
    start_ms: int
    end_ms: int


def connect():
    return sqlite3.connect(DB_PATH, timeout=5)


def initialize():
    Path(DB_PATH).parent.mkdir(parents=True, exist_ok=True)
    with closing(connect()) as db, db:
        db.execute("""CREATE TABLE IF NOT EXISTS voice_stats_sessions (
            guild_id INTEGER NOT NULL,
            user_id INTEGER NOT NULL,
            channel_id INTEGER NOT NULL,
            start_ms INTEGER NOT NULL,
            end_ms INTEGER NOT NULL,
            PRIMARY KEY (guild_id, user_id, start_ms)
        ) WITHOUT ROWID""")
        db.execute("""CREATE INDEX IF NOT EXISTS voice_stats_guild_window
                      ON voice_stats_sessions(guild_id, end_ms)""")
        db.execute("""CREATE INDEX IF NOT EXISTS voice_stats_user_window
                      ON voice_stats_sessions(guild_id, user_id, end_ms)""")


def checkpoint(rows: list[tuple[int, Session]], cutoff: int | None = None):
    with closing(connect()) as db, db:
        if rows:
            db.executemany("""INSERT INTO voice_stats_sessions VALUES (?, ?, ?, ?, ?)
                              ON CONFLICT(guild_id, user_id, start_ms) DO UPDATE SET
                              end_ms = MAX(end_ms, excluded.end_ms)""",
                           [(guild_id, *row) for guild_id, row in rows])
        if cutoff is not None:
            db.execute("DELETE FROM voice_stats_sessions WHERE end_ms <= ?", (cutoff,))


def summarize(guild_id: int, start: int, end: int, now: int, sessions: tuple[Session, ...],
              user_id: int | None = None, channel_id: int | None = None):
    """Clip intervals to the selected window before counting time or peaks."""
    window = end - start
    step = HOUR if window <= DAY else DAY if window <= 62 * DAY else 7 * DAY
    buckets = [0] * ((window + step - 1) // step)
    channels: dict[int, list[int]] = defaultdict(lambda: [0, 0])
    users: dict[int, list[int]] = defaultdict(lambda: [0, 0])
    changes: dict[int, int] = defaultdict(int)
    live = {(row.user_id, row.start_ms): row for row in sessions}
    recent = []
    total_ms = longest_ms = count = 0

    def add(row: Session):
        nonlocal total_ms, longest_ms, count
        if channel_id is not None and row.channel_id != channel_id:
            return
        left, right = max(start, row.start_ms), min(end, now, row.end_ms)
        if right <= left:
            return
        duration = right - left
        total_ms += duration
        longest_ms = max(longest_ms, duration)
        count += 1
        for stats in (channels[row.channel_id], users[row.user_id]):
            stats[0] += duration
            stats[1] += 1
        if user_id is None:
            changes[left] += 1
            changes[right] -= 1
        else:
            recent.append({"channel_id": str(row.channel_id), "start_ms": left,
                           "end_ms": right, "ms": duration})
        while left < right:
            index = (left - start) // step
            boundary = min(start + (index + 1) * step, right)
            buckets[index] += boundary - left
            left = boundary

    query = """SELECT user_id, channel_id, start_ms, end_ms FROM voice_stats_sessions
               WHERE guild_id = ? AND end_ms > ? AND start_ms < ?"""
    params = [guild_id, start, end]
    if user_id is not None:
        query += " AND user_id = ?"
        params.append(user_id)
    if channel_id is not None:
        query += " AND channel_id = ?"
        params.append(channel_id)
    with closing(connect()) as db:
        for row in map(Session._make, db.execute(query, params)):
            snapshot = live.pop((row.user_id, row.start_ms), None)
            add(snapshot if snapshot is not None and snapshot.end_ms > row.end_ms else row)
    for row in live.values():
        add(row)

    peak = occupied = 0
    peak_at = None
    for instant in sorted(changes):
        occupied += changes[instant]
        if occupied > peak:
            peak, peak_at = occupied, instant

    def ranking(data):
        return [{"id": str(key), "ms": values[0], "sessions": values[1]}
                for key, values in sorted(data.items(), key=lambda pair: (-pair[1][0], pair[0]))]

    return {
        "total_ms": total_ms, "session_count": count, "longest_ms": longest_ms,
        "unique_members": len(users), "peak": peak, "peak_at": peak_at,
        "start_ms": start, "end_ms": end, "step_ms": step,
        "trend": [{"at": start + index * step, "ms": value} for index, value in enumerate(buckets)],
        "channels": ranking(channels), "members": ranking(users) if user_id is None else [],
        "recent": sorted(recent, key=lambda item: -item["end_ms"])[:15],
    }

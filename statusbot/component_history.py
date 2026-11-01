"""Independent component observations and UTC daily availability; no inferred gaps."""
from __future__ import annotations

import time
import history

IDS = ("server", "website", "api", "bot")
STATES = ("operational", "degraded", "down", "maintenance", "unknown")
DAY = 86400


def _connect():
    connection = history._connect()
    if connection is not None:
        connection.execute("""CREATE TABLE IF NOT EXISTS component_samples (
            component TEXT NOT NULL, at REAL NOT NULL, state TEXT NOT NULL,
            latency_ms REAL, PRIMARY KEY (component, at))""")
        connection.commit()
    return connection


def record(components: dict, when: float | None = None) -> None:
    """Heartbeat every five minutes, plus every observed state transition."""
    now = time.time() if when is None else when
    connection = _connect()
    if connection is None:
        return
    try:
        with connection:
            for component in IDS:
                value = components.get(component, {})
                state = value.get("state", "unknown")
                if state not in STATES:
                    continue
                previous = connection.execute(
                    "SELECT at, state FROM component_samples WHERE component=? ORDER BY at DESC LIMIT 1",
                    (component,),
                ).fetchone()
                if previous and previous[1] == state and now - previous[0] < max(30, history.SAMPLE_EVERY):
                    continue
                latency = value.get("latency_ms")
                connection.execute("INSERT OR REPLACE INTO component_samples VALUES (?, ?, ?, ?)",
                                   (component, now, state, latency if isinstance(latency, (int, float)) and latency >= 0 else None))
            connection.execute("DELETE FROM component_samples WHERE at < ?", (now - (history.KEEP_DAYS + 1) * DAY,))
    except Exception as err:
        print(f"[status] component history unavailable ({type(err).__name__})")
    finally:
        connection.close()


def daily(days: int = 30, now: float | None = None) -> dict:
    """Time weighted availability, capped observation lifetime; missing time stays unknown.

    Old state cannot bridge a monitor outage: each observation expires after two
    heartbeat intervals. Today ends now, and UTC boundaries never shift by DST.
    Legacy overall-bot history is deliberately not copied to other components.
    """
    now = time.time() if now is None else now
    days = max(1, min(days, history.KEEP_DAYS))
    today = int(now // DAY) * DAY
    start = today - (days - 1) * DAY
    result = {component: [dict(start=start + i * DAY, end=min(start + (i + 1) * DAY, now),
                             known_seconds=0.0, operational_seconds=0.0, degraded_seconds=0.0,
                             down_seconds=0.0, maintenance_seconds=0.0, latency_ms=None)
                          for i in range(days)] for component in IDS}
    connection = _connect()
    if connection is None:
        return result
    ttl = max(60, history.SAMPLE_EVERY * 2)
    try:
        for component in IDS:
            rows = connection.execute("SELECT at, state, latency_ms FROM component_samples WHERE component=? AND at >= ? AND at <= ? ORDER BY at",
                                      (component, start - ttl, now)).fetchall()
            latencies = [[0.0, 0.0] for _ in range(days)]
            for index, (at, state, latency) in enumerate(rows):
                if state not in STATES or state == "unknown":
                    continue
                end = min(now, at + ttl, rows[index + 1][0] if index + 1 < len(rows) else now)
                left = max(start, at)
                while left < end:
                    bucket_index = int((left - start) // DAY)
                    if not 0 <= bucket_index < days:
                        break
                    bucket = result[component][bucket_index]
                    right = min(end, bucket["end"])
                    duration = max(0, right - left)
                    bucket["known_seconds"] += duration
                    bucket[f"{state}_seconds"] += duration
                    if isinstance(latency, (int, float)) and latency >= 0:
                        latencies[bucket_index][0] += latency * duration
                        latencies[bucket_index][1] += duration
                    left = right
            for bucket, (weighted, seconds) in zip(result[component], latencies):
                bucket["latency_ms"] = round(weighted / seconds) if seconds else None
    except Exception as err:
        print(f"[status] daily history unavailable ({type(err).__name__})")
    finally:
        connection.close()
    return result

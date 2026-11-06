"""Shift accounting in UTC seconds, split on Europe/Berlin calendar boundaries."""
from __future__ import annotations

import asyncio
from collections import defaultdict
from datetime import date, datetime, time as day_time, timedelta
import json
import time
from zoneinfo import ZoneInfo

from utils import team_operations as store

ZONE = ZoneInfo("Europe/Berlin")


def monday(timestamp):
    day = datetime.fromtimestamp(timestamp, ZONE).date()
    return day - timedelta(days=day.weekday())


def midnight(day):
    return datetime.combine(day, day_time.min, ZONE).timestamp()


def overlap(start, end, lower, upper):
    return max(0., min(end,upper)-max(start,lower))


def intervals(session, pauses, now):
    start = float(session["started_at"])
    end = max(start,min(now,float(session["ended_at"]))) if session["ended_at"] is not None else max(start,now)
    # Merge intervals defensively so imported/old overlapping breaks cannot
    # subtract the same second twice. Clamp them to the session itself.
    merged = []
    for pause in sorted(pauses,key=lambda row: row["started_at"]):
        left = max(start,float(pause["started_at"]))
        right = min(end,float(pause["ended_at"]) if pause["ended_at"] is not None else end)
        if right <= left:
            continue
        if merged and left <= merged[-1][1]:
            merged[-1] = (merged[-1][0],max(right,merged[-1][1]))
        else:
            merged.append((left,right))
    return start,end,merged


def summarize(sessions, pauses, now, week):
    grouped = defaultdict(list)
    for pause in pauses:
        grouped[pause["session_id"]].append(pause)
    days = [{"date": (week+timedelta(days=i)).isoformat(), "active_seconds": 0., "pause_seconds": 0.} for i in range(7)]
    bounds = [(midnight(week+timedelta(days=i)),midnight(week+timedelta(days=i+1))) for i in range(7)]
    lower,upper = bounds[0][0],bounds[-1][1]
    total_active = total_pause = 0.
    completed = week_completed = week_sessions = 0
    current = None
    history = []
    for session in sessions:
        start,end,breaks = intervals(session,grouped[session["id"]],now)
        pause_seconds = sum(right-left for left,right in breaks)
        active_seconds = max(0.,end-start-pause_seconds)
        total_active += active_seconds
        total_pause += pause_seconds
        finished = session["ended_at"] is not None and float(session["ended_at"]) <= now
        completed += int(finished)
        week_completed += int(finished and lower <= float(session["ended_at"]) < upper)
        week_sessions += int(start < upper and end > lower)
        entry = {"id": session["id"], "started_at": start, "ended_at": session["ended_at"],
                 "active_seconds": active_seconds, "pause_seconds": pause_seconds, "elapsed_seconds": end-start}
        history.append(entry)
        if session["ended_at"] is None:
            running_pause = next((p for p in grouped[session["id"]] if p["ended_at"] is None),None)
            current = {**entry, "status": "paused" if running_pause else "on",
                       "paused_at": running_pause["started_at"] if running_pause else None,
                       "absence_id": running_pause.get("absence_id") if running_pause else None,
                       "current_pause_seconds": max(0.,now-running_pause["started_at"]) if running_pause else 0.}
        for day,(left,right) in zip(days,bounds):
            paused = sum(overlap(a,b,left,right) for a,b in breaks)
            day["pause_seconds"] += paused
            day["active_seconds"] += max(0.,overlap(start,end,left,right)-paused)
    return {"total_active_seconds": total_active, "total_pause_seconds": total_pause,
            "completed_count": completed, "current": current,
            "week": {"start": week.isoformat(), "end": (week+timedelta(days=7)).isoformat(),
                     "active_seconds": sum(d["active_seconds"] for d in days),
                     "pause_seconds": sum(d["pause_seconds"] for d in days),
                     "completed_count": week_completed,"session_count": week_sessions,"days": days},
            "history": sorted(history,key=lambda row: (row["started_at"],row["id"]),reverse=True)}


async def _read(db, guild_id, user_id=None):
    suffix,params = (" AND user_id=?",(guild_id,user_id)) if user_id is not None else ("",(guild_id,))
    sessions = [dict(row) for row in await (await db.execute("SELECT * FROM shift_sessions WHERE guild_id=?"+suffix,params)).fetchall()]
    pauses = [dict(row) for row in await (await db.execute("SELECT b.*,a.absence_id FROM shift_breaks b LEFT JOIN shift_absences a ON a.break_id=b.id AND a.ended_at IS NULL WHERE b.guild_id=?"+suffix.replace("user_id", "b.user_id"),params)).fetchall()]
    return sessions,pauses


async def statistics(guild_id,user_id,*,page=0,week_start=None):
    async with store.connection() as db:
        await db.execute("BEGIN")
        now = time.time()
        week = date.fromisoformat(week_start) if week_start else monday(now)
        if week.weekday() != 0 or week > monday(now):
            raise ValueError("Bitte eine begonnene Woche ab Montag auswählen.")
        sessions,pauses = await _read(db,guild_id,user_id)
        archived = await (await db.execute("SELECT * FROM shift_week_stats WHERE guild_id=? AND user_id=? AND week_start=?",(guild_id,user_id,week.isoformat()))).fetchone()
        closed = await (await db.execute("SELECT closed_at FROM shift_week_closures WHERE guild_id=? AND week_start=?",(guild_id,week.isoformat()))).fetchone()
        archives = [dict(row) for row in await (await db.execute("SELECT week_start AS start,week_end AS end,closed_at FROM shift_week_closures WHERE guild_id=? ORDER BY week_start DESC",(guild_id,))).fetchall()]
    result = await asyncio.to_thread(summarize,sessions,pauses,now,week)
    if closed:
        result["week"] = {"start": week.isoformat(),"end": (week+timedelta(days=7)).isoformat(),
                          "active_seconds": archived["active_seconds"] if archived else 0.,
                          "pause_seconds": archived["pause_seconds"] if archived else 0.,
                          "completed_count": archived["completed_count"] if archived else 0,
                          "session_count": archived["session_count"] if archived else 0,
                          "days": json.loads(archived["days_json"]) if archived else [{"date": (week+timedelta(days=i)).isoformat(),"active_seconds": 0.,"pause_seconds": 0.} for i in range(7)]}
    result["week"]["archived"] = bool(closed)
    result["week"]["started_at"] = midnight(week)
    result["week"]["ends_at"] = midnight(week+timedelta(days=7))
    result["week"]["closed_at"] = closed[0] if closed else None
    result.update(user_id=str(user_id),timezone=ZONE.key,as_of=now,archives=archives,
                  history_count=len(result["history"]),page=page)
    result["history"] = result["history"][page*15:(page+1)*15]
    return result


def _weekly_rows(sessions,pauses,now,week):
    members = defaultdict(list)
    breaks = defaultdict(list)
    lower,upper = midnight(week),midnight(week+timedelta(days=7))
    selected = set()
    for row in sessions:
        if row["started_at"] < upper and row["started_at"] <= now and (row["ended_at"] is None or row["ended_at"] >= lower):
            members[row["user_id"]].append(row)
            selected.add(row["id"])
    for row in pauses:
        if row["session_id"] in selected:
            breaks[row["user_id"]].append(row)
    return [(uid,summarize(rows,breaks[uid],now,week)["week"]) for uid,rows in members.items()]


async def archive_due(guild_id):
    """Idempotent complete-week snapshots; catch up after downtime in batches."""
    now = time.time()
    current_week = monday(now)
    async with store.lock(guild_id),store.connection() as db:
        await db.execute("BEGIN IMMEDIATE")
        first = (await (await db.execute("SELECT MIN(started_at) FROM shift_sessions WHERE guild_id=?",(guild_id,))).fetchone())[0]
        if first is None:
            return
        latest = (await (await db.execute("SELECT MAX(week_start) FROM shift_week_closures WHERE guild_id=?",(guild_id,))).fetchone())[0]
        week = date.fromisoformat(latest)+timedelta(days=7) if latest else monday(first)
        if week >= current_week:
            return
        sessions,pauses = await _read(db,guild_id)
        for _ in range(52):
            if week >= current_week:
                break
            # Always clip open shifts/breaks at the old week's final instant.
            rows = await asyncio.to_thread(_weekly_rows,sessions,pauses,midnight(week+timedelta(days=7)),week)
            await db.executemany("INSERT OR IGNORE INTO shift_week_stats VALUES (?,?,?,?,?,?,?,?)",
                [(guild_id,week.isoformat(),uid,w["active_seconds"],w["pause_seconds"],w["completed_count"],w["session_count"],json.dumps(w["days"])) for uid,w in rows if w["session_count"] or w["completed_count"]])
            await db.execute("INSERT OR IGNORE INTO shift_week_closures VALUES (?,?,?,?,?)",(guild_id,week.isoformat(),(week+timedelta(days=7)).isoformat(),ZONE.key,now))
            from utils import shift_logs
            await shift_logs.queue(db,guild_id,"week_archive",{"start":midnight(week),"end":midnight(week+timedelta(days=7))},at=now)
            week += timedelta(days=7)
        await db.commit()


async def team_statistics(guild_id,week_start=None):
    async with store.connection() as db:
        await db.execute("BEGIN")
        now = time.time()
        week = date.fromisoformat(week_start) if week_start else monday(now)
        if week.weekday() != 0 or week > monday(now):
            raise ValueError("Bitte eine begonnene Woche ab Montag auswählen.")
        closed = await (await db.execute("SELECT closed_at FROM shift_week_closures WHERE guild_id=? AND week_start=?",(guild_id,week.isoformat()))).fetchone()
        if closed:
            rows = [dict(row) for row in await (await db.execute("SELECT user_id,active_seconds,pause_seconds,completed_count,session_count FROM shift_week_stats WHERE guild_id=? AND week_start=?",(guild_id,week.isoformat()))).fetchall()]
        else:
            sessions,pauses = await _read(db,guild_id)
            rows = [{"user_id": uid, **{key:w[key] for key in ("active_seconds","pause_seconds","completed_count","session_count")}} for uid,w in await asyncio.to_thread(_weekly_rows,sessions,pauses,now,week) if w["session_count"] or w["completed_count"]]
    return {"start":week.isoformat(),"end":(week+timedelta(days=7)).isoformat(),"archived":bool(closed),"as_of":now,
            "members":[{**row,"user_id":str(row["user_id"])} for row in sorted(rows,key=lambda row:(-row["active_seconds"],row["user_id"]))]}


def duration(seconds,language="en"):
    minutes = max(0,int(seconds))//60
    return f"{minutes//60} Std. {minutes%60} Min." if str(language).startswith("de") else f"{minutes//60} hr {minutes%60} min"

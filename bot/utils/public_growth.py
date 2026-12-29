"""Aggregate public counters and daily snapshots without private guild data."""
from __future__ import annotations
import asyncio
from datetime import datetime, timezone
import os
import sqlite3
import time
from utils import command_stats, db_paths

DB_PATH = "db/growth.db"
TEAM_IDS = ("1303627964734246944", "1033826242270609449")

def count(query, params=()):
    path = "db/admin_config.db"
    if not os.path.isfile(path): return 0
    try:
        with sqlite3.connect(f"file:{path}?mode=ro",uri=True,timeout=2) as db:
            return int(db.execute(query,params).fetchone()[0] or 0)
    except sqlite3.Error as exc:
        return 0 if "no such table" in str(exc).lower() else None

def save_and_read(metrics):
    now = int(time.time()); today = datetime.now(timezone.utc).date().isoformat()
    db_paths.ensure_parent(DB_PATH)
    with sqlite3.connect(DB_PATH,timeout=5) as db:
        db.row_factory = sqlite3.Row
        db.execute("CREATE TABLE IF NOT EXISTS growth_snapshots(day TEXT PRIMARY KEY,captured_at INTEGER NOT NULL,servers INTEGER NOT NULL,users INTEGER NOT NULL)")
        if not db.execute("SELECT 1 FROM growth_snapshots LIMIT 1").fetchone() and os.path.isfile("db/admin_config.db"):
            try:
                with sqlite3.connect("file:db/admin_config.db?mode=ro",uri=True,timeout=2) as old:
                    for captured, servers, users in old.execute("SELECT captured_at,servers,users FROM admin_metric_snapshots ORDER BY captured_at"):
                        date = datetime.fromtimestamp(captured,timezone.utc).date().isoformat()
                        db.execute("INSERT OR REPLACE INTO growth_snapshots VALUES(?,?,?,?)",(date,captured,servers,users))
            except sqlite3.Error: pass
        # Every page view used to save today's row again. Ten minutes are enough.
        saved = db.execute("SELECT captured_at FROM growth_snapshots WHERE day=?", (today,)).fetchone()
        if not saved or now-int(saved["captured_at"]) >= 600:
            db.execute("INSERT OR REPLACE INTO growth_snapshots VALUES(?,?,?,?)", (today,now,metrics["servers"],metrics["users"]))
        rows = [dict(row) for row in db.execute("SELECT * FROM growth_snapshots ORDER BY day")]
    since = now-30*86400
    team = [{"id": user_id, "actions": count("SELECT COUNT(*) FROM admin_audit_log WHERE actor=? AND created_at>=?",(user_id,since))} for user_id in TEAM_IDS]
    return {"mode": "live", "captured_at": now, "metrics": metrics, "history": rows, "team": team}

async def overview(bot):
    if not bot.is_ready():
        raise RuntimeError("Growth counters are not ready yet.")
    try: actions = await command_stats.total_uses(strict=True)
    except Exception: actions = None
    # Main fleet totals include guilds temporarily delegated to custom bots.
    guilds = getattr(getattr(bot, "_connection", None), "guilds", bot.guilds)
    metrics = {"servers": len(guilds), "users": sum(g.member_count or 0 for g in guilds),
               "shards": len(getattr(bot,"shards",{}) or {}) or 1,
               "accounts": await asyncio.to_thread(count,"SELECT COUNT(*) FROM dashboard_logins"),
               "actions": actions,
               "panel_actions": await asyncio.to_thread(count,"SELECT COUNT(*) FROM admin_audit_log")}
    return await asyncio.to_thread(save_and_read,metrics)

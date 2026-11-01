"""Main-bot metrics. Guild reports only read counts, never message contents."""
from __future__ import annotations
import asyncio
from contextlib import closing
import math
import os
import sqlite3
import time
from pathlib import Path


def guild_records(guild_id):
    entries = []
    unavailable = 0
    deadline = time.monotonic() + 5
    for path in sorted(Path('db').glob('*.db')):
        if time.monotonic() >= deadline:
            unavailable += 1
            continue
        try:
            with closing(sqlite3.connect(f'{path.resolve().as_uri()}?mode=ro', uri=True, timeout=1)) as db:
                db.set_progress_handler(lambda: int(time.monotonic() >= deadline), 10000)
                for (table,) in db.execute("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'"):
                    quoted = '"' + table.replace('"', '""') + '"'
                    columns = {row[1] for row in db.execute(f'PRAGMA table_info({quoted})')}
                    if 'guild_id' not in columns:
                        continue
                    count = db.execute(f'SELECT COUNT(*) FROM {quoted} WHERE guild_id=?', (guild_id,)).fetchone()[0]
                    if count:
                        entries.append({'table': table, 'count': count})
        except sqlite3.Error:
            unavailable += 1
    return {'entries': entries, 'total': sum(row['count'] for row in entries), 'unavailable_databases': unavailable}


async def overview(bot):
    import psutil
    from utils import command_stats, public_growth
    process = psutil.Process(os.getpid())
    try:
        actions = await command_stats.total_uses(strict=True)
    except Exception:
        actions = None
    latency = bot.latency
    guilds = getattr(getattr(bot, '_connection', None), 'guilds', bot.guilds)
    return {
        'servers': len(guilds), 'users': sum(g.member_count or 0 for g in guilds),
        'shards': len(getattr(bot, 'shards', {}) or {}) or 1,
        'actions': actions, 'discord_latency_ms': round(latency * 1000, 1) if math.isfinite(latency) else None,
        'cpu_threads': psutil.cpu_count(), 'memory_mb': round(process.memory_info().rss / 1024**2, 2),
        'uptime_seconds': max(0, int(time.time() - process.create_time())),
        'accounts': await asyncio.to_thread(public_growth.count, 'SELECT COUNT(*) FROM dashboard_logins'),
        'panel_actions': await asyncio.to_thread(public_growth.count, 'SELECT COUNT(*) FROM admin_audit_log'),
        'captured_at': int(time.time()),
    }

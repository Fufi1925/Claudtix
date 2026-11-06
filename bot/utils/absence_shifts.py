"""Durable absence-to-shift bridge; only undo breaks owned by this absence."""
from collections import defaultdict
import logging
import time

from utils import absence_store as absences, team_operations as shifts, shift_logs
from utils.async_locks import CrossLoopLock

_locks = defaultdict(CrossLoopLock)
LOG = logging.getLogger('cloudtix.absence-shifts')


def finished_at(row):
    if row['state'] != 'active':
        return row['ended_at'] if row['ended_at'] is not None else row['ends_at']
    if row['ends_at'] is not None and row['ends_at'] <= time.time():
        return row['ends_at']
    return None


async def mark_absent(row):
    gid, uid = int(row['guild_id']), int(row['user_id'])
    async with shifts.lock(gid), shifts.connection() as db:
        await db.execute('BEGIN IMMEDIATE')
        if await (await db.execute('SELECT 1 FROM shift_absences WHERE absence_id=?', (row['id'],))).fetchone():
            return False
        # Never start a shift. Target the session that was running at check-out,
        # including a session closed while a persisted job was waiting to retry.
        session = await (await db.execute(
            'SELECT * FROM shift_sessions WHERE guild_id=? AND user_id=? AND started_at<=? '
            'AND (ended_at IS NULL OR ended_at>?) ORDER BY started_at DESC LIMIT 1',
            (gid, uid, row['started_at'], row['started_at']))).fetchone()
        if session is None:
            return False
        at = max(float(session['started_at']), float(row['started_at']))
        end = finished_at(row)
        if session['ended_at'] is not None:
            end = min(end, session['ended_at']) if end is not None else session['ended_at']
        pause = await (await db.execute(
            'SELECT * FROM shift_breaks WHERE session_id=? AND started_at<=? '
            'AND (ended_at IS NULL OR ended_at>?) ORDER BY started_at DESC LIMIT 1',
            (session['id'], at, at))).fetchone()
        owned = pause is None
        if owned:
            later = await (await db.execute(
                'SELECT started_at FROM shift_breaks WHERE session_id=? AND started_at>? ORDER BY started_at LIMIT 1',
                (session['id'], at))).fetchone()
            if later is not None:
                # A later manual pause/override wins; never create overlapping breaks.
                end = min(end, later['started_at']) if end is not None else later['started_at']
            if end is not None:
                end = max(at, end)
            cursor = await db.execute(
                'INSERT INTO shift_breaks(session_id,guild_id,user_id,started_at,ended_at) VALUES(?,?,?,?,?)',
                (session['id'], gid, uid, at, end))
            break_id = cursor.lastrowid
            await shift_logs.session_event(db, session['id'], 'break_start', at, reason='absence')
            if end is not None:
                await shift_logs.session_event(db, session['id'], 'break_end', end, reason='absence_return')
        else:
            break_id = pause['id']
        await db.execute('INSERT INTO shift_absences VALUES(?,?,?,?,?,?,?)',
                         (row['id'], gid, uid, session['id'], break_id, int(owned), end))
        await db.commit()
        return True


async def mark_returned(row):
    gid = int(row['guild_id'])
    async with shifts.lock(gid), shifts.connection() as db:
        await db.execute('BEGIN IMMEDIATE')
        link = await (await db.execute(
            'SELECT * FROM shift_absences WHERE absence_id=? AND guild_id=? AND ended_at IS NULL',
            (row['id'], gid))).fetchone()
        if link is None:
            return False
        at = finished_at(row)
        if at is None:
            return False
        if link['resume_on_return']:
            cursor = await db.execute(
                'UPDATE shift_breaks SET ended_at=MAX(started_at,?) WHERE id=? AND session_id=? AND ended_at IS NULL',
                (at, link['break_id'], link['session_id']))
            if cursor.rowcount:
                await shift_logs.session_event(db, link['session_id'], 'break_end', at, reason='absence_return')
        await db.execute('UPDATE shift_absences SET ended_at=? WHERE absence_id=?', (at, row['id']))
        await db.commit()
        return True


async def sync(bot, gid, *, entry_id=None):
    changed = False
    async with _locks[int(gid)]:
        async with absences.connection() as db:
            jobs = [dict(row) for row in await (await db.execute(
                'SELECT j.id AS job_id,j.event,e.* FROM absence_shift_jobs j '
                'JOIN absence_entries e ON e.id=j.entry_id WHERE j.guild_id=? AND j.done=0 '
                'AND (? IS NULL OR j.entry_id=?) ORDER BY j.id LIMIT 100',
                (str(gid), entry_id, entry_id))).fetchall()]
        if not jobs:
            return False
        enabled = (await absences.settings(gid)).get('sync_shifts', False)
        for row in jobs:
            if row['event'] == 'started':
                if enabled:
                    changed = await mark_absent(row) or changed
            else:
                # A later opt-out must not strand a break this feature created.
                changed = await mark_returned(row) or changed
            async with absences.connection() as db:
                await db.execute('UPDATE absence_shift_jobs SET done=1 WHERE id=? AND guild_id=?', (row['job_id'], str(gid)))
                await db.commit()
    if changed:
        cog = bot.get_cog('TeamOperations')
        guild = bot.get_guild(int(gid))
        if cog is not None and guild is not None:
            try:
                await cog.refresh_panel(guild, force=True)
            except Exception as error:
                LOG.warning('Shift panel refresh pending: guild=%s error=%s', gid, type(error).__name__)
    return changed

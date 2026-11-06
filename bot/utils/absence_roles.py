"""Durable, reversible absence-role assignments, isolated by server/member."""
import asyncio
import time
import threading
from weakref import WeakValueDictionary
import discord
from utils import absence_store as store
from utils.async_locks import CrossLoopLock

_locks=WeakValueDictionary()
_locks_guard=threading.Lock()
ELEVATED = ('administrator','manage_guild','manage_roles','manage_channels',
    'manage_webhooks','manage_messages','manage_threads','manage_events',
    'manage_expressions','manage_nicknames','ban_members','kick_members',
    'moderate_members','mute_members','deafen_members','move_members',
    'mention_everyone','view_audit_log')


def _member_lock(gid,uid):
    # The API and Discord can run on separate OS threads/event loops.
    with _locks_guard:
        key=(str(gid),str(uid))
        guard=_locks.get(key)
        if guard is None:_locks[key]=guard=CrossLoopLock()
        return guard


def role_error(guild,role,*,assign=True):
    if role is None:return 'role_missing'
    if role.is_default() or role.managed:return 'role_managed'
    me=guild.me
    if not me or not (me.guild_permissions.administrator or me.guild_permissions.manage_roles):return 'role_permissions'
    if role >= me.top_role:return 'role_hierarchy'
    if assign and any(getattr(role.permissions,name,False) for name in ELEVATED):return 'role_elevated'
    return ''


def choices(guild):
    return [{'id':str(role.id),'name':role.name} for role in reversed(guild.roles) if not role_error(guild,role)]


async def status(gid):
    async with store.connection() as db:
        rows=await (await db.execute('SELECT detail,count(*) count FROM absence_role_jobs WHERE guild_id=? GROUP BY detail',(str(gid),))).fetchall()
    return {'pending':sum(row['count'] for row in rows),'errors':sorted({row['detail'] for row in rows if row['detail']})}


async def _forget(gid,uid,rid=None):
    async with store.connection() as db:
        await db.execute('DELETE FROM absence_role_assignments WHERE guild_id=? AND user_id=?'+(' AND role_id=?' if rid else ''),
            (str(gid),str(uid),str(rid)) if rid else (str(gid),str(uid)))
        await db.commit()


async def _apply(guild,uid):
    gid=guild.id
    async with store.connection() as db:
        config=await store._settings(db,gid)
        active=await (await db.execute("SELECT 1 FROM absence_entries WHERE guild_id=? AND user_id=? AND state='active' AND (ends_at IS NULL OR ends_at>?)", (str(gid),str(uid),time.time()))).fetchone()
        assigned=await (await db.execute('SELECT role_id,owned FROM absence_role_assignments WHERE guild_id=? AND user_id=?',(str(gid),str(uid)))).fetchall()
    desired=config.get('absent_role_id') if active else None
    problem=''
    if desired:
        problem=role_error(guild,guild.get_role(int(desired)))
        if problem:desired=None
    # Fetch once for pending work. Gateway role caches may lag a prior add/remove.
    try:
        async with asyncio.timeout(10):member=await guild.fetch_member(int(uid))
    except discord.NotFound:
        await _forget(gid,uid)
        return ''
    for record in assigned:
        rid=record['role_id']
        if rid==desired:continue
        role=guild.get_role(int(rid))
        if record['owned'] and role and any(r.id==role.id for r in member.roles):
            error=role_error(guild,role,assign=False)
            if error:return error
            async with asyncio.timeout(10):await member.remove_roles(role,reason='CloudTIX: absence ended or role changed',atomic=True)
        await _forget(gid,uid,rid)
    if desired:
        role=guild.get_role(int(desired))
        existing=next((row for row in assigned if row['role_id']==desired),None)
        present=any(r.id==role.id for r in member.roles)
        # Record ownership BEFORE Discord. A retry after an unconfirmed add
        # must still be able to remove our role on return. Pre-existing roles
        # are explicitly not owned and are never removed by this module.
        owned=existing['owned'] if existing else int(not present)
        async with store.connection() as db:
            await db.execute('INSERT OR REPLACE INTO absence_role_assignments VALUES(?,?,?,?)',(str(gid),str(uid),desired,owned))
            await db.commit()
        if not present:
            # A pre-existing role removed manually is not ours to restore.
            if existing and not owned:return problem
            async with asyncio.timeout(10):await member.add_roles(role,reason='CloudTIX: member marked absent',atomic=True)
    return problem


async def sync(bot,gid,*,user_id=None):
    guild=bot.get_guild(int(gid))
    if not guild:return {}
    async with store.connection() as db:
        rows=await (await db.execute('SELECT * FROM absence_role_jobs WHERE guild_id=? AND next_at<=?'+(' AND user_id=?' if user_id is not None else '')+' ORDER BY next_at,user_id LIMIT 20',
            (str(gid),time.time(),str(user_id)) if user_id is not None else (str(gid),time.time()))).fetchall()
    results={}
    for job in rows:
        uid=job['user_id']
        async with _member_lock(gid,uid):
            # Another worker may already have completed or replaced this job.
            async with store.connection() as db:
                fresh=await (await db.execute('SELECT version FROM absence_role_jobs WHERE guild_id=? AND user_id=?',(str(gid),uid))).fetchone()
            if not fresh or fresh['version']!=job['version']:continue
            try:error=await _apply(guild,uid)
            except discord.Forbidden:error='role_permissions'
            except discord.HTTPException:error='role_discord'
            except TimeoutError:error='role_unconfirmed'
            results[uid]=error
            async with store.connection() as db:
                if error:
                    await db.execute('UPDATE absence_role_jobs SET next_at=?,detail=? WHERE guild_id=? AND user_id=? AND version=?',(time.time()+30,error,str(gid),uid,job['version']))
                else:
                    await db.execute('DELETE FROM absence_role_jobs WHERE guild_id=? AND user_id=? AND version=?',(str(gid),uid,job['version']))
                await db.commit()
    return results

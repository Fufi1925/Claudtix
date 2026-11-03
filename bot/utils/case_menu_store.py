"""Durable, guild-isolated game cases. Unknown reason/duration stay NULL."""
import json
import re
import time
import uuid
from utils import rp_store, rp_parser

DEFAULTS = {'enabled': False, 'channel_id': None, 'kicks': True, 'bans': True,
            'channel_mode': 'combined', 'kick_channel_id': None, 'ban_channel_id': None,
            'dm_kick_text': '', 'dm_ban_text': '', 'enabled_since': 0}
ACTION = {'kicked a player': 'kick', 'banned a player': 'ban', 'spieler gekickt': 'kick',
          'spieler gebannt': 'ban', 'kick': 'kick', 'ban': 'ban'}


def action_type(value):
    # Exact known action labels only: never turn unban, warnings or arbitrary
    # text containing "ban" into an executed punishment.
    return ACTION.get(str(value).strip().casefold())


async def settings(gid):
    async with rp_store.connection() as db:
        row = await (await db.execute('SELECT config FROM case_menu_settings WHERE guild_id=?', (str(gid),))).fetchone()
    return DEFAULTS | (json.loads(row[0]) if row else {})


async def configure(gid, config, actor):
    old = await settings(gid)
    config = {key: config[key] for key in DEFAULTS if key in config and key != 'enabled_since'}
    value = old | config
    if value['enabled'] and (not old['enabled'] or any(value[key]!=old[key] for key in ('channel_id','channel_mode','kick_channel_id','ban_channel_id'))):
        value['enabled_since'] = time.time()
    async with rp_store.connection() as db:
        await db.execute('INSERT INTO case_menu_settings VALUES(?,?) ON CONFLICT(guild_id) DO UPDATE SET config=excluded.config', (str(gid), json.dumps(value)))
        await db.commit()
    await rp_store.audit(gid, actor, 'case_menu_settings')
    return value


async def linked_actor(db, gid, event):
    # Resolve within this guild only. Numeric Roblox IDs take priority over
    # usernames; display names and fuzzy matches are never ownership evidence.
    rid, name = event.get('actor_roblox', ''), event.get('actor_name', '')
    if not rid and not rp_parser.USERNAME.fullmatch(name): return None
    field, value = ('roblox_id', str(rid)) if rid else ('lower(name)', name.lower())
    rows = await (await db.execute(f'''SELECT p.* FROM rp_profiles p WHERE guild_id=? AND {field}=?
        AND NOT EXISTS(SELECT 1 FROM rp_erased e WHERE e.guild_id=p.guild_id AND e.user_id=p.user_id)''',
        (str(gid), value))).fetchall()
    nicknames=await (await db.execute(f'SELECT * FROM nickname_links WHERE guild_id=? AND {field}=?',(str(gid),value))).fetchall()
    if any(row['status'] not in {'manual','self_reported'} for row in rows):return None
    identities={row['user_id'] for row in list(rows)+list(nicknames)}
    if len(identities)!=1:return None
    return dict(nicknames[0]) if nicknames else dict(rows[0])


async def import_events(gid, cid, mid, at, events, config, *, guild=None):
    if not config['enabled'] or at < config['enabled_since']: return 0
    inserted = 0
    async with rp_store.connection() as db:
        await db.execute('BEGIN IMMEDIATE')
        for position, event in enumerate(events):
            action = action_type(event.get('action'))
            if not action or not config['kicks' if action == 'kick' else 'bans']: continue
            profile = await linked_actor(db, gid, event)
            if not profile: continue  # Hard requirement: no Discord link, no case.
            destination = config.get(action+'_channel_id') if config.get('channel_mode','combined')=='separate' else config['channel_id']
            if not destination: continue
            member=guild.get_member(int(profile['user_id'])) if guild and hasattr(guild,'get_member') else None
            discord_name=getattr(member,'name',None)
            if not isinstance(discord_name,str):discord_name=profile.get('discord_name','')
            cursor = await db.execute('''INSERT OR IGNORE INTO case_menu_cases(
                id,guild_id,source_channel,source_message,position,action,actor_id,actor_roblox,actor_name,
                target_roblox,target_name,occurred_at,channel_id,actor_discord_name) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)''',
                (uuid.uuid4().hex,str(gid),str(cid),str(mid),position,action,profile['user_id'],profile['roblox_id'],
                 profile['name'],event.get('target_roblox',''),event.get('target_name',''),at,destination,discord_name))
            inserted += cursor.rowcount
        await db.commit()
    return inserted


async def get(case_id):
    async with rp_store.connection() as db:
        row = await (await db.execute('SELECT * FROM case_menu_cases WHERE id=?', (case_id,))).fetchone()
    return dict(row) if row else None


def details(action, reason, mode=None, days=None, *, no_reason=False):
    if not isinstance(reason, str) or len(reason) > 1500: raise ValueError('reason')
    reason = reason.strip()
    if no_reason: reason = ''
    elif not reason: raise ValueError('reason')
    if action == 'kick': return reason, None, None
    if mode == 'permanent': return reason, 'permanent', None
    if mode != 'days' or not re.fullmatch(r'[0-9]{1,10}', str(days or '')) or not 1 <= int(days) <= 1_000_000_000:
        raise ValueError('duration')
    return reason, 'days', int(days)


async def complete(case_id, actor, reason, mode=None, days=None, *, no_reason=False):
    async with rp_store.connection() as db:
        await db.execute('BEGIN IMMEDIATE')
        row = await (await db.execute('SELECT * FROM case_menu_cases WHERE id=?', (case_id,))).fetchone()
        if not row or row['actor_id'] != str(actor): raise PermissionError('case_owner')
        if row['completed_at']: raise ValueError('already_completed')
        reason, mode, days = details(row['action'], reason, mode, days, no_reason=no_reason)
        await db.execute('''UPDATE case_menu_cases SET reason=?,duration_mode=?,duration_days=?,completed_at=?,
            revision=revision+1,retry_at=0 WHERE id=?''', (reason,mode,days,time.time(),case_id))
        await db.commit()
    return await get(case_id)


async def entries(gid, offset=0):
    async with rp_store.connection() as db:
        rows = await (await db.execute('SELECT * FROM case_menu_cases WHERE guild_id=? ORDER BY occurred_at DESC LIMIT 25 OFFSET ?', (str(gid),offset))).fetchall()
        total = (await (await db.execute('SELECT count(*) FROM case_menu_cases WHERE guild_id=?', (str(gid),))).fetchone())[0]
    return {'items': [dict(row) for row in rows], 'total': total}


async def pending(gid):
    async with rp_store.connection() as db:
        rows = await (await db.execute('''SELECT * FROM case_menu_cases WHERE guild_id=? AND retry_at<=?
            AND (panel_revision<revision OR dm_state='pending' OR (dm_state='sent' AND dm_id IS NOT NULL AND dm_revision<revision))
            ORDER BY retry_at,occurred_at LIMIT 3''', (str(gid),time.time()))).fetchall()
    return [dict(row) for row in rows]


async def delivery(case_id, **values):
    allowed = {'panel_id','dm_id','dm_revision','panel_revision','dm_state','retry_at','delivery_error'}
    if not values or set(values)-allowed: raise ValueError('Invalid delivery update')
    async with rp_store.connection() as db:
        await db.execute('UPDATE case_menu_cases SET '+','.join(key+'=?' for key in values)+' WHERE id=?', (*values.values(),case_id))
        await db.commit()

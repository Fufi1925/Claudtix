"""Live, guild-scoped identity sources. Structured trust is not ownership proof."""
import hashlib
import json
import time
from utils import rp_store as store


async def profiles(gid, allowed=None):
    async with store.connection() as db:
        saved=[dict(r) for r in await (await db.execute('SELECT * FROM rp_profiles WHERE guild_id=?',(str(gid),))).fetchall()]
        links=[dict(r) for r in await (await db.execute('SELECT * FROM nickname_links WHERE guild_id=?',(str(gid),))).fetchall()]
        erased={r[0] for r in await (await db.execute('SELECT user_id FROM rp_erased WHERE guild_id=?',(str(gid),))).fetchall()}
    result={p['user_id']:p|{'source_type':'manual' if p['status']=='manual' else 'control'} for p in saved
            if p['user_id'] not in erased and (allowed is None or p['status']=='manual' or p['channel_id'] in allowed)}
    for link in links:
        uid=link['user_id']
        if uid in erased:continue
        previous=result.get(uid)
        if previous and previous['status']=='manual':
            if previous['roblox_id']!=link['roblox_id']:previous['nickname_conflict']=True
            continue
        result[uid]=link|dict(status='nicknames',source_type='nicknames',channel_id='',message_id='',submitted_display_name='')
    owners={}
    for p in result.values():owners.setdefault(p['roblox_id'],[]).append(p)
    for rows in owners.values():
        if len(rows)>1:
            for p in rows:
                if p['status']!='manual':p['status']='conflict'
                else:p['nickname_conflict']=True
    return sorted(result.values(),key=lambda p:p['user_id'])


async def page(gid,limit=25,offset=0,query=''):
    rows=await profiles(gid)
    if query:
        value=query.casefold()
        rows=[p for p in rows if any(value in str(p.get(k,'')).casefold() for k in ('user_id','roblox_id','name','display_name','discord_name'))]
    rows.sort(key=lambda p:(-p['updated_at'],p['user_id']))
    items=rows[offset:offset+limit]
    ids=[p['user_id'] for p in items if p['status']=='conflict']
    if ids:
        async with store.connection() as db:
            claims=await (await db.execute('SELECT * FROM (SELECT *,ROW_NUMBER() OVER (PARTITION BY user_id ORDER BY at DESC) AS rn FROM rp_claims WHERE guild_id=? AND user_id IN ('+','.join('?' for _ in ids)+')) WHERE rn<=5',(str(gid),*ids))).fetchall()
        for item in items:
            if item['status']=='conflict':item['claims']=[dict(c) for c in claims if c['user_id']==item['user_id']]
    return {'items':items,'total':len(rows)}


async def status(gid):
    async with store.connection() as db:
        row=await (await db.execute("SELECT * FROM rp_integrations WHERE guild_id=? AND key='nicknames'",(str(gid),))).fetchone()
        count=(await (await db.execute('SELECT count(*) FROM nickname_links n WHERE guild_id=? AND NOT EXISTS (SELECT 1 FROM rp_erased e WHERE e.guild_id=n.guild_id AND e.user_id=n.user_id)',(str(gid),))).fetchone())[0]
    return dict(key='nicknames',state=row['state'] if row else 'ready',checked_at=row['checked_at'] if row else 0,
                count=count,conflicts=row['conflicts'] if row else 0,trusted=True,ownership_verified=False)


async def sync(gid):
    # No network/history access: the confirmed registry is already structured.
    # Read and commit under one transaction so a concurrent change cannot be
    # overwritten from queued back to synced using an older snapshot.
    async with store.connection() as db:
        await db.execute('BEGIN IMMEDIATE')
        rows=await (await db.execute('''SELECT n.user_id,n.roblox_id,n.updated_at,p.status,p.roblox_id AS saved_id
            FROM nickname_links n LEFT JOIN rp_profiles p ON p.guild_id=n.guild_id AND p.user_id=n.user_id
            WHERE n.guild_id=? AND NOT EXISTS (SELECT 1 FROM rp_erased e WHERE e.guild_id=n.guild_id AND e.user_id=n.user_id)''',(str(gid),))).fetchall()
        conflicts=(await (await db.execute('''SELECT count(*) FROM nickname_links n JOIN rp_profiles p ON n.guild_id=p.guild_id
            AND ((n.user_id=p.user_id AND p.status='manual' AND n.roblox_id!=p.roblox_id)
            OR (n.user_id!=p.user_id AND n.roblox_id=p.roblox_id)) WHERE n.guild_id=?
            AND NOT EXISTS (SELECT 1 FROM rp_erased e WHERE e.guild_id=n.guild_id AND e.user_id=n.user_id)''',(str(gid),))).fetchone())[0]
        digest=hashlib.sha256(json.dumps([list(r) for r in rows],sort_keys=True).encode()).hexdigest()
        await db.execute('''INSERT INTO rp_integrations VALUES(?,'nicknames','synced',?,?,?,?)
            ON CONFLICT(guild_id,key) DO UPDATE SET state='synced',checked_at=excluded.checked_at,
            count=excluded.count,conflicts=excluded.conflicts,fingerprint=excluded.fingerprint''',
            (str(gid),time.time(),len(rows),conflicts,digest))
        await db.commit()
    return await status(gid)


async def pending(gids):
    if not gids:return []
    ids=[str(gid) for gid in gids]
    async with store.connection() as db:
        rows=await (await db.execute("SELECT guild_id FROM rp_integrations WHERE key='nicknames' AND (state='queued' OR checked_at<?) AND guild_id IN ("+','.join('?' for _ in ids)+') ORDER BY checked_at LIMIT 10',(time.time()-300,*ids))).fetchall()
    pending_ids={r[0] for r in rows}
    # First activation after upgrading must also include guilds with no row.
    async with store.connection() as db:
        known={r[0] for r in await (await db.execute("SELECT guild_id FROM rp_integrations WHERE key='nicknames' AND guild_id IN ("+','.join('?' for _ in ids)+')',ids)).fetchall()}
    return [int(gid) for gid in ids if gid in pending_ids or gid not in known][:10]

"""Approval-gated absences and durable references to one request card and DM."""
import json
import time
import uuid
from utils import absence_store as base

DEFAULTS={'enabled':False,'threshold_days':3,'channel_id':None,'reviewer_role_ids':[],
    'allow_self_approval':False,'require_rejection_reason':False,
    'request_title':'','request_text':''}
SCHEMA='''
CREATE TABLE IF NOT EXISTS absence_special_settings(guild_id TEXT PRIMARY KEY,settings TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS absence_special_requests(
 id TEXT PRIMARY KEY,guild_id TEXT NOT NULL,user_id TEXT NOT NULL,user_name TEXT NOT NULL,
 reason TEXT NOT NULL,seconds INTEGER,threshold_days INTEGER NOT NULL,status TEXT NOT NULL DEFAULT 'pending',
 created_at REAL NOT NULL,decided_at REAL,decided_by TEXT,decision_note TEXT NOT NULL DEFAULT '',entry_id TEXT UNIQUE,
 channel_id TEXT NOT NULL,channel_message_id TEXT,dm_channel_id TEXT,dm_message_id TEXT,
 revision INTEGER NOT NULL DEFAULT 1,channel_revision INTEGER NOT NULL DEFAULT 0,dm_revision INTEGER NOT NULL DEFAULT 0,
 channel_state TEXT NOT NULL DEFAULT 'pending',dm_state TEXT NOT NULL DEFAULT 'pending',
 channel_claimed_at REAL,dm_claimed_at REAL,channel_detail TEXT NOT NULL DEFAULT '',dm_detail TEXT NOT NULL DEFAULT '',
 ping_state TEXT NOT NULL DEFAULT 'not_needed',ping_message_id TEXT,ping_claimed_at REAL,ping_detail TEXT NOT NULL DEFAULT '');
CREATE UNIQUE INDEX IF NOT EXISTS absence_special_one_pending ON absence_special_requests(guild_id,user_id) WHERE status='pending';
CREATE INDEX IF NOT EXISTS absence_special_guild ON absence_special_requests(guild_id,status,created_at);
'''


async def settings_in(db,gid):
    row=await (await db.execute('SELECT settings FROM absence_special_settings WHERE guild_id=?',(str(gid),))).fetchone()
    return {**DEFAULTS,**json.loads(row[0])} if row else dict(DEFAULTS)


async def settings(gid):
    async with base.connection() as db:return await settings_in(db,gid)


async def queue(db,rid,*,decision=False):
    await db.execute('''UPDATE absence_special_requests SET revision=revision+1,
        channel_state=CASE WHEN channel_message_id IS NOT NULL OR channel_state='failed' THEN 'pending' ELSE channel_state END,
        dm_state=CASE WHEN dm_message_id IS NOT NULL OR dm_state='failed' THEN 'pending' ELSE dm_state END,
        ping_state=CASE WHEN ? THEN 'pending' ELSE ping_state END WHERE id=?''',(int(decision),rid))


async def save_settings(gid,config,actor):
    async with base.connection() as db:
        await db.execute('BEGIN IMMEDIATE')
        pending=await (await db.execute("SELECT id FROM absence_special_requests WHERE guild_id=? AND status='pending'",(str(gid),))).fetchall()
        if pending and not config['reviewer_role_ids']:raise base.Conflict('special_reviewers_required')
        await db.execute('INSERT INTO absence_special_settings VALUES(?,?) ON CONFLICT(guild_id) DO UPDATE SET settings=excluded.settings',(str(gid),json.dumps(config)))
        if config['enabled']:
            normal=await base._settings(db,gid)
            normal['ask_duration']=True
            await db.execute('INSERT INTO absence_settings VALUES(?,?) ON CONFLICT(guild_id) DO UPDATE SET settings=excluded.settings',(str(gid),json.dumps(normal)))
        await base._audit(db,gid,'special_settings',actor)
        for row in pending:await queue(db,row['id'])
        await db.commit()


async def create(db,gid,uid,name,reason,seconds,config):
    if not config.get('channel_id') or not 1<=len(config.get('reviewer_role_ids',[]))<=5:
        raise base.Conflict('special_not_ready')
    rid=uuid.uuid4().hex;now=time.time()
    await db.execute('''INSERT INTO absence_special_requests
        (id,guild_id,user_id,user_name,reason,seconds,threshold_days,created_at,channel_id)
        VALUES(?,?,?,?,?,?,?,?,?)''',(rid,str(gid),str(uid),name[:100],reason,seconds,config['threshold_days'],now,config['channel_id']))
    await base._audit(db,gid,'special_requested',uid,entry=rid,user=uid)
    return {'id':rid,'guild_id':str(gid),'user_id':str(uid),'user_name':name[:100],
        'reason':reason,'seconds':seconds,'threshold_days':config['threshold_days'],
        'started_at':now,'ends_at':None,'ended_at':None,'state':'pending','is_special':True}


async def get(gid,rid):
    async with base.connection() as db:
        row=await (await db.execute('''SELECT s.*,e.started_at AS entry_started_at,e.ends_at AS entry_ends_at,
            e.ended_at AS entry_ended_at,e.state AS entry_state FROM absence_special_requests s
            LEFT JOIN absence_entries e ON e.id=s.entry_id WHERE s.guild_id=? AND s.id=?''',(str(gid),rid))).fetchone()
    return dict(row) if row else None


async def decide(gid,rid,actor,role_ids,approve,note=''):
    if type(approve) is not bool or not isinstance(note,str) or len(note)>500:raise base.Conflict('special_invalid')
    async with base.connection() as db:
        await db.execute('BEGIN IMMEDIATE')
        row=await (await db.execute('SELECT * FROM absence_special_requests WHERE guild_id=? AND id=?',(str(gid),rid))).fetchone()
        if not row:raise base.Conflict('special_missing')
        config=await settings_in(db,gid)
        if not set(map(str,role_ids)).intersection(config['reviewer_role_ids']):raise base.Conflict('special_permission')
        if str(actor)==row['user_id'] and not config['allow_self_approval']:raise base.Conflict('special_self')
        if row['status']!='pending':raise base.Conflict('special_decided')
        if not approve and config['require_rejection_reason'] and not note.strip():raise base.Conflict('special_reason_required')
        now=time.time();status='approved' if approve else 'rejected'
        entry=None
        if approve:
            previous=await (await db.execute("SELECT * FROM absence_entries WHERE guild_id=? AND user_id=? AND state='active'",(str(gid),row['user_id']))).fetchone()
            if previous and (previous['ends_at'] is None or previous['ends_at']>now):raise base.Conflict('already_absent')
            if previous:await base._finish(db,dict(previous),'system','expired',previous['ends_at'])
            entry={'id':rid,'guild_id':str(gid),'user_id':row['user_id'],'user_name':row['user_name'],
                'reason':row['reason'],'started_at':now,'ends_at':now+row['seconds'] if row['seconds'] else None,
                'ended_at':None,'state':'active'}
            await db.execute(f"INSERT INTO absence_entries({','.join(entry)}) VALUES({','.join('?' for _ in entry)})",tuple(entry.values()))
        await db.execute('UPDATE absence_special_requests SET status=?,decided_at=?,decided_by=?,decision_note=?,entry_id=? WHERE id=?',
            (status,now,str(actor),note.strip(),rid if approve else None,rid))
        await base._audit(db,gid,'special_'+status,actor,entry=rid,user=row['user_id'])
        if entry:
            await base._notify(db,entry,'started')
            normal=await base._settings(db,gid)
            if normal.get('channel_id'):
                await db.execute('INSERT OR IGNORE INTO absence_chat_logs(entry_id,guild_id,user_id,channel_id,created_at) VALUES(?,?,?,?,?)',
                    (rid,str(gid),row['user_id'],normal['channel_id'],now))
        await queue(db,rid,decision=True)
        await db.commit()
    return await get(gid,rid)


async def overview(gid):
    async with base.connection() as db:
        config=await settings_in(db,gid)
        rows=await (await db.execute("SELECT * FROM absence_special_requests WHERE guild_id=? ORDER BY (status='pending') DESC,created_at DESC LIMIT 50",(str(gid),))).fetchall()
        pending=(await (await db.execute("SELECT count(*) FROM absence_special_requests WHERE guild_id=? AND status='pending'",(str(gid),))).fetchone())[0]
    return {'settings':config,'requests':[dict(r) for r in rows],'pending_count':pending}


async def work(gid,request_id=None):
    now=time.time()
    async with base.connection() as db:
        await db.execute('BEGIN IMMEDIATE')
        for target in ('channel','dm'):
            await db.execute(f'''UPDATE absence_special_requests SET {target}_state=CASE WHEN {target}_message_id IS NULL THEN 'unknown' ELSE 'pending' END,
                {target}_detail='uncertain' WHERE guild_id=? AND {target}_state='sending' AND {target}_claimed_at<?''',(str(gid),now-120))
        await db.execute("UPDATE absence_special_requests SET ping_state='unknown',ping_detail='uncertain' WHERE guild_id=? AND ping_state='sending' AND ping_claimed_at<?",(str(gid),now-120))
        rows=await (await db.execute("SELECT id FROM absence_special_requests WHERE guild_id=? AND (channel_state='pending' OR dm_state='pending' OR ping_state='pending')"+(' AND id=?' if request_id else '')+' ORDER BY created_at LIMIT 10',
            (str(gid),request_id) if request_id else (str(gid),))).fetchall()
        await db.commit()
    return [row['id'] for row in rows]


async def claim(gid,rid,target):
    assert target in {'channel','dm','ping'}
    async with base.connection() as db:
        await db.execute('BEGIN IMMEDIATE')
        cursor=await db.execute(f"UPDATE absence_special_requests SET {target}_state='sending',{target}_claimed_at=? WHERE guild_id=? AND id=? AND {target}_state='pending'",(time.time(),str(gid),rid))
        await db.commit()
    return cursor.rowcount==1


async def result(gid,rid,target,state,revision,*,message_id=None,channel_id=None,detail=''):
    assert target in {'channel','dm','ping'}
    async with base.connection() as db:
        # A decision racing the initial send must not lose the newer revision.
        if target=='ping':
            await db.execute('UPDATE absence_special_requests SET ping_state=?,ping_message_id=?,ping_detail=? WHERE guild_id=? AND id=?',(state,str(message_id) if message_id else None,detail,str(gid),rid))
        else:
            await db.execute(f'''UPDATE absence_special_requests SET {target}_state=CASE WHEN ?='sent' AND revision>? THEN 'pending' ELSE ? END,
                {target}_revision=?,{target}_message_id=coalesce(?,{target}_message_id),{target}_detail=?
                {',dm_channel_id=coalesce(?,dm_channel_id)' if target=='dm' else ''} WHERE guild_id=? AND id=?''',
                (state,revision,state,revision,str(message_id) if message_id else None,detail,*((str(channel_id) if channel_id else None,) if target=='dm' else ()),str(gid),rid))
        await db.commit()

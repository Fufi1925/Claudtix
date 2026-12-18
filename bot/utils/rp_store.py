"""Guild-isolated RP facts, durable scan cursors and content-free request audit."""
from __future__ import annotations
import json
import time
from contextlib import asynccontextmanager
import aiosqlite
from utils import db_paths
from utils.async_locks import CrossLoopLock

DB_PATH = 'db/rp_assistant.db'
RETENTION = 90 * 86400
_lock = CrossLoopLock()
_initialized = set()
DEFAULTS = dict(enabled=False, team_role_ids=[], query_channel_id=None, sources=[],
                use_shifts=True, use_absences=True, use_team_updates=True)

@asynccontextmanager
async def connection():
    async with db_paths.connect(DB_PATH, timeout=10) as db:
        db.row_factory = aiosqlite.Row
        async with _lock:
            if DB_PATH not in _initialized:
                await db.executescript('''
                CREATE TABLE IF NOT EXISTS rp_settings(guild_id TEXT PRIMARY KEY,config TEXT NOT NULL);
                CREATE TABLE IF NOT EXISTS rp_profiles(guild_id TEXT,user_id TEXT,roblox_id TEXT,name TEXT,
                    status TEXT,channel_id TEXT,message_id TEXT,updated_at REAL,PRIMARY KEY(guild_id,user_id));
                CREATE INDEX IF NOT EXISTS rp_identity ON rp_profiles(guild_id,roblox_id);
                CREATE INDEX IF NOT EXISTS rp_profile_source ON rp_profiles(guild_id,channel_id,message_id);
                CREATE TABLE IF NOT EXISTS rp_claims(guild_id TEXT,channel_id TEXT,message_id TEXT,user_id TEXT,
                    roblox_id TEXT,name TEXT,at REAL,PRIMARY KEY(guild_id,channel_id,message_id));
                CREATE INDEX IF NOT EXISTS rp_claim_member ON rp_claims(guild_id,user_id,roblox_id);
                CREATE TABLE IF NOT EXISTS rp_events(guild_id TEXT,channel_id TEXT,message_id TEXT,position INTEGER,
                    kind TEXT,action TEXT,actor_roblox TEXT,target_roblox TEXT,actor_name TEXT,target_name TEXT,
                    at REAL,PRIMARY KEY(guild_id,channel_id,message_id,position));
                CREATE INDEX IF NOT EXISTS rp_events_time ON rp_events(guild_id,at);
                CREATE TABLE IF NOT EXISTS rp_knowledge(guild_id TEXT,channel_id TEXT,message_id TEXT,
                    user_id TEXT,content TEXT,at REAL,PRIMARY KEY(guild_id,channel_id,message_id));
                CREATE TABLE IF NOT EXISTS rp_cursors(guild_id TEXT,channel_id TEXT,last_id TEXT,since REAL,
                    state TEXT,count INTEGER DEFAULT 0,error TEXT DEFAULT '',updated_at REAL,
                    PRIMARY KEY(guild_id,channel_id));
                CREATE TABLE IF NOT EXISTS rp_audit(id INTEGER PRIMARY KEY AUTOINCREMENT,guild_id TEXT,
                    actor_id TEXT,action TEXT,subject_id TEXT DEFAULT '',at REAL);
                CREATE INDEX IF NOT EXISTS rp_audit_time ON rp_audit(guild_id,at);
                CREATE TABLE IF NOT EXISTS server_beta(guild_id TEXT PRIMARY KEY, granted_by TEXT NOT NULL, granted_at REAL NOT NULL);
                CREATE TABLE IF NOT EXISTS case_menu_settings(guild_id TEXT PRIMARY KEY, config TEXT NOT NULL);
                CREATE TABLE IF NOT EXISTS case_menu_cases(
                    id TEXT PRIMARY KEY, guild_id TEXT NOT NULL, source_channel TEXT NOT NULL,
                    source_message TEXT NOT NULL, position INTEGER NOT NULL, action TEXT NOT NULL,
                    actor_id TEXT NOT NULL, actor_roblox TEXT NOT NULL, actor_name TEXT NOT NULL,
                    target_roblox TEXT NOT NULL, target_name TEXT NOT NULL, occurred_at REAL NOT NULL,
                    channel_id TEXT NOT NULL, reason TEXT, duration_mode TEXT, duration_days INTEGER,
                    completed_at REAL, panel_id TEXT, dm_id TEXT, dm_revision INTEGER NOT NULL DEFAULT 0, panel_revision INTEGER NOT NULL DEFAULT 0,
                    revision INTEGER NOT NULL DEFAULT 1, dm_state TEXT NOT NULL DEFAULT 'pending',
                    retry_at REAL NOT NULL DEFAULT 0, delivery_error TEXT NOT NULL DEFAULT '',
                    UNIQUE(guild_id,source_channel,source_message,position));
                CREATE INDEX IF NOT EXISTS case_menu_delivery ON case_menu_cases(retry_at,guild_id);
                CREATE INDEX IF NOT EXISTS case_menu_guild ON case_menu_cases(guild_id,occurred_at);
                CREATE TABLE IF NOT EXISTS nickname_settings(guild_id TEXT PRIMARY KEY,enabled INTEGER NOT NULL DEFAULT 0,
                    channel_id TEXT,show_list INTEGER NOT NULL DEFAULT 0,revision INTEGER NOT NULL DEFAULT 1);
                CREATE TABLE IF NOT EXISTS nickname_panels(guild_id TEXT PRIMARY KEY,channel_id TEXT,panel_id TEXT,list_id TEXT,
                    token TEXT NOT NULL,rendered_revision INTEGER NOT NULL DEFAULT 0,retry_at REAL NOT NULL DEFAULT 0,error TEXT NOT NULL DEFAULT '');
                CREATE TABLE IF NOT EXISTS nickname_links(guild_id TEXT,user_id TEXT,discord_name TEXT NOT NULL,
                    roblox_id TEXT NOT NULL,name TEXT NOT NULL,display_name TEXT NOT NULL DEFAULT '',updated_at REAL NOT NULL,
                    PRIMARY KEY(guild_id,user_id),UNIQUE(guild_id,roblox_id));
                CREATE INDEX IF NOT EXISTS nickname_name ON nickname_links(guild_id,name COLLATE NOCASE);
                CREATE TABLE IF NOT EXISTS discord_control_settings(
                    guild_id TEXT PRIMARY KEY, config TEXT NOT NULL, sticky_channel TEXT, sticky_message TEXT);
                CREATE TABLE IF NOT EXISTS discord_control_reviews(
                    guild_id TEXT NOT NULL, source_id TEXT NOT NULL, channel_id TEXT NOT NULL,
                    card_id TEXT NOT NULL, content_hash TEXT NOT NULL, expires_at REAL NOT NULL,
                    closed INTEGER NOT NULL DEFAULT 0, PRIMARY KEY(guild_id,source_id));
                CREATE INDEX IF NOT EXISTS discord_control_expiry ON discord_control_reviews(expires_at);
                CREATE TABLE IF NOT EXISTS rp_erased(guild_id TEXT,user_id TEXT,at REAL,PRIMARY KEY(guild_id,user_id));
                CREATE TABLE IF NOT EXISTS rp_integrations(guild_id TEXT,key TEXT,state TEXT,checked_at REAL,
                    count INTEGER,conflicts INTEGER,fingerprint TEXT,PRIMARY KEY(guild_id,key));
                ''')
                case_columns={r[1] for r in await (await db.execute('PRAGMA table_info(case_menu_cases)')).fetchall()}
                if 'dm_revision' not in case_columns:
                    await db.execute('ALTER TABLE case_menu_cases ADD COLUMN dm_revision INTEGER NOT NULL DEFAULT 0')
                    # Restyle existing panels and DMs once without resending
                    # already delivered messages or changing case details.
                    await db.execute('UPDATE case_menu_cases SET revision=revision+1,retry_at=0')
                if 'actor_discord_name' not in case_columns:
                    await db.execute("ALTER TABLE case_menu_cases ADD COLUMN actor_discord_name TEXT NOT NULL DEFAULT ''")
                    await db.execute('UPDATE case_menu_cases SET revision=revision+1,retry_at=0')
                for table in ('rp_profiles','rp_claims'):
                    columns={r[1] for r in await (await db.execute(f'PRAGMA table_info({table})')).fetchall()}
                    for column in ('display_name','submitted_display_name'):
                        if column not in columns:
                            await db.execute(f"ALTER TABLE {table} ADD COLUMN {column} TEXT NOT NULL DEFAULT ''")
                columns={r[1] for r in await (await db.execute('PRAGMA table_info(rp_events)')).fetchall()}
                if 'payload' not in columns:await db.execute("ALTER TABLE rp_events ADD COLUMN payload TEXT NOT NULL DEFAULT '{}'")
                await db.execute('CREATE INDEX IF NOT EXISTS rp_pending_actor ON rp_events(guild_id,actor_roblox,at)')
                await db.execute('CREATE INDEX IF NOT EXISTS rp_pending_target ON rp_events(guild_id,target_roblox,at)')
                columns={r[1] for r in await (await db.execute('PRAGMA table_info(rp_cursors)')).fetchall()}
                if 'parser_version' not in columns:
                    await db.execute('ALTER TABLE rp_cursors ADD COLUMN parser_version INTEGER NOT NULL DEFAULT 0')
                for column,definition in {
                    'scan_id':"TEXT NOT NULL DEFAULT ''",'target_id':'TEXT',
                    'started_at':'REAL NOT NULL DEFAULT 0','finished_at':'REAL NOT NULL DEFAULT 0',
                    'pages':'INTEGER NOT NULL DEFAULT 0','retry_at':'REAL NOT NULL DEFAULT 0',
                    'failures':'INTEGER NOT NULL DEFAULT 0',
                }.items():
                    if column not in columns:await db.execute(f'ALTER TABLE rp_cursors ADD COLUMN {column} {definition}')
                await db.commit()
                _initialized.add(DB_PATH)
        yield db

async def settings(gid):
    async with connection() as db:
        row = await (await db.execute('SELECT config FROM rp_settings WHERE guild_id=?',(str(gid),))).fetchone()
    return DEFAULTS | (json.loads(row[0]) if row else {})

async def audit(gid, actor, action, subject=''):
    async with connection() as db:
        await db.execute('INSERT INTO rp_audit(guild_id,actor_id,action,subject_id,at) VALUES(?,?,?,?,?)',
                         (str(gid),str(actor),action,str(subject),time.time()))
        await db.commit()

async def save(gid, config, actor):
    gid = str(gid)
    async with connection() as db:
        await db.execute('BEGIN IMMEDIATE')
        old = await (await db.execute('SELECT config FROM rp_settings WHERE guild_id=?',(gid,))).fetchone()
        before = {s['channel_id']:s for s in json.loads(old[0])['sources']} if old else {}
        after = {s['channel_id']:s for s in config['sources']}
        for cid, source in before.items():
            if after.get(cid) == source: continue
            for table in ('rp_claims','rp_events','rp_knowledge','rp_cursors'):
                await db.execute(f'DELETE FROM {table} WHERE guild_id=? AND channel_id=?',(gid,cid))
            await db.execute("DELETE FROM rp_profiles WHERE guild_id=? AND channel_id=? AND status!='manual'",(gid,cid))
        await db.execute('INSERT INTO rp_settings VALUES(?,?) ON CONFLICT(guild_id) DO UPDATE SET config=excluded.config',
                         (gid,json.dumps(config)))
        await _reconcile(db,gid)
        await db.commit()
    await audit(gid,actor,'settings')

async def _reconcile(db,gid):
    # Rebuild an older surviving claim after the newest source message is edited/deleted.
    await db.execute("""INSERT INTO rp_profiles(guild_id,user_id,roblox_id,name,status,channel_id,message_id,updated_at,display_name,submitted_display_name)
        SELECT c.guild_id,c.user_id,c.roblox_id,c.name,'self_reported',c.channel_id,c.message_id,c.at,c.display_name,c.submitted_display_name
        FROM rp_claims c WHERE c.guild_id=? AND NOT EXISTS(
            SELECT 1 FROM rp_profiles p WHERE p.guild_id=c.guild_id AND p.user_id=c.user_id)
        AND NOT EXISTS(SELECT 1 FROM rp_erased e WHERE e.guild_id=c.guild_id AND e.user_id=c.user_id)
        AND c.rowid=(SELECT c2.rowid FROM rp_claims c2 WHERE c2.guild_id=c.guild_id AND c2.user_id=c.user_id
            ORDER BY c2.at DESC,c2.message_id DESC LIMIT 1)""",(gid,))
    # Reset conflict flags from retained claims; manual choices take precedence.
    await db.execute("UPDATE rp_profiles SET status='self_reported' WHERE guild_id=? AND status='conflict'",(gid,))
    await db.execute("""UPDATE rp_profiles SET status='conflict' WHERE guild_id=? AND status!='manual' AND (
        user_id IN (SELECT user_id FROM rp_claims WHERE guild_id=? GROUP BY user_id HAVING count(DISTINCT roblox_id)>1)
        OR roblox_id IN (SELECT roblox_id FROM rp_profiles WHERE guild_id=? GROUP BY roblox_id HAVING count(*)>1))""",(gid,gid,gid))

async def replace_message(gid,cid,mid,at,*,claim=None,events=(),knowledge=None,
                          claim_display_name='',claim_submitted_display_name=''):
    gid,cid,mid = str(gid),str(cid),str(mid)
    async with connection() as db:
        await db.execute('BEGIN IMMEDIATE')
        for table in ('rp_claims','rp_events','rp_knowledge'):
            await db.execute(f'DELETE FROM {table} WHERE guild_id=? AND channel_id=? AND message_id=?',(gid,cid,mid))
        deleted=await db.execute("DELETE FROM rp_profiles WHERE guild_id=? AND channel_id=? AND message_id=? AND status!='manual'",(gid,cid,mid))
        if claim:
            uid,rid,name = map(str,claim)
            erased = await (await db.execute('SELECT 1 FROM rp_erased WHERE guild_id=? AND user_id=?',(gid,uid))).fetchone()
            if not erased:
                await db.execute('INSERT INTO rp_claims(guild_id,channel_id,message_id,user_id,roblox_id,name,at,display_name,submitted_display_name) VALUES(?,?,?,?,?,?,?,?,?)',
                    (gid,cid,mid,uid,rid,name,at,str(claim_display_name)[:100],str(claim_submitted_display_name)[:100]))
                await db.execute("""INSERT INTO rp_profiles(guild_id,user_id,roblox_id,name,status,channel_id,message_id,updated_at,display_name,submitted_display_name)
                    VALUES(?,?,?,?,?,?,?,?,?,?) ON CONFLICT(guild_id,user_id)
                    DO UPDATE SET roblox_id=excluded.roblox_id,name=excluded.name,channel_id=excluded.channel_id,
                    message_id=excluded.message_id,updated_at=excluded.updated_at,display_name=excluded.display_name,
                    submitted_display_name=excluded.submitted_display_name
                    WHERE rp_profiles.status!='manual' AND excluded.updated_at>=rp_profiles.updated_at""",
                    (gid,uid,rid,name,'self_reported',cid,mid,at,str(claim_display_name)[:100],str(claim_submitted_display_name)[:100]))
        for pos,event in enumerate(events):
            await db.execute('INSERT INTO rp_events(guild_id,channel_id,message_id,position,kind,action,actor_roblox,target_roblox,actor_name,target_name,at,payload) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)',
                (gid,cid,mid,pos,event['kind'],event['action'],event.get('actor_roblox',''),event.get('target_roblox',''),
                 event.get('actor_name',''),event.get('target_name',''),at,json.dumps(event.get('payload',{}),ensure_ascii=False)))
        if knowledge:
            uid,content = knowledge
            erased = await (await db.execute('SELECT 1 FROM rp_erased WHERE guild_id=? AND user_id=?',(gid,str(uid)))).fetchone()
            if not erased:
                await db.execute('INSERT INTO rp_knowledge VALUES(?,?,?,?,?,?)',(gid,cid,mid,str(uid),content,at))
        if claim or deleted.rowcount:await _reconcile(db,gid)
        await db.commit()

async def correct(gid,uid,profile,actor):
    async with connection() as db:
        await db.execute('BEGIN IMMEDIATE')
        await db.execute('DELETE FROM rp_erased WHERE guild_id=? AND user_id=?',(str(gid),str(uid)))
        other=await (await db.execute('SELECT 1 FROM rp_profiles WHERE guild_id=? AND roblox_id=? AND user_id!=?',(str(gid),str(profile['id']),str(uid)))).fetchone()
        if other:raise ValueError('identity_conflict')
        await db.execute("INSERT OR REPLACE INTO rp_profiles(guild_id,user_id,roblox_id,name,status,channel_id,message_id,updated_at,display_name,submitted_display_name) VALUES(?,?,?,?,?,?,?,?,?,?)",
            (str(gid),str(uid),str(profile['id']),profile['name'],'manual','','',time.time(),str(profile.get('display_name',''))[:100],''))
        await _reconcile(db,str(gid))
        await db.execute("UPDATE rp_integrations SET state='queued' WHERE guild_id=? AND key='nicknames'",(str(gid),))
        await db.commit()
    await audit(gid,actor,'profile_corrected',uid)

async def forget(gid,uid,actor):
    async with connection() as db:
        await db.execute('BEGIN IMMEDIATE')
        await db.execute('INSERT OR REPLACE INTO rp_erased VALUES(?,?,?)',(str(gid),str(uid),time.time()))
        for table in ('rp_profiles','rp_claims','rp_knowledge'):
            await db.execute(f'DELETE FROM {table} WHERE guild_id=? AND user_id=?',(str(gid),str(uid)))
        await _reconcile(db,str(gid))
        await db.execute("UPDATE rp_integrations SET state='queued' WHERE guild_id=? AND key='nicknames'",(str(gid),))
        await db.commit()
    if actor: await audit(gid,actor,'profile_removed',uid)

async def rows(gid, table, limit=100, offset=0, query=''):
    if table not in {'rp_profiles','rp_events','rp_knowledge','rp_cursors','rp_audit'}: raise ValueError('table')
    where = 'guild_id=?'; args=[str(gid)]
    if table in {'rp_events','rp_knowledge','rp_audit'}:
        where+=' AND at>=?';args.append(time.time()-RETENTION)
    if query:
        columns={'rp_profiles':['user_id','name','roblox_id','display_name','submitted_display_name'], 'rp_events':['kind','action','actor_name','target_name'],
                 'rp_knowledge':['content'],'rp_cursors':['channel_id'],'rp_audit':['actor_id','action','subject_id']}[table]
        where+=' AND ('+' OR '.join(f'instr(lower({c}),lower(?))>0' for c in columns)+')'
        args.extend([query]*len(columns))
    order='updated_at' if table in {'rp_profiles','rp_cursors'} else 'at'
    async with connection() as db:
        total=(await (await db.execute(f'SELECT count(*) FROM {table} WHERE {where}',args)).fetchone())[0]
        result=await (await db.execute(f'SELECT * FROM {table} WHERE {where} ORDER BY {order} DESC LIMIT ? OFFSET ?',(*args,min(limit,200),offset))).fetchall()
        items=[dict(r) for r in result]
        if table=='rp_events':
            for item in items:
                try:item['payload']=json.loads(item['payload'])
                except (ValueError,TypeError):item['payload']={}
        if table=='rp_profiles':
            ids=[p['user_id'] for p in items if p['status']=='conflict']
            if ids:
                claims=await (await db.execute('SELECT * FROM (SELECT *,ROW_NUMBER() OVER (PARTITION BY user_id ORDER BY at DESC) AS rn FROM rp_claims WHERE guild_id=? AND user_id IN ('+','.join('?' for _ in ids)+')) WHERE rn<=5', (str(gid),*ids))).fetchall()
                for item in items:item['claims']=[dict(c) for c in claims if c['user_id']==item['user_id']]
    return {'items':items,'total':total}

async def cursor(gid,cid,*,reset=False,version=None):
    async with connection() as db:
        await db.execute('BEGIN IMMEDIATE')
        if reset: await db.execute('DELETE FROM rp_cursors WHERE guild_id=? AND channel_id=?',(str(gid),str(cid)))
        await db.execute("INSERT OR IGNORE INTO rp_cursors(guild_id,channel_id,last_id,since,state,count,error,updated_at) VALUES(?,?,NULL,?,'queued',0,'',?)",(str(gid),str(cid),time.time()-RETENTION,time.time()))
        if version is not None:
            await db.execute("UPDATE rp_cursors SET last_id=NULL,since=?,state=CASE WHEN state='paused' THEN 'paused' ELSE 'queued' END,count=0,error='',scan_id='',target_id=NULL,started_at=0,finished_at=0,pages=0,retry_at=0,failures=0,parser_version=?,updated_at=? "
                "WHERE guild_id=? AND channel_id=? AND parser_version!=?",
                (time.time()-RETENTION,int(version),time.time(),str(gid),str(cid),int(version)))
        await db.commit()
        return dict(await (await db.execute('SELECT * FROM rp_cursors WHERE guild_id=? AND channel_id=?',(str(gid),str(cid)))).fetchone())

async def checkpoint(gid,cid,**values):
    if not values or not set(values)<={'last_id','state','count','error','scan_id','target_id','started_at','finished_at','pages','retry_at','failures'}:raise ValueError('cursor')
    async with connection() as db:
        await db.execute('UPDATE rp_cursors SET '+','.join(f'{k}=?' for k in values)+',updated_at=? WHERE guild_id=? AND channel_id=?',
                         (*values.values(),time.time(),str(gid),str(cid)))
        await db.commit()

async def guild_configs():
    async with connection() as db:
        rows=await (await db.execute('SELECT * FROM rp_settings')).fetchall()
    return [(int(r['guild_id']),json.loads(r['config'])) for r in rows]

async def cleanup():
    async with connection() as db:
        for table in ('rp_events','rp_knowledge','rp_audit','rp_claims'):
            await db.execute(f'DELETE FROM {table} WHERE at<?',(time.time()-RETENTION,))
        await db.commit()

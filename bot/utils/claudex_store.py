"""Persistent guild-scoped Claudex settings, reservations and reviewed grants."""
from __future__ import annotations
from contextlib import asynccontextmanager
from datetime import datetime, timezone
from pathlib import Path
import json
import time
import uuid
import aiosqlite
from utils.async_locks import CrossLoopLock

DB_PATH = 'db/ai_chat.db'
LEGACY_PATH = 'db/ai_data.db'
DAILY_CREDITS = 400
MONTHLY_CREDITS = 12000
HISTORY_MAX_AGE = 86400
HISTORY_STORED_PAIRS = 40
DEFAULTS = {'enabled': False, 'channel_id': None, 'commands_enabled': False,
    'cooldown_seconds': 5, 'history_pairs': 6, 'personality_mode': 'neutral',
    'personality': '', 'deletion_ack': False, 'response_length': 'short',
    'conversation_version': 2,
    'stopped_reason': '', 'previous_slowmode': 0}
_schema = CrossLoopLock()
_ready = set()


class StoreError(ValueError):
    pass


def period(now=None):
    date = datetime.fromtimestamp(time.time() if now is None else now, timezone.utc)
    return date.strftime('%Y-%m'), date.strftime('%Y-%m-%d')


@asynccontextmanager
async def connection():
    Path(DB_PATH).parent.mkdir(parents=True, exist_ok=True)
    key = (str(Path(DB_PATH).resolve()), id(aiosqlite.connect))
    async with aiosqlite.connect(DB_PATH, timeout=20) as db:
        db.row_factory = aiosqlite.Row
        if key not in _ready:
            async with _schema:
                if key not in _ready:
                    await db.executescript('''
                    CREATE TABLE IF NOT EXISTS claudex_diagnostics(reference TEXT PRIMARY KEY,guild_id INTEGER,code TEXT,http_status INTEGER,retry_after INTEGER,created_at REAL);
                    CREATE TABLE IF NOT EXISTS claudex_settings(guild_id INTEGER PRIMARY KEY,config TEXT NOT NULL);
                    CREATE TABLE IF NOT EXISTS claudex_months(guild_id INTEGER,month TEXT,used INTEGER NOT NULL DEFAULT 0,
                        reserved INTEGER NOT NULL DEFAULT 0,bonus INTEGER NOT NULL DEFAULT 0,PRIMARY KEY(guild_id,month));
                    CREATE TABLE IF NOT EXISTS claudex_days(guild_id INTEGER,day TEXT,used INTEGER NOT NULL DEFAULT 0,
                        reserved INTEGER NOT NULL DEFAULT 0,PRIMARY KEY(guild_id,day));
                    CREATE TABLE IF NOT EXISTS claudex_jobs(id TEXT PRIMARY KEY,guild_id INTEGER,user_id INTEGER,
                        month TEXT,day TEXT,status TEXT,created_at REAL);
                    CREATE INDEX IF NOT EXISTS claudex_jobs_age ON claudex_jobs(status,created_at);
                    CREATE TABLE IF NOT EXISTS claudex_sources(id TEXT PRIMARY KEY,guild_id INTEGER,kind TEXT,title TEXT,
                        content TEXT,digest TEXT,created_at REAL,UNIQUE(guild_id,digest));
                    CREATE TABLE IF NOT EXISTS claudex_requests(id TEXT PRIMARY KEY,guild_id INTEGER,guild_name TEXT,
                        requester TEXT,reason TEXT,feedback TEXT,requested INTEGER,created_at REAL,status TEXT DEFAULT 'pending',
                        decided_at REAL,decided_by TEXT,note TEXT DEFAULT '',granted INTEGER DEFAULT 0,grant_month TEXT);
                    CREATE UNIQUE INDEX IF NOT EXISTS claudex_one_pending ON claudex_requests(guild_id) WHERE status='pending';
                    CREATE TABLE IF NOT EXISTS claudex_slowmode(guild_id INTEGER,channel_id INTEGER,created_at REAL);
                    CREATE INDEX IF NOT EXISTS claudex_slowmode_scope ON claudex_slowmode(guild_id,channel_id,created_at);
                    CREATE TABLE IF NOT EXISTS claudex_incidents(id TEXT PRIMARY KEY,guild_id INTEGER,channel_id INTEGER,
                        created_at REAL,deleted INTEGER DEFAULT 0,dm_sent INTEGER DEFAULT 0);
                    CREATE TABLE IF NOT EXISTS chat_turns(id INTEGER PRIMARY KEY AUTOINCREMENT,guild_id INTEGER NOT NULL,
                        user_id INTEGER NOT NULL,channel_id INTEGER NOT NULL,role TEXT NOT NULL,content TEXT NOT NULL,created_at REAL NOT NULL);
                    CREATE INDEX IF NOT EXISTS chat_scope ON chat_turns(guild_id,user_id,channel_id,id);
                    CREATE TABLE IF NOT EXISTS claudex_memory_versions(guild_id INTEGER,user_id INTEGER,
                        version INTEGER NOT NULL DEFAULT 0,PRIMARY KEY(guild_id,user_id));
                    ''')
                    await db.commit()
                    _ready.add(key)
        try:
            yield db
        except BaseException:
            await db.rollback()
            raise


async def settings(guild_id):
    async with connection() as db:
        row = await (await db.execute('SELECT config FROM claudex_settings WHERE guild_id=?', (guild_id,))).fetchone()
    if row:
        saved = json.loads(row[0])
        if saved.get('conversation_version', 0) < 2:
            # One-time shorter default for existing servers; later explicit
            # length choices survive future reads and restarts.
            saved.update(response_length='short', conversation_version=2)
            async with connection() as db:
                await db.execute('UPDATE claudex_settings SET config=? WHERE guild_id=? AND config=?',
                    (json.dumps(saved), guild_id, row[0]))
                await db.commit()
            return await settings(guild_id)
        return {**DEFAULTS, **saved}
    config = dict(DEFAULTS)
    if Path(LEGACY_PATH).is_file():
        async with aiosqlite.connect(LEGACY_PATH) as legacy:
            try:
                legacy.row_factory = aiosqlite.Row
                row = await (await legacy.execute('SELECT * FROM chatbot_settings WHERE guild_id=?', (guild_id,))).fetchone()
                if row:
                    values = dict(row)
                    config.update(channel_id=str(values['chatbot_channel_id']) if values.get('chatbot_channel_id') else None,
                        personality=str(values.get('personality') or '')[:1200],
                        personality_mode='custom' if values.get('personality') else 'neutral',
                        stopped_reason='setup_confirmation_required' if values.get('enabled') else '')
            except aiosqlite.OperationalError:
                pass
    async with connection() as db:
        await db.execute('INSERT OR IGNORE INTO claudex_settings VALUES(?,?)', (guild_id, json.dumps(config)))
        await db.commit()
    return await settings(guild_id)


async def save_settings(guild_id, config):
    async with connection() as db:
        await db.execute('BEGIN IMMEDIATE')
        old=await (await db.execute('SELECT config FROM claudex_settings WHERE guild_id=?',(guild_id,))).fetchone()
        old_channel=json.loads(old[0]).get('channel_id') if old else None
        if old_channel and str(old_channel)!=str(config.get('channel_id')):
            await db.execute('DELETE FROM chat_turns WHERE guild_id=? AND channel_id=?',(guild_id,old_channel))
        if config.get('history_pairs')==0 and config.get('channel_id'):
            await db.execute('DELETE FROM chat_turns WHERE guild_id=? AND channel_id=?',(guild_id,config['channel_id']))
        await db.execute('INSERT INTO claudex_settings VALUES(?,?) ON CONFLICT(guild_id) DO UPDATE SET config=excluded.config',
                         (guild_id, json.dumps(config)))
        await db.commit()
    return dict(config)


async def active_settings():
    async with connection() as db:
        rows = await (await db.execute('SELECT guild_id,config FROM claudex_settings')).fetchall()
    return [(row[0], {**DEFAULTS, **json.loads(row[1])}) for row in rows if json.loads(row[1]).get('enabled')]


async def _expire(db, now):
    rows = await (await db.execute("SELECT * FROM claudex_jobs WHERE status='reserved' AND created_at<?", (now-600,))).fetchall()
    for row in rows:
        await _finish(db, row, False)
    await db.execute("DELETE FROM claudex_jobs WHERE status<>'reserved' AND created_at<?", (now-7*86400,))


async def _finish(db, row, success):
    await db.execute('UPDATE claudex_months SET reserved=MAX(0,reserved-1),used=used+? WHERE guild_id=? AND month=?',
        (int(success), row['guild_id'], row['month']))
    await db.execute('UPDATE claudex_days SET reserved=MAX(0,reserved-1),used=used+? WHERE guild_id=? AND day=?',
        (int(success), row['guild_id'], row['day']))
    await db.execute('UPDATE claudex_jobs SET status=? WHERE id=?', ('completed' if success else 'refunded', row['id']))


async def reserve(guild_id, user_id, job_id, now=None):
    now = time.time() if now is None else now
    month, day = period(now)
    async with connection() as db:
        await db.execute('BEGIN IMMEDIATE')
        await _expire(db, now)
        if await (await db.execute('SELECT 1 FROM claudex_jobs WHERE id=?', (job_id,))).fetchone():
            raise StoreError('duplicate')
        await db.execute('INSERT OR IGNORE INTO claudex_months(guild_id,month) VALUES(?,?)', (guild_id, month))
        await db.execute('INSERT OR IGNORE INTO claudex_days(guild_id,day) VALUES(?,?)', (guild_id, day))
        monthly = await (await db.execute('SELECT * FROM claudex_months WHERE guild_id=? AND month=?', (guild_id,month))).fetchone()
        daily = await (await db.execute('SELECT * FROM claudex_days WHERE guild_id=? AND day=?', (guild_id,day))).fetchone()
        if monthly['used'] + monthly['reserved'] >= MONTHLY_CREDITS + monthly['bonus']:
            raise StoreError('monthly_limit')
        if daily['used'] + daily['reserved'] >= DAILY_CREDITS + monthly['bonus']:
            raise StoreError('daily_limit')
        await db.execute('UPDATE claudex_months SET reserved=reserved+1 WHERE guild_id=? AND month=?', (guild_id,month))
        await db.execute('UPDATE claudex_days SET reserved=reserved+1 WHERE guild_id=? AND day=?', (guild_id,day))
        await db.execute('INSERT INTO claudex_jobs VALUES(?,?,?,?,?,?,?)', (job_id,guild_id,user_id,month,day,'reserved',now))
        await db.commit()


async def finish(job_id, success):
    async with connection() as db:
        await db.execute('BEGIN IMMEDIATE')
        row = await (await db.execute("SELECT * FROM claudex_jobs WHERE id=? AND status='reserved'", (job_id,))).fetchone()
        if row:
            await _finish(db, row, success)
        await db.commit()


async def usage(guild_id, now=None):
    now = time.time() if now is None else now
    month, day = period(now)
    async with connection() as db:
        await db.execute('BEGIN IMMEDIATE')
        await _expire(db, now)
        m = await (await db.execute('SELECT * FROM claudex_months WHERE guild_id=? AND month=?', (guild_id,month))).fetchone()
        d = await (await db.execute('SELECT * FROM claudex_days WHERE guild_id=? AND day=?', (guild_id,day))).fetchone()
        await db.commit()
    bonus = m['bonus'] if m else 0
    def item(row, total):
        used, reserved = (row['used'],row['reserved']) if row else (0,0)
        return {'total':total,'used':used,'reserved':reserved,'remaining':max(0,total-used-reserved)}
    return {'month':month,'day':day,'timezone':'UTC','bonus':bonus,
        'monthly':item(m,MONTHLY_CREDITS+bonus),'daily':item(d,DAILY_CREDITS+bonus)}


async def history(guild_id,user_id,channel_id,pairs,query=''):
    async with connection() as db:
        await _purge_scope(db,guild_id,user_id,channel_id,time.time())
        await db.commit()
        if not pairs:return []
        rows = await (await db.execute('SELECT role,content FROM chat_turns WHERE guild_id=? AND user_id=? AND channel_id=? AND created_at>? ORDER BY id DESC LIMIT ?',
            (guild_id,user_id,channel_id,time.time()-HISTORY_MAX_AGE,HISTORY_STORED_PAIRS*2))).fetchall()
    history = [{'role':row[0],'content':row[1]} for row in reversed(rows)]
    from utils.claudex_conversation import select_context
    return select_context(history,pairs,query)


async def _purge_scope(db,guild_id,user_id,channel_id,now):
    await db.execute('DELETE FROM chat_turns WHERE guild_id=? AND user_id=? AND channel_id=? AND created_at<=?',
        (guild_id,user_id,channel_id,now-HISTORY_MAX_AGE))


async def purge_history():
    """Run on existing maintenance, including servers with no new messages.

    Target Claudex channels only: legacy RP chat shares the turns table and
    keeps its own retention policy.
    """
    now=time.time()
    async with connection() as db:
        await db.execute('''DELETE FROM chat_turns WHERE created_at<=? AND EXISTS
            (SELECT 1 FROM claudex_settings s WHERE s.guild_id=chat_turns.guild_id
            AND CAST(json_extract(s.config,'$.channel_id') AS TEXT)=CAST(chat_turns.channel_id AS TEXT))''', (now-HISTORY_MAX_AGE,))
        await db.commit()


async def memory_version(guild_id,user_id):
    async with connection() as db:
        row=await (await db.execute('SELECT version FROM claudex_memory_versions WHERE guild_id=? AND user_id=?', (guild_id,user_id))).fetchone()
    return row[0] if row else 0


async def record_turn(guild_id,user_id,channel_id,question,answer,pairs,*,expected_version=None):
    async with connection() as db:
        await db.execute('BEGIN IMMEDIATE')
        if expected_version is not None:
            row=await (await db.execute('SELECT version FROM claudex_memory_versions WHERE guild_id=? AND user_id=?', (guild_id,user_id))).fetchone()
            if (row[0] if row else 0)!=expected_version:return
        await _purge_scope(db,guild_id,user_id,channel_id,time.time())
        if pairs:
            await db.executemany('INSERT INTO chat_turns(guild_id,user_id,channel_id,role,content,created_at) VALUES(?,?,?,?,?,?)',
                [(guild_id,user_id,channel_id,'user',question,time.time()),(guild_id,user_id,channel_id,'assistant',answer,time.time())])
        await db.execute('DELETE FROM chat_turns WHERE guild_id=? AND user_id=? AND channel_id=? AND id NOT IN (SELECT id FROM chat_turns WHERE guild_id=? AND user_id=? AND channel_id=? ORDER BY id DESC LIMIT ?)',
            (guild_id,user_id,channel_id,guild_id,user_id,channel_id,HISTORY_STORED_PAIRS*2 if pairs else 0))
        await db.commit()


async def clear(guild_id,user_id):
    async with connection() as db:
        await db.execute('BEGIN IMMEDIATE')
        await db.execute('DELETE FROM chat_turns WHERE guild_id=? AND user_id=?',(guild_id,user_id))
        await db.execute('''INSERT INTO claudex_memory_versions VALUES(?,?,1)
            ON CONFLICT(guild_id,user_id) DO UPDATE SET version=version+1''',(guild_id,user_id))
        await db.commit()


async def sources(guild_id, include_content=False):
    columns = '*' if include_content else 'id,kind,title,created_at,length(content) AS characters'
    async with connection() as db:
        rows = await (await db.execute(f'SELECT {columns} FROM claudex_sources WHERE guild_id=? ORDER BY created_at DESC',(guild_id,))).fetchall()
    return [dict(row) for row in rows]


async def add_source(guild_id,kind,title,content,digest):
    async with connection() as db:
        await db.execute('BEGIN IMMEDIATE')
        row = await (await db.execute('SELECT COUNT(*),COALESCE(SUM(length(content)),0) FROM claudex_sources WHERE guild_id=?',(guild_id,))).fetchone()
        if row[0] >= 5 or row[1]+len(content)>60000: raise StoreError('knowledge_limit')
        if await (await db.execute('SELECT 1 FROM claudex_sources WHERE guild_id=? AND digest=?',(guild_id,digest))).fetchone(): raise StoreError('duplicate_source')
        await db.execute('INSERT INTO claudex_sources VALUES(?,?,?,?,?,?,?)',(uuid.uuid4().hex,guild_id,kind,title[:160],content,digest,time.time()))
        await db.commit()


async def remove_source(guild_id,source_id):
    async with connection() as db:
        result=await db.execute('DELETE FROM claudex_sources WHERE guild_id=? AND id=?',(guild_id,source_id))
        if not result.rowcount: raise StoreError('source_missing')
        await db.commit()


async def requests(guild_id=None):
    async with connection() as db:
        rows=await (await db.execute('SELECT * FROM claudex_requests'+(' WHERE guild_id=?' if guild_id is not None else '')+' ORDER BY created_at DESC LIMIT 100',
            (guild_id,) if guild_id is not None else ())).fetchall()
    return [{**dict(row),'guild_id':str(row['guild_id'])} for row in rows]


async def request_credits(guild_id,guild_name,actor,reason,feedback,requested):
    for text in (reason,feedback):
        if not isinstance(text,str) or not 20<=len(text.strip())<=2000: raise StoreError('request_text')
    if type(requested) is not int or not 1<=requested<=100000: raise StoreError('request_amount')
    async with connection() as db:
        await db.execute('BEGIN IMMEDIATE')
        recent=await (await db.execute('SELECT created_at,status FROM claudex_requests WHERE guild_id=? ORDER BY created_at DESC LIMIT 1',(guild_id,))).fetchone()
        if recent and (recent['status']=='pending' or recent['created_at']>time.time()-86400): raise StoreError('request_pending')
        await db.execute('INSERT INTO claudex_requests(id,guild_id,guild_name,requester,reason,feedback,requested,created_at) VALUES(?,?,?,?,?,?,?,?)',
            (uuid.uuid4().hex,guild_id,guild_name[:100],str(actor),reason.strip(),feedback.strip(),requested,time.time()))
        await db.commit()


async def decide(request_id,actor,approve,amount,note=''):
    if type(approve) is not bool or type(amount) is not int or (approve and not 1<=amount<=100000) or not isinstance(note,str) or len(note)>1000: raise StoreError('request_amount')
    month,_=period()
    async with connection() as db:
        await db.execute('BEGIN IMMEDIATE')
        row=await (await db.execute("SELECT * FROM claudex_requests WHERE id=? AND status='pending'",(request_id,))).fetchone()
        if not row: raise StoreError('request_decided')
        if approve:
            await db.execute('INSERT INTO claudex_months(guild_id,month,bonus) VALUES(?,?,?) ON CONFLICT(guild_id,month) DO UPDATE SET bonus=bonus+excluded.bonus',(row['guild_id'],month,amount))
        await db.execute('UPDATE claudex_requests SET status=?,decided_at=?,decided_by=?,note=?,granted=?,grant_month=? WHERE id=?',
            ('approved' if approve else 'rejected',time.time(),str(actor),note,amount if approve else 0,month,request_id))
        await db.commit()


async def slowmode_event(guild_id,channel_id,now=None):
    now=time.time() if now is None else now
    async with connection() as db:
        await db.execute('BEGIN IMMEDIATE')
        row=await (await db.execute('SELECT config FROM claudex_settings WHERE guild_id=?',(guild_id,))).fetchone()
        config={**DEFAULTS,**json.loads(row[0])} if row else dict(DEFAULTS)
        if not config['enabled'] or str(config['channel_id'])!=str(channel_id) or not config['deletion_ack']: return None
        await db.execute('DELETE FROM claudex_slowmode WHERE created_at<?',(now-60,))
        await db.execute('INSERT INTO claudex_slowmode VALUES(?,?,?)',(guild_id,channel_id,now))
        count=(await (await db.execute('SELECT COUNT(*) FROM claudex_slowmode WHERE guild_id=? AND channel_id=?',(guild_id,channel_id))).fetchone())[0]
        incident=None
        if count>=5:
            config.update(enabled=False,deletion_ack=False,stopped_reason='slowmode_abuse')
            await db.execute('UPDATE claudex_settings SET config=? WHERE guild_id=?',(json.dumps(config),guild_id))
            incident=uuid.uuid4().hex
            await db.execute('INSERT INTO claudex_incidents(id,guild_id,channel_id,created_at) VALUES(?,?,?,?)',(incident,guild_id,channel_id,now))
        await db.commit()
    return {'count':count,'incident':incident}


async def incident_result(incident, *, deleted=None, dm_sent=None):
    fields=[];values=[]
    for name,value in [('deleted',deleted),('dm_sent',dm_sent)]:
        if value is not None: fields.append(name+'=?');values.append(int(value))
    if not fields:return
    async with connection() as db:
        await db.execute('UPDATE claudex_incidents SET '+','.join(fields)+' WHERE id=?',(*values,incident))
        await db.commit()


async def pending_notifications():
    async with connection() as db:
        rows=await (await db.execute('SELECT * FROM claudex_incidents WHERE dm_sent=0 ORDER BY created_at LIMIT 20')).fetchall()
    return [dict(row) for row in rows]

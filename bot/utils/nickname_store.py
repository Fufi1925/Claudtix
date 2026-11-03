"""Free, guild-scoped self-reported Roblox links; no Premium/Beta entitlement."""
import time
import uuid
from utils import rp_store

DEFAULTS={'enabled':False,'channel_id':None,'show_list':False,'revision':1}


async def settings(gid):
    async with rp_store.connection() as db:
        row=await (await db.execute('SELECT * FROM nickname_settings WHERE guild_id=?',(str(gid),))).fetchone()
    if not row:return dict(DEFAULTS)
    value=dict(row);value.pop('guild_id');value['enabled']=bool(value['enabled']);value['show_list']=bool(value['show_list'])
    return value


async def panel(gid):
    async with rp_store.connection() as db:
        row=await (await db.execute('SELECT * FROM nickname_panels WHERE guild_id=?',(str(gid),))).fetchone()
    return dict(row) if row else None


async def configure(gid, enabled, channel_id, show_list, actor):
    async with rp_store.connection() as db:
        await db.execute('''INSERT INTO nickname_settings(guild_id,enabled,channel_id,show_list) VALUES(?,?,?,?)
            ON CONFLICT(guild_id) DO UPDATE SET enabled=excluded.enabled,channel_id=excluded.channel_id,
            show_list=excluded.show_list,revision=nickname_settings.revision+1''',(str(gid),enabled,channel_id,show_list))
        await db.execute('UPDATE nickname_panels SET retry_at=0 WHERE guild_id=?',(str(gid),))
        await db.execute("UPDATE rp_integrations SET state='queued' WHERE guild_id=? AND key='nicknames'",(str(gid),))
        await db.commit()
    await rp_store.audit(gid,actor,'nicknames_settings')


async def prepare_panel(gid,cid):
    token=uuid.uuid4().hex[:16]
    async with rp_store.connection() as db:
        await db.execute('''INSERT INTO nickname_panels(guild_id,channel_id,token) VALUES(?,?,?)
            ON CONFLICT(guild_id) DO UPDATE SET channel_id=excluded.channel_id,token=excluded.token,
            panel_id=NULL,list_id=NULL,rendered_revision=0,retry_at=0,error='' ''',(str(gid),str(cid),token))
        await db.commit()
    return await panel(gid)


async def update_panel(gid, **values):
    if not values or set(values)-{'panel_id','list_id','rendered_revision','retry_at','error'}:raise ValueError('Invalid panel state')
    async with rp_store.connection() as db:
        await db.execute('UPDATE nickname_panels SET '+','.join(k+'=?' for k in values)+' WHERE guild_id=?',(*values.values(),str(gid)))
        await db.commit()


async def save_link(gid, uid, discord_name, profile, token, *, public=None):
    async with rp_store.connection() as db:
        await db.execute('BEGIN IMMEDIATE')
        current=await (await db.execute('''SELECT s.enabled,s.show_list,s.channel_id,p.channel_id AS published_channel,p.token FROM nickname_settings s JOIN nickname_panels p USING(guild_id)
            WHERE guild_id=?''',(str(gid),))).fetchone()
        if not current or not current['enabled'] or current['token']!=token or current['channel_id']!=current['published_channel'] or public is not None and bool(current['show_list'])!=public:raise ValueError('panel_changed')
        duplicate=await (await db.execute('SELECT user_id FROM nickname_links WHERE guild_id=? AND roblox_id=?',(str(gid),profile['id']))).fetchone()
        if duplicate and duplicate['user_id']!=str(uid):raise ValueError('already_linked')
        await db.execute('''INSERT INTO nickname_links VALUES(?,?,?,?,?,?,?) ON CONFLICT(guild_id,user_id) DO UPDATE SET
            discord_name=excluded.discord_name,roblox_id=excluded.roblox_id,name=excluded.name,
            display_name=excluded.display_name,updated_at=excluded.updated_at''',
            (str(gid),str(uid),str(discord_name)[:100],profile['id'],profile['name'],profile.get('display_name',''),time.time()))
        await db.execute('UPDATE nickname_settings SET revision=revision+1 WHERE guild_id=?',(str(gid),))
        await db.execute('UPDATE nickname_panels SET retry_at=0 WHERE guild_id=?',(str(gid),))
        await db.execute("UPDATE rp_integrations SET state='queued' WHERE guild_id=? AND key='nicknames'",(str(gid),))
        await db.commit()


async def links(gid,page=0,size=8):
    async with rp_store.connection() as db:
        total=(await (await db.execute('SELECT count(*) FROM nickname_links WHERE guild_id=?',(str(gid),))).fetchone())[0]
        page=max(0,min(page,max(0,(total-1)//size)))
        rows=await (await db.execute('SELECT * FROM nickname_links WHERE guild_id=? ORDER BY updated_at DESC,user_id LIMIT ? OFFSET ?',
            (str(gid),size,page*size))).fetchall()
    return {'items':[dict(r) for r in rows],'total':total,'page':page,'pages':max(1,(total+size-1)//size)}


async def remove(gid,uid):
    async with rp_store.connection() as db:
        result=await db.execute('DELETE FROM nickname_links WHERE guild_id=? AND user_id=?',(str(gid),str(uid)))
        if result.rowcount:
            await db.execute("UPDATE rp_integrations SET state='queued' WHERE guild_id=? AND key='nicknames'",(str(gid),))
            await db.execute('UPDATE nickname_settings SET revision=revision+1 WHERE guild_id=?',(str(gid),))
            await db.execute('UPDATE nickname_panels SET retry_at=0 WHERE guild_id=?',(str(gid),))
        await db.commit()


async def changed_username(uid,name):
    async with rp_store.connection() as db:
        rows=await (await db.execute('SELECT guild_id FROM nickname_links WHERE user_id=? AND discord_name!=?',(str(uid),name))).fetchall()
        await db.execute('UPDATE nickname_links SET discord_name=? WHERE user_id=?',(name[:100],str(uid)))
        for row in rows:
            await db.execute("UPDATE rp_integrations SET state='queued' WHERE guild_id=? AND key='nicknames'",(row['guild_id'],))
            await db.execute('UPDATE nickname_settings SET revision=revision+1 WHERE guild_id=?',(row['guild_id'],))
            await db.execute('UPDATE nickname_panels SET retry_at=0 WHERE guild_id=?',(row['guild_id'],))
        await db.commit()


async def pending(guild_ids=None):
    extra='';args=[time.time()]
    if guild_ids is not None:
        ids=[str(gid) for gid in guild_ids]
        if not ids:return []
        extra=' AND s.guild_id IN ('+','.join('?' for _ in ids)+')';args.extend(ids)
    async with rp_store.connection() as db:
        rows=await (await db.execute('''SELECT s.guild_id FROM nickname_settings s JOIN nickname_panels p USING(guild_id)
            WHERE p.rendered_revision<s.revision AND p.retry_at<=?'''+extra+' ORDER BY p.retry_at LIMIT 20',args)).fetchall()
    return [int(r[0]) for r in rows]

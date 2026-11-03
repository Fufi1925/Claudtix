"""Role-scoped public statistics; durable hourly edits, never recreate deleted panels."""
import asyncio
import time
from datetime import datetime
from zoneinfo import ZoneInfo
import aiosqlite
import discord
from utils import server_stats_store as store,guild_locale,emoji
from utils.advertising_banner import PUBLIC_URL

INTERVAL=3600
MAX_PANELS=20
_chunks=asyncio.Semaphore(2)


async def records(gids=None,*,due=False):
    where='';args=[]
    if gids is not None:
        ids=list(gids)
        if not ids:return []
        where=' WHERE guild_id IN ('+','.join('?' for _ in ids)+')';args.extend(ids)
    if due:
        where+=(' AND ' if where else ' WHERE ')+'updated_at<=? AND retry_at<=?';args.extend([time.time()-INTERVAL,time.time()])
    async with aiosqlite.connect(store.DB_PATH,timeout=10) as db:
        db.row_factory=aiosqlite.Row;await store._ensure(db)
        rows=await (await db.execute('SELECT * FROM team_stat_panels'+where+' ORDER BY updated_at LIMIT 100',args)).fetchall()
    return [dict(r) for r in rows]


async def record(gid,cid,rid):
    async with aiosqlite.connect(store.DB_PATH,timeout=10) as db:
        db.row_factory=aiosqlite.Row;await store._ensure(db)
        row=await (await db.execute('SELECT * FROM team_stat_panels WHERE guild_id=? AND channel_id=? AND role_id=?',(gid,cid,rid))).fetchone()
    return dict(row) if row else None


async def save(gid,cid,rid,mid,*,at=None):
    async with aiosqlite.connect(store.DB_PATH,timeout=10) as db:
        await store._ensure(db);await db.execute('BEGIN IMMEDIATE')
        existing=await (await db.execute('SELECT 1 FROM team_stat_panels WHERE guild_id=? AND channel_id=? AND role_id=?',(gid,cid,rid))).fetchone()
        count=(await (await db.execute('SELECT count(*) FROM team_stat_panels WHERE guild_id=?',(gid,))).fetchone())[0]
        if not existing and count>=MAX_PANELS:raise ValueError('panel_limit')
        await db.execute('''INSERT INTO team_stat_panels VALUES(?,?,?,?,?,0) ON CONFLICT(guild_id,channel_id,role_id)
            DO UPDATE SET message_id=excluded.message_id,updated_at=excluded.updated_at,retry_at=0''',(gid,cid,rid,mid,at or time.time()))
        await db.commit()


async def remove(gid,*,message_id=None,channel_id=None,role_id=None):
    where='guild_id=?';args=[gid]
    if message_id is not None:where+=' AND message_id=?';args.append(message_id)
    if channel_id is not None:where+=' AND channel_id=?';args.append(channel_id)
    if role_id is not None:where+=' AND role_id=?';args.append(role_id)
    async with aiosqlite.connect(store.DB_PATH,timeout=10) as db:
        await store._ensure(db);await db.execute('DELETE FROM team_stat_panels WHERE '+where,args);await db.commit()


async def retry(row,seconds=300):
    async with aiosqlite.connect(store.DB_PATH,timeout=10) as db:
        await store._ensure(db)
        await db.execute('UPDATE team_stat_panels SET retry_at=? WHERE guild_id=? AND channel_id=? AND role_id=? AND message_id=?',
            (time.time()+seconds,row['guild_id'],row['channel_id'],row['role_id'],row['message_id']))
        await db.commit()


async def counts(guild,role,*,presences=True):
    if not presences:raise ValueError('presence_intent')
    if not guild.chunked:
        async with asyncio.timeout(15),_chunks:await guild.chunk(cache=True)
        if not guild.chunked:raise ValueError('members_incomplete')
    members=[member for member in guild.members if not member.bot and any(r.id==role.id for r in member.roles)]
    idle=sum(str(m.status)=='idle' for m in members)
    offline=sum(str(m.status) in {'offline','invisible'} for m in members)
    return dict(total=len(members),online=len(members)-idle-offline,offline=offline,afk=idle)


def card(gid,role,values,*,at=None):
    de=guild_locale.language(gid)=='de';t=lambda g,e:g if de else e
    stamp=datetime.fromtimestamp(at or time.time(),ZoneInfo('Europe/Berlin'))
    updated=stamp.strftime('%d.%m.%Y • %H:%M')+(' Uhr' if de else ' CET' if stamp.utcoffset().total_seconds()==3600 else ' CEST')
    box=discord.ui.Container(accent_colour=discord.Colour(0x808080))
    box.add_item(discord.ui.TextDisplay(f"## {emoji.STAFF} {t('GESAMT-STATISTIK','TEAM STATISTICS')}\n-# Team: <@&{role.id}>"))
    box.add_item(discord.ui.Separator())
    box.add_item(discord.ui.TextDisplay(f"**{t('Gesamt Team','Total team')}:** `{values['total']}`\n\n{emoji.ONLINE} **Online:** `{values['online']}`\n{emoji.OFFLINE} **Offline:** `{values['offline']}`\n{emoji.IDLE} **AFK:** `{values['afk']}`"))
    box.add_item(discord.ui.Separator())
    box.add_item(discord.ui.TextDisplay(f"{emoji.CLOCK} **{t('Letzte Aktualisierung','Last updated')}:**\n`{updated}`"))
    box.add_item(discord.ui.Separator())
    box.add_item(discord.ui.MediaGallery(discord.MediaGalleryItem(PUBLIC_URL)))
    view=discord.ui.LayoutView(timeout=None);view.add_item(box)
    view._cloudtix_guild_id=gid;view._university_dm_custom_copy=True;view._university_dm_branded=True
    return view

"""Edit persistent request/DM cards; an uncertain initial send is never duplicated."""
import asyncio
import logging
import threading
from weakref import WeakValueDictionary
import discord
from utils import absence_store as base,absence_special_store as store,absence_special_views as views,guild_locale
from utils.async_locks import CrossLoopLock

LOG=logging.getLogger(__name__)
_locks=WeakValueDictionary();_guard=threading.Lock()


def lock(gid,rid):
    with _guard:
        key=(str(gid),rid);value=_locks.get(key)
        if value is None:_locks[key]=value=CrossLoopLock()
        return value


async def _target(bot,guild,rid,target,config,banner):
    gid=guild.id
    if not await store.claim(gid,rid,target):return
    row=await store.get(gid,rid);revision=row['revision'];mid=row[target+'_message_id']
    try:
        async with asyncio.timeout(10):
            if target=='channel':
                channel=guild.get_channel(int(row['channel_id']))
                if channel is None:
                    await store.result(gid,rid,target,'failed',revision,detail='channel_missing');return
            else:
                user=bot.get_user(int(row['user_id'])) or await bot.fetch_user(int(row['user_id']))
                channel=user.dm_channel or await user.create_dm()
                if row['dm_channel_id'] and str(channel.id)!=row['dm_channel_id']:
                    await store.result(gid,rid,target,'failed',revision,detail='dm_channel_changed');return
            config=await store.settings(gid)
            view=views.card(row,config,guild_locale.language(gid),team=target=='channel',banner=banner,guild_name=guild.name)
            if mid:
                message=await channel.get_partial_message(int(mid)).edit(view=view,allowed_mentions=discord.AllowedMentions.none())
            else:
                message=await channel.send(view=view,allowed_mentions=discord.AllowedMentions.none())
            await store.result(gid,rid,target,'sent',revision,message_id=message.id,channel_id=channel.id)
    except discord.Forbidden:
        await store.result(gid,rid,target,'failed',revision,detail='dm_blocked' if target=='dm' else 'channel_permissions')
    except discord.NotFound:
        await store.result(gid,rid,target,'failed',revision,detail='message_missing')
    except (discord.HTTPException,TimeoutError):
        # Known message IDs can always be edited again. Never repeat a create
        # whose response may have been lost after Discord accepted the message.
        await store.result(gid,rid,target,'pending' if mid else 'unknown',revision,detail='uncertain')
    except Exception as error:
        LOG.warning('Special absence delivery pending: guild=%s target=%s error=%s',gid,target,type(error).__name__)
        await store.result(gid,rid,target,'pending' if mid else 'unknown',revision,detail='uncertain')


async def _ping(bot,guild,rid):
    row=await store.get(guild.id,rid)
    if row['ping_state']!='pending':return
    if not row['dm_message_id']:
        if row['dm_state'] in {'failed','unknown'}:
            await store.result(guild.id,rid,'ping',row['dm_state'],row['revision'],detail='status_dm_unavailable')
        return
    if row['dm_state']!='sent':return
    if not await store.claim(guild.id,rid,'ping'):return
    try:
        async with asyncio.timeout(10):
            user=bot.get_user(int(row['user_id'])) or await bot.fetch_user(int(row['user_id']))
            channel=user.dm_channel or await user.create_dm()
            if str(channel.id)!=row['dm_channel_id']:raise ValueError('dm_channel_changed')
            language=guild_locale.language(guild.id)
            phrase=views.common.tr(language,'Deine Sonderabmeldung wurde genehmigt.' if row['status']=='approved' else 'Deine Sonderabmeldung wurde abgelehnt.',
                'Your special absence was approved.' if row['status']=='approved' else 'Your special absence was rejected.')
            reference=discord.MessageReference(message_id=int(row['dm_message_id']),channel_id=channel.id,fail_if_not_exists=False)
            message=await channel.send(f"<@{row['user_id']}> {phrase}",reference=reference,mention_author=False,
                allowed_mentions=discord.AllowedMentions(everyone=False,roles=False,users=[discord.Object(int(row['user_id']))],replied_user=False))
            await store.result(guild.id,rid,'ping','sent',row['revision'],message_id=message.id)
    except discord.Forbidden:
        await store.result(guild.id,rid,'ping','failed',row['revision'],detail='dm_blocked')
    except Exception as error:
        LOG.warning('Special absence decision ping unconfirmed: guild=%s error=%s',guild.id,type(error).__name__)
        await store.result(guild.id,rid,'ping','unknown',row['revision'],detail='uncertain')


async def sync(bot,gid,*,request_id=None):
    guild=bot.get_guild(int(gid))
    if guild is None:return {}
    ids=await store.work(gid,request_id)
    config=await store.settings(gid)
    from utils.absence_views import banner_options
    banner=(await banner_options(gid,await base.settings(gid)))['banner_effective']
    gate=asyncio.Semaphore(3)
    results={}
    async def deliver(rid):
        async with gate,lock(gid,rid):
            for target in ('channel','dm'):await _target(bot,guild,rid,target,config,banner)
            await _ping(bot,guild,rid)
            row=await store.get(gid,rid)
            results[rid]={'channel':row['channel_state'],'dm':row['dm_state'],'ping':row['ping_state']}
    await asyncio.gather(*(deliver(rid) for rid in ids))
    return results

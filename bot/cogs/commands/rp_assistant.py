"""RP ingest and query workers; never await history scans in the gateway handler."""
from __future__ import annotations
import asyncio
import logging
import time
from datetime import datetime, timezone
import discord
from discord.ext import commands,tasks
from utils import rp_store as store,rp_assistant as service,rp_views as views,rp_parser as parser

LOG=logging.getLogger(__name__)

class RPAssistant(commands.Cog):
    def __init__(self,bot):
        self.bot=bot;self.configs={};self.queue=asyncio.Queue(maxsize=300);self.query_queue=asyncio.Queue(maxsize=4)
        self.workers=[];self.scan_lock=asyncio.Lock();self.query_slots=asyncio.Semaphore(2)
        self.pending=set();self.cooldowns={};self.notice_limits={};self.queued_queries=set();self.enqueue_limits={};self.last_cleanup=0;self.member_cursor={};self.member_guild_cursor=0

    def owns(self,gid):
        from utils.custom_bots import owns
        return owns(gid,getattr(self.bot.user,'id',None))

    async def cog_load(self):
        self.configs=dict(await store.guild_configs())
        self.workers=[asyncio.create_task(self.consume(queue)) for queue in (self.queue,self.query_queue) for _ in range(2)]
        self.maintain.start()

    def cog_unload(self):
        self.maintain.cancel()
        for worker in self.workers:worker.cancel()

    async def load(self,gid):
        config=await store.settings(gid);self.configs[gid]=config
        return config

    def active(self,gid,config):
        from utils import guild_modules
        return self.owns(gid) and service.premium(gid) and config.get('enabled') and guild_modules.is_enabled(gid,'rp-assistant')

    def reserves(self,gid,cid):
        config=self.configs.get(gid,{})
        return bool(config.get('enabled') and config.get('query_channel_id')==str(cid))

    @commands.Cog.listener()
    async def on_message(self,message):
        if not message.guild:return
        config=self.configs.get(message.guild.id)
        if not config or not self.active(message.guild.id,config):return
        source=next((s for s in service.readable_sources(message.guild,config) if s['channel_id']==str(message.channel.id)),None)
        query=str(message.channel.id)==config['query_channel_id'] and not message.author.bot and not message.webhook_id and bool(message.content.strip())
        if query:
            if not service.team(message.author,config) or not service.protected_channel(message.guild,message.channel,config):return
            context=await self.bot.get_context(message)
            if context.valid:return
        if query:
            key=(message.guild.id,message.author.id)
            if key in self.queued_queries or self.enqueue_limits.get(key,0)>time.monotonic():
                if self.notice_limits.get(key,0)<=time.monotonic():
                    self.notice_limits[key]=time.monotonic()+10
                    if len(self.notice_limits)>5000:self.notice_limits={k:v for k,v in self.notice_limits.items() if v>time.monotonic()}
                    await message.reply(view=views.card(message.guild.id,error='wait'),mention_author=False,allowed_mentions=discord.AllowedMentions.none())
                return
            self.enqueue_limits[key]=time.monotonic()+10
            self.queued_queries.add(key)
            if len(self.enqueue_limits)>5000:self.enqueue_limits={k:v for k,v in self.enqueue_limits.items() if v>time.monotonic()}
        if source or query:
            try:(self.query_queue if query else self.queue).put_nowait(('query' if query else 'ingest',message,source))
            except asyncio.QueueFull:
                # No data is lost: durable history cursors catch up later.
                self.queued_queries.discard((message.guild.id,message.author.id))
                LOG.warning('RP queue full for guild %s',message.guild.id)
                if query:await message.reply(view=views.card(message.guild.id,error='busy'),mention_author=False,allowed_mentions=discord.AllowedMentions.none())

    @commands.Cog.listener()
    async def on_raw_message_edit(self,payload):
        if not payload.guild_id:return
        config=self.configs.get(payload.guild_id,{})
        if not self.active(payload.guild_id,config):return
        source=next((s for s in config.get('sources',[]) if s['channel_id']==str(payload.channel_id)),None)
        if not source:return
        guild=self.bot.get_guild(payload.guild_id);channel=guild.get_channel(payload.channel_id) if guild else None
        if channel:
            try:
                async with asyncio.timeout(6):message=await channel.fetch_message(payload.message_id)
                self.queue.put_nowait(('ingest',message,source))
            except (discord.HTTPException,TimeoutError,asyncio.QueueFull):pass

    @commands.Cog.listener()
    async def on_raw_message_delete(self,payload):
        if payload.guild_id and self.owns(payload.guild_id) and any(s["channel_id"]==str(payload.channel_id) for s in self.configs.get(payload.guild_id,{}).get("sources",[])):
            await store.replace_message(payload.guild_id,payload.channel_id,payload.message_id,time.time())

    @commands.Cog.listener()
    async def on_raw_bulk_message_delete(self,payload):
        if payload.guild_id and self.owns(payload.guild_id) and any(s["channel_id"]==str(payload.channel_id) for s in self.configs.get(payload.guild_id,{}).get("sources",[])):
            for mid in payload.message_ids:await store.replace_message(payload.guild_id,payload.channel_id,mid,time.time())

    @commands.Cog.listener()
    async def on_member_remove(self,member):
        if member.guild.id in self.configs and self.owns(member.guild.id):await store.forget(member.guild.id,member.id,None)

    async def consume(self,queue):
        while True:
            kind,message,source=await queue.get()
            try:
                config=self.configs.get(message.guild.id,{})
                if not self.active(message.guild.id,config):continue
                if kind=='query':await self.query(message,config)
                elif source in service.readable_sources(message.guild,config):
                    async with asyncio.timeout(25):await service.ingest(message,source)
            except asyncio.CancelledError:raise
            except Exception as error:LOG.warning('RP worker: %s',type(error).__name__)
            finally:
                self.queued_queries.discard((message.guild.id,message.author.id))
                queue.task_done()

    async def query(self,message,config):
        key=(message.guild.id,message.author.id)
        now=time.monotonic()
        if message.created_at.timestamp()<time.time()-120:return
        if key in self.pending or self.cooldowns.get(key,0)>now:return
        self.pending.add(key);self.cooldowns[key]=now+10
        if len(self.cooldowns)>5000:self.cooldowns={k:v for k,v in self.cooldowns.items() if v>now}
        try:
            service.authorize_query(message.author,message.channel,config)
            async with asyncio.timeout(40),self.query_slots,message.channel.typing():
                data,explanation,degraded=await service.answer(message.guild,message.author,message.channel,message.content,config)
            fresh=await self.load(message.guild.id)
            service.authorize_query(message.author,message.channel,fresh)
            allowed={s['channel_id'] for s in service.readable_sources(message.guild,fresh,message.guild.get_member(message.author.id))}
            if any(row['channel_id'] not in allowed for row in data.get('events',[])+data.get('knowledge',[])):return
            await service.validate_association(message.guild,message.guild.get_member(message.author.id),fresh,data.get('lookup',{}))
            await message.reply(view=views.card(message.guild.id,data,explanation,degraded),mention_author=False,allowed_mentions=discord.AllowedMentions.none())
        except service.RPError as error:
            if str(error) in {'channel','team','disabled','premium'}:return
            # No sensitive data in error cards; nevertheless revalidate the channel.
            fresh=await self.load(message.guild.id)
            if self.active(message.guild.id,fresh) and service.team(message.author,fresh) and service.protected_channel(message.guild,message.channel,fresh):
                await message.reply(view=views.card(message.guild.id,error=error),mention_author=False,allowed_mentions=discord.AllowedMentions.none())
        except TimeoutError:
            await store.audit(message.guild.id,message.author.id,'query_timeout')
            fresh=await self.load(message.guild.id)
            try:service.authorize_query(message.author,message.channel,fresh)
            except service.RPError:return
            await message.reply(view=views.card(message.guild.id,error='busy'),mention_author=False,allowed_mentions=discord.AllowedMentions.none())
        except discord.HTTPException:
            LOG.warning('RP reply could not be delivered for guild %s',message.guild.id)
        except Exception as error:
            LOG.warning('RP query failed: %s',type(error).__name__)
            try:
                service.authorize_query(message.author,message.channel,self.configs.get(message.guild.id,{}))
                await message.reply(view=views.card(message.guild.id,error='busy'),mention_author=False,allowed_mentions=discord.AllowedMentions.none())
            except (service.RPError,discord.HTTPException):pass
        finally:self.pending.discard(key)

    async def batch(self,guild,config,source):
        cid=source['channel_id'];channel=guild.get_channel(int(cid))
        cursor=await store.cursor(guild.id,cid,version=parser.CONTROL_VERSION if source['kind']=='control' else None)
        if cursor['state']=='paused':return
        after=discord.Object(id=int(cursor['last_id'])) if cursor['last_id'] else datetime.fromtimestamp(cursor['since'],timezone.utc)
        count=0;warning=""
        await store.checkpoint(guild.id,cid,state='running',error='')
        try:
            async with asyncio.timeout(20):
                async for message in channel.history(limit=100,after=after,oldest_first=True):
                    fresh=self.configs.get(guild.id,{})
                    if fresh!=config or not self.active(guild.id,fresh):return
                    if source not in service.readable_sources(guild,config):raise service.RPError('source_permission')
                    outcome=await service.ingest(message,source)
                    if outcome:
                        warning=outcome
                        await store.audit(guild.id,"",outcome)
                    count+=1
                    await store.checkpoint(guild.id,cid,last_id=str(message.id),count=cursor['count']+count)
            await store.checkpoint(guild.id,cid,state='synced' if count<100 else 'queued',error=warning)
        except asyncio.CancelledError:raise
        except Exception as error:
            await store.checkpoint(guild.id,cid,state='retry',error=str(error)[:80] if isinstance(error,service.RPError) else type(error).__name__)

    async def refresh_profile(self,gid,guild,config):
        async with store.connection() as db:
            profiles=await (await db.execute('SELECT user_id,roblox_id,status,name,display_name FROM rp_profiles WHERE guild_id=? ORDER BY user_id LIMIT 1 OFFSET ?',
                (str(gid),self.member_cursor.get(gid,0)))).fetchall()
        if profiles:
            self.member_cursor[gid]=self.member_cursor.get(gid,0)+1
            uid=int(profiles[0]['user_id'])
            if guild.get_member(uid) is None:
                try:
                    async with asyncio.timeout(3):await guild.fetch_member(uid)
                except discord.NotFound:await store.forget(gid,uid,None)
                except (discord.HTTPException,TimeoutError):pass
        else:self.member_cursor[gid]=0
        if not self.active(gid,config):return
        if profiles and profiles[0]['status']!='conflict':
            profile=profiles[0]
            try:
                async with asyncio.timeout(3):resolved=await service.resolve({'id':profile['roblox_id']})
                display_name=resolved.get('display_name',profile['display_name'])
                if resolved['name']!=profile['name'] or display_name!=profile['display_name']:
                    async with store.connection() as db:
                        await db.execute('UPDATE rp_profiles SET name=?,display_name=? WHERE guild_id=? AND user_id=? AND roblox_id=?',
                            (resolved['name'],display_name,str(gid),profile['user_id'],profile['roblox_id']))
                        await db.commit()
            except (service.RPError,TimeoutError):pass

    @tasks.loop(seconds=3)
    async def maintain(self):
        if not self.bot.is_ready():return
        try:
            if time.monotonic()-self.last_cleanup>3600:
                await store.cleanup();self.last_cleanup=time.monotonic()
            # One bounded source batch per tick, rotating fairly across guilds/channels.
            local=[(gid,config,self.bot.get_guild(gid)) for gid,config in self.configs.items() if self.owns(gid) and self.bot.get_guild(gid)]
            if local:
                gid,config,guild=local[self.member_guild_cursor%len(local)]
                self.member_guild_cursor+=1
                await self.refresh_profile(gid,guild,config)
            choices=[]
            for gid,config in list(self.configs.items()):
                if not self.owns(gid):continue
                guild=self.bot.get_guild(gid)
                if not guild:continue
                if not self.active(gid,config):continue
                for source in service.readable_sources(guild,config):
                    cursor=await store.cursor(gid,source['channel_id'],version=parser.CONTROL_VERSION if source['kind']=='control' else None)
                    if cursor['state']!='paused':choices.append((cursor['updated_at'],guild,config,source))
            if choices:
                _,guild,config,source=min(choices,key=lambda item:item[0])
                async with self.scan_lock:await self.batch(guild,config,source)
        except asyncio.CancelledError:raise
        except Exception as error:LOG.warning('RP maintenance: %s',type(error).__name__)

    @maintain.before_loop
    async def before_maintain(self):await self.bot.wait_until_ready()

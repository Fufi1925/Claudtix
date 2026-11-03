"""RP ingest and query workers; never await history scans in the gateway handler."""
from __future__ import annotations
import asyncio
import logging
import time
from datetime import datetime, timezone
import discord
from discord.ext import commands,tasks
from utils import rp_store as store,rp_assistant as service,rp_views as views,rp_parser as parser,rp_scan,rp_identities

LOG=logging.getLogger(__name__)

class RPAssistant(commands.Cog):
    def __init__(self,bot):
        self.bot=bot;self.configs={};self.queue=asyncio.Queue(maxsize=300);self.query_queue=asyncio.Queue(maxsize=4)
        self.workers=[];self.scan_lock=asyncio.Lock();self.query_slots=asyncio.Semaphore(2)
        self.pending=set();self.cooldowns={};self.notice_limits={};self.queued_queries=set();self.enqueue_limits={};self.last_cleanup=0;self.member_cursor={};self.member_guild_cursor=0
        self.scan_jobs={};self.scan_slots=asyncio.Semaphore(2)

    def owns(self,gid):
        from utils.custom_bots import owns
        return owns(gid,getattr(self.bot.user,'id',None))

    async def cog_load(self):
        from utils.case_menu import DetailsButton
        self.bot.add_dynamic_items(DetailsButton)
        self.configs=dict(await store.guild_configs())
        async with store.connection() as db:
            for gid in self.configs:
                if self.owns(gid):await db.execute("UPDATE rp_cursors SET state=CASE WHEN finished_at>0 THEN 'synced' ELSE 'queued' END WHERE guild_id=? AND state='running'",(str(gid),))
            await db.commit()
        self.workers=[asyncio.create_task(self.consume(queue)) for queue in (self.queue,self.query_queue) for _ in range(2)]
        self.maintain.start()

    def cog_unload(self):
        from utils.case_menu import DetailsButton
        self.bot.remove_dynamic_items(DetailsButton)
        self.maintain.cancel()
        for worker in self.workers:worker.cancel()
        for job in list(self.scan_jobs.values()):job.cancel()

    async def load(self,gid):
        config=await store.settings(gid);self.configs[gid]=config
        return config

    def active(self,gid,config):
        from utils import guild_modules
        return self.owns(gid) and service.premium(gid) and config.get('enabled') and guild_modules.is_enabled(gid,'rp-assistant')

    def reserves(self,gid,cid):
        config=self.configs.get(gid,{})
        return bool(config.get('enabled') and config.get('query_channel_id')==str(cid))

    async def control_scan(self,gid,action):
        # History work never owns this lock. Controls cancel only this guild's
        # scan task, then update durable cursors before allowing another batch.
        async with self.scan_lock:
            job=self.scan_jobs.get(gid)
            if job and not job.done():
                job.cancel()
                await asyncio.gather(job,return_exceptions=True)
            config=await self.load(gid)
            await rp_scan.prepare(gid,config,action)
            if action!='pause':
                await rp_identities.sync(gid)
                await self.kick_scan(gid)

    async def kick_scan(self,gid):
        if gid in self.scan_jobs:return
        config=self.configs.get(gid,{})
        guild=self.bot.get_guild(gid)
        if not guild or not self.active(gid,config):return
        choices=[];now=time.time()
        saved={row['channel_id']:row for row in (await store.rows(gid,'rp_cursors',200))['items']}
        for source in service.readable_sources(guild,config):
            cursor=saved.get(source['channel_id'])
            if cursor is None or parser.source_version(source) is not None and cursor['parser_version']!=parser.source_version(source):
                cursor=await store.cursor(gid,source['channel_id'],version=parser.source_version(source))
            if cursor['state']=='paused' or cursor['retry_at']>now:continue
            if cursor['state']=='synced' and cursor['target_id'] and cursor['updated_at']>now-60:continue
            choices.append((cursor['state']=='synced',cursor['updated_at'],source,cursor))
        if not choices:return
        _,_,source,cursor=min(choices,key=lambda value:value[:2])
        if cursor['state']=='retry':await store.checkpoint(gid,source['channel_id'],state='queued',retry_at=0)
        async def work():
            try:
                async with self.scan_slots:
                    fresh=self.configs.get(gid,{})
                    if self.active(gid,fresh) and source in fresh['sources']:await self.batch(guild,fresh,source)
            except asyncio.CancelledError:raise
            except Exception as error:LOG.warning('RP scan worker: %s',type(error).__name__)
            finally:
                if self.scan_jobs.get(gid) is asyncio.current_task():self.scan_jobs.pop(gid,None)
        self.scan_jobs[gid]=asyncio.create_task(work())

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
        cursor=await store.cursor(guild.id,cid,version=parser.source_version(source))
        if cursor['state']=='paused':return
        if not cursor['target_id']:
            await rp_scan.prepare(guild.id,config|{'sources':[source]},'resume')
            cursor=await store.cursor(guild.id,cid)
        live=bool(cursor['finished_at'])
        target=rp_scan.boundary() if live else cursor['target_id']
        after=discord.Object(id=int(cursor['last_id'])) if cursor['last_id'] else datetime.fromtimestamp(cursor['since'],timezone.utc)
        count=0;warning=""
        await store.checkpoint(guild.id,cid,state='running',error='')
        try:
            async with asyncio.timeout(20):
                async for message in channel.history(limit=100,after=after,before=discord.Object(id=int(target)+1),oldest_first=True):
                    fresh=self.configs.get(guild.id,{})
                    if fresh!=config or not self.active(guild.id,fresh):
                        await store.checkpoint(guild.id,cid,state='queued')
                        return
                    if source not in service.readable_sources(guild,config):raise service.RPError('source_permission')
                    outcome=await service.ingest(message,source)
                    if outcome:
                        warning=outcome
                        await store.audit(guild.id,"",outcome)
                    count+=1
                    await store.checkpoint(guild.id,cid,last_id=str(message.id),count=cursor['count']+count)
            await store.checkpoint(guild.id,cid,state='synced' if count<100 else 'queued',error=warning,
                pages=cursor['pages']+1,finished_at=(cursor['finished_at'] if live else time.time()) if count<100 else cursor['finished_at'],
                failures=0,retry_at=0)
        except asyncio.CancelledError:raise
        except Exception as error:
            failures=cursor['failures']+1
            code=str(error) if isinstance(error,service.RPError) and str(error) in {'source_permission','roblox','roblox_missing','disabled'} else type(error).__name__
            await store.checkpoint(guild.id,cid,state='retry',error=code,failures=failures,retry_at=time.time()+min(300,5*2**min(failures-1,6)))

    async def refresh_profile(self,gid,guild,config):
        profiles=(await rp_identities.profiles(gid,{s['channel_id'] for s in service.readable_sources(guild,config)}))[self.member_cursor.get(gid,0):self.member_cursor.get(gid,0)+1]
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
                        table='nickname_links' if profile.get('source_type')=='nicknames' else 'rp_profiles'
                        changed=await db.execute(f'UPDATE {table} SET name=?,display_name=? WHERE guild_id=? AND user_id=? AND roblox_id=?',
                            (resolved['name'],display_name,str(gid),profile['user_id'],profile['roblox_id']))
                        if table=='nickname_links' and changed.rowcount:
                            await db.execute('UPDATE nickname_settings SET revision=revision+1 WHERE guild_id=?',(str(gid),))
                            await db.execute('UPDATE nickname_panels SET retry_at=0 WHERE guild_id=?',(str(gid),))
                        await db.commit()
            except (service.RPError,TimeoutError):pass

    @tasks.loop(seconds=3)
    async def maintain(self):
        if not self.bot.is_ready():return
        try:
            if time.monotonic()-self.last_cleanup>3600:
                await store.cleanup();self.last_cleanup=time.monotonic()
            active=[gid for gid,config in self.configs.items() if self.active(gid,config) and self.bot.get_guild(gid)]
            for gid in await rp_identities.pending(active):await rp_identities.sync(gid)
            # One bounded source batch per tick, rotating fairly across guilds/channels.
            local=[(gid,config,self.bot.get_guild(gid)) for gid,config in self.configs.items() if self.owns(gid) and self.bot.get_guild(gid)]
            if local:
                gid,config,guild=local[self.member_guild_cursor%len(local)]
                self.member_guild_cursor+=1
                await self.refresh_profile(gid,guild,config)
                if self.active(gid,config):await service.enrich_log_names(guild,config)
            from utils import case_menu
            await case_menu.tick(self.bot)
            # Schedule short-lived, cancellable tasks. A slow guild cannot
            # hold the scan controls or prevent other guilds from progressing.
            for gid in list(self.configs):
                if self.owns(gid):
                    async with self.scan_lock:await self.kick_scan(gid)
        except asyncio.CancelledError:raise
        except Exception as error:LOG.warning('RP maintenance: %s',type(error).__name__)

    @maintain.before_loop
    async def before_maintain(self):await self.bot.wait_until_ready()

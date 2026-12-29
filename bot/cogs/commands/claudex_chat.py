"""One bounded FIFO includes the provider request AND Discord delivery."""
from __future__ import annotations
from utils import message_style
from utils import guild_owner
import asyncio
from dataclasses import dataclass
import logging
import time
import discord
from discord.ext import commands, tasks
from utils import ai_chat as service, claudex_store as store, guild_modules, guild_locale

LOG=logging.getLogger(__name__)


@dataclass
class Job:
    guild: object
    channel: object
    user_id: int
    text: str
    job_id: str
    send: object
    done: asyncio.Future
    automatic: bool=True
    attachments: bool=False
    notice: object=None


class AIChat(commands.Cog):
    def __init__(self,bot):
        self.bot=bot;self.queue=asyncio.Queue(maxsize=8);self.worker=None
        self.admission={};self.notices={};self.notification_locks={}

    async def cog_load(self):self.reconcile.start()

    async def cog_unload(self):
        self.reconcile.cancel()
        if self.worker:
            self.worker.cancel()
            try:await self.worker
            except asyncio.CancelledError:pass
        while not self.queue.empty():
            job=self.queue.get_nowait()
            if not job.done.done():job.done.set_exception(service.ChatError('busy'))
            self.queue.task_done()

    def enqueue(self,job):
        if self.queue.full():raise service.ChatError('busy')
        # A disconnected command task must not leave an unobserved exception.
        job.done.add_done_callback(lambda done:done.exception() if not done.cancelled() else None)
        self.queue.put_nowait(job)
        if self.worker is None or self.worker.done():self.worker=asyncio.create_task(self._worker(),name='claudex-fifo')

    async def _worker(self):
        while True:
            job=await self.queue.get()
            try:
                async with asyncio.timeout(90):await self.process(job)
                if not job.done.done():job.done.set_result(None)
            except asyncio.CancelledError:
                if not job.done.done():job.done.cancel()
                raise
            except Exception as error:
                if not isinstance(error,service.ChatError):LOG.warning('Claudex request failed (%s)',type(error).__name__)
                safe_error=error if isinstance(error,service.ChatError) else service.ChatError('provider_unavailable')
                if job.notice:
                    try:
                        async with asyncio.timeout(10):await job.notice(safe_error)
                    except Exception:pass
                    if not job.done.done():job.done.set_result(None)
                elif not job.done.done():job.done.set_exception(safe_error)
            finally:self.queue.task_done()

    async def process(self,job):
        await service.require_premium(job.guild.id)
        config=await store.settings(job.guild.id)
        if not config['enabled'] or not config['deletion_ack'] or not guild_modules.is_enabled(job.guild.id,'ai-chat'):raise service.ChatError('disabled')
        if str(config['channel_id'])!=str(job.channel.id):raise service.ChatError('wrong_channel')
        if not job.automatic and not config['commands_enabled']:raise service.ChatError('disabled')
        if job.attachments or not isinstance(job.text,str) or not 1<=len(job.text.strip())<=2000:raise service.ChatError('text_only')
        if job.channel.slowmode_delay<5:
            try:await job.channel.edit(slowmode_delay=5,reason='Claudex KI: restore required slowmode')
            except discord.HTTPException:raise service.ChatError('channel_permissions') from None
        reserved=False;delivered=False
        try:
            try:await store.reserve(job.guild.id,job.user_id,job.job_id)
            except store.StoreError as error:raise service.ChatError(str(error)) from None
            reserved=True
            memory_version=await store.memory_version(job.guild.id,job.user_id)
            async with job.channel.typing():response,billable=await service.generate(job.guild.id,job.user_id,job.channel.id,job.text,config)
            await service.require_premium(job.guild.id)
            fresh=await store.settings(job.guild.id)
            if not fresh['enabled'] or str(fresh['channel_id'])!=str(job.channel.id) or not guild_modules.is_enabled(job.guild.id,'ai-chat'):raise service.ChatError('disabled')
            if await store.memory_version(job.guild.id,job.user_id)!=memory_version:raise service.ChatError('context_reset')
            with message_style.chat():
                await job.send(response)
            delivered=billable
            if billable:await store.record_turn(job.guild.id,job.user_id,job.channel.id,job.text,response,fresh['history_pairs'],expected_version=memory_version)
        finally:
            if reserved:await store.finish(job.job_id,delivered)

    async def respond(self,ctx,text):
        async def sender(content):await ctx.channel.send(content,allowed_mentions=discord.AllowedMentions.none(),suppress_embeds=True)
        identity=getattr(getattr(ctx,'interaction',None),'id',None) or ctx.message.id
        job=Job(ctx.guild,ctx.channel,ctx.author.id,text,f'discord:{ctx.guild.id}:{identity}',sender,asyncio.get_running_loop().create_future(),automatic=False)
        self.enqueue(job)
        await asyncio.shield(job.done)
        if ctx.interaction:
            try:await ctx.interaction.delete_original_response()
            except discord.HTTPException:pass

    @commands.Cog.listener()
    async def on_message(self,message):
        if not message.guild or message.author.bot or getattr(message,'webhook_id',None):return
        if not guild_modules.is_enabled(message.guild.id,'ai-chat'):return
        async with self.admission.setdefault(message.guild.id,asyncio.Lock()):
            config=await service.channel_settings(message.guild.id)
            if not config['enabled'] or str(config['channel_id'])!=str(message.channel.id):return
            context=await self.bot.get_context(message)
            if context.valid:return
            async def sender(content):await message.channel.send(content,allowed_mentions=discord.AllowedMentions.none(),suppress_embeds=True)
            async def notice(error):await self.send_notice(message,error)
            job=Job(message.guild,message.channel,message.author.id,message.content,f'discord:{message.guild.id}:{message.id}',sender,
                asyncio.get_running_loop().create_future(),attachments=bool(message.attachments or getattr(message,'stickers',())),notice=notice)
            try:self.enqueue(job)
            except service.ChatError:job=None
        try:
            if job is None:raise service.ChatError('busy')
            await asyncio.shield(job.done)
        except service.ChatError as error:
            await self.send_notice(message,error)

    async def send_notice(self,message,error):
        if str(error)=='duplicate':return
        now=time.monotonic();key=(message.guild.id,message.author.id)
        if self.notices.get(key,0)>now:return
        self.notices[key]=now+10
        if len(self.notices)>5000:self.notices={k:v for k,v in self.notices.items() if v>now}
        try:await message.channel.send(service.wording(str(error),guild_locale.language(message.guild.id)),allowed_mentions=discord.AllowedMentions.none(),suppress_embeds=True)
        except discord.HTTPException:pass

    @commands.hybrid_command(name='chat',description='Chat with Claudex KI in the configured Premium AI channel')
    @commands.guild_only()
    async def chat(self,ctx:commands.Context,*,text:str):
        await ctx.defer()
        try:await self.respond(ctx,text)
        except service.ChatError as error:await ctx.send(service.wording(str(error),guild_locale.language(ctx.guild.id)),ephemeral=True)

    @commands.hybrid_command(name='chat-clear',description='Delete your saved Claudex conversation on this server')
    @commands.guild_only()
    async def clear(self,ctx:commands.Context):
        await ctx.defer(ephemeral=True);await service.clear(ctx.guild.id,ctx.author.id)
        await ctx.send('Dein Claudex-Gesprächsverlauf wurde gelöscht.' if guild_locale.language(ctx.guild.id)=='de' else 'Your Claudex conversation history has been deleted.',ephemeral=True)

    @commands.hybrid_command(name='chat-channel',description='Configure Claudex; five slowmode removals in 60 seconds delete the selected channel')
    @commands.guild_only()
    @commands.has_guild_permissions(manage_channels=True)
    async def channel(self,ctx:commands.Context,channel:discord.TextChannel|None=None,enabled:bool=True,confirm_deletion:bool=False):
        await ctx.defer(ephemeral=True);target=channel or ctx.channel
        try:
            await service.configure(ctx.guild,{'channel_id':str(target.id),'enabled':enabled,'deletion_ack':confirm_deletion})
            await ctx.send('Claudex KI gespeichert. Slowmode: mindestens 5 Sekunden.' if guild_locale.language(ctx.guild.id)=='de' else 'Claudex KI saved. Minimum slowmode: 5 seconds.',ephemeral=True)
        except (service.ChatError,discord.HTTPException) as error:
            await ctx.send(service.wording(str(error) if isinstance(error,service.ChatError) else 'channel_permissions',guild_locale.language(ctx.guild.id)),ephemeral=True)

    @commands.Cog.listener()
    async def on_guild_channel_update(self,before,after):
        if not isinstance(after,discord.TextChannel) or before.slowmode_delay==after.slowmode_delay or after.slowmode_delay>=5:return
        if not guild_modules.is_enabled(after.guild.id,'ai-chat'):return
        try:await service.require_premium(after.guild.id)
        except service.ChatError:return
        async with service._config_locks.setdefault(after.guild.id,asyncio.Lock()):
            result=await store.slowmode_event(after.guild.id,after.id)
            if not result:return
            service._claudex_cache.pop(after.guild.id,None)
            if result['incident']:
                try:
                    await after.delete(reason='Claudex KI stopped: slowmode removed five times in sixty seconds')
                    await store.incident_result(result['incident'],deleted=True)
                except discord.HTTPException:LOG.warning('Claudex stopped; AI channel could not be deleted (guild %s)',after.guild.id)
                await self.notify_owner({'id':result['incident'],'guild_id':after.guild.id,'channel_id':after.id})
            else:
                try:await after.edit(slowmode_delay=5,reason='Claudex KI: restore required slowmode')
                except discord.HTTPException:LOG.warning('Claudex slowmode restoration failed (guild %s)',after.guild.id)

    async def notify_owner(self,incident):
        async with self.notification_locks.setdefault(incident['id'],asyncio.Lock()):
            async with store.connection() as db:
                row=await (await db.execute('SELECT dm_sent FROM claudex_incidents WHERE id=?',(incident['id'],))).fetchone()
            if not row or row[0]:return
            await self._notify_owner(incident)

    async def _notify_owner(self,incident):
        guild=self.bot.get_guild(incident['guild_id'])
        if guild is None:return
        text=('Bitte entferne die Slowmode im Claudex-Kanal nicht. Nach fünf Änderungen innerhalb einer Minute wurde der KI-Chat gestoppt und die Löschung des ausgewählten Kanals ausgelöst. Falls Discord die Löschung verweigert hat, bleibt der KI-Chat trotzdem aus. Du kannst ihn im Dashboard nach erneuter Bestätigung einrichten.' if guild_locale.language(guild.id)=='de' else
            'Please do not remove slowmode in the Claudex channel. After five changes within one minute, AI chat was stopped and deletion of the selected channel was triggered. If Discord rejected deletion, AI chat remains disabled. Set it up again in the dashboard after confirming the rule.')
        try:
            owner=await guild_owner.recipient(self.bot, guild)
            await guild_owner.send_notification(owner, guild, f'Claudex KI · {discord.utils.escape_markdown(guild.name)}\n\n{text}',allowed_mentions=discord.AllowedMentions.none())
            await store.incident_result(incident['id'],dm_sent=True)
        except discord.HTTPException:pass

    @tasks.loop(minutes=5)
    async def reconcile(self):
        try:
            await store.purge_history()
            for guild_id,config in await store.active_settings():
                guild=self.bot.get_guild(guild_id)
                if not guild or not guild_modules.is_enabled(guild_id,'ai-chat'):continue
                try:await service.require_premium(guild_id)
                except service.ChatError:continue
                channel=guild.get_channel(int(config['channel_id'])) if config['channel_id'] else None
                if channel and config['deletion_ack'] and channel.slowmode_delay<5:
                    try:await channel.edit(slowmode_delay=5,reason='Claudex KI: restore slowmode after restart')
                    except discord.HTTPException:pass
            for incident in await store.pending_notifications():await self.notify_owner(incident)
        except Exception as error:LOG.warning('Claudex reconciliation will retry (%s)',type(error).__name__)

    @reconcile.before_loop
    async def before_reconcile(self):await self.bot.wait_until_ready()

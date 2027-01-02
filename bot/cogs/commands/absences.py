"""Persistent self-service absence panel, private forms and restart recovery."""
from __future__ import annotations
import asyncio
import json
import logging
import re
import discord
from discord.ext import commands, tasks
from utils import absence_store as store, absence_views as views, guild_locale

LOG = logging.getLogger(__name__)
from utils.absence_views import banner_options, error_text
from utils import advertising_banner
from utils.async_locks import CrossLoopLock
from utils.problem_tracker import ProblemTracker


class SpecialRejection(discord.ui.Modal):
    def __init__(self,cog,interaction,request_id):
        language=guild_locale.language(interaction.guild_id)
        super().__init__(title=views.tr(language,'Sonderabmeldung ablehnen','Reject special absence'),timeout=300)
        self.cog,self.request_id=cog,request_id
        self.origin=(interaction.guild_id,interaction.channel_id,interaction.message.id,interaction.user.id)
        self.note=discord.ui.TextInput(label=views.tr(language,'Begründung','Decision note'),style=discord.TextStyle.paragraph,required=False,max_length=500)
        self.add_item(self.note)
    async def on_submit(self,interaction):
        await self.cog.review_special(interaction,self.request_id,False,str(self.note.value),origin=self.origin)


class AbsenceForm(discord.ui.Modal):
    def __init__(self, cog, interaction, config):
        language = guild_locale.language(interaction.guild_id)
        t = lambda de,en: views.tr(language,de,en)
        super().__init__(title=t("Abmelden", "Mark absent"), timeout=600)
        self.cog, self.guild_id, self.user_id = cog, interaction.guild_id, interaction.user.id
        self.message_id, self.channel_id = interaction.message.id, interaction.channel_id
        self.chat_visible=bool(config.get("log_in_chat",False))
        self.duration = self.reason = None
        if config["ask_duration"]:
            self.duration = discord.ui.TextInput(label=t("Wie lange bist du nicht da?", "How long will you be away?"), placeholder=t("z. B. 2d, 3 Stunden oder 1w 2d", "e.g. 2d, 3 hours or 1w 2d"), required=True, max_length=80)
            self.add_item(self.duration)
        if config["ask_reason"]:
            label=t('Grund (bei Sonderanfrage im Freigabekanal)','Reason (shown to special-absence reviewers)') if config.get('special_approval_enabled') else t("Grund (im Panel-Kanal sichtbar)", "Reason (visible in the panel channel)") if config.get("log_in_chat",False) else t("Warum meldest du dich ab?", "Why are you marking yourself absent?")
            self.reason = discord.ui.TextInput(label=label, style=discord.TextStyle.paragraph, required=True, max_length=1000)
            self.add_item(self.reason)

    async def on_submit(self, interaction):
        await interaction.response.defer(ephemeral=True, thinking=True)
        if interaction.guild_id != self.guild_id or interaction.user.id != self.user_id:
            return await self.cog.reply(interaction, error_text(self.guild_id, "old_panel"))
        await self.cog.start(interaction, str(self.reason.value) if self.reason else "", str(self.duration.value) if self.duration else "", self.message_id, self.channel_id,chat_visible=self.chat_visible)

    async def on_error(self, interaction, error):
        LOG.error("Absence form failed: %s", type(error).__name__)
        await self.cog.reply(interaction, error_text(self.guild_id, error))


class Absences(commands.Cog):
    def __init__(self, bot):
        self.bot = bot
        self.cached = {}
        self.fingerprints = {}
        self.warming = {}
        self.panel_locks = {}
        self._maintenance_problems = ProblemTracker()
        self.persistent = views.AbsencePanel(self, store.DEFAULTS, banner=False)

    async def cog_load(self):
        self.bot.add_view(self.persistent)
        self.maintain.start()

    def cog_unload(self):
        self.maintain.cancel()
        self.persistent.stop()
        for task in self.warming.values(): task.cancel()

    def owns(self, gid):
        from utils.custom_bots import owns
        return owns(gid, getattr(self.bot.user, "id", None))

    async def reply(self, interaction, text):
        sender = interaction.followup.send if interaction.response.is_done() else interaction.response.send_message
        await sender(view=views.notice(text), ephemeral=True, allowed_mentions=discord.AllowedMentions.none())

    async def load(self, gid):
        config, panel = await store.settings(gid), await store.panel(gid)
        from utils import absence_special_store as special
        policy=await special.settings(gid)
        config=config|{'special_approval_enabled':policy['enabled'],'special_threshold_days':policy['threshold_days']}
        self.cached[gid] = (config, panel)
        return config, panel

    async def panel_action(self, interaction, action):
        gid = interaction.guild_id
        if not gid or not interaction.message or interaction.user.bot or not self.owns(gid):
            return await self.reply(interaction, error_text(gid, "old_panel"))
        # Opening a modal must acknowledge the component within three seconds.
        # Warm caches are populated on publish/startup; cold reads have a hard cap.
        if gid not in self.cached:
            if gid not in self.warming or self.warming[gid].done():
                async def warm():
                    try: await self.load(gid)
                    except Exception as error: LOG.warning("Absence cache warming failed: %s", type(error).__name__)
                self.warming[gid] = asyncio.create_task(warm())
            return await self.reply(interaction, views.tr(guild_locale.language(gid), "Das Panel wird noch geladen. Bitte klicke gleich erneut.", "The panel is still loading. Please click again shortly."))
        config, panel = self.cached[gid]
        if not panel or str(interaction.message.id) != panel["message_id"] or str(interaction.channel_id) != panel["channel_id"]:
            return await self.reply(interaction, error_text(gid, "old_panel"))
        if action == "start" and (not config["enabled"] or config["channel_id"] != panel["channel_id"]):
            return await self.reply(interaction, error_text(gid, "disabled"))
        if action == "start" and (config["ask_reason"] or config["ask_duration"]):
            return await interaction.response.send_modal(AbsenceForm(self, interaction, config))
        await interaction.response.defer(ephemeral=True, thinking=True)
        if action == "start":
            return await self.start(interaction, "", "", interaction.message.id, interaction.channel_id,chat_visible=bool(config.get("log_in_chat",False)))
        try:
            # Revalidate the stored panel after acknowledging a return click.
            _, current = await self.load(gid)
            if not current or current["message_id"] != str(interaction.message.id):
                raise store.Conflict("old_panel")
            row = await store.end(gid, interaction.user.id, user_id=interaction.user.id)
            await self.sync_shifts(gid, entry_id=row['id'])
            role_results=await self.sync_roles(gid,user_id=row['user_id'])
            await interaction.followup.send(view=views.confirmation(row, interaction.guild.name, guild_locale.language(gid), row["state"],role_pending=bool(role_results.get(row["user_id"]))), ephemeral=True, allowed_mentions=discord.AllowedMentions.none())
            await self.deliver(gid)
        except store.Conflict as error:
            await self.reply(interaction, error_text(gid, error))
        except Exception as error:
            LOG.error("Absence return failed: %s", type(error).__name__)
            await self.reply(interaction, error_text(gid, error))

    async def start(self, interaction, reason, duration, message_id, channel_id, *, chat_visible=None):
        gid = interaction.guild_id
        try:
            if not self.owns(gid): raise store.Conflict("old_panel")
            config=await store.settings(gid)
            chat_eligible=chat_visible is not False and bool(config.get("log_in_chat",False)) and await views.can_change_chat_log(gid)
            row = await store.start(gid, interaction.user.id, interaction.user.display_name, reason, duration,
                                    panel_message=message_id, panel_channel=channel_id, chat_eligible=chat_eligible)
            if row['state']=='pending':
                from utils import absence_special_views as special_views
                outcomes=await self.sync_special(gid,request_id=row['id'])
                delivery=outcomes.get(row['id'],{})
                return await interaction.followup.send(view=special_views.submitted(row,guild_locale.language(gid),sent=delivery.get('channel')=='sent',dm_failed=delivery.get('dm')!='sent'),ephemeral=True,allowed_mentions=discord.AllowedMentions.none())
            await self.sync_shifts(gid, entry_id=row['id'])
            role_results=await self.sync_roles(gid,user_id=row['user_id'])
            await interaction.followup.send(view=views.confirmation(row, interaction.guild.name, guild_locale.language(gid),role_pending=bool(role_results.get(row["user_id"]))), ephemeral=True, allowed_mentions=discord.AllowedMentions.none())
            statuses, chat_statuses = await asyncio.gather(self.deliver(gid),self.deliver_chat(gid))
            if any(entry_id==row['id'] and status not in {'sent','skipped'} for entry_id,status in chat_statuses):
                await self.reply(interaction,views.tr(guild_locale.language(gid),"Deine Abmeldung ist gespeichert. Chat-Log oder Panelaktualisierung wurden nicht bestätigt; der Status steht im Dashboard.","Your absence is saved. The chat log or panel update could not be confirmed; check its status in the dashboard."))
            if any(uid == str(interaction.user.id) and status in {"failed","unknown"} for uid,status in statuses):
                await self.reply(interaction, views.tr(guild_locale.language(gid), "Deine Abmeldung ist gespeichert. Die DM konnte aber nicht sicher zugestellt werden. Prüfe deine DM-Einstellungen.", "Your absence is saved, but the DM could not be confirmed. Check your DM settings."))
        except store.Conflict as error:
            await self.reply(interaction, error_text(gid, error))
        except Exception as error:
            LOG.error("Absence registration failed: %s", type(error).__name__)
            await self.reply(interaction, error_text(gid, error))

    async def sync_shifts(self, gid, *, entry_id=None):
        from utils import absence_shifts
        try:
            await absence_shifts.sync(self.bot, gid, entry_id=entry_id)
        except Exception as error:
            # The absence is committed; durable jobs retry after a restart or outage.
            LOG.warning("Absence shift sync pending: guild=%s error=%s", gid, type(error).__name__)

    async def sync_roles(self,gid,*,user_id=None):
        from utils import absence_roles
        if not self.owns(gid):return {}
        try:
            return await absence_roles.sync(self.bot,gid,user_id=user_id)
        except Exception as error:
            LOG.warning('Absence role sync pending: guild=%s error=%s',gid,type(error).__name__)
            return {str(user_id):'role_pending'} if user_id is not None else {}

    async def sync_special(self,gid,*,request_id=None):
        if not self.owns(gid):return {}
        from utils import absence_special_delivery
        try:return await absence_special_delivery.sync(self.bot,gid,request_id=request_id)
        except Exception as error:
            LOG.warning('Special absence delivery pending: guild=%s error=%s',gid,type(error).__name__)
            return {}

    @commands.Cog.listener()
    async def on_interaction(self,interaction):
        custom_id=(getattr(interaction,'data',None) or {}).get('custom_id','')
        match=re.fullmatch(r'cloudtix:absence-special:(approve|reject):([a-f0-9]{32})',custom_id)
        if not match:return
        if not interaction.guild_id or not self.owns(interaction.guild_id) or not interaction.message or interaction.message.author.id!=self.bot.user.id:
            return await self.reply(interaction,error_text(interaction.guild_id,'old_panel'))
        if match[1]=='reject':return await interaction.response.send_modal(SpecialRejection(self,interaction,match[2]))
        await self.review_special(interaction,match[2],True)

    async def review_special(self,interaction,request_id,approve,note='',*,origin=None):
        if not interaction.response.is_done():await interaction.response.defer(ephemeral=True,thinking=True)
        gid=interaction.guild_id
        try:
            if not gid or not self.owns(gid):raise store.Conflict('old_panel')
            if origin is None:
                if not interaction.message or interaction.message.author.id!=self.bot.user.id:raise store.Conflict('old_panel')
                origin=(gid,interaction.channel_id,interaction.message.id,interaction.user.id)
            if origin[0]!=gid or origin[1]!=interaction.channel_id or origin[3]!=interaction.user.id:raise store.Conflict('old_panel')
            from utils import absence_special_store as special
            request=await special.get(gid,request_id)
            if not request or request['channel_id']!=str(origin[1]) or request['channel_message_id']!=str(origin[2]):raise store.Conflict('old_panel')
            async with asyncio.timeout(8):member=await interaction.guild.fetch_member(interaction.user.id)
            row=await special.decide(gid,request_id,member.id,[r.id for r in member.roles],approve,note)
            if approve:
                await self.sync_shifts(gid,entry_id=row['entry_id'])
                await self.sync_roles(gid,user_id=row['user_id'])
            await self.reply(interaction,views.tr(guild_locale.language(gid),'Sonderabmeldung genehmigt. Das Mitglied ist jetzt abgemeldet.' if approve else 'Sonderabmeldung abgelehnt.', 'Special absence approved. The member is now marked absent.' if approve else 'Special absence rejected.'))
            await self.sync_special(gid,request_id=request_id)
            if approve:await self.deliver_chat(gid,entry_id=row['entry_id'])
        except store.Conflict as error:await self.reply(interaction,error_text(gid,error))
        except (discord.HTTPException,TimeoutError):await self.reply(interaction,views.tr(guild_locale.language(gid),'Die Prüfung konnte nicht bestätigt werden. Bitte erneut versuchen.','The check could not be confirmed. Please try again.'))
        except Exception as error:
            LOG.warning('Special absence review failed: guild=%s error=%s',gid,type(error).__name__)
            await self.reply(interaction,error_text(gid,error))

    async def deliver(self, gid):
        if not self.owns(gid): return []
        guild = self.bot.get_guild(gid)
        if not guild: return []
        rows = await store.claim_notifications(gid)
        grouped, statuses = {}, []
        for row in rows: grouped.setdefault(row["user_id"], []).append(row)
        semaphore = asyncio.Semaphore(4)
        async def send_user(records):
            for row in records:
                try:
                    async with semaphore, asyncio.timeout(8):
                        user = self.bot.get_user(int(row["user_id"])) or await self.bot.fetch_user(int(row["user_id"]))
                        with guild_locale.scope(gid):
                            await user.send(view=views.confirmation(row, guild.name, guild_locale.language(gid), row["event"]), allowed_mentions=discord.AllowedMentions.none())
                except discord.Forbidden:
                    status, detail = "failed", "dm_blocked"
                except (discord.HTTPException, TimeoutError):
                    status, detail = "unknown", "uncertain"
                except Exception as error:
                    LOG.error("Absence DM failed: %s", type(error).__name__)
                    status, detail = "failed", "failed"
                else: status, detail = "sent", ""
                await store.notification_result(row["id"], status, detail)
                statuses.append((row["user_id"],status))
        await asyncio.gather(*(send_user(records) for records in grouped.values()))
        return statuses

    def panel_lock(self,gid):
        return self.panel_locks.setdefault(gid,CrossLoopLock())

    async def publish(self, guild, actor, *, automatic=False):
        async with self.panel_lock(guild.id):
            return await self._publish(guild,actor,automatic=automatic)

    async def _publish(self, guild, actor, *, automatic=False):
        config, previous = await self.load(guild.id)
        if not self.owns(guild.id): raise store.Conflict("old_panel")
        if automatic and (not previous or not previous["message_id"] or previous["status"] != "ready"):
            return previous
        # Save can disable the old panel, but moving/publishing a message is
        # always an explicit dashboard action. Existing return buttons stay usable.
        channel_id = previous["channel_id"] if automatic else config["channel_id"]
        channel = guild.get_channel(int(channel_id)) if channel_id else None
        if not channel: raise store.Conflict("channel")
        if not automatic and not config["enabled"]: raise store.Conflict("disabled")
        options = await banner_options(guild.id, config)
        language = guild_locale.language(guild.id)
        signature = json.dumps([config, language, options["banner_effective"], options["chat_log_effective"], advertising_banner.REVISION, views.REVISION], sort_keys=True)
        if automatic and self.fingerprints.get(guild.id) == signature:
            return previous
        operation, previous = await store.reserve_panel(guild.id)
        banner = discord.File(views.FOOTER, filename=advertising_banner.FILENAME) if options["banner_effective"] else None
        rendered = config | {"enabled":False} if automatic and config["channel_id"] != previous["channel_id"] else config
        rendered=rendered|{"log_in_chat":options['chat_log_effective']}
        view = views.AbsencePanel(self, rendered, language, banner=options["banner_effective"])
        try:
            async with asyncio.timeout(15):
                message = None
                if previous and previous["message_id"] and previous["channel_id"] == str(channel.id):
                    try:
                        message = await channel.get_partial_message(int(previous["message_id"])).edit(view=view, attachments=[banner] if banner else [], allowed_mentions=discord.AllowedMentions.none())
                    except discord.NotFound:
                        if automatic:
                            await store.finish_panel(guild.id, operation, actor, status="missing")
                            return previous
                if message is None:
                    message = await channel.send(view=view, **({"file":banner} if banner else {}), allowed_mentions=discord.AllowedMentions.none())
        except (TimeoutError, discord.HTTPException) as error:
            await store.finish_panel(guild.id, operation, actor, status="error" if isinstance(error,discord.Forbidden) else "uncertain")
            raise
        except Exception:
            await store.finish_panel(guild.id, operation, actor, status="error")
            raise
        finally:
            if banner: banner.close()
        await store.finish_panel(guild.id, operation, actor, channel_id=channel.id, message_id=message.id)
        self.fingerprints[guild.id] = signature
        await self.load(guild.id)
        if previous and previous["message_id"] and previous["channel_id"] != str(channel.id):
            old = guild.get_channel(int(previous["channel_id"]))
            if old:
                try:
                    async with asyncio.timeout(5):
                        await old.get_partial_message(int(previous["message_id"])).edit(view=views.AbsencePanel(self, config, language, banner=False, moved=True), attachments=[], allowed_mentions=discord.AllowedMentions.none())
                except discord.HTTPException: pass
        return await store.panel(guild.id)

    async def deliver_chat(self,gid,*,entry_id=None):
        if not self.owns(gid):return []
        guild=self.bot.get_guild(gid)
        if not guild:return []
        statuses=[]
        async with self.panel_lock(gid):
            for _ in range(1 if entry_id else 10):
                row=await store.claim_chat_log(gid,entry_id=entry_id) if entry_id else await store.claim_chat_log(gid)
                if not row:break
                config,panel=await self.load(gid)
                options=await banner_options(gid,config)
                config,panel=await self.load(gid)
                is_special=bool(row.get('is_special'))
                if is_special and not options.get('chat_log_effective',False):row=dict(row)|{'reason':''}
                if is_special and config['enabled'] and (not panel or panel['status']=='missing'):
                    try:
                        await self._publish(guild,'system')
                        config,panel=await self.load(gid)
                    except (store.Conflict,discord.HTTPException,TimeoutError):
                        await store.chat_result(row['entry_id'],'failed',detail='panel_unavailable')
                        statuses.append((row['entry_id'],'failed'));continue
                if not self.owns(gid) or not (is_special or options['chat_log_customizable'] and config.get('log_in_chat',False)) or not config['enabled'] or not panel or config['channel_id']!=row['channel_id'] or panel['channel_id']!=row['channel_id']:
                    await store.chat_result(row['entry_id'],'skipped',detail='disabled_or_moved')
                    statuses.append((row['entry_id'],'skipped'));continue
                if panel['status']=='publishing':
                    await store.chat_result(row['entry_id'],'posted' if row['message_id'] else 'pending')
                    break
                if panel['status']!='ready':
                    await store.chat_result(row['entry_id'],'unknown' if panel['status']=='uncertain' else 'failed',detail='panel_unavailable')
                    statuses.append((row['entry_id'],'failed'));continue
                options['banner_effective']=bool(config['show_banner']) or not options['banner_customizable']
                try:
                    status=await self.rotate_after_log(guild,config,options,row)
                except store.Conflict:
                    await store.chat_result(row['entry_id'],'posted' if row['message_id'] else 'pending')
                    break
                statuses.append((row['entry_id'],status))
                if status!='sent':break
        return statuses

    async def rotate_after_log(self,guild,config,options,row):
        channel=guild.get_channel(int(row['channel_id']))
        if not channel:
            await store.chat_result(row['entry_id'],'failed',detail='channel_missing')
            return 'failed'
        operation,previous=await store.reserve_panel(guild.id)
        phase='log';banner=None
        try:
            if not row['message_id']:
                async with asyncio.timeout(10):
                    message=await channel.send(view=views.chat_log(row,guild_locale.language(guild.id)),allowed_mentions=discord.AllowedMentions.none())
                row['message_id']=str(message.id)
                await store.chat_result(row['entry_id'],'posted',message_id=message.id)
            phase='panel'
            await store.chat_result(row['entry_id'],'moving')
            banner=discord.File(views.FOOTER,filename=advertising_banner.FILENAME) if options['banner_effective'] else None
            async with asyncio.timeout(15):
                message=await channel.send(view=views.AbsencePanel(self,config,guild_locale.language(guild.id),banner=options['banner_effective']),
                    **({'file':banner} if banner else {}),allowed_mentions=discord.AllowedMentions.none())
            # Only now retire the previous panel. The public log is never deleted.
            phase='persist'
            await store.finish_panel(guild.id,operation,row['user_id'],channel_id=channel.id,message_id=message.id,remember_previous=True)
            await store.chat_result(row['entry_id'],'sent')
            await self.load(guild.id)
            self.fingerprints.pop(guild.id,None)
        except asyncio.CancelledError:
            # On restart an abandoned in-flight attempt becomes unknown, never
            # an automatic duplicate of a possibly delivered Discord message.
            raise
        except (discord.Forbidden,discord.NotFound) as error:
            await store.restore_panel(guild.id,operation,previous)
            status='posted' if row['message_id'] else 'failed'
            await store.chat_result(row['entry_id'],status,detail='panel_failed' if row['message_id'] else 'channel_unavailable')
            LOG.warning('Absence chat delivery rejected for %s: %s',guild.id,type(error).__name__)
            return status
        except Exception as error:
            if phase=='log':await store.restore_panel(guild.id,operation,previous)
            else:await store.finish_panel(guild.id,operation,row['user_id'],status='uncertain')
            await store.chat_result(row['entry_id'],'unknown',detail='panel_uncertain' if phase!='log' else 'uncertain')
            LOG.warning('Absence chat delivery unconfirmed for %s: %s',guild.id,type(error).__name__)
            return 'unknown'
        finally:
            if banner:banner.close()
        try:
            async with asyncio.timeout(5):await channel.get_partial_message(int(previous['message_id'])).delete()
        except discord.NotFound:pass
        except (discord.HTTPException,TimeoutError):
            # The stored current ID already makes old buttons unusable.
            try:
                async with asyncio.timeout(5):
                    await channel.get_partial_message(int(previous['message_id'])).edit(view=views.AbsencePanel(self,config,guild_locale.language(guild.id),banner=False,moved=True),attachments=[],allowed_mentions=discord.AllowedMentions.none())
            except (discord.HTTPException,TimeoutError):
                await store.chat_result(row['entry_id'],'sent',detail='old_panel_cleanup_failed')
        return 'sent'

    @tasks.loop(seconds=30)
    async def maintain(self):
        try:
            records, work = await store.runtime_state()
            for row in records:
                gid = int(row["guild_id"])
                guild = self.bot.get_guild(gid)
                if not guild or not self.owns(gid): continue
                config = store.DEFAULTS | json.loads(row["settings"])
                policy=json.loads(row.get('special_settings') or '{}')
                config|={'special_approval_enabled':bool(policy.get('enabled')),'special_threshold_days':policy.get('threshold_days',3)}
                self.cached[gid] = (config, row if row["message_id"] else None)
                try:
                    await self.sync_shifts(gid)
                    await self.sync_roles(gid)
                    if gid in work:
                        await store.expire(gid)
                        await self.sync_shifts(gid)
                        await self.sync_roles(gid)
                        await self.deliver(gid)
                        await self.sync_special(gid)
                        await self.deliver_chat(gid)
                    if row["message_id"] and row["status"] == "ready":
                        await self.publish(guild, "system", automatic=True)
                    self._maintenance_problems.recover(gid)
                except Exception as error:
                    # Never store/log absence reasons, HTTP bodies or tokens.
                    state = (type(error).__name__, str(error) if isinstance(error, store.Conflict) else getattr(error, "code", None))
                    if self._maintenance_problems.changed(gid, state):
                        LOG.warning("Absence maintenance: guild=%s error=%s code=%s; check panel channel and bot permissions (retries continue)", gid, *state,
                                    exc_info=not isinstance(error, (store.Conflict, discord.HTTPException)))
            self._maintenance_problems.recover("storage")
        except Exception as error:
            if self._maintenance_problems.changed("storage", type(error).__name__):
                LOG.exception("Absence maintenance unavailable (%s); retrying next cycle", type(error).__name__)

    @maintain.before_loop
    async def ready(self):
        await self.bot.wait_until_ready()

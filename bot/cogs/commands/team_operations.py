"""Activity confirmation buttons and persistent on/off-shift commands."""
from __future__ import annotations
from utils import message_colors

import asyncio
from collections import OrderedDict
from utils.runtime_faults import Faults
import hashlib
import json
import logging
import time
from contextlib import aclosing

import discord
from discord import app_commands
from discord.ext import commands, tasks

from database.resilience import report_unavailable, unavailable
from utils import team_operations as store, guild_modules, shift_stats, shift_views, shift_panel, shift_logs
from utils.teamlist_render import ensure_members
from utils.emoji import TICK, CROSS, ICONS_PAUSE
from utils.panels import StatusCard, from_embed

log = logging.getLogger(__name__)


def tr(language, de, en):
    return de if str(language).startswith("de") else en


async def send_notice(interaction, text, *, system="activity-check", tone="info"):
    """One private V2 response path for fresh and deferred interactions."""
    title = (tr(interaction.locale, "Schichtsystem", "Shift system") if system == "shifts"
             else tr(interaction.locale, "Aktivitäts-Check", "Activity check"))
    options = {"view": StatusCard(title, text, tone=tone), "ephemeral": True,
               "allowed_mentions": discord.AllowedMentions.none()}
    if interaction.response.is_done():
        return await interaction.followup.send(**options)
    return await interaction.response.send_message(**options)


def enabled(guild, system="activity-check"):
    return guild is not None and guild_modules.is_enabled(guild.id, system)


def result_embeds(check, yes, no):
    """Keep every mention, splitting before Discord's field/embed limits."""
    lang = check["language"]
    config=store.check_config(check)
    progress=check.get("role_progress",{})
    pages = []
    embed = None
    for label, members in [(tr(lang,"Reagiert","Responded"),yes), (tr(lang,"Nicht reagiert","Not responded"),no)]:
        chunks, chunk = [], ""
        for user_id in members:
            line = f"<@{user_id}>\n"
            if len(chunk) + len(line) > 950:
                chunks.append(chunk); chunk = ""
            chunk += line
        chunks.append(chunk or "—")
        for index, value in enumerate(chunks):
            if embed is None or len(embed.fields) >= 4:
                embed = discord.Embed(title=tr(lang,"Aktivitäts-Check","Activity check"),
                    description=(config.get("result_text","")+"\n\n" if config.get("result_text") else "")+f"**{discord.utils.escape_markdown(check['title'])}**\n{len(yes)} {tr(lang,'reagiert','responded')} · {len(no)} {tr(lang,'nicht reagiert','not responded')}", colour=message_colors.parse_colour(config.get("color"), 0x83c8a1))
                pages.append(embed)
            embed.add_field(name=f"{label} ({len(members)})" + (f" · {index + 1}" if len(chunks)>1 else ""), value=value, inline=False)
    if pages and config.get("image_url"): pages[0].set_image(url=config["image_url"])
    if pages and config.get("result_roles_enabled"):
        text=f"{progress.get('done',0)} {tr(lang,'angewendet','applied')} · {progress.get('failed',0)} {tr(lang,'fehlgeschlagen','failed')} · {progress.get('pending',0)} {tr(lang,'ausstehend','pending')} · {progress.get('left',0)} {tr(lang,'nicht mehr auf dem Server','no longer on this server')}"
        # A separate embed keeps long result fields below Discord's 6000 limit.
        pages.append(discord.Embed(title=tr(lang,"Statusrollen","Status roles"),description=text,colour=message_colors.parse_colour(config.get("color"), 0x83c8a1)))
    for index, embed in enumerate(pages):
        embed.set_footer(text=f"CloudTIX · {check['id']} · {index + 1}/{len(pages)}")
    return pages


class OperationButtons(discord.ui.View):
    system = "activity-check"

    async def on_error(self, interaction, error, item):
        # Button callbacks do not go through cog_app_command_error.
        await self.cog.interaction_error(interaction, error, system=self.system)


class ActivityButtons(OperationButtons):
    def __init__(self, cog, language="en", config=None):
        super().__init__(timeout=None)
        self.cog = cog
        self.children[0].label = (config or {}).get("confirm_label") or tr(language,"Bestätigen","Confirm")
        self.children[1].label = tr(language,"Beenden","End")

    @discord.ui.button(label="Confirm", style=discord.ButtonStyle.success, custom_id="cloudtix:activity:confirm:v1", emoji=discord.PartialEmoji.from_str(TICK))
    async def confirm(self, interaction, button):
        await self.cog.activity_button(interaction, close=False)

    @discord.ui.button(label="End", style=discord.ButtonStyle.secondary, custom_id="cloudtix:activity:end:v1", emoji=discord.PartialEmoji.from_str(ICONS_PAUSE))
    async def end(self, interaction, button):
        await self.cog.activity_button(interaction, close=True)


class ShiftButtons(shift_panel.PublicShiftPanel):
    """Persistent V2 dispatch, retaining the existing on/off/report custom IDs."""


class TeamOperations(commands.Cog):
    activity = app_commands.Group(name="activity", description="Team activity checks / Aktivitäts-Checks", guild_only=True)
    shift = app_commands.Group(name="shift", description="On/off-shift and current team availability", guild_only=True)

    def __init__(self, bot):
        self.bot = bot
        self._finishing = {}
        self._finish_jobs = {}
        self._panels = {}
        self._shift_panel_state = OrderedDict()
        self._shift_panel_failures = Faults()
        self._next_reconcile = {}
        self._next_archive = {}
        self.activity_view = ActivityButtons(self)
        self.shift_view = ShiftButtons(self)

    async def cog_load(self):
        self.bot.add_view(self.activity_view)
        self.bot.add_view(self.shift_view)
        self.maintain.start()
        self.deliver_shift_logs.start()

    def cog_unload(self):
        self.maintain.cancel()
        self.deliver_shift_logs.cancel()
        for task in list(self._finish_jobs.values()): task.cancel()
        self.activity_view.stop(); self.shift_view.stop()
        self._shift_panel_state.clear()
        self._shift_panel_failures.clear()

    async def allowed(self, interaction, *, manager=False, system="activity-check"):
        if not enabled(interaction.guild,system):
            await send_notice(interaction, tr(interaction.locale,"Dieses Modul ist deaktiviert oder du bist nicht auf einem Server.","This module is disabled or you are not in a server."), system=system, tone="warning")
            return False
        if manager and not await store.manager(interaction.user):
            await send_notice(interaction, tr(interaction.locale,"Dafür benötigst du Server-verwalten-Rechte oder die freigegebene Teamleitung-Rolle.","You need Manage Server permission or an authorized team management role."), system=system, tone="error")
            return False
        return True

    @staticmethod
    def channel_permissions(guild,channel):
        me=guild.me
        permissions=channel.permissions_for(me) if me and hasattr(channel,"permissions_for") else None
        if permissions is None or not (permissions.administrator or
                (permissions.view_channel and permissions.send_messages and permissions.embed_links and permissions.read_message_history)):
            raise ValueError("Der Bot benötigt Kanal ansehen, Nachrichten senden, Links einbetten und Nachrichtenverlauf anzeigen.")

    @activity.command(name="start", description="Start a button-based activity check for your team")
    @app_commands.describe(role="Optional team role; otherwise uses configured team roles", minutes="Duration in minutes (1–10080)", title="Title of this check")
    async def activity_start(self, interaction: discord.Interaction, minutes: app_commands.Range[int,1,10080]|None=None,
            role: discord.Role | None=None, title: app_commands.Range[str,1,120]|None=None):
        if not await self.allowed(interaction,manager=True): return
        await interaction.response.defer(ephemeral=True)
        try:
            config = await store.settings(interaction.guild_id,"activity-check")
            if role is not None:
                if role.is_default(): raise ValueError("Bitte eine Teamrolle außer @everyone auswählen.")
                config["role_ids"] = [str(role.id)]
            if minutes is not None: config["minutes"] = minutes
            if title is not None: config["title"] = title
            channel = interaction.guild.get_channel(int(config["channel_id"])) if config["channel_id"] else interaction.channel
            message = await self.publish_activity(interaction.guild,channel,interaction.user.id,config)
            await interaction.followup.send(f"{TICK} {message.jump_url}",ephemeral=True)
        except ValueError as error:
            await interaction.followup.send(store.error_text(error,interaction.locale),ephemeral=True)
        except discord.HTTPException:
            await interaction.followup.send(tr(interaction.locale,"Der Check konnte nicht veröffentlicht werden. Bitte Kanalrechte einschließlich Links einbetten prüfen.","Could not publish the check. Check channel permissions, including Embed Links."),ephemeral=True)

    async def publish_activity(self,guild,channel,creator_id,config):
        if not enabled(guild): raise ValueError("Das Modul ist deaktiviert.")
        if not isinstance(channel,discord.TextChannel): raise ValueError("Bitte einen vorhandenen Textkanal auswählen.")
        self.channel_permissions(guild,channel)
        store.validate_status_roles(guild,config)
        ids = {int(role) for role in config["role_ids"]} or await store.team_role_ids(guild.id)
        roster=set()
        roster_deadline=time.monotonic()+20
        try:
            async with aclosing(guild.fetch_members(limit=None)) as members:
                while True:
                    remaining=roster_deadline-time.monotonic()
                    if remaining<=0: raise asyncio.TimeoutError
                    try: member=await asyncio.wait_for(members.__anext__(),min(12,remaining))
                    except StopAsyncIteration: break
                    if not member.bot and any(role.id in ids for role in member.roles): roster.add(member.id)
                    if len(roster)>1000: raise ValueError("Ein Aktivitäts-Check unterstützt höchstens 1000 Teammitglieder.")
        except (discord.HTTPException,discord.ClientException,asyncio.TimeoutError) as error:
            raise ValueError("Die Teilnehmer konnten nicht vollständig geladen werden. Bitte erneut versuchen; es wurde kein Check gestartet.") from error
        if not roster: raise ValueError("Keine Teammitglieder gefunden. Bitte eine Rolle angeben oder die Teamrollen konfigurieren.")
        if not enabled(guild): raise ValueError("Das Modul ist deaktiviert.")
        check_id = await store.start_check(guild.id,channel.id,creator_id,config["title"],config["minutes"],roster,config["language"],config)
        check = await store.get_check(check_id)
        embed = discord.Embed(title=config["title"],description=(config.get("message") or tr(check["language"],"Bestätige mit dem Button, dass du aktiv bist.","Press the button to confirm that you are active."))+f"\n\n{len(roster)} {tr(check['language'],'Teammitglieder','team members')} · <t:{int(check['deadline'])}:R>",colour=message_colors.parse_colour(config.get("color"), 0x83c8a1))
        if config.get("image_url"): embed.set_image(url=config["image_url"])
        embed.set_footer(text=f"CloudTIX · {check_id}")
        try:
            from utils.panels import from_embed
            message = await channel.send(view=from_embed(embed,ActivityButtons(self,check["language"],config)),allowed_mentions=discord.AllowedMentions.none())
        except discord.HTTPException:
            async with store.connection() as db:
                await db.execute("UPDATE activity_checks SET state='cancelled' WHERE id=?",(check_id,)); await db.commit()
            raise
        async with store.connection() as db:
            await db.execute("UPDATE activity_checks SET message_id=? WHERE id=?",(message.id,check_id)); await db.commit()
        return message

    async def activity_button(self, interaction, close):
        if not await self.allowed(interaction,manager=close): return
        await interaction.response.defer(ephemeral=True)
        check = await store.get_check(message_id=interaction.message.id)
        if check is None or check["guild_id"]!=interaction.guild_id or check["channel_id"]!=interaction.channel_id:
            return await send_notice(interaction, tr(interaction.locale,"Dieser Aktivitäts-Check ist nicht mehr verfügbar. Bitte verwende die aktuelle Nachricht auf diesem Server.","This activity check is no longer available. Please use the current message in this server."), tone="warning")
        try:
            if close:
                await self.request_finish(check)
                text=tr(interaction.locale,"Die Auswertung wird im Hintergrund erstellt.","The summary is being prepared in the background.")
                tone = "info"
            else:
                changed = await store.confirm(check["id"],interaction.guild_id,interaction.user.id)
                text=tr(interaction.locale,"Deine Aktivität ist bestätigt." if changed else "Du hast bereits bestätigt.","Your activity is confirmed." if changed else "You already confirmed.")
                tone = "success" if changed else "info"
            await send_notice(interaction, text, tone=tone)
        except (ValueError,discord.HTTPException) as error:
            await send_notice(interaction, store.error_text(error,interaction.locale) if isinstance(error,ValueError) else tr(interaction.locale,"Die Auswertung konnte nicht gesendet werden. Sie wird erneut versucht.","Could not post the summary. It will be retried."), tone="error")

    async def own_check(self, interaction, check_id):
        check = await store.get_check(check_id)
        if check is None or check["guild_id"]!=interaction.guild_id:
            raise ValueError("Dieser Check gehört nicht zu diesem Server.")
        return check

    @activity.command(name="end", description="End an activity check and publish the summary")
    async def activity_end(self, interaction:discord.Interaction, check_id:str):
        if not await self.allowed(interaction,manager=True): return
        await interaction.response.defer(ephemeral=True)
        try:
            check=await self.own_check(interaction,check_id)
            if check["state"]=="cancelled": raise ValueError("Dieser Check wurde abgebrochen.")
            await self.request_finish(check)
            await interaction.followup.send(tr(interaction.locale,"Die Auswertung wird im Hintergrund erstellt.","The summary is being prepared in the background."),ephemeral=True)
        except (ValueError,discord.HTTPException) as error:
            await interaction.followup.send(store.error_text(error,interaction.locale) if isinstance(error,ValueError) else "Could not publish the summary. A retry is scheduled.",ephemeral=True)

    @activity.command(name="report", description="Show everyone who responded and who has not responded")
    async def activity_report(self, interaction:discord.Interaction, check_id:str):
        if not await self.allowed(interaction,manager=True): return
        await interaction.response.defer(ephemeral=True)
        try:
            check=await self.own_check(interaction,check_id)
            yes,no=await store.result(check_id)
            check["role_progress"]=await store.role_progress(check_id)
            for embed in result_embeds(check,yes,no):
                await interaction.followup.send(embed=embed,ephemeral=True,allowed_mentions=discord.AllowedMentions.none())
        except ValueError as error:
            await interaction.followup.send(store.error_text(error,interaction.locale),ephemeral=True)

    @activity.command(name="list", description="List open checks and their IDs")
    async def activity_list(self,interaction:discord.Interaction):
        if not await self.allowed(interaction,manager=True): return
        await interaction.response.defer(ephemeral=True)
        async with store.connection() as db:
            async with db.execute("SELECT id,title,deadline FROM activity_checks WHERE guild_id=? AND state IN ('open','closing') ORDER BY deadline",(interaction.guild_id,)) as cursor:
                rows=await cursor.fetchall()
        text="\n\n".join(f"**{discord.utils.escape_markdown(row['title'])}**\n`{row['id']}` · <t:{int(row['deadline'])}:R>" for row in rows)
        await interaction.followup.send(embed=discord.Embed(title=tr(interaction.locale,"Laufende Checks","Open checks"),description=text or "—",colour=0x83C8A1),ephemeral=True,allowed_mentions=discord.AllowedMentions.none())

    @activity.command(name="cancel", description="Cancel a check without counting nonresponders")
    async def activity_cancel(self,interaction:discord.Interaction,check_id:str):
        if not await self.allowed(interaction,manager=True): return
        await interaction.response.defer(ephemeral=True)
        try:
            check=await self.own_check(interaction,check_id)
            async with store.lock(interaction.guild_id),store.connection() as db:
                cursor=await db.execute("UPDATE activity_checks SET state='cancelled' WHERE id=? AND state='open'",(check_id,))
                if not cursor.rowcount: raise ValueError("Dieser Aktivitäts-Check ist bereits beendet.")
                await db.commit()
            channel=interaction.guild.get_channel_or_thread(check["channel_id"])
            if channel and check["message_id"]:
                try:
                    message=await channel.fetch_message(check["message_id"])
                    if message.author.id==self.bot.user.id: await message.edit(view=None)
                except discord.HTTPException: pass
            await interaction.followup.send(tr(interaction.locale,"Check abgebrochen; vorhandene Ergebnisse bleiben abrufbar.","Check cancelled; existing results remain available."),ephemeral=True)
        except ValueError as error:
            await interaction.followup.send(store.error_text(error,interaction.locale),ephemeral=True)

    async def request_finish(self,check):
        if check["id"] in self._finish_jobs and not self._finish_jobs[check["id"]].done(): return
        async with store.lock(check["guild_id"]),store.connection() as db:
            if check["id"] in self._finish_jobs and not self._finish_jobs[check["id"]].done(): return
            async with db.execute("SELECT state FROM activity_checks WHERE id=? AND guild_id=?",(check["id"],check["guild_id"])) as cursor:
                row=await cursor.fetchone()
            if not row or row[0] in {"closed","cancelled"}: return
            await db.execute("UPDATE activity_checks SET state='closing' WHERE id=?",(check["id"],)); await db.commit()
        async def run():
            try: await self.finish(check)
            except asyncio.CancelledError: raise
            except Exception: log.exception("Activity summary pending for check %s",check["id"])
            finally:
                if self._finish_jobs.get(check["id"]) is asyncio.current_task(): self._finish_jobs.pop(check["id"],None)
        self._finish_jobs[check["id"]]=asyncio.create_task(run())

    async def assign_result_roles(self,guild,check,yes,no):
        config=store.check_config(check)
        if not config.get("result_roles_enabled"): return True
        targets=[(user_id,True) for user_id in yes]+[(user_id,False) for user_id in no]
        async with store.connection() as db:
            await db.executemany("INSERT OR IGNORE INTO activity_role_actions(check_id,user_id) VALUES (?,?)",[(check["id"],user_id) for user_id,_ in targets])
            await db.commit()
        for user_id,responded in targets:
            async with store.connection() as db:
                async with db.execute("SELECT status FROM activity_role_actions WHERE check_id=? AND user_id=?",(check["id"],user_id)) as cursor:
                    row=await cursor.fetchone()
            if row and row[0] in {"done","failed","left"}: continue
            if not enabled(guild): return False
            try: store.validate_status_roles(guild,config)
            except ValueError as error:
                async with store.connection() as db:
                    await db.execute("UPDATE activity_role_actions SET status='failed',detail=? WHERE check_id=? AND status='pending'",(str(error),check["id"])); await db.commit()
                log.warning("Activity roles unavailable guild=%s check=%s",guild.id,check["id"])
                return True
            state,detail="done",""
            step="roles"
            try:
                if not enabled(guild): return False
                wanted=config.get("active_role_id" if responded else "inactive_role_id")
                other=config.get("inactive_role_id" if responded else "active_role_id")
                role_ids={int(role_id) for role_id in (wanted,other) if role_id}
                roles={role_id:guild.get_role(role_id) for role_id in role_ids}
                me=guild.me
                if not me or not (me.guild_permissions.administrator or me.guild_permissions.manage_roles): raise ValueError("Manage Roles missing")
                if any(role is None or role.is_default() or role.managed or role>=me.top_role for role in roles.values()): raise ValueError("Role unavailable or above bot")
                step="member"
                member=await asyncio.wait_for(guild.fetch_member(user_id),12)
                step="roles"
                if not enabled(guild): return False
                if member.bot: raise ValueError("Bot is not a participant")
                assigned={role.id for role in member.roles}
                if wanted and int(wanted) not in assigned:
                    await asyncio.wait_for(member.add_roles(roles[int(wanted)],reason=f"CloudTIX activity check {check['id']}"),20)
                if other and int(other) in assigned:
                    await asyncio.wait_for(member.remove_roles(roles[int(other)],reason=f"CloudTIX activity check {check['id']}"),20)
            except discord.NotFound:
                state,detail=("left","Member left the server") if step=="member" else ("failed","Role no longer available")
            except (discord.HTTPException,asyncio.TimeoutError,ValueError) as error:
                state,detail="failed",type(error).__name__
                log.warning("Activity status role failed guild=%s member=%s check=%s kind=%s",guild.id,user_id,check["id"],detail)
            async with store.connection() as db:
                await db.execute("UPDATE activity_role_actions SET status=?,detail=? WHERE check_id=? AND user_id=?",(state,detail,check["id"],user_id)); await db.commit()

        return True

    async def finish(self, check):
        async with self._finishing.setdefault(check["guild_id"],asyncio.Lock()):
            async with store.lock(check["guild_id"]),store.connection() as db:
                async with db.execute("SELECT * FROM activity_checks WHERE id=?",(check["id"],)) as cursor:
                    check=dict(await cursor.fetchone())
                if check["state"] in {"cancelled","closed"}: return
                await db.execute("UPDATE activity_checks SET state='closing' WHERE id=?",(check["id"],)); await db.commit()
            guild=self.bot.get_guild(check["guild_id"])
            channel=guild.get_channel_or_thread(check["channel_id"]) if guild else None
            if channel is None: raise ValueError("Der Ergebniskanal ist nicht erreichbar.")
            yes,no=await store.result(check["id"])
            if not await self.assign_result_roles(guild,check,yes,no): return
            check["role_progress"]=await store.role_progress(check["id"])
            for page,embed in enumerate(result_embeds(check,yes,no)):
                async with store.connection() as db:
                    async with db.execute("SELECT message_id FROM activity_reports WHERE check_id=? AND page=?",(check["id"],page)) as cursor:
                        ref=await cursor.fetchone()
                message_id=ref[0] if ref else check["message_id"] if page==0 else None
                message=None
                if message_id:
                    try:
                        message=await channel.fetch_message(message_id)
                        if message.author.id!=self.bot.user.id: raise ValueError("Die gespeicherte Nachricht gehört nicht diesem Bot.")
                        # Components V2 is permanent on a message. An activity
                        # panel cannot be edited back into a classic embed.
                        await message.edit(content=None,embeds=[],view=from_embed(embed),allowed_mentions=discord.AllowedMentions.none())
                    except discord.NotFound: message=None
                if message is None:
                    message=await channel.send(view=from_embed(embed),allowed_mentions=discord.AllowedMentions.none())
                async with store.connection() as db:
                    await db.execute("INSERT OR REPLACE INTO activity_reports VALUES (?,?,?)",(check["id"],page,message.id))
                    await db.commit()
            async with store.connection() as db:
                await db.execute("UPDATE activity_checks SET state='closed' WHERE id=?",(check["id"],)); await db.commit()

    async def shift_change(self, interaction, active):
        if not await self.allowed(interaction,system="shifts"): return
        if not interaction.response.is_done():
            await interaction.response.defer(ephemeral=True, thinking=True)
        try:
            await store.set_shift(interaction.user,active)
            await interaction.followup.send(view=await shift_views.build(self,interaction),ephemeral=True,allowed_mentions=discord.AllowedMentions.none())
            await self.refresh_panel(interaction.guild)
        except ValueError as error:
            await send_notice(interaction, store.error_text(error,interaction.locale), system="shifts", tone="error")

    @shift.command(name="on",description="Start your team shift")
    async def shift_on(self,interaction:discord.Interaction):
        await self.shift_change(interaction,True)

    @shift.command(name="off",description="End your team shift")
    async def shift_off(self,interaction:discord.Interaction):
        await self.shift_change(interaction,False)

    async def open_shift_report(self,interaction,member=None,*,mode="stats"):
        if interaction.guild is None:
            return
        target = member.id if member else interaction.user.id
        if target != interaction.user.id and not await store.manager(interaction.user):
            return await send_notice(interaction,tr(interaction.locale,"Du darfst nur deine eigenen Statistiken sehen.","You may only view your own statistics."),system="shifts",tone="error")
        if not interaction.response.is_done():
            await interaction.response.defer(ephemeral=True, thinking=True)
        await shift_stats.archive_due(interaction.guild_id)
        await interaction.followup.send(view=await shift_views.build(self,interaction,target,mode=mode),ephemeral=True,allowed_mentions=discord.AllowedMentions.none())

    @shift.command(name="stats",description="View private shift statistics; team leaders can select a member")
    async def shift_stats_command(self,interaction:discord.Interaction,member:discord.Member|None=None):
        await self.open_shift_report(interaction,member)

    @shift.command(name="week",description="View daily duty time and archived weeks")
    async def shift_week(self,interaction:discord.Interaction,member:discord.Member|None=None):
        await self.open_shift_report(interaction,member,mode="week")

    @shift.command(name="history",description="Browse your saved shift history")
    async def shift_history(self,interaction:discord.Interaction,member:discord.Member|None=None):
        await self.open_shift_report(interaction,member,mode="history")

    async def pause_change(self,interaction,active):
        if not await self.allowed(interaction,system="shifts"):
            return
        if not interaction.response.is_done():
            await interaction.response.defer(ephemeral=True, thinking=True)
        try:
            await store.set_pause(interaction.guild_id,interaction.user.id,active)
            await interaction.followup.send(view=await shift_views.build(self,interaction),ephemeral=True,allowed_mentions=discord.AllowedMentions.none())
            await self.refresh_panel(interaction.guild)
        except ValueError as error:
            await send_notice(interaction,store.error_text(error,interaction.locale),system="shifts",tone="warning")

    @shift.command(name="pause",description="Start a break in your current shift")
    async def shift_pause(self,interaction:discord.Interaction):
        await self.pause_change(interaction,True)

    @shift.command(name="resume",description="End your break and continue active duty")
    async def shift_resume(self,interaction:discord.Interaction):
        await self.pause_change(interaction,False)

    async def show_shift_list(self, interaction):
        if not await self.allowed(interaction, system="shifts"):
            return
        if not interaction.response.is_done():
            await interaction.response.defer(ephemeral=True, thinking=True)
        view = shift_panel.ShiftRoster(self, interaction.user.id, interaction.guild_id,
                                      interaction.locale, await store.active_shifts(interaction.guild_id))
        await interaction.followup.send(view=view, ephemeral=True, allowed_mentions=discord.AllowedMentions.none())

    @shift.command(name="list", description="Show every team member currently on-shift")
    async def shift_list(self, interaction: discord.Interaction):
        await self.show_shift_list(interaction)

    @shift.command(name="panel",description="Publish shift buttons and a live on-shift overview")
    async def shift_panel(self,interaction:discord.Interaction,role:discord.Role|None=None):
        if not await self.allowed(interaction,manager=True,system="shifts"): return
        await interaction.response.defer(ephemeral=True)
        try:
            if role is not None:
                if role.is_default(): raise ValueError("Bitte eine Teamrolle außer @everyone auswählen.")
                config = await store.settings(interaction.guild_id,"shifts")
                config["role_ids"] = [str(role.id)]
                await store.save_settings(interaction.guild_id,"shifts",config,actor_id=interaction.user.id)
            message = await self.publish_shift_panel(interaction.guild,interaction.channel,actor_id=interaction.user.id)
            await send_notice(interaction, tr(interaction.locale, "Schichtpanel veröffentlicht: ", "Shift panel published: ") + message.jump_url, system="shifts", tone="success")
        except ValueError as error:
            await send_notice(interaction, store.error_text(error,interaction.locale), system="shifts", tone="error")

    async def publish_shift_panel(self,guild,channel,*,actor_id=None):
        if not enabled(guild,"shifts"): raise ValueError("Das Modul ist deaktiviert.")
        if not isinstance(channel,discord.TextChannel): raise ValueError("Bitte einen vorhandenen Textkanal auswählen.")
        self.channel_permissions(guild,channel)
        config = await store.settings(guild.id,"shifts")
        if not (config["role_ids"] or await store.team_role_ids(guild.id)):
            raise ValueError("Keine Teammitglieder gefunden. Bitte eine Rolle angeben oder die Teamrollen konfigurieren.")
        async with self._panels.setdefault(guild.id,asyncio.Lock()):
            async with store.connection() as db:
                async with db.execute("SELECT * FROM shift_panels WHERE guild_id=?",(guild.id,)) as cursor:
                    old=await cursor.fetchone()
                message=None
                if old and old["message_id"] and old["channel_id"]==channel.id:
                    try:
                        message=await channel.fetch_message(old["message_id"])
                        if message.author.id!=self.bot.user.id: raise ValueError("Die gespeicherte Nachricht gehört nicht diesem Bot.")
                        await message.edit(content=None, embeds=[], attachments=[], view=await shift_panel.build_public(self,guild,config=config), allowed_mentions=discord.AllowedMentions.none())
                    except discord.NotFound: message=None
                if message is None:
                    message=await channel.send(view=await shift_panel.build_public(self,guild,config=config), allowed_mentions=discord.AllowedMentions.none())
                await db.execute("INSERT OR REPLACE INTO shift_panels VALUES (?,?,?)",(guild.id,channel.id,message.id))
                await shift_logs.queue(db,guild.id,"panel_publish",{"actor_id":str(actor_id or ""),"channel_id":str(channel.id),"message_id":str(message.id)})
                await db.commit()
        if old and old["message_id"] and old["channel_id"]!=channel.id:
            previous=guild.get_channel_or_thread(old["channel_id"])
            if previous:
                try:
                    previous_message=await previous.fetch_message(old["message_id"])
                    if previous_message.author.id==self.bot.user.id:
                        await previous_message.edit(content=None, embeds=[], attachments=[], view=await shift_panel.build_public(self,guild,config=config,moved=True), allowed_mentions=discord.AllowedMentions.none())
                except discord.HTTPException:
                    log.warning("Old shift panel controls could not be removed for guild %s",guild.id)
            # Stored message identity already invalidates the old controls.
        return message

    async def shift_panel_action(self, interaction, action):
        if interaction.guild is None or interaction.message is None:
            return await send_notice(interaction, tr(interaction.locale, "Öffne das Schichtpanel auf deinem Server.", "Open the shift panel in your server."), system="shifts", tone="warning")
        await interaction.response.defer(ephemeral=True, thinking=True)
        async with store.connection() as db:
            async with db.execute("SELECT message_id,channel_id FROM shift_panels WHERE guild_id=?", (interaction.guild_id,)) as cursor:
                panel = await cursor.fetchone()
        if (panel is None or panel[0] != interaction.message.id or panel[1] != interaction.channel_id
                or interaction.message.author.id != self.bot.user.id):
            return await send_notice(interaction, tr(interaction.locale, "Dieses Schichtpanel ist nicht mehr gültig. Bitte verwende das aktuelle Panel auf diesem Server.", "This shift panel is no longer valid. Please use the current panel in this server."), system="shifts", tone="warning")
        if action in {"on", "off"}:
            return await self.shift_change(interaction, action == "on")
        if action in {"pause", "resume"}:
            return await self.pause_change(interaction, action == "pause")
        if action in {"personal", "week", "history"}:
            return await self.open_shift_report(interaction, mode="stats" if action == "personal" else action)
        if action == "list":
            return await self.show_shift_list(interaction)
        if action == "refresh":
            if not await self.allowed(interaction, system="shifts"):
                return
            refreshed = await self._refresh_shift_panel(interaction.guild, force=True)
            return await send_notice(interaction, tr(interaction.locale, "Das Schichtpanel wurde aktualisiert.", "The shift panel has been refreshed.") if refreshed else tr(interaction.locale, "Das Schichtpanel konnte nicht aktualisiert werden. Bitte Kanalrechte prüfen.", "The shift panel could not be refreshed. Check channel permissions."), system="shifts", tone="success" if refreshed else "warning")

    async def shift_button(self, interaction, active):
        await self.shift_panel_action(interaction, "on" if active else "off")

    async def refresh_panel(self,guild,*,force=False):
        # Repainting an existing Discord message cannot undo a committed
        # shift/pause and must not report that successful action as failed.
        try:
            await self._refresh_shift_panel(guild, force=force)
        except Exception as error:
            if unavailable(error):
                report_unavailable()
            else:
                log.exception("Shift panel refresh will retry for guild %s",guild.id)

    async def _mark_shift_panel_missing(self,guild_id,channel_id,message_id):
        """Keep the selected channel and all shift data; retire only this dead ID."""
        async with store.connection() as db:
            await db.execute("UPDATE shift_panels SET message_id=0 WHERE guild_id=? AND channel_id=? AND message_id=?",
                             (guild_id,channel_id,message_id))
            await db.commit()
        previous=self._shift_panel_state.get(guild_id)
        if previous and previous[:2]==(channel_id,message_id):
            self._shift_panel_state.pop(guild_id,None)
        self._shift_panel_failures.success((guild_id,channel_id,message_id))

    async def _refresh_shift_panel(self,guild, *, force=False):
        async with self._panels.setdefault(guild.id,asyncio.Lock()):
            # No database worker/transaction is held across Discord requests,
            # or while building a view that needs its own nested DB connections.
            async with store.connection() as db:
                async with db.execute("SELECT * FROM shift_panels WHERE guild_id=?",(guild.id,)) as cursor:
                    row=await cursor.fetchone()
                    panel=dict(row) if row else None
            if not panel or not panel["message_id"]: return False
            channel=guild.get_channel_or_thread(panel["channel_id"])
            if not channel: return
            retry_key=(guild.id,channel.id,panel["message_id"])
            if not force and not self._shift_panel_failures.ready(retry_key):
                return False
            config=await store.settings(guild.id,"shifts")
            view=await shift_panel.build_public(self,guild,config=config)
            fingerprint=hashlib.sha256(json.dumps(view.to_components(),sort_keys=True,separators=(",",":"),ensure_ascii=False).encode()).hexdigest()
            target=(channel.id,panel["message_id"])
            previous=self._shift_panel_state.get(guild.id)
            if previous == (*target,fingerprint):
                view.stop()
                self._shift_panel_state.move_to_end(guild.id)
                return True
            try:
                message=(channel.get_partial_message(panel["message_id"]) if previous and previous[:2]==target
                         else await channel.fetch_message(panel["message_id"]))
                # A partial message is used only after verifying this exact
                # target's author once. Any failed edit clears that proof.
                if previous and previous[:2]==target or message.author.id==self.bot.user.id:
                    from utils.discord_updates import message_update
                    async with message_update(channel.id):
                        await message.edit(content=None, embeds=[], attachments=[], view=view, allowed_mentions=discord.AllowedMentions.none())
                    self._shift_panel_state[guild.id]=(*target,fingerprint)
                    self._shift_panel_state.move_to_end(guild.id)
                    while len(self._shift_panel_state)>512:
                        self._shift_panel_state.popitem(last=False)
                    self._shift_panel_failures.success(retry_key)
                    return True
                view.stop()
                if self._shift_panel_failures.failed(retry_key, 'foreign-author', delay=300):
                    log.warning("Shift panel author differs from bot: guild=%s channel=%s message=%s", *retry_key)
            except discord.HTTPException as error:
                view.stop()
                if error.status==404 and error.code==10008:
                    await self._mark_shift_panel_missing(*retry_key)
                    log.info("Shift panel message no longer exists: guild=%s channel=%s message=%s; publish a new panel explicitly",*retry_key)
                    return False
                self._shift_panel_state.pop(guild.id,None)
                delay=300 if error.status in (403,404) else 30
                if self._shift_panel_failures.failed(retry_key,(error.status,error.code),delay=delay):
                    log.warning("Could not refresh shift panel: guild=%s channel=%s message=%s HTTP=%s code=%s; automatic retry delayed, manual refresh available",*retry_key,error.status,error.code)

    @commands.Cog.listener()
    async def on_raw_message_delete(self,payload):
        if payload.guild_id and getattr(payload,"channel_id",None):
            await self._mark_shift_panel_missing(payload.guild_id,payload.channel_id,payload.message_id)
        previous=self._shift_panel_state.get(payload.guild_id)
        if previous and previous[1]==payload.message_id:
            self._shift_panel_state.pop(payload.guild_id,None)

    @commands.Cog.listener()
    async def on_member_remove(self,member):
        await store.end_shift(member.guild.id,member.id,reason="left")
        await self.refresh_panel(member.guild)

    @commands.Cog.listener()
    async def on_member_update(self,before,after):
        if before.roles!=after.roles and not await store.eligible(after):
            await store.end_shift(after.guild.id,after.id,reason="role_lost")
            await self.refresh_panel(after.guild)

    async def reconcile_shifts(self,guild):
        if self._next_reconcile.get(guild.id,0)>time.monotonic(): return
        self._next_reconcile[guild.id]=time.monotonic()+300
        await ensure_members(guild)
        for row in await store.active_shifts(guild.id):
            member=guild.get_member(row["user_id"])
            if member is None:
                await store.end_shift(guild.id,row["user_id"])
            elif not await store.eligible(member):
                await store.end_shift(guild.id,member.id,reason="role_lost")

    @tasks.loop(seconds=5)
    async def deliver_shift_logs(self):
        try:
            await shift_logs.deliver(self.bot)
        except Exception:
            log.exception("Shift log delivery will retry")

    @deliver_shift_logs.before_loop
    async def before_shift_logs(self):
        await self.bot.wait_until_ready()

    @tasks.loop(seconds=15)
    async def maintain(self):
        try:
            await self._maintain()
        except Exception as error:
            if unavailable(error):
                report_unavailable()
            else:
                log.exception("Team activity/shift maintenance failed; retrying next cycle")

    async def _maintain(self):
        async with store.connection() as db:
            async with db.execute("SELECT * FROM activity_checks WHERE state='closing' OR (state='open' AND deadline<=?)",(time.time(),)) as cursor:
                checks=[dict(row) for row in await cursor.fetchall()]
            async with db.execute("SELECT guild_id FROM shift_panels UNION SELECT guild_id FROM shift_sessions") as cursor:
                guilds=[row[0] for row in await cursor.fetchall()]
        for check in checks:
            guild=self.bot.get_guild(check["guild_id"])
            if enabled(guild):
                try: await self.request_finish(check)
                except (ValueError,discord.HTTPException): log.warning("Activity summary pending: %s",check["id"])
        for guild_id in guilds:
            guild=self.bot.get_guild(guild_id)
            if guild and self._next_archive.get(guild_id,0) <= time.monotonic():
                try:
                    await shift_stats.archive_due(guild_id)
                    self._next_archive[guild_id] = time.monotonic()+60
                except Exception:
                    log.exception("Shift weekly archive will retry for guild %s",guild_id)
            if enabled(guild,"shifts"):
                try:
                    await self.reconcile_shifts(guild)
                except Exception:
                    log.exception("Shift membership could not be refreshed for guild %s",guild.id)
            if guild:
                await self.refresh_panel(guild)

    @maintain.before_loop
    async def before_maintain(self):
        await self.bot.wait_until_ready()

    async def interaction_error(self, interaction, error, *, system="activity-check"):
        original = getattr(error, "original", error)
        log.error("Team operations failed (%s): %s", system, type(original).__name__,
                  exc_info=(type(original), original, original.__traceback__))
        text=tr(interaction.locale,"Die Aktion konnte nicht abgeschlossen werden. Bitte Kanalrechte prüfen und erneut versuchen.","Could not complete this action. Check channel permissions and try again.")
        await send_notice(interaction, text, system=system, tone="error")

    async def cog_app_command_error(self, interaction, error):
        command = getattr(interaction, "command", None)
        name = getattr(command, "qualified_name", "")
        await self.interaction_error(interaction, error,
                                     system="shifts" if name.startswith("shift") else "activity-check")

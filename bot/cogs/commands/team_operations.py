"""Activity confirmation buttons and persistent on/off-shift commands."""
from __future__ import annotations

import asyncio
import logging
import time

import discord
from discord import app_commands
from discord.ext import commands, tasks

from utils import team_operations as store, guild_modules
from utils.teamlist_render import ensure_members
from utils.emoji import TICK, CROSS

log = logging.getLogger(__name__)


def tr(language, de, en):
    return de if str(language).startswith("de") else en


def enabled(guild, system="activity-check"):
    return guild is not None and guild_modules.is_enabled(guild.id, system)


def result_embeds(check, yes, no):
    """Keep every mention, splitting before Discord's field/embed limits."""
    lang = check["language"]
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
            if embed is None or len(embed.fields) >= 5:
                embed = discord.Embed(title=tr(lang,"Aktivitäts-Check","Activity check"),
                    description=f"**{discord.utils.escape_markdown(check['title'])}**\n{len(yes)} {tr(lang,'reagiert','responded')} · {len(no)} {tr(lang,'nicht reagiert','not responded')}", colour=0x83C8A1)
                pages.append(embed)
            embed.add_field(name=f"{label} ({len(members)})" + (f" · {index + 1}" if len(chunks)>1 else ""), value=value, inline=False)
    for index, embed in enumerate(pages):
        embed.set_footer(text=f"CloudTIX · {check['id']} · {index + 1}/{len(pages)}")
    return pages


class ActivityButtons(discord.ui.View):
    def __init__(self, cog, language="en"):
        super().__init__(timeout=None)
        self.cog = cog
        self.children[0].label = tr(language,"Bestätigen","Confirm")
        self.children[1].label = tr(language,"Beenden","End")

    @discord.ui.button(label="Confirm", style=discord.ButtonStyle.success, custom_id="cloudtix:activity:confirm:v1", emoji=discord.PartialEmoji.from_str(TICK))
    async def confirm(self, interaction, button):
        await self.cog.activity_button(interaction, close=False)

    @discord.ui.button(label="End", style=discord.ButtonStyle.secondary, custom_id="cloudtix:activity:end:v1")
    async def end(self, interaction, button):
        await self.cog.activity_button(interaction, close=True)


class ShiftButtons(discord.ui.View):
    def __init__(self, cog):
        super().__init__(timeout=None)
        self.cog = cog

    @discord.ui.button(label="On-Shift", style=discord.ButtonStyle.success, custom_id="cloudtix:shift:on:v1", emoji=discord.PartialEmoji.from_str(TICK))
    async def on_shift(self, interaction, button):
        await self.cog.shift_button(interaction, True)

    @discord.ui.button(label="Off-Shift", style=discord.ButtonStyle.secondary, custom_id="cloudtix:shift:off:v1", emoji=discord.PartialEmoji.from_str(CROSS))
    async def off_shift(self, interaction, button):
        await self.cog.shift_button(interaction, False)


class TeamOperations(commands.Cog):
    activity = app_commands.Group(name="activity", description="Team activity checks / Aktivitäts-Checks", guild_only=True)
    shift = app_commands.Group(name="shift", description="On/off-shift and current team availability", guild_only=True)

    def __init__(self, bot):
        self.bot = bot
        self._finishing = {}
        self._panels = {}
        self._next_reconcile = {}
        self.activity_view = ActivityButtons(self)
        self.shift_view = ShiftButtons(self)

    async def cog_load(self):
        self.bot.add_view(self.activity_view)
        self.bot.add_view(self.shift_view)
        self.maintain.start()

    def cog_unload(self):
        self.maintain.cancel()
        self.activity_view.stop(); self.shift_view.stop()

    async def allowed(self, interaction, *, manager=False, system="activity-check"):
        if not enabled(interaction.guild,system):
            await interaction.response.send_message(tr(interaction.locale,"Dieses Modul ist deaktiviert oder du bist nicht auf einem Server.","This module is disabled or you are not in a server."),ephemeral=True)
            return False
        if manager and not await store.manager(interaction.user):
            await interaction.response.send_message(tr(interaction.locale,"Dafür benötigst du Server-verwalten-Rechte oder die freigegebene Teamleitung-Rolle.","You need Manage Server permission or an authorized team management role."),ephemeral=True)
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
        await ensure_members(guild)
        ids = {int(role) for role in config["role_ids"]} or await store.team_role_ids(guild.id)
        roster = {member.id for member in guild.members if not member.bot and any(role.id in ids for role in member.roles)}
        if not roster: raise ValueError("Keine Teammitglieder gefunden. Bitte eine Rolle angeben oder die Teamrollen konfigurieren.")
        if len(roster)>1000: raise ValueError("Ein Aktivitäts-Check unterstützt höchstens 1000 Teammitglieder.")
        check_id = await store.start_check(guild.id,channel.id,creator_id,config["title"],config["minutes"],roster,config["language"])
        check = await store.get_check(check_id)
        embed = discord.Embed(title=config["title"],description=tr(check["language"],"Bestätige mit dem Button, dass du aktiv bist.","Press the button to confirm that you are active.")+f"\n\n{len(roster)} {tr(check['language'],'Teammitglieder','team members')} · <t:{int(check['deadline'])}:R>",colour=0x83C8A1)
        embed.set_footer(text=f"CloudTIX · {check_id}")
        try:
            message = await channel.send(embed=embed,view=ActivityButtons(self,check["language"]),allowed_mentions=discord.AllowedMentions.none())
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
            return await interaction.followup.send("Unknown activity check.",ephemeral=True)
        try:
            if close:
                await self.finish(check)
                text=tr(interaction.locale,"Die Auswertung wurde veröffentlicht.","The summary has been published.")
            else:
                changed = await store.confirm(check["id"],interaction.guild_id,interaction.user.id)
                text=tr(interaction.locale,"Deine Aktivität ist bestätigt." if changed else "Du hast bereits bestätigt.","Your activity is confirmed." if changed else "You already confirmed.")
            await interaction.followup.send(text,ephemeral=True)
        except (ValueError,discord.HTTPException) as error:
            await interaction.followup.send(store.error_text(error,interaction.locale) if isinstance(error,ValueError) else tr(interaction.locale,"Die Auswertung konnte nicht gesendet werden. Sie wird erneut versucht.","Could not post the summary. It will be retried."),ephemeral=True)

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
            await self.finish(check)
            await interaction.followup.send(TICK,ephemeral=True)
        except (ValueError,discord.HTTPException) as error:
            await interaction.followup.send(store.error_text(error,interaction.locale) if isinstance(error,ValueError) else "Could not publish the summary. A retry is scheduled.",ephemeral=True)

    @activity.command(name="report", description="Show everyone who responded and who has not responded")
    async def activity_report(self, interaction:discord.Interaction, check_id:str):
        if not await self.allowed(interaction,manager=True): return
        await interaction.response.defer(ephemeral=True)
        try:
            check=await self.own_check(interaction,check_id)
            yes,no=await store.result(check_id)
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
            async with self._finishing.setdefault(interaction.guild_id,asyncio.Lock()),store.lock(interaction.guild_id),store.connection() as db:
                cursor=await db.execute("UPDATE activity_checks SET state='cancelled' WHERE id=? AND state IN ('open','closing')",(check_id,))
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
                        await message.edit(content=None,embed=embed,view=None,allowed_mentions=discord.AllowedMentions.none())
                    except discord.NotFound: message=None
                if message is None:
                    message=await channel.send(embed=embed,allowed_mentions=discord.AllowedMentions.none())
                async with store.connection() as db:
                    await db.execute("INSERT OR REPLACE INTO activity_reports VALUES (?,?,?)",(check["id"],page,message.id))
                    await db.commit()
            async with store.connection() as db:
                await db.execute("UPDATE activity_checks SET state='closed' WHERE id=?",(check["id"],)); await db.commit()

    async def shift_change(self, interaction, active):
        if not await self.allowed(interaction,system="shifts"): return
        await interaction.response.defer(ephemeral=True)
        try:
            changed,started=await store.set_shift(interaction.user,active)
            text=tr(interaction.locale,"Du bist jetzt on-shift." if active else "Du bist jetzt off-shift.","You are now on-shift." if active else "You are now off-shift.")
            if not changed: text=tr(interaction.locale,"Du bist bereits on-shift." if active else "Du bist bereits off-shift.","You are already on-shift." if active else "You are already off-shift.")
            await interaction.followup.send(text,ephemeral=True)
            await self.refresh_panel(interaction.guild)
        except ValueError as error:
            await interaction.followup.send(store.error_text(error,interaction.locale),ephemeral=True)

    @shift.command(name="on",description="Start your team shift")
    async def shift_on(self,interaction:discord.Interaction):
        await self.shift_change(interaction,True)

    @shift.command(name="off",description="End your team shift")
    async def shift_off(self,interaction:discord.Interaction):
        await self.shift_change(interaction,False)

    @shift.command(name="list",description="Show every team member currently on-shift")
    async def shift_list(self,interaction:discord.Interaction):
        if not await self.allowed(interaction,system="shifts"): return
        await interaction.response.defer(ephemeral=True)
        shifts=await store.active_shifts(interaction.guild_id)
        lines=[f"<@{row['user_id']}> · <t:{int(row['started_at'])}:R>" for row in shifts]
        for index in range(0,max(1,len(lines)),40):
            await interaction.followup.send(embed=discord.Embed(title=f"On-Shift · {len(shifts)}",description="\n".join(lines[index:index+40]) or "—",colour=0x83C8A1),ephemeral=True,allowed_mentions=discord.AllowedMentions.none())

    @shift.command(name="panel",description="Publish shift buttons and a live on-shift overview")
    async def shift_panel(self,interaction:discord.Interaction,role:discord.Role|None=None):
        if not await self.allowed(interaction,manager=True,system="shifts"): return
        await interaction.response.defer(ephemeral=True)
        try:
            if role is not None:
                if role.is_default(): raise ValueError("Bitte eine Teamrolle außer @everyone auswählen.")
                config = await store.settings(interaction.guild_id,"shifts")
                config["role_ids"] = [str(role.id)]
                await store.save_settings(interaction.guild_id,"shifts",config)
            message = await self.publish_shift_panel(interaction.guild,interaction.channel)
            await interaction.followup.send(message.jump_url,ephemeral=True)
        except ValueError as error:
            await interaction.followup.send(store.error_text(error,interaction.locale),ephemeral=True)

    async def publish_shift_panel(self,guild,channel):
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
                if old and old["channel_id"]==channel.id:
                    try:
                        message=await channel.fetch_message(old["message_id"])
                        if message.author.id!=self.bot.user.id: raise ValueError("Die gespeicherte Nachricht gehört nicht diesem Bot.")
                        await message.edit(embed=await self.shift_embed(guild),view=ShiftButtons(self),allowed_mentions=discord.AllowedMentions.none())
                    except discord.NotFound: message=None
                if message is None:
                    message=await channel.send(embed=await self.shift_embed(guild),view=ShiftButtons(self),allowed_mentions=discord.AllowedMentions.none())
                await db.execute("INSERT OR REPLACE INTO shift_panels VALUES (?,?,?)",(guild.id,channel.id,message.id)); await db.commit()
        if old and old["channel_id"]!=channel.id:
            previous=guild.get_channel_or_thread(old["channel_id"])
            if previous:
                try:
                    previous_message=await previous.fetch_message(old["message_id"])
                    if previous_message.author.id==self.bot.user.id: await previous_message.edit(view=None)
                except discord.HTTPException:
                    log.warning("Old shift panel controls could not be removed for guild %s",guild.id)
            # Stored message identity already invalidates the old controls.
        return message

    async def shift_embed(self,guild):
        shifts=await store.active_shifts(guild.id)
        lines=[f"<@{row['user_id']}> · <t:{int(row['started_at'])}:R>" for row in shifts[:40]]
        text="\n".join(lines) or "—"
        if len(shifts)>40: text+=f"\n+ {len(shifts)-40} · /shift list"
        config = await store.settings(guild.id,"shifts")
        if not shifts: text = tr(config["language"],"Aktuell ist niemand im Dienst.","Nobody is on shift right now.")
        return discord.Embed(title=f"{config['title']} · {len(shifts)}",description=text,colour=0x83C8A1).set_footer(text=tr(config["language"],"CloudTIX · Schicht starten oder beenden: Buttons oder /shift", "CloudTIX · Start or end your shift: buttons or /shift"))

    async def shift_button(self,interaction,active):
        async with store.connection() as db:
            async with db.execute("SELECT message_id,channel_id FROM shift_panels WHERE guild_id=?",(interaction.guild_id,)) as cursor:
                panel=await cursor.fetchone()
        if panel is None or panel[0]!=interaction.message.id or panel[1]!=interaction.channel_id:
            return await interaction.response.send_message("Unknown shift panel.",ephemeral=True)
        await self.shift_change(interaction,active)

    async def refresh_panel(self,guild):
        async with self._panels.setdefault(guild.id,asyncio.Lock()),store.connection() as db:
            async with db.execute("SELECT * FROM shift_panels WHERE guild_id=?",(guild.id,)) as cursor:
                panel=await cursor.fetchone()
            if not panel: return
            channel=guild.get_channel_or_thread(panel["channel_id"])
            if not channel: return
            try:
                message=await channel.fetch_message(panel["message_id"])
                if message.author.id==self.bot.user.id:
                    await message.edit(embed=await self.shift_embed(guild),view=ShiftButtons(self),allowed_mentions=discord.AllowedMentions.none())
            except discord.HTTPException:
                log.warning("Could not refresh shift panel for guild %s",guild.id)

    @commands.Cog.listener()
    async def on_member_remove(self,member):
        await store.set_shift(member,False)
        await self.refresh_panel(member.guild)

    @commands.Cog.listener()
    async def on_member_update(self,before,after):
        if before.roles!=after.roles and not await store.eligible(after):
            await store.set_shift(after,False)
            await self.refresh_panel(after.guild)

    async def reconcile_shifts(self,guild):
        if self._next_reconcile.get(guild.id,0)>time.monotonic(): return
        self._next_reconcile[guild.id]=time.monotonic()+300
        await ensure_members(guild)
        for row in await store.active_shifts(guild.id):
            member=guild.get_member(row["user_id"])
            if member is None:
                async with store.lock(guild.id),store.connection() as db:
                    await db.execute("UPDATE shift_sessions SET ended_at=? WHERE guild_id=? AND user_id=? AND ended_at IS NULL",(time.time(),guild.id,row["user_id"]))
                    await db.commit()
            elif not await store.eligible(member):
                await store.set_shift(member,False)

    @tasks.loop(seconds=15)
    async def maintain(self):
        try:
            await self._maintain()
        except Exception:
            log.exception("Team activity/shift maintenance failed; retrying next cycle")

    async def _maintain(self):
        async with store.connection() as db:
            async with db.execute("SELECT * FROM activity_checks WHERE state='closing' OR (state='open' AND deadline<=?)",(time.time(),)) as cursor:
                checks=[dict(row) for row in await cursor.fetchall()]
            async with db.execute("SELECT guild_id FROM shift_panels UNION SELECT guild_id FROM shift_sessions WHERE ended_at IS NULL") as cursor:
                guilds=[row[0] for row in await cursor.fetchall()]
        for check in checks:
            guild=self.bot.get_guild(check["guild_id"])
            if enabled(guild):
                try: await self.finish(check)
                except (ValueError,discord.HTTPException): log.warning("Activity summary pending: %s",check["id"])
        for guild_id in guilds:
            guild=self.bot.get_guild(guild_id)
            if enabled(guild,"shifts"):
                try:
                    await self.reconcile_shifts(guild)
                    await self.refresh_panel(guild)
                except ValueError:
                    log.warning("Shift membership could not be refreshed for guild %s",guild.id)

    @maintain.before_loop
    async def before_maintain(self):
        await self.bot.wait_until_ready()

    async def cog_app_command_error(self,interaction,error):
        log.error("Team operations failed: %s",type(getattr(error,"original",error)).__name__)
        text=tr(interaction.locale,"Die Aktion konnte nicht abgeschlossen werden. Bitte Kanalrechte prüfen und erneut versuchen.","Could not complete this action. Check channel permissions and try again.")
        if interaction.response.is_done(): await interaction.followup.send(text,ephemeral=True)
        else: await interaction.response.send_message(text,ephemeral=True)

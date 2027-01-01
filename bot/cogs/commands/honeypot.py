"""The Discord side of the honeypot: channel, warning and what follows a message.

Turning it on creates a channel above all others, outside every category. Spam
bots work through the channel list from the top, so the trap has to come first.
Everyone may see it and write in it; the warning says not to.

Whoever writes there anyway gets the action the server chose. If Discord refuses
it, nothing happens in the channel: an error message would tell a spammer where
the trap ends. The dashboard shows such cases instead.
"""

from __future__ import annotations

import asyncio
from datetime import timedelta
import logging
import os
import time

import discord
from discord.ext import commands, tasks
from discord.ext.commands import Cog

from utils import honeypot as store, honeypot_service as service
from utils.branding import brand_logo_url
from utils.dm_i18n import preserve
from utils.emoji import ICONS_WARNING, NEXT
from utils.links import PUBLIC_WEBSITE_URL, dashboard_url
from utils.message_style import GREY
from utils.moderation_notices import notice_context, revise

log = logging.getLogger(__name__)
REASON = "CloudTIX Honeypot"
#: Messages of one account within this time belong to the same incident.
INCIDENT_SECONDS = 60
#: A raid must not edit the counter once per account.
COUNTER_SECONDS = 3


class KicksButton(discord.ui.View):
    """Persistent counter opening private information and live statistics."""

    def __init__(self, kicks: int = 0, bot=None, *, action: str = store.DEFAULT_ACTION, language: str = "en"):
        super().__init__(timeout=None)
        self.bot = bot
        word = "Bans" if action in ("softban", "ban") else service.tr(language, "Erwischt", "Caught")
        button = discord.ui.Button(
            label=f"{word}: {kicks}", emoji=ICONS_WARNING,
            style=discord.ButtonStyle.secondary, custom_id="honeypot:kicks",
        )
        button.callback = self.show_information
        self.add_item(button)

    async def show_information(self, interaction):
        bot = self.bot or interaction.client
        cog = bot.get_cog("Honeypot")
        if cog is None or interaction.guild_id is None:
            from utils.interaction_notices import notify
            await notify(interaction)
            return
        await interaction.response.defer(ephemeral=True)
        data = await cog.settings(interaction.guild_id)
        if not data["enabled"]:
            from utils.interaction_notices import disabled_card
            await interaction.followup.send(view=disabled_card("honeypot", interaction.user), ephemeral=True)
            return
        stats = await store.statistics(await cog._db())
        site = dashboard_url() or PUBLIC_WEBSITE_URL
        app_id = getattr(getattr(bot, "user", None), "id", None) or os.getenv("DISCORD_CLIENT_ID") or "1530349205372145715"
        logo = brand_logo_url()
        view = discord.ui.LayoutView(timeout=None)
        info = discord.ui.Container(accent_color=0x202124)
        info.add_item(discord.ui.Section(
            discord.ui.TextDisplay(f"## {ICONS_WARNING} What is a Honeypot?"),
            discord.ui.TextDisplay(
                "A **honeypot** is a channel used to detect unwanted activity.\n\n"
                "Honeypot watches a channel that is visible to members but not intended for normal use. "
                "Spam bots and compromised accounts may send messages to it while scanning or posting across a server.\n\n"
                "When a message is sent to the honeypot channel, Honeypot can automatically remove the user "
                "by banning or kicking them.\n\n-# CloudTIX uses a softban: ban, then immediately unban."
            ), accessory=discord.ui.Thumbnail(logo),
        ))
        info.add_item(discord.ui.ActionRow(
            discord.ui.Button(label="Invite CloudTIX", emoji=NEXT, style=discord.ButtonStyle.link,
                              url=f"https://discord.com/oauth2/authorize?client_id={app_id}&permissions=8&scope=bot%20applications.commands"),
            discord.ui.Button(label="Documentation", style=discord.ButtonStyle.link, url=f"{site}/docs"),
            discord.ui.Button(label="CloudTIX", style=discord.ButtonStyle.link, url=site),
        ))
        view.add_item(info)
        numbers = discord.ui.Container(accent_color=0x202124)
        channel = f"<#{data['channel_id']}>" if data.get("channel_id") else "No channel configured"
        numbers.add_item(discord.ui.Section(
            discord.ui.TextDisplay(f"## {ICONS_WARNING} Honeypot Statistics"),
            discord.ui.TextDisplay(
                f"**Server Stats:**\nTotal moderated in this server: `{data['kicks']:,}`\n-# - {channel}: `{data['kicks']:,}`\n\n"
                f"**Global Stats:**\nTotal servers: `{len(bot.guilds):,}`\nTotal moderations: `{stats['softbans']:,}`\n"
                "-# I wonder when this counter will stop increasing...\n"
                "-# Apparently, there is still plenty of spam to catch."
            ), accessory=discord.ui.Thumbnail(logo),
        ))
        numbers.add_item(discord.ui.ActionRow(discord.ui.Button(
            label="Live Stats", style=discord.ButtonStyle.link, url=f"{site}/honeypot/stats")))
        view.add_item(numbers)
        await interaction.followup.send(view=view, ephemeral=True, allowed_mentions=discord.AllowedMentions.none())


class Honeypot(Cog):
    """One bait channel per server."""

    def __init__(self, client):
        self.client = client
        self._connection = None
        self._panels_refreshed = False
        self._incidents: dict[tuple[int, int], tuple[int, float]] = {}
        self._locks: dict[tuple[int, int], asyncio.Lock] = {}
        self._counters: dict[int, asyncio.Task] = {}

    async def cog_load(self) -> None:
        await self._db()
        self.client.add_view(KicksButton(bot=self.client))
        self.migrate_channel_names.start()
        self.clean_up.start()

    async def cog_unload(self) -> None:
        self.migrate_channel_names.cancel()
        self.clean_up.cancel()
        for task in self._counters.values():
            task.cancel()
        if self._connection is not None:
            await self._connection.close()
            self._connection = None

    async def _db(self):
        if self._connection is None:
            import aiosqlite

            self._connection = await aiosqlite.connect(store.DB_PATH)
            await store.ensure_schema(self._connection)
        return self._connection

    async def settings(self, guild_id: int) -> dict:
        return await store.get(await self._db(), guild_id)

    @Cog.listener()
    async def on_ready(self):
        """Bring the warnings of all servers up to date once after a start."""
        if self._panels_refreshed:
            return
        self._panels_refreshed = True
        try:
            async with (await self._db()).execute("SELECT guild_id FROM honeypot WHERE enabled = 1") as cursor:
                guild_ids = [row[0] for row in await cursor.fetchall()]
            for guild_id in guild_ids:
                guild = self.client.get_guild(guild_id)
                if guild is not None:
                    try:
                        await self.publish(guild)
                    except Exception as error:
                        log.warning("[honeypot] Panel refresh failed for %s: %s", guild_id, error)
        except Exception as error:
            self._panels_refreshed = False
            log.warning("[honeypot] Panel refresh unavailable: %s", error)

    @tasks.loop(hours=6)
    async def clean_up(self):
        """Accounts are forgotten after EVENT_DAYS, also on quiet servers."""
        try:
            await store.purge_events(await self._db())
        except Exception as error:
            log.warning("[honeypot] Old incidents could not be removed: %s", error)

    async def _rename_legacy_channel(self, channel):
        """Change only the old standard spellings, keeping IDs and overwrites."""
        if channel.name.casefold() not in store.LEGACY_CHANNEL_NAMES:
            return channel
        try:
            return await channel.edit(name=store.DEFAULT_CHANNEL_NAME,
                                      reason="CloudTIX: neuer Honeypot-Standardname")
        except (discord.Forbidden, discord.HTTPException) as error:
            log.warning("[honeypot] Name migration failed for channel %s: %s", channel.id, error)
            return channel

    @tasks.loop(minutes=10)
    async def migrate_channel_names(self):
        # Includes inactive and previously orphaned default channels. No channels
        # are created and the system is never enabled by this migration.
        for guild in self.client.guilds:
            if guild.unavailable:
                continue
            for channel in guild.text_channels:
                if channel.name.casefold() in store.LEGACY_CHANNEL_NAMES:
                    await self._rename_legacy_channel(channel)

    @migrate_channel_names.before_loop
    async def before_migrate_channel_names(self):
        await self.client.wait_until_ready()

    # ── channel ──────────────────────────────────────────────────────

    async def _find_channel(self, guild, settings: dict):
        """The chosen channel, the last one, one from an earlier time, or a new one."""
        if settings["custom_channel_id"]:
            channel = guild.get_channel(settings["custom_channel_id"])
            if channel is None:
                # The server picked this channel. Creating another one behind its
                # back would be a surprise.
                raise service.HoneypotError("channel_missing")
            return await self._rename_legacy_channel(channel)
        channel = guild.get_channel(settings["channel_id"]) if settings["channel_id"] else None
        if channel is None:
            channel = next((item for item in guild.text_channels if store.is_default_channel_name(item.name)), None)
        return await self._rename_legacy_channel(channel) if channel else await self._create_channel(guild)

    async def _create_channel(self, guild):
        """Open for everyone and above everything else. That is the bait."""
        if not guild.me.guild_permissions.manage_channels:
            raise service.HoneypotError("no_manage_channels")
        overwrites = {
            guild.default_role: discord.PermissionOverwrite(
                view_channel=True, send_messages=True, read_message_history=True, add_reactions=False,
                create_public_threads=False, create_private_threads=False, send_messages_in_threads=False,
                attach_files=False, embed_links=False),
            guild.me: discord.PermissionOverwrite(
                view_channel=True, send_messages=True, manage_messages=True, embed_links=True, read_message_history=True),
        }
        try:
            return await guild.create_text_channel(
                store.DEFAULT_CHANNEL_NAME, overwrites=overwrites, position=0, reason=REASON,
                topic=service.tr(service.language(guild), "Bitte nicht schreiben. Dieser Kanal ist eine Falle für Spam-Bots.",
                                 "Please do not write here. This channel is a trap for spam bots."))
        except discord.HTTPException as error:
            log.warning("[honeypot] Channel could not be created in %s: %s", guild.id, error)
            raise service.HoneypotError("create_failed") from error

    async def _to_top(self, channel) -> None:
        """New categories push the channel down, so this runs at every start of
        the honeypot. A channel in second place still catches most bots."""
        try:
            if channel.category is not None:
                await channel.edit(category=None, position=0, reason=REASON)
            elif channel.position != 0:
                await channel.edit(position=0, reason=REASON)
        except discord.HTTPException:
            pass

    # ── warning ──────────────────────────────────────────────────────

    def _view(self, guild, settings: dict):
        language = service.language(guild)
        button = KicksButton(settings["kicks"], action=settings["action"], language=language).children[0]
        return service.notice_view(settings, language, button)

    async def publish(self, guild, *, only_edit=False):
        """Edit the existing warning or send a new one. Returns it, or None."""
        settings = await self.settings(guild.id)
        channel = guild.get_channel(settings["channel_id"]) if settings["channel_id"] else None
        if channel is None:
            return None
        view = self._view(guild, settings)
        if settings["message_id"]:
            message = channel.get_partial_message(settings["message_id"])
            try:
                await message.edit(content=None, embed=None, view=view, allowed_mentions=discord.AllowedMentions.none())
                return message
            except (discord.NotFound, discord.Forbidden):
                pass  # Deleted, or sent by another bot: a new one is needed.
            except discord.HTTPException as error:
                log.info("[honeypot] Warning in %s could not be edited: %s", guild.id, error)
                return None
        if only_edit:
            return None
        try:
            message = await channel.send(view=view, allowed_mentions=discord.AllowedMentions.none())
        except discord.HTTPException:
            return None
        await store.save(await self._db(), guild.id, message_id=message.id)
        return message

    async def retire_notice(self, guild, before: dict) -> None:
        """The former bait channel is an ordinary channel again."""
        channel = guild.get_channel(before["channel_id"]) if before["channel_id"] else None
        if channel is None or not before["message_id"]:
            return
        try:
            await channel.get_partial_message(before["message_id"]).delete()
        except discord.HTTPException:
            pass

    async def activate(self, guild) -> None:
        """Channel, place and warning. Without a warning there is no trap."""
        before = await self.settings(guild.id)
        channel = await self._find_channel(guild, before)
        if not before["custom_channel_id"]:
            await self._to_top(channel)
        db = await self._db()
        same = before["channel_id"] == channel.id
        await store.save(db, guild.id, enabled=True, channel_id=channel.id, message_id=before["message_id"] if same else None)
        if await self.publish(guild) is None:
            await store.save(db, guild.id, **{key: before[key] for key in ("enabled", "channel_id", "message_id")})
            raise service.HoneypotError("message_failed")

    def _count_soon(self, guild) -> None:
        async def work():
            try:
                await asyncio.sleep(COUNTER_SECONDS)
                self._counters.pop(guild.id, None)
                await self.publish(guild, only_edit=True)
            except Exception as error:
                log.info("[honeypot] Counter in %s not updated: %s", guild.id, error)

        if guild.id not in self._counters:
            self._counters[guild.id] = asyncio.create_task(work(), name=f"honeypot-counter-{guild.id}")

    @Cog.listener()
    async def on_raw_message_delete(self, payload):
        """A missing warning shows up in the dashboard instead of staying unnoticed."""
        if payload.guild_id is None:
            return
        db = await self._db()
        if await store.bait_channel(db, payload.guild_id) != payload.channel_id:
            return
        if (await store.get(db, payload.guild_id))["message_id"] == payload.message_id:
            await store.save(db, payload.guild_id, message_id=None)

    # ── incidents ────────────────────────────────────────────────────

    @Cog.listener()
    async def on_message(self, message: discord.Message) -> None:
        # Discord also posts joins, boosts and pins in the name of a member.
        if message.guild is None or message.author.bot or message.is_system():
            return
        db = await self._db()
        if await store.bait_channel(db, message.guild.id) != message.channel.id:
            return
        settings = await store.get(db, message.guild.id)
        if not settings["enabled"] or settings["channel_id"] != message.channel.id:
            return
        member = message.guild.get_member(message.author.id) or message.author
        if service.exemption(member, settings):
            return
        await self._handle(message, member, settings)

    async def _handle(self, message, member, settings: dict) -> None:
        guild, key = message.guild, (message.guild.id, member.id)
        lock = self._locks.setdefault(key, asyncio.Lock())
        try:
            async with lock:
                db, now = await self._db(), time.monotonic()
                known = self._incidents.get(key)
                if known and now - known[1] < INCIDENT_SECONDS:
                    await store.add_message(db, guild.id, known[0])
                    await self._remove(message, settings)
                    return
                for old in [item for item, (_, at) in self._incidents.items() if now - at >= INCIDENT_SECONDS]:
                    del self._incidents[old]
                result = await self._punish(guild, member, settings)
                await self._remove(message, settings)
                hit = await store.record_hit(db, guild.id, member.id, str(member), settings["action"], result)
                self._incidents[key] = (hit["event_id"], now)
        finally:
            if not lock.locked() and not getattr(lock, "_waiters", None):
                self._locks.pop(key, None)
        if result == "done":
            self._count_soon(guild)
        if result in ("done", "observed"):
            await self._write_log(guild, member, settings, hit["kicks"])

    async def _remove(self, message, settings: dict) -> None:
        """A ban clears the messages itself. Observing leaves everything as it is."""
        if settings["action"] not in ("kick", "timeout"):
            return
        try:
            await message.delete()
        except discord.HTTPException:
            pass

    async def _punish(self, guild, member, settings: dict) -> str:
        """`done`, `observed` or `failed:<reason>`."""
        action = settings["action"]
        if action == "observe":
            return "observed"
        permission, problem = service.needed_permission(action)
        me = guild.me
        if me is None or not getattr(me.guild_permissions, permission):
            return f"failed:{problem}"
        top = getattr(member, "top_role", None)
        if top is not None and me.top_role <= top:
            return "failed:rank"
        language = service.language(guild)
        why = service.tr(language, "Nachricht im Honeypot-Kanal", "Message in the honeypot channel")
        quiet = {} if settings["notify_member"] else {"skip": True}
        try:
            if action == "softban":
                return await self._softban(guild, member, settings, quiet)
            with notice_context(**(quiet or {"moderator": REASON, "reason": why})):
                if action == "ban":
                    await guild.ban(member, reason=f"{REASON}: {why}", delete_message_seconds=settings["delete_days"] * 86400)
                elif action == "kick":
                    await guild.kick(member, reason=f"{REASON}: {why}")
                else:
                    await member.timeout(timedelta(minutes=settings["timeout_minutes"]), reason=f"{REASON}: {why}")
        except (discord.HTTPException, AttributeError):
            # AttributeError: the account left before it could be timed out.
            return "failed:refused"
        return "done"

    async def _softban(self, guild, member, settings: dict, quiet: dict) -> str:
        with notice_context(**(quiet or {"action": "honeypot", "moderator": REASON, "reason": None})) as notice:
            await guild.ban(member, reason=f"{REASON}: Softban", delete_message_seconds=settings["delete_days"] * 86400)
        lifted = True
        try:
            # The recovery notice replaces the first card, it is not a second DM.
            with notice_context(skip=True):
                await guild.unban(discord.Object(id=member.id), reason=f"{REASON}: Softban")
        except discord.HTTPException:
            lifted = False
            log.warning("[honeypot] %s stays banned in %s: unban failed", member.id, guild.id)
        if notice.get("receipt"):
            receipt, user, metadata = notice["receipt"]
            await revise(receipt, guild, user, "honeypot", **({"rejoin_ready": True} if lifted else {"rejoin_blocked": True}), **metadata)
        return "done"

    async def _write_log(self, guild, member, settings: dict, total: int) -> None:
        channel = guild.get_channel(settings["log_channel_id"]) if settings["log_channel_id"] else None
        if channel is None:
            return
        language, tr, icon = service.language(guild), service.tr, service.icon
        done = {"softban": ("Gebannt und gleich wieder entbannt", "Banned and unbanned right away"),
                "ban": ("Gebannt", "Banned"), "kick": ("Vom Server entfernt", "Removed from the server"),
                "timeout": ("Im Timeout", "Timed out"), "observe": ("Keine, nur beobachtet", "None, only observed")}[settings["action"]]
        role = guild.get_role(settings["ping_role_id"]) if settings["ping_role_id"] else None
        view = discord.ui.LayoutView(timeout=None)
        if role is not None:
            view.add_item(discord.ui.TextDisplay(role.mention))
        box = discord.ui.Container(accent_colour=discord.Colour(GREY))
        box.add_item(discord.ui.TextDisplay(f"### {icon('anti_bot')} " + tr(language, "Honeypot hat ausgelöst", "Honeypot was triggered")))
        box.add_item(discord.ui.Separator())
        box.add_item(discord.ui.TextDisplay("\n".join((
            f"{icon('member')} **{tr(language, 'Konto', 'Account')}:** <@{member.id}> (`{member.id}`)",
            f"{icon('blocked')} **{tr(language, 'Maßnahme', 'Action')}:** {tr(language, *done)}",
            f"{icon('channel')} **{tr(language, 'Kanal', 'Channel')}:** <#{settings['channel_id']}>",
            f"{icon('statistics')} **{tr(language, 'Bisher insgesamt', 'Total so far')}:** {total}"))))
        view.add_item(box)
        view._cloudtix_own_design = True
        try:
            await channel.send(view=preserve(view), allowed_mentions=discord.AllowedMentions(
                everyone=False, users=False, roles=[role] if role else False))
        except discord.HTTPException:
            pass


async def setup(client):
    await client.add_cog(Honeypot(client))

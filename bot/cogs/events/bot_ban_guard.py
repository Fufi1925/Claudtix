import asyncio
import logging

import discord
from discord.ext import commands, tasks

from utils import bot_bans as store

LOG = logging.getLogger(__name__)


def message_bot_ids(message):
    """Use Discord-owned IDs, never display names or message contents."""
    result = {str(message.author.id)} if message.author.bot else set()
    application_id = getattr(message, "application_id", None)
    if application_id:
        result.add(str(application_id))
    return result


class BotBanGuard(commands.Cog):
    def __init__(self, bot):
        self.bot = bot
        self.blocked = set()
        self.cleanups = {}
        self.ban_locks = {}

    async def cog_load(self):
        await self.reload()
        self.reconcile.start()

    async def cog_unload(self):
        self.reconcile.cancel()
        for task in self.cleanups.values():
            task.cancel()
        await asyncio.gather(*self.cleanups.values(), return_exceptions=True)

    async def reload(self):
        self.blocked = {entry["bot_id"] for entry in (await store.snapshot())["bots"]}

    async def enforce(self, guild, bot_id):
        if not self.bot.user or str(bot_id) not in self.blocked or int(bot_id) == self.bot.user.id:
            return "skipped"
        lock = self.ban_locks.setdefault((guild.id, str(bot_id)), asyncio.Lock())
        async with lock:
            member = guild.get_member(int(bot_id))
            if member is None:
                try:
                    member = await guild.fetch_member(int(bot_id))
                except discord.NotFound:
                    return "absent"
                except (discord.Forbidden, discord.HTTPException):
                    return "unavailable"
            if not member.bot:
                return "skipped"
            if not guild.me or not guild.me.guild_permissions.ban_members or member.top_role >= guild.me.top_role:
                await store.event(bot_id, guild.id, "ban_failed", "Bann-Recht oder ausreichende Rollenhierarchie fehlt.")
                return "failed"
            try:
                await guild.ban(member, reason="CloudTIX: Globale Bot-Ban-Liste", delete_message_seconds=604800)
                await store.event(bot_id, guild.id, "banned", guild.name)
                return "banned"
            except (discord.Forbidden, discord.HTTPException):
                await store.event(bot_id, guild.id, "ban_failed", "Discord hat den Bann abgelehnt.")
                return "failed"

    async def fleet(self, bot_id):
        counts = {}
        for guild in list(self.bot.guilds):
            if str(bot_id) not in self.blocked:
                break
            result = await self.enforce(guild, bot_id)
            counts[result] = counts.get(result, 0) + 1
        return counts

    def start_cleanup(self, bot_id):
        key = str(bot_id)
        previous = self.cleanups.get(key)
        if previous and not previous.done():
            return False
        self.cleanups[key] = asyncio.create_task(self.cleanup(key))
        return True

    async def stop_cleanup(self, bot_id):
        task = self.cleanups.pop(str(bot_id), None)
        if task and not task.done():
            task.cancel()
            await asyncio.gather(task, return_exceptions=True)

    async def cleanup(self, bot_id):
        channels = deleted = errors = 0
        await store.job(bot_id, "running")
        try:
            await self.bot.wait_until_ready()
            await self.fleet(bot_id)
            for guild in list(self.bot.guilds):
                seen = set()
                targets = [*guild.text_channels, *guild.voice_channels, *guild.stage_channels, *guild.threads]
                # Scan accessible archived threads as well, without a fixed
                # history cutoff. Discord applies its own request rate limits.
                for parent in [*guild.text_channels, *guild.forums]:
                    if not guild.me:
                        continue
                    permissions = parent.permissions_for(guild.me)
                    if not permissions.view_channel or not permissions.read_message_history:
                        continue
                    try:
                        async for thread in parent.archived_threads(limit=None):
                            targets.append(thread)
                        if isinstance(parent, discord.TextChannel):
                            if permissions.manage_threads:
                                async for thread in parent.archived_threads(private=True, limit=None):
                                    targets.append(thread)
                            else:
                                async for thread in parent.archived_threads(private=True, joined=True, limit=None):
                                    targets.append(thread)
                    except (discord.Forbidden, discord.HTTPException):
                        errors += 1
                for channel in targets:
                    if str(bot_id) not in self.blocked:
                        await store.job(bot_id, "cancelled", channels, deleted, errors)
                        return
                    if channel.id in seen or not guild.me or not hasattr(channel, "history"):
                        continue
                    seen.add(channel.id)
                    permissions = channel.permissions_for(guild.me)
                    if not (permissions.view_channel and permissions.read_message_history and permissions.manage_messages):
                        errors += 1
                        continue
                    try:
                        async for message in channel.history(limit=None):
                            if bot_id not in self.blocked:
                                await store.job(bot_id, "cancelled", channels, deleted, errors)
                                return
                            if bot_id in message_bot_ids(message):
                                try:
                                    await message.delete()
                                    deleted += 1
                                except discord.NotFound:
                                    pass
                                except (discord.Forbidden, discord.HTTPException):
                                    errors += 1
                                if deleted % 100 == 0:
                                    await store.job(bot_id, "running", channels, deleted, errors)
                        channels += 1
                    except (discord.Forbidden, discord.HTTPException):
                        errors += 1
                    await store.job(bot_id, "running", channels, deleted, errors)
            await store.job(bot_id, "completed" if not errors else "partial", channels, deleted, errors)
        except asyncio.CancelledError:
            await store.job(bot_id, "cancelled", channels, deleted, errors)
            raise
        except Exception:
            LOG.exception("Bot-Ban-Nachrichtenbereinigung fehlgeschlagen")
            await store.job(bot_id, "failed", channels, deleted, errors + 1)

    @tasks.loop(minutes=5)
    async def reconcile(self):
        try:
            for bot_id in list(self.blocked):
                await self.fleet(bot_id)
        except Exception:
            LOG.exception("Bot-Ban-Abgleich fehlgeschlagen")

    @reconcile.before_loop
    async def before_reconcile(self):
        await self.bot.wait_until_ready()
        for entry in (await store.snapshot())["bots"]:
            if (entry.get("cleanup") or {}).get("status") == "running":
                self.start_cleanup(entry["bot_id"])

    @commands.Cog.listener()
    async def on_member_join(self, member):
        if member.bot and str(member.id) in self.blocked:
            await self.enforce(member.guild, str(member.id))

    @commands.Cog.listener()
    async def on_guild_join(self, guild):
        for bot_id in list(self.blocked):
            await self.enforce(guild, bot_id)

    @commands.Cog.listener()
    async def on_member_unban(self, guild, user):
        if user.bot and str(user.id) in self.blocked:
            try:
                await guild.ban(user, reason="CloudTIX: Bot steht weiterhin auf der globalen Sperrliste")
                await store.event(user.id, guild.id, "banned", "Automatische Sperre nach Entbannung erneut angewendet.")
            except (discord.Forbidden, discord.HTTPException):
                await store.event(user.id, guild.id, "ban_failed", "Wiederherstellen der Sperre fehlgeschlagen.")

    @commands.Cog.listener()
    async def on_message(self, message):
        if not message.guild:
            return
        matches = self.blocked.intersection(message_bot_ids(message))
        if not matches:
            return
        try:
            await message.delete()
            # Message contents are never retained by this moderation log.
            await store.event(next(iter(matches)), message.guild.id, "message_deleted", str(message.channel.id))
        except discord.NotFound:
            pass
        except (discord.Forbidden, discord.HTTPException):
            await store.event(next(iter(matches)), message.guild.id, "delete_failed", "Nachricht nicht erreichbar oder Löschrecht fehlt.")

    @commands.Cog.listener()
    async def on_raw_message_edit(self, payload):
        if not payload.guild_id or not self.blocked:
            return
        if payload.cached_message and not self.blocked.intersection(message_bot_ids(payload.cached_message)):
            return
        channel = self.bot.get_channel(payload.channel_id)
        if channel and hasattr(channel, "fetch_message"):
            try:
                message = await channel.fetch_message(payload.message_id)
            except (discord.NotFound, discord.Forbidden, discord.HTTPException):
                return
            await self.on_message(message)

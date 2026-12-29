"""Single Sticky publisher for dashboard and command-created messages."""
from utils import message_style
import asyncio
import logging
from collections import defaultdict

import discord
from discord.ext import commands, tasks

from utils import guild_modules, message_builder
from utils import sticky_messages as sticky

log = logging.getLogger(__name__)


class StickyMessageListener(commands.Cog):
    def __init__(self, bot):
        self.bot = bot
        self.locks = defaultdict(asyncio.Lock)
        self.pending = {}
        self.cleanup = set()
        self.errors = {}
        self.channels = set()
        self.publishing = set()

    async def cog_load(self):
        await self.refresh()
        self.sync_channels.start()

    async def refresh(self, guild_id=None):
        async with sticky.connection() as db:
            rows = await (await db.execute("SELECT channel_id FROM sticky_messages")).fetchall()
        self.channels = {int(row[0]) for row in rows}

    @tasks.loop(seconds=60)
    async def sync_channels(self):
        await self.refresh()

    def cog_unload(self):
        self.sync_channels.cancel()
        for task in [*self.pending.values(), *self.cleanup]:
            task.cancel()
        self.pending.clear()

    def cancel_pending(self, channel_id):
        if channel_id in self.publishing:
            return
        task = self.pending.pop(channel_id, None)
        if task and task is not asyncio.current_task():
            task.cancel()

    async def configure(self, guild, channel, payload, settings):
        self.cancel_pending(channel.id)
        async with self.locks[channel.id]:
            await sticky.save(guild.id, channel.id, payload, settings)
            self.channels.add(channel.id)
            self.errors.pop(channel.id, None)
            if settings["enabled"] and guild_modules.is_enabled(guild.id, "sticky"):
                try:
                    message = await self._publish(guild, channel)
                    return {"posted": True, "url": message.jump_url}
                except (discord.HTTPException, ValueError) as exc:
                    self.errors[channel.id] = self._error(exc)
                    return {"posted": False, "warning": self.errors[channel.id]}
        return {"posted": False}

    async def publish(self, guild, channel):
        self.cancel_pending(channel.id)
        async with self.locks[channel.id]:
            return await self._publish(guild, channel)

    async def _publish(self, guild, channel):
        row = await sticky.get(guild.id, channel.id)
        if not row or not row["enabled"] or not guild_modules.is_enabled(guild.id, "sticky"):
            raise ValueError("Die Sticky-Nachricht ist pausiert.")
        payload = sticky.normalize_payload(sticky.payload_of(row))
        permission = sticky.permissions_for(channel, guild.me, payload)
        if permission["missing_permissions"]:
            raise ValueError("Fehlende Kanalrechte: " + ", ".join(permission["missing_permissions"]))
        kwargs = message_builder.build(payload)
        kwargs["allowed_mentions"] = discord.AllowedMentions.all() if payload.get("allow_mentions") else discord.AllowedMentions.none()
        with message_style.own_design():
            message = await channel.send(**kwargs)
        old_id = row.get("last_message_id")
        if old_id:
            try:
                await channel.get_partial_message(int(old_id)).delete()
            except discord.NotFound:
                pass
            except discord.HTTPException:
                # Keep the last known copy and do not accumulate duplicates.
                try:
                    await message.delete()
                except discord.HTTPException:
                    log.warning("Could not roll back Sticky copy in channel %s", channel.id)
                raise
        async with sticky.connection() as db:
            await db.execute("UPDATE sticky_messages SET last_message_id=?, current_count=0 WHERE guild_id=? AND channel_id=?", (message.id, guild.id, channel.id))
            await db.commit()
        self.errors.pop(channel.id, None)
        if row["auto_delete_after"] > 0:
            task = asyncio.create_task(self._delete_after(message, row["auto_delete_after"]))
            self.cleanup.add(task)
            task.add_done_callback(self.cleanup.discard)
        return message

    @staticmethod
    def _error(exc):
        if isinstance(exc, discord.Forbidden):
            return "Discord hat das Senden oder Entfernen der Sticky-Nachricht abgelehnt. Prüfe den Kanalzugriff."
        if isinstance(exc, ValueError):
            return str(exc)
        return "Discord konnte die Sticky-Nachricht nicht aktualisieren. Bitte erneut versuchen."

    async def _delete_after(self, message, delay):
        await asyncio.sleep(delay)
        try:
            await message.delete()
            async with sticky.connection() as db:
                await db.execute("UPDATE sticky_messages SET last_message_id=NULL WHERE channel_id=? AND last_message_id=?", (message.channel.id, message.id))
                await db.commit()
        except (discord.NotFound, discord.HTTPException):
            pass

    async def remove(self, guild_id, channel_id, channel=None):
        self.cancel_pending(channel_id)
        async with self.locks[channel_id]:
            last_id = await sticky.remove(guild_id, channel_id)
            self.channels.discard(channel_id)
            self.errors.pop(channel_id, None)
            if last_id and channel:
                try:
                    await channel.get_partial_message(last_id).delete()
                except discord.NotFound:
                    pass
                except discord.HTTPException:
                    return last_id, "Die Einrichtung wurde entfernt. Die letzte Discord-Nachricht konnte nicht gelöscht werden."
            return last_id, None

    @commands.Cog.listener()
    async def on_message(self, message):
        if message.channel.id not in self.channels:
            return
        if not message.guild or message.author.id == self.bot.user.id or not guild_modules.is_enabled(message.guild.id, "sticky"):
            return
        channel_id = message.channel.id
        async with self.locks[channel_id]:
            row = await sticky.get(message.guild.id, channel_id)
            if not row or not row["enabled"] or (row["ignore_bots"] and message.author.bot):
                return
            if row["ignore_commands"]:
                prefixes = await self.bot.get_prefix(message)
                prefixes = [prefixes] if isinstance(prefixes, str) else prefixes
                if any(message.content.startswith(prefix) for prefix in prefixes if prefix):
                    return
            count = row["current_count"] + 1
            async with sticky.connection() as db:
                await db.execute("UPDATE sticky_messages SET current_count=? WHERE guild_id=? AND channel_id=?", (count, message.guild.id, channel_id))
                await db.commit()
            if count < max(1, row["trigger_count"]) or channel_id in self.pending:
                return
            task = asyncio.create_task(self._delayed(message.guild, message.channel, max(1, min(300, row["delay_seconds"])) ))
            self.pending[channel_id] = task

    async def _delayed(self, guild, channel, delay):
        try:
            await asyncio.sleep(delay)
            async with self.locks[channel.id]:
                self.publishing.add(channel.id)
                try:
                    await self._publish(guild, channel)
                finally:
                    self.publishing.discard(channel.id)
        except asyncio.CancelledError:
            raise
        except (discord.HTTPException, ValueError) as exc:
            self.errors[channel.id] = self._error(exc)
            log.warning("Sticky publish failed for %s: %s", channel.id, type(exc).__name__)
        except Exception:
            self.errors[channel.id] = "Die Sticky-Nachricht konnte nicht aktualisiert werden."
            log.exception("Sticky runtime failed for channel %s", channel.id)
        finally:
            if self.pending.get(channel.id) is asyncio.current_task():
                self.pending.pop(channel.id, None)

    @commands.Cog.listener()
    async def on_guild_channel_delete(self, channel):
        await self.remove(channel.guild.id, channel.id)
        self.locks.pop(channel.id, None)

    @commands.Cog.listener()
    async def on_guild_remove(self, guild):
        for row in await sticky.list_entries(guild.id):
            await self.remove(guild.id, row["channel_id"])
            self.locks.pop(row["channel_id"], None)


async def setup(bot):
    await bot.add_cog(StickyMessageListener(bot))

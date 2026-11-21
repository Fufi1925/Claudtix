"""Track observed voice-channel occupancy for opted-in servers."""
from __future__ import annotations

import asyncio
from itertools import chain
import logging
from pathlib import Path
import time

from discord.ext import commands, tasks

from utils import guild_modules, voice_stats_store as store

log = logging.getLogger(__name__)


def now_ms() -> int:
    return time.time_ns() // 1_000_000


class VoiceStats(commands.Cog):
    def __init__(self, bot):
        self.bot = bot
        self.active: dict[int, dict[int, tuple[int, int]]] = {}
        self.pending: dict[tuple[int, int, int], store.Session] = {}
        self.lock = asyncio.Lock()
        self.connected = False
        self.initialized = False
        self.prune_after = 0
        self.checkpoint.start()

    def cog_unload(self):
        self.checkpoint.cancel()

    async def initialize(self):
        if not self.initialized:
            await asyncio.to_thread(store.initialize)
            self.initialized = True

    def update(self, guild_id: int, user_id: int, channel_id: int | None, at: int):
        active = self.active.get(guild_id, {})
        current, start = active.get(user_id, (None, at))
        if current == channel_id:
            return
        if current is not None:
            del active[user_id]
            if at > start:
                self.pending[guild_id, user_id, start] = store.Session(user_id, current, start, at)
        if channel_id is not None:
            self.active.setdefault(guild_id, active)[user_id] = (channel_id, at)
        elif not active:
            self.active.pop(guild_id, None)

    def reconcile(self, guild, at: int):
        if self.connected and not guild.unavailable and guild_modules.is_enabled(guild.id, "voice-stats"):
            present = {member.id: channel.id for channel in (*guild.voice_channels, *guild.stage_channels)
                       if channel.id != guild.afk_channel_id for member in channel.members if not member.bot}
            for user_id in set(self.active.get(guild.id, ())) | present.keys():
                self.update(guild.id, user_id, present.get(user_id), at)

    def finish(self, guild_id: int, at: int):
        for user_id in tuple(self.active.get(guild_id, ())):
            self.update(guild_id, user_id, None, at)

    def flush_rows(self, at: int):
        pending = dict(self.pending)
        active = [(guild_id, store.Session(user_id, channel_id, start, at))
                  for guild_id, members in self.active.items()
                  for user_id, (channel_id, start) in members.items() if at > start]
        return pending, active

    async def flush(self, at: int):
        cutoff = at - store.RETENTION if at >= self.prune_after else None
        was_used = self.initialized or self.pending or self.active
        if not was_used and (cutoff is None or not await asyncio.to_thread(Path(store.DB_PATH).is_file)):
            return
        await self.initialize()
        pending, active = self.flush_rows(at)
        rows = [(key[0], row) for key, row in pending.items()] + active
        if rows or cutoff is not None:
            await asyncio.to_thread(store.checkpoint, rows, cutoff)
            for key in pending:
                self.pending.pop(key, None)
            if cutoff is not None:
                self.prune_after = at + store.DAY

    def snapshot(self, guild_id: int, at: int, user_id: int | None, channel_id: int | None):
        pending = (row for key, row in self.pending.items() if key[0] == guild_id)
        active = (store.Session(uid, cid, start, at)
                  for uid, (cid, start) in self.active.get(guild_id, {}).items())
        return tuple(row for row in chain(pending, active)
                     if (user_id is None or user_id == row.user_id)
                     and (channel_id is None or channel_id == row.channel_id))

    async def configure(self, guild, enabled: bool) -> bool:
        async with self.lock:
            if enabled:
                await self.initialize()
            await guild_modules.set_enabled(guild.id, "voice-stats", enabled)
            at = now_ms()
            if enabled:
                self.reconcile(guild, at)
            else:
                self.finish(guild.id, at)
            return enabled

    @commands.Cog.listener()
    async def on_voice_state_update(self, member, before, after):
        guild = member.guild
        if member.bot or not self.connected or before.channel == after.channel:
            return
        if not guild_modules.is_enabled(guild.id, "voice-stats") or self.bot.get_guild(guild.id) is None:
            return
        channel = after.channel
        channel_id = channel.id if channel and channel.id != guild.afk_channel_id else None
        self.update(guild.id, member.id, channel_id, now_ms())

    @commands.Cog.listener()
    async def on_guild_unavailable(self, guild):
        self.finish(guild.id, now_ms())

    @commands.Cog.listener()
    async def on_guild_remove(self, guild):
        self.finish(guild.id, now_ms())

    @commands.Cog.listener()
    async def on_guild_available(self, guild):
        if self.bot.get_guild(guild.id) is not None:
            self.reconcile(guild, now_ms())

    @commands.Cog.listener()
    async def on_guild_update(self, before, after):
        if before.afk_channel_id != after.afk_channel_id:
            self.reconcile(after, now_ms())

    @commands.Cog.listener()
    async def on_ready(self):
        self.connected = True
        at = now_ms()
        for guild in self.bot.guilds:
            self.reconcile(guild, at)

    @commands.Cog.listener()
    async def on_resumed(self):
        await self.on_ready()

    @commands.Cog.listener()
    async def on_disconnect(self):
        self.connected = False
        at = now_ms()
        for guild_id in tuple(self.active):
            self.finish(guild_id, at)

    @tasks.loop(seconds=60)
    async def checkpoint(self):
        try:
            async with self.lock:
                await guild_modules.refresh_opt_in("voice-stats")
                at = now_ms()
                for guild_id in tuple(self.active):
                    guild = self.bot.get_guild(guild_id)
                    if not guild or guild.unavailable or not guild_modules.is_enabled(guild_id, "voice-stats"):
                        # Keep the last persisted checkpoint on assignment loss.
                        self.active.pop(guild_id, None)
                for guild in self.bot.guilds:
                    self.reconcile(guild, at)
                await self.flush(at)
        except Exception as error:
            from database.resilience import unavailable, report_unavailable
            if unavailable(error):
                report_unavailable()
            else:
                log.exception("Voice Stats checkpoint failed")

    @checkpoint.before_loop
    async def before_checkpoint(self):
        await self.bot.wait_until_ready()

    async def shutdown(self):
        self.checkpoint.cancel()
        async with self.lock:
            await self.on_disconnect()
            await self.flush(now_ms())

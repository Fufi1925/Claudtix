# ╔══════════════════════════════════════════════════════════════════╗
# ║                                                                  ║
# ║   ░█▀▀░█▀█░█▀▄░█▀▀░█░█   ░█▀▄░█▀▀░█░█░█▀▀                     ║
# ║   ░█░░░█░█░█░█░█▀▀░▄▀▄   ░█░█░█▀▀░▀▄▀░▀▀█                     ║
# ║   ░▀▀▀░▀▀▀░▀▀░░▀▀▀░▀░▀   ░▀▀░░▀▀▀░░▀░░▀▀▀                     ║
# ║                                                                  ║
# ║            © 2026 CloudTIX Devs — All Rights Reserved              ║
# ║                                                                  ║
# ║   discord  ──  https://discord.gg/F3TedBAVZT                      ║
# ║   website  ──  https://cloudtix.vercel.app                              ║
# ║   github   ──  https://github.com/Fufi1925/Claudtix                    ║
# ║                                                                  ║
# ╚══════════════════════════════════════════════════════════════════╝
from __future__ import annotations

import asyncio
import logging

from discord.ext import commands, tasks

from utils import autorole_service as service, autorole_store as store, bot_duties, guild_modules

log = logging.getLogger(__name__)


class Autorole2(commands.Cog):
    """Gives new members and new bots their roles. The rules live in utils/autorole_service.py."""

    def __init__(self, bot):
        self.bot = bot
        self.engine = service.Engine(bot)
        self.worker: asyncio.Task | None = None
        self.elsewhere: set[int] = set()

    async def cog_load(self) -> None:
        await self.engine.load()
        self.worker = asyncio.create_task(self._run(), name="auto-roles")
        self.watch.start()
        self.tidy.start()
        guild_modules.on_change("autorole", self._switched)

    async def cog_unload(self) -> None:
        guild_modules.off_change("autorole", self._switched)
        self.watch.cancel()
        self.tidy.cancel()
        if self.worker:
            self.worker.cancel()

    async def _run(self) -> None:
        await self.bot.wait_until_ready()
        await self.engine.run()

    def _switched(self, guild_id: int, enabled: bool) -> None:
        if enabled:
            self.bot.loop.create_task(self.engine.load(guild_id))

    @tasks.loop(seconds=30)
    async def watch(self) -> None:
        """A server that comes back from its own bot has newer data than the memory here."""
        away = {guild.id for guild in self.bot.guilds if not bot_duties.responsible(guild.id, self.bot.user.id)}
        for guild_id in self.elsewhere - away:
            await self.engine.load(guild_id)
        self.elsewhere = away

    @tasks.loop(hours=24)
    async def tidy(self) -> None:
        try:
            await asyncio.to_thread(store.purge)
        except Exception as error:
            log.warning("Auto role clean-up will retry (%s)", type(error).__name__)

    @watch.before_loop
    async def _ready(self) -> None:
        await self.bot.wait_until_ready()

    # ── Discord events ──────────────────────────────────────────────

    @commands.Cog.listener()
    async def on_ready(self) -> None:
        for guild_id in {key[0] for key in self.engine.queue}:
            guild = self.bot.get_guild(guild_id)
            if guild and self.engine.active(guild_id):
                await self.engine.catch_up(guild)

    @commands.Cog.listener()
    async def on_member_join(self, member) -> None:
        await self.engine.joined(member)

    @commands.Cog.listener()
    async def on_member_update(self, before, after) -> None:
        if before.pending and not after.pending:
            await self.engine.accepted(after)

    @commands.Cog.listener()
    async def on_raw_member_remove(self, payload) -> None:
        await self.engine.forget(payload.guild_id, payload.user.id)

"""Invites: recognise the used invite, log joins and keep the counters.

The rules live in utils/invite_service.py. This cog connects them to Discord
events and commands; the dashboard uses the same settings.
"""
from __future__ import annotations

import asyncio
import logging

import discord
from discord.ext import commands, tasks

from utils import guild_modules, invite_service as service
from utils.cv2 import CV2
from utils.emoji import ARROWRED, CROSS, TICK

log = logging.getLogger(__name__)
NO_MENTIONS = discord.AllowedMentions.none()


class Tracking(commands.Cog):
    def __init__(self, bot):
        self.bot = bot
        self.trackers: dict[int, service.Tracker] = {}
        self._startup = None

    async def cog_load(self):
        guild_modules.on_change("tracking", self._switched)
        self.tidy.start()

    def cog_unload(self):
        guild_modules.off_change("tracking", self._switched)
        self.tidy.cancel()
        if self._startup is not None:
            self._startup.cancel()

    @tasks.loop(hours=24)
    async def tidy(self):
        try:
            await asyncio.to_thread(service.purge)
        except Exception as error:
            log.warning("Invite history clean-up will retry (%s)", type(error).__name__)

    def tracker(self, guild_id: int) -> service.Tracker:
        return self.trackers.setdefault(guild_id, service.Tracker())

    async def refresh(self, guild_id: int):
        """Read all counts again, for example after the module was off."""
        guild = self.bot.get_guild(guild_id)
        if guild is None:
            return
        tracker = self.tracker(guild_id)
        async with tracker.lock:
            current = await service.fetch(guild)
            tracker.links, tracker.vanity = current or (None, None)

    def _switched(self, guild_id: int, enabled: bool):
        # Nobody watched while the module was off; old counts would credit the wrong person.
        self.trackers.pop(guild_id, None)
        if enabled:
            asyncio.run_coroutine_threadsafe(self.refresh(guild_id), self.bot.loop)

    @commands.Cog.listener()
    async def on_ready(self):
        # One run per start, two servers per second: reading every server at
        # once hits Discord's global limit and delays unrelated messages.
        if self._startup is None:
            self._startup = asyncio.create_task(self._load_gently(), name="invite-counts")

    async def _load_gently(self):
        for guild in list(self.bot.guilds):
            if guild_modules.is_enabled(guild.id, "tracking") and self.tracker(guild.id).links is None:
                try:
                    await self.refresh(guild.id)
                except Exception as error:
                    log.warning("Invites of guild %s could not be read (%s)", guild.id, type(error).__name__)
                await asyncio.sleep(0.5)

    @commands.Cog.listener()
    async def on_guild_join(self, guild):
        await self.refresh(guild.id)

    @commands.Cog.listener()
    async def on_guild_remove(self, guild):
        self.trackers.pop(guild.id, None)

    @commands.Cog.listener()
    async def on_invite_create(self, invite):
        if invite.guild:
            self.tracker(invite.guild.id).created(invite)

    @commands.Cog.listener()
    async def on_invite_delete(self, invite):
        if invite.guild:
            self.tracker(invite.guild.id).deleted(invite.code)

    @commands.Cog.listener()
    async def on_member_join(self, member):
        await service.joined(member, self.tracker(member.guild.id))

    @commands.Cog.listener()
    async def on_member_remove(self, member):
        await service.left(member)

    # ── commands ────────────────────────────────────────────────────

    async def _say(self, ctx, title, text):
        await ctx.send(view=CV2(title, text), allowed_mentions=NO_MENTIONS)

    @commands.command(aliases=["inv"])
    @commands.guild_only()
    async def invites(self, ctx, member: discord.Member = None):
        member = member or ctx.author
        row = await asyncio.to_thread(service.counts, ctx.guild.id, member.id)
        await self._say(ctx, f"Invite Log - {member.name}", (
            f"{ARROWRED} **› {member.mention} has `{row['total']}` invites**\n\n**Real:** `{row['net']}`\n**Fake:** `{row['fake']}`\n"
            f"**Left:** `{row['left']}`\n**Rejoins:** `{row['rejoin']}`"))

    @commands.command(aliases=["addinvs"])
    @commands.guild_only()
    @commands.has_permissions(administrator=True)
    async def addinvites(self, ctx, member: discord.Member, amount: commands.Range[int, -100000, 100000]):
        await asyncio.to_thread(service.adjust, ctx.guild.id, member.id, add=amount)
        await self._say(ctx, f"{TICK} Success", f"Added **{amount}** invites to {member.mention}.")

    @commands.command(aliases=["setinvs"])
    @commands.guild_only()
    @commands.has_permissions(administrator=True)
    async def setinvites(self, ctx, member: discord.Member, amount: commands.Range[int, 0, 1000000]):
        await asyncio.to_thread(service.adjust, ctx.guild.id, member.id, total=amount)
        await self._say(ctx, f"{TICK} Success", f"Set invites of {member.mention} to **{amount}**.")

    @commands.command(aliases=["resetinvs"])
    @commands.guild_only()
    @commands.has_permissions(administrator=True)
    async def resetinvites(self, ctx, member: discord.Member):
        await asyncio.to_thread(service.adjust, ctx.guild.id, member.id, reset=True)
        await self._say(ctx, f"{TICK} Success", f"Reset invites of {member.mention}.")

    @commands.command(aliases=["invlb"])
    @commands.guild_only()
    async def invitesleaderboard(self, ctx):
        rows = await asyncio.to_thread(service.leaderboard, ctx.guild.id)
        if not rows:
            return await self._say(ctx, f"{CROSS} Error", "No invites found.")
        await self._say(ctx, "Invite Leaderboard", "\n".join(
            f"#{place} <@{row['user_id']}> · `{row['net']}` / `{row['total']}`" for place, row in enumerate(rows, 1)))

    @commands.command(aliases=["invlog"])
    @commands.guild_only()
    @commands.has_permissions(administrator=True)
    async def invitelogging(self, ctx, channel: discord.TextChannel):
        await asyncio.to_thread(service.save, ctx.guild.id, {"channel_id": str(channel.id)})
        await self._say(ctx, f"{TICK} Success", f"Invite logs will now be sent to {channel.mention}")


async def setup(bot):
    await bot.add_cog(Tracking(bot))

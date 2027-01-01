"""Jail: put a member away for a while and give every role back afterwards.

The rules live in utils/jail_service.py. This cog connects them to commands,
Discord events and the clock.
"""
from __future__ import annotations

import asyncio
import functools
import logging
import time

import discord
from discord.ext import commands, tasks

from utils import guild_locale, guild_modules, jail_service as service, jail_store as store

LOG = logging.getLogger(__name__)
STORAGE_EVERY = 60
RETRY_AFTER = 600


def _allowed():
    async def predicate(ctx):
        if ctx.guild is None:
            raise commands.NoPrivateMessage()
        if service.may_use(ctx.author, await service.load_settings(ctx.guild.id)):
            return True
        raise commands.MissingPermissions(["manage_roles"])
    return commands.check(predicate)


class Jail(commands.Cog):
    def __init__(self, bot):
        self.bot = bot
        self._loaded_at = None
        self._purged_at = 0.0
        self._retry: dict[tuple[int, int], float] = {}

    async def cog_load(self):
        self.bot.add_dynamic_items(service.ReleaseButton)
        self.watch.start()

    def cog_unload(self):
        self.watch.cancel()
        self.bot.remove_dynamic_items(service.ReleaseButton)

    async def refresh(self, guild_id: int):
        """The dashboard calls this after saving."""
        await service.load_settings(guild_id)

    # ── clock ───────────────────────────────────────────────────────

    @tasks.loop(seconds=15)
    async def watch(self):
        try:
            await self.check()
        except Exception as error:
            LOG.warning("Jail check will retry (%s)", type(error).__name__)

    @watch.before_loop
    async def _before_watch(self):
        await self.bot.wait_until_ready()

    async def check(self):
        now = time.monotonic()
        if self._loaded_at is None or now - self._loaded_at >= STORAGE_EVERY:
            await service.refresh()
            self._loaded_at = now
        if now - self._purged_at >= 86400 or not self._purged_at:
            await asyncio.to_thread(store.purge_history)
            self._purged_at = now
        for key, entry in list(service.active.items()):
            guild = self.bot.get_guild(key[0])
            if guild is None or not guild_modules.is_enabled(key[0], "jail") or not service.settled(key):
                continue
            if self._retry.get(key, 0) > now:
                continue
            try:
                await self._check_one(guild, entry)
                self._retry.pop(key, None)
            except service.JailError as problem:
                if problem.code != "not_jailed":
                    self._retry[key] = now + RETRY_AFTER
                    LOG.info("Jail entry waits (guild=%s, user=%s, problem=%s)", *key, problem.code)

    async def _check_one(self, guild, entry):
        member = guild.get_member(entry["user_id"])
        if entry["state"] != "active" and member is not None:
            return await service.adopt(guild, member, entry)
        if entry["ends_at"] and entry["ends_at"] <= time.time():
            await service.release(guild, entry["user_id"], outcome="expired")
        elif member is not None:
            await service.enforce(guild, member)

    # ── Discord events ──────────────────────────────────────────────

    async def _quietly(self, work):
        try:
            await work
        except service.JailError as problem:
            LOG.info("Jail event without effect (%s)", problem.code)

    @commands.Cog.listener()
    async def on_member_update(self, before, after):
        if (after.guild.id, after.id) in service.active and before.roles != after.roles:
            await self._quietly(service.enforce(after.guild, after))

    @commands.Cog.listener()
    async def on_member_join(self, member):
        if (member.guild.id, member.id) in service.active:
            await self._quietly(service.rejoin(member.guild, member))

    @commands.Cog.listener()
    async def on_member_ban(self, guild, user):
        # A later unban must not bring former team roles back by itself.
        if (guild.id, user.id) in service.active:
            await self._quietly(service.release(guild, user.id, outcome="banned"))

    @commands.Cog.listener()
    async def on_guild_channel_create(self, channel):
        await service.new_channel(channel)

    # ── commands ────────────────────────────────────────────────────

    async def _problem(self, ctx, problem):
        await ctx.send(view=service.problem_card(problem, guild_locale.language(ctx.guild.id)),
                       allowed_mentions=discord.AllowedMentions.none())

    @commands.command(name="jail", usage="<member> [30m|2h|7d] [reason]")
    @_allowed()
    async def jail(self, ctx, member: discord.Member, duration: str = None, *, reason: str = ""):
        try:
            seconds = service.parse_duration(duration)
            if duration and seconds is None:
                reason = f"{duration} {reason}"  # No duration given, the word belongs to the reason.
            result = await service.imprison(ctx.guild, member.id, actor=ctx.author, reason=reason, seconds=seconds)
        except service.JailError as problem:
            return await self._problem(ctx, problem)
        await ctx.send(view=service.jailed_card(result["entry"], guild_locale.language(ctx.guild.id), changed=result["changed"],
                                                still_open=result["open_channels"]), allowed_mentions=discord.AllowedMentions.none())

    @commands.command(name="unjail", usage="<member>")
    @_allowed()
    async def unjail(self, ctx, member: discord.User):
        try:
            result = await service.release(ctx.guild, member.id, actor=ctx.author)
        except service.JailError as problem:
            return await self._problem(ctx, problem)
        await ctx.send(view=service.released_card(result, guild_locale.language(ctx.guild.id)),
                       allowed_mentions=discord.AllowedMentions.none())

    @commands.command(name="jailhistory", usage="<member>")
    @_allowed()
    async def jailhistory(self, ctx, member: discord.User):
        language = guild_locale.language(ctx.guild.id)
        tr = functools.partial(service.tr, language)
        entry, past = await asyncio.gather(asyncio.to_thread(store.get, ctx.guild.id, member.id),
                                           asyncio.to_thread(store.history, ctx.guild.id, member.id, limit=10))
        sections = [f"{service.icon('member')} <@{member.id}>"]
        if entry:
            sections.append(f"**{tr('Gerade im Jail', 'In jail now')}**\n{service.facts(entry, language)}")
        if past:
            none = tr("Kein Grund angegeben", "No reason given")
            sections.append("\n".join(f"{service.icon('clock')} <t:{row['started_at']}:d> · "
                                      f"{service.duration_text(row['released_at'] - row['started_at'], language)} · "
                                      f"{service.plain(row['reason'], 120) or none}" for row in past))
        if len(sections) == 1:
            sections.append(tr("Für dieses Mitglied gibt es keinen Eintrag.", "There is no record for this member."))
        days = store.HISTORY_DAYS
        sections.append("-# " + tr(f"Beendete Einträge löscht CloudTIX nach {days} Tagen.", f"CloudTIX deletes finished records after {days} days."))
        await ctx.send(view=service.card("member_list", tr("Jail-Verlauf", "Jail history"), *sections),
                       allowed_mentions=discord.AllowedMentions.none())


async def setup(bot):
    await bot.add_cog(Jail(bot))

"""Vanity roles: connects Discord events and commands to utils/vanity_service.py."""
from __future__ import annotations

import asyncio
import logging

import discord
from discord.ext import commands, tasks

from utils import bot_duties, boost_service, community_cards as cards, guild_locale, guild_modules, vanity_service as service, vanity_store as store
from utils.panels import ACCENT, Panel, StatusCard
from utils.Tools import blacklist_check, ignore_check

log = logging.getLogger(__name__)
NO_MENTIONS = discord.AllowedMentions.none()


class VanityRoles(commands.Cog):
    """Give a role to members who carry a text in their Discord status."""

    def __init__(self, bot):
        self.bot = bot
        self.engine = service.Engine(bot)
        self.worker: asyncio.Task | None = None
        self.comparing: dict[int, asyncio.Task] = {}
        self.elsewhere: set[int] = set()

    async def cog_load(self) -> None:
        await self.engine.load()
        self.worker = asyncio.create_task(self.engine.run(), name="vanity-roles")
        self.watch.start()
        self.tidy.start()
        guild_modules.on_change("vanityroles", self._switched)

    async def cog_unload(self) -> None:
        guild_modules.off_change("vanityroles", self._switched)
        self.watch.cancel()
        self.tidy.cancel()
        for task in (self.worker, *self.comparing.values()):
            if task:
                task.cancel()

    # ── background work ─────────────────────────────────────────────

    def compare_soon(self, guild_id: int, delay: float = 0) -> None:
        """One comparison per server at a time. A new request replaces a waiting one."""
        old = self.comparing.get(guild_id)
        if old and not old.done():
            old.cancel()

        async def compare():
            await asyncio.sleep(delay)
            await self.bot.wait_until_ready()
            guild = self.bot.get_guild(guild_id)
            if guild and bot_duties.responsible(guild_id, self.bot.user.id):
                await self.engine.reconcile(guild)

        def done(task):
            if self.comparing.get(guild_id) is task:
                del self.comparing[guild_id]
            if not task.cancelled() and task.exception():
                log.warning("Vanity comparison failed in server %s (%s)", guild_id, type(task.exception()).__name__)

        task = self.comparing[guild_id] = asyncio.create_task(compare(), name=f"vanity-compare-{guild_id}")
        task.add_done_callback(done)

    def _switched(self, guild_id: int, enabled: bool) -> None:
        if enabled and guild_id in self.engine.guilds:
            self.compare_soon(guild_id)

    @commands.Cog.listener()
    async def on_ready(self) -> None:
        """After a start or a lost session. Only real differences lead to a change."""
        for number, guild_id in enumerate(list(self.engine.guilds)):
            self.compare_soon(guild_id, service.READY_DELAY + number * 0.5)

    @tasks.loop(seconds=30)
    async def watch(self) -> None:
        """A server that comes back from its own bot has newer data than the memory here."""
        away = {guild.id for guild in self.bot.guilds if not bot_duties.responsible(guild.id, self.bot.user.id)}
        for guild_id in self.elsewhere - away:
            await self.engine.reload(guild_id)
            self.compare_soon(guild_id, 5)
        self.elsewhere = away

    @watch.before_loop
    async def _ready(self) -> None:
        await self.bot.wait_until_ready()

    @tasks.loop(hours=24)
    async def tidy(self) -> None:
        try:
            await asyncio.to_thread(store.purge)
        except Exception as error:
            log.warning("Vanity history clean-up will retry (%s)", type(error).__name__)

    # ── Discord events ──────────────────────────────────────────────

    @commands.Cog.listener()
    async def on_presence_update(self, before, after) -> None:
        self.engine.presence(before, after)

    @commands.Cog.listener()
    async def on_member_join(self, member) -> None:
        self.engine.joined(member)

    @commands.Cog.listener()
    async def on_raw_member_remove(self, payload) -> None:
        await self.engine.left(payload.guild_id, payload.user.id)

    @commands.Cog.listener()
    async def on_member_update(self, before, after) -> None:
        await self.engine.roles_changed(before, after)

    # ── commands ────────────────────────────────────────────────────

    @staticmethod
    def _tr(ctx, de: str, en: str) -> str:
        return en if guild_locale.language(ctx.guild.id) == "en" else de

    async def _say(self, ctx, title: tuple[str, str], text: tuple[str, str], tone: str = "info"):
        return await ctx.send(view=StatusCard(self._tr(ctx, *title), self._tr(ctx, *text), tone=tone), allowed_mentions=NO_MENTIONS)

    @commands.group(name="vanity", aliases=["vanityroles"], invoke_without_command=True, description="Rolle für einen Text im Discord-Status.")
    @commands.guild_only()
    @blacklist_check()
    @ignore_check()
    async def vanity(self, ctx):
        rules, counts = await asyncio.gather(asyncio.to_thread(store.list_rules, ctx.guild.id), asyncio.to_thread(store.holder_counts, ctx.guild.id))
        tr = lambda de, en: self._tr(ctx, de, en)
        if not rules:
            return await ctx.send(view=Panel(tr("Vanity-Rollen", "Vanity roles"), tr(
                "Mitglieder mit deinem Einladungslink im Discord-Status bekommen automatisch eine Rolle.",
                "Members with your invite link in their Discord status automatically receive a role."),
                f"`{ctx.prefix}vanity add .gg/server @role`\n" + tr(
                    "Im Dashboard geht es noch schneller.", "The dashboard is even quicker."), accent=ACCENT["brand"]), allowed_mentions=NO_MENTIONS)
        lines = []
        for rule in rules:
            role, count = ctx.guild.get_role(rule["role_id"]), counts.get(rule["vanity"], 0)
            people = tr("1 Mitglied", "1 member") if count == 1 else tr(f"{count} Mitglieder", f"{count} members")
            lines.append(f"`{service.shown(rule)}` → {role.mention if role else tr('gelöschte Rolle', 'deleted role')} · {people}"
                         + ("" if rule["enabled"] else " · " + tr("aus", "off")))
        await ctx.send(view=Panel(tr("Vanity-Rollen", "Vanity roles"), "\n".join(lines), accent=ACCENT["brand"]), allowed_mentions=NO_MENTIONS)

    @vanity.command(name="add", aliases=["setup"], description="Regel anlegen.")
    @commands.guild_only()
    @commands.has_permissions(manage_guild=True, manage_roles=True)
    @blacklist_check()
    @ignore_check()
    async def vanity_add(self, ctx, trigger: str, role: discord.Role, log_channel: discord.TextChannel = None):
        problem = service.role_problem(ctx.guild, role) or boost_service.grant_problem(ctx.guild, ctx.author, role)
        if problem:
            return await self._say(ctx, ("Rolle nicht vergebbar", "Role cannot be given"), service.PROBLEMS[problem], "error")
        try:
            rule, _ = await asyncio.to_thread(store.save_rule, ctx.guild.id, trigger,
                                              {"role_id": role.id, "enabled": True, **({"log_channel_id": log_channel.id} if log_channel else {})})
        except store.VanityError as error:
            return await self._say(ctx, ("Nicht gespeichert", "Not saved"), (error.de, error.en), "error")
        await service.changed(self.bot, ctx.guild, check_members=True)
        text = service.shown(rule)
        await self._say(ctx, ("Regel gespeichert", "Rule saved"), (
            f"Wer **{text}** im Status trägt, bekommt {role.mention}. Mitglieder, die den Text schon tragen, bekommen sie jetzt.",
            f"Anyone with **{text}** in their status receives {role.mention}. Members who already have it receive the role now."), "success")

    @vanity.command(name="remove", aliases=["delete"], description="Regel entfernen.")
    @commands.guild_only()
    @commands.has_permissions(manage_guild=True)
    @blacklist_check()
    @ignore_check()
    async def vanity_remove(self, ctx, *, trigger: str):
        if not await asyncio.to_thread(store.end_rule, ctx.guild.id, trigger, take_back=False):
            return await self._say(ctx, ("Nicht gefunden", "Not found"), ("Für diesen Text gibt es keine Regel.", "There is no rule for this text."), "warning")
        await service.changed(self.bot, ctx.guild)
        await self._say(ctx, ("Regel entfernt", "Rule removed"), ("Vergebene Rollen behalten die Mitglieder.", "Members keep roles they already received."), "success")

    @vanity.command(name="sync", description="Alle sichtbaren Mitglieder jetzt prüfen.")
    @commands.guild_only()
    @commands.has_permissions(manage_guild=True)
    @commands.cooldown(1, 60, commands.BucketType.guild)
    @blacklist_check()
    @ignore_check()
    async def vanity_sync(self, ctx):
        if not self.engine.guilds.get(ctx.guild.id):
            return await self._say(ctx, ("Noch keine Regel", "No rule yet"), (
                f"Lege zuerst eine an: `{ctx.prefix}vanity add`", f"Create one first: `{ctx.prefix}vanity add`"), "warning")
        async with ctx.typing():
            result = await self.engine.reconcile(ctx.guild, patient=False)
        await self._say(ctx, ("Abgleich fertig", "Check finished"), (
            f"Vergeben: {result['granted']}. Entfernt: {result['removed']}. Mitglieder, die offline sind, bleiben unverändert.",
            f"Given: {result['granted']}. Removed: {result['removed']}. Members who are offline stay unchanged."), "success")


async def setup(bot):
    await bot.add_cog(VanityRoles(bot))

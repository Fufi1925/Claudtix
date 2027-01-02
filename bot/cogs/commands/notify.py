"""Social notifications: starts the engine in utils/social_service.py and offers commands."""
from __future__ import annotations

import asyncio
import logging

import discord
from discord.ext import commands, tasks

from utils import community_cards as cards, guild_locale, guild_modules, social_platforms as platforms, social_service as service, social_store as store
from utils.panels import ACCENT, Panel, StatusCard
from utils.Tools import blacklist_check, ignore_check

log = logging.getLogger(__name__)
NO_MENTIONS = discord.AllowedMentions.none()
KINDS = {
    "video": ("Videos", "Videos"), "short": ("Shorts", "Shorts"), "live": ("Livestreams", "Live streams"), "upcoming": ("Ankündigungen", "Announcements"),
    "premiere": ("Premieren", "Premieres"), "offline": ("Stream-Ende", "Stream end"), "update": ("Titel und Kategorie", "Title and category"), "clip": ("Clips", "Clips"),
}


class NotifCommands(commands.Cog):
    def __init__(self, bot):
        self.bot = bot
        self.engine = service.Engine(bot)
        self.worker: asyncio.Task | None = None

    async def cog_load(self) -> None:
        # Creates the tables and takes over the former YouTube subscriptions.
        await asyncio.to_thread(store.sources, platforms.kinds_of)
        self.worker = asyncio.create_task(self._run(), name="social-notifications")
        self.tidy.start()
        guild_modules.on_change("notify", self._switched)

    async def cog_unload(self) -> None:
        guild_modules.off_change("notify", self._switched)
        self.tidy.cancel()
        if self.worker:
            self.worker.cancel()
        await self.engine.close()

    async def _run(self) -> None:
        await self.bot.wait_until_ready()
        await self.engine.run()

    def _switched(self, guild_id: int, enabled: bool) -> None:
        if enabled:
            self.engine.wake.set()

    @tasks.loop(hours=24)
    async def tidy(self) -> None:
        if service.WORKER:
            return
        try:
            await asyncio.to_thread(store.purge)
        except Exception as error:
            log.warning("Notification history clean-up will retry (%s)", type(error).__name__)

    # ── commands ────────────────────────────────────────────────────

    async def _say(self, ctx, title: tuple[str, str], text: tuple[str, str], tone: str = "info"):
        en = guild_locale.language(ctx.guild.id) == "en"
        return await ctx.send(view=StatusCard(title[en], text[en], tone=tone), allowed_mentions=NO_MENTIONS)

    async def _find(self, ctx, name: str) -> dict | None:
        needle = name.strip().lstrip("@").lower()
        for sub in await asyncio.to_thread(store.subs, ctx.guild.id, platforms.kinds_of):
            source = sub["source"]
            if needle in (source["title"].lower(), source["handle"].lstrip("@").lower(), source["external_id"].lower(), source["url"].lower()):
                return sub
        return None

    @commands.group(invoke_without_command=True, aliases=["notify"], help="Notifications for YouTube, Twitch and TikTok")
    @commands.guild_only()
    @blacklist_check()
    @ignore_check()
    async def setnotif(self, ctx):
        en = guild_locale.language(ctx.guild.id) == "en"
        await ctx.send(view=Panel(
            "Benachrichtigungen" if not en else "Notifications",
            "Meldet neue Videos und Livestreams von YouTube, Twitch und TikTok." if not en else "Announces new videos and live streams from YouTube, Twitch and TikTok.",
            f"`{ctx.prefix}setnotif add https://www.youtube.com/@name #channel @role`\n"
            f"`{ctx.prefix}setnotif add https://www.twitch.tv/name #channel`\n"
            f"`{ctx.prefix}setnotif list`\n`{ctx.prefix}setnotif remove name`",
            "Texte, Filter und TikTok richtest du im Dashboard ein." if not en else "Set up texts, filters and TikTok in the dashboard.",
            accent=ACCENT["brand"]), allowed_mentions=NO_MENTIONS)

    @setnotif.command(name="add", help="Follow a creator")
    @commands.guild_only()
    @commands.has_permissions(administrator=True)
    @commands.cooldown(3, 30, commands.BucketType.guild)
    @blacklist_check()
    @ignore_check()
    async def add(self, ctx, name: str, channel: discord.TextChannel, role: discord.Role = None):
        if cards.channel_problem(ctx.guild, channel.id):
            return await self._say(ctx, ("Kein Zugriff", "No access"), (f"Ich darf in {channel.mention} nicht schreiben.", f"I cannot write in {channel.mention}."), "error")
        platform = "twitch" if "twitch.tv" in name.lower() else "youtube"
        try:
            async with ctx.typing():
                sub, new = await service.add(self.bot, ctx.guild, platform, name, channel.id, {"card": {"ping_role": str(role.id)}} if role else None)
        except store.SocialError as error:
            return await self._say(ctx, ("Nicht hinzugefügt", "Not added"), (error.de, error.en), "error")
        title = discord.utils.escape_markdown(sub["source"]["title"])
        await self._say(ctx, ("Gespeichert", "Saved"), (
            f"**{title}** erscheint ab jetzt in {channel.mention}. Was schon online ist, wird nicht gemeldet.",
            f"**{title}** now appears in {channel.mention}. Whatever is already online is not announced."), "success")

    @setnotif.command(name="list", help="Show followed creators")
    @commands.guild_only()
    @blacklist_check()
    @ignore_check()
    async def list_(self, ctx):
        subs = await asyncio.to_thread(store.subs, ctx.guild.id, platforms.kinds_of)
        if not subs:
            return await self._say(ctx, ("Benachrichtigungen", "Notifications"), ("Noch folgt dieser Server niemandem.", "This server does not follow anyone yet."))
        en = guild_locale.language(ctx.guild.id) == "en"
        lines = []
        for sub in subs:
            events = ", ".join(KINDS[kind][en] for kind, event in sub["config"]["events"].items() if event["on"]) if sub["enabled"] else ("pausiert", "paused")[en]
            lines.append(f"**{discord.utils.escape_markdown(sub['source']['title'])}** · {platforms.BY_KEY[sub['source']['platform']].name}\n"
                         f"<#{sub['channel_id']}> · {events or ('kein Ereignis gewählt', 'no event chosen')[en]}")
        await ctx.send(view=Panel("Benachrichtigungen" if not en else "Notifications", *lines, accent=ACCENT["brand"]), allowed_mentions=NO_MENTIONS)

    @setnotif.command(name="remove", help="Stop following a creator")
    @commands.guild_only()
    @commands.has_permissions(administrator=True)
    @blacklist_check()
    @ignore_check()
    async def remove(self, ctx, *, name: str):
        sub = await self._find(ctx, name)
        if sub is None:
            return await self._say(ctx, ("Nicht gefunden", "Not found"), (
                f"`{ctx.prefix}setnotif list` zeigt alle Einträge.", f"`{ctx.prefix}setnotif list` shows all entries."), "warning")
        await service.remove(self.bot, ctx.guild.id, sub["id"])
        title = discord.utils.escape_markdown(sub["source"]["title"])
        await self._say(ctx, ("Entfernt", "Removed"), (f"**{title}** wird nicht mehr gemeldet.", f"**{title}** is no longer announced."), "success")


async def setup(bot):
    await bot.add_cog(NotifCommands(bot))

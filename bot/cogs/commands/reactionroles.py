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

import discord
from discord.ext import commands, tasks

from utils import bot_duties, guild_locale, reaction_role_service as service, reaction_role_store as store
from utils.panels import StatusCard

NO_MENTIONS = discord.AllowedMentions.none()


class ReactionRoles(commands.Cog):
    """Role panels with reactions, buttons and menus. The rules live in utils/reaction_role_service.py."""

    def __init__(self, bot):
        self.bot = bot
        self.engine = service.Engine(bot)
        self.elsewhere: set[int] = set()

    async def cog_load(self) -> None:
        await self.engine.load()
        self.watch.start()

    async def cog_unload(self) -> None:
        self.watch.cancel()

    @tasks.loop(seconds=30)
    async def watch(self) -> None:
        """A server that comes back from its own bot has newer data than the memory here."""
        away = {guild.id for guild in self.bot.guilds if not bot_duties.responsible(guild.id, self.bot.user.id)}
        for guild_id in self.elsewhere - away:
            await self.engine.load(guild_id)
        self.elsewhere = away

    @watch.before_loop
    async def _ready(self) -> None:
        await self.bot.wait_until_ready()

    # ── Discord events ──────────────────────────────────────────────

    @commands.Cog.listener()
    async def on_raw_reaction_add(self, payload) -> None:
        if payload.guild_id:
            await self.engine.reacted(payload)

    @commands.Cog.listener()
    async def on_raw_reaction_remove(self, payload) -> None:
        if payload.guild_id:
            await self.engine.unreacted(payload)

    @commands.Cog.listener()
    async def on_interaction(self, interaction: discord.Interaction) -> None:
        if interaction.type is discord.InteractionType.component:
            await self.engine.clicked(interaction)

    @commands.Cog.listener()
    async def on_raw_message_delete(self, payload) -> None:
        if payload.guild_id:
            await self.engine.deleted(payload.guild_id, [payload.message_id])

    @commands.Cog.listener()
    async def on_raw_bulk_message_delete(self, payload) -> None:
        if payload.guild_id:
            await self.engine.deleted(payload.guild_id, payload.message_ids)

    # ── commands ────────────────────────────────────────────────────

    async def _say(self, ctx, title: tuple[str, str], text: tuple[str, str], tone: str):
        pick = lambda pair: pair[guild_locale.language(ctx.guild.id) == "en"]
        await ctx.send(view=StatusCard(pick(title), pick(text), tone=tone), allowed_mentions=NO_MENTIONS, ephemeral=bool(ctx.interaction))

    @commands.hybrid_command(name="createrr", help="Create a reaction role.", usage="createrr <channel> <message_id> <emoji> <role>", with_app_command=False)
    @commands.guild_only()
    @commands.has_permissions(manage_roles=True)
    async def createrr(self, ctx, channel: discord.TextChannel, message_id: int, emoji: str, role: discord.Role):
        row = {"role_id": str(role.id), "emoji": emoji}
        panel = self.engine.find(ctx.guild.id, message_id)
        try:
            if panel and panel["kind"] != "reaction":
                raise store.PanelError("Dieses Panel arbeitet mit Buttons oder einem Menü. Bearbeite es im Dashboard.",
                                       "This panel uses buttons or a menu. Edit it in the dashboard.", "kind")
            if panel:
                await self.engine.save(ctx.guild, ctx.author, {"roles": [*panel["roles"], row]}, panel["panel_id"])
            else:
                await self.engine.save(ctx.guild, ctx.author, {"kind": "reaction", "own": False, "channel_id": str(channel.id), "message_id": str(message_id), "roles": [row]})
        except store.PanelError as error:
            return await self._say(ctx, ("Nicht gespeichert", "Not saved"), (error.de, error.en), "error")
        await self._say(ctx, ("Reaktions-Rolle gespeichert", "Reaction role saved"), (
            f"Wer mit {emoji} reagiert, bekommt {role.mention}.", f"Anyone who reacts with {emoji} receives {role.mention}."), "success")

    @commands.hybrid_command(name="dmrr", help="Enable or disable DM messages for reaction roles.", usage="dmrr <enable|disable>", with_app_command=False)
    @commands.guild_only()
    @commands.has_permissions(manage_guild=True)
    async def dmrr(self, ctx, mode: str):
        if mode.lower() not in ("enable", "disable"):
            return await self._say(ctx, ("Eingabe prüfen", "Check your input"), ("Nutze `enable` oder `disable`.", "Use `enable` or `disable`."), "warning")
        enabled = mode.lower() == "enable"
        await asyncio.to_thread(store.set_dm, ctx.guild.id, enabled)
        await self._say(ctx, ("Gespeichert", "Saved"), (
            f"Direktnachrichten bei Reaktionen sind {'an' if enabled else 'aus'}.", f"Direct messages for reactions are {'on' if enabled else 'off'}."), "success")


async def setup(bot):
    await bot.add_cog(ReactionRoles(bot))

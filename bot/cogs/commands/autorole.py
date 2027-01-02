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
from discord.ext import commands

from utils import autorole_service as service, autorole_store as store, guild_locale
from utils.Tools import blacklist_check, ignore_check
from utils.panels import ACCENT, Panel, StatusCard

NO_MENTIONS = discord.AllowedMentions.none()
NAMES = {"humans": ("Mitglieder", "Members"), "bots": ("Bots", "Bots")}


class AutoRole(commands.Cog):
    """Roles for new members and new bots, by command. Same rules as in the dashboard."""

    def __init__(self, bot):
        self.bot = bot

    @staticmethod
    def _tr(ctx, de: str, en: str) -> str:
        return en if guild_locale.language(ctx.guild.id) == "en" else de

    async def _say(self, ctx, title: tuple[str, str], text: tuple[str, str], tone: str):
        await ctx.reply(view=StatusCard(self._tr(ctx, *title), self._tr(ctx, *text), tone=tone), allowed_mentions=NO_MENTIONS)

    async def _show(self, ctx) -> None:
        settings = await asyncio.to_thread(store.load, ctx.guild.id)
        lines = []
        for group in store.GROUPS:
            names = [f"<@&{role_id}>" if ctx.guild.get_role(role_id) else self._tr(ctx, "gelöschte Rolle", "deleted role") for role_id in settings[group]]
            off = "" if settings[f"{group}_enabled"] else " · " + self._tr(ctx, "aus", "off")
            lines.append(f"**{self._tr(ctx, *NAMES[group])}**{off}\n" + (" ".join(names) or self._tr(ctx, "Keine Rolle gewählt", "No role chosen")))
        help_text = f"`{ctx.prefix}autorole humans add @role` · `{ctx.prefix}autorole bots add @role`"
        await ctx.reply(view=Panel(self._tr(ctx, "Auto-Rollen", "Auto roles"), "\n\n".join(lines), help_text, accent=ACCENT["brand"]), allowed_mentions=NO_MENTIONS)

    async def _change(self, ctx, group: str, role: discord.Role, add: bool) -> None:
        roles = (await asyncio.to_thread(store.load, ctx.guild.id))[group]
        name = role.mention
        if add and role.id in roles:
            return await self._say(ctx, ("Nichts geändert", "Nothing changed"), (f"{name} ist hier schon eingetragen.", f"{name} is already set here."), "warning")
        if not add and role.id not in roles:
            return await self._say(ctx, ("Nichts geändert", "Nothing changed"), (f"{name} ist hier nicht eingetragen.", f"{name} is not set here."), "warning")
        try:
            await service.save(self.bot, ctx.guild, ctx.author, {
                group: [*roles, role.id] if add else [item for item in roles if item != role.id], **({f"{group}_enabled": True} if add else {})})
        except store.AutoroleError as error:
            return await self._say(ctx, ("Nicht gespeichert", "Not saved"), (error.de, error.en), "error")
        await self._say(ctx, ("Gespeichert", "Saved"), {
            ("humans", True): (f"Neue Mitglieder bekommen {name}.", f"New members receive {name}."),
            ("humans", False): (f"Neue Mitglieder bekommen {name} nicht mehr.", f"New members no longer receive {name}."),
            ("bots", True): (f"Neue Bots bekommen {name}.", f"New bots receive {name}."),
            ("bots", False): (f"Neue Bots bekommen {name} nicht mehr.", f"New bots no longer receive {name}."),
        }[group, add], "success")

    async def _reset(self, ctx, *groups: str) -> None:
        settings = await asyncio.to_thread(store.load, ctx.guild.id)
        if not any(settings[group] for group in groups):
            return await self._say(ctx, ("Nichts geändert", "Nothing changed"), ("Es war keine Rolle eingetragen.", "No role was set."), "warning")
        await service.save(self.bot, ctx.guild, ctx.author, {group: [] for group in groups})
        await self._say(ctx, ("Rollen entfernt", "Roles removed"), (
            "Neue Beitritte bekommen diese Rollen nicht mehr. Vergebene Rollen bleiben.",
            "New arrivals no longer receive these roles. Roles already given stay."), "success")

    @commands.group(name="autorole", invoke_without_command=True, help="Shows the current autorole configuration")
    @commands.cooldown(1, 3, commands.BucketType.user)
    @blacklist_check()
    @ignore_check()
    @commands.guild_only()
    @commands.has_permissions(administrator=True)
    async def _autorole(self, ctx):
        await self._show(ctx)

    @_autorole.command(name="config", help="Shows the current autorole configuration")
    @commands.cooldown(1, 3, commands.BucketType.user)
    @blacklist_check()
    @ignore_check()
    @commands.guild_only()
    @commands.has_permissions(administrator=True)
    async def _ar_config(self, ctx):
        await self._show(ctx)

    @_autorole.group(name="reset", invoke_without_command=True, help="Clear autorole config in the Guild")
    @blacklist_check()
    @ignore_check()
    @commands.guild_only()
    @commands.has_permissions(administrator=True)
    async def _autorole_reset(self, ctx):
        await ctx.send_help(ctx.command)

    @_autorole_reset.command(name="humans", help="Clear autorole configuration for humans")
    @commands.cooldown(1, 3, commands.BucketType.user)
    @blacklist_check()
    @ignore_check()
    @commands.guild_only()
    @commands.has_permissions(administrator=True)
    async def _autorole_humans_reset(self, ctx):
        await self._reset(ctx, "humans")

    @_autorole_reset.command(name="bots", help="Clear autorole configuration for bots")
    @commands.cooldown(1, 3, commands.BucketType.user)
    @blacklist_check()
    @ignore_check()
    @commands.guild_only()
    @commands.has_permissions(administrator=True)
    async def _autorole_bots_reset(self, ctx):
        await self._reset(ctx, "bots")

    @_autorole_reset.command(name="all", help="Clear all autorole configuration in the Guild")
    @commands.cooldown(1, 3, commands.BucketType.user)
    @blacklist_check()
    @ignore_check()
    @commands.guild_only()
    @commands.has_permissions(administrator=True)
    async def _autorole_reset_all(self, ctx):
        await self._reset(ctx, *store.GROUPS)

    @_autorole.group(name="humans", invoke_without_command=True, help="Setup autoroles for human")
    @blacklist_check()
    @ignore_check()
    @commands.guild_only()
    @commands.has_permissions(administrator=True)
    async def _autorole_humans(self, ctx):
        await ctx.send_help(ctx.command)

    @_autorole_humans.command(name="add", help="Add role to list of human Autoroles.")
    @commands.cooldown(1, 3, commands.BucketType.user)
    @blacklist_check()
    @ignore_check()
    @commands.guild_only()
    @commands.has_permissions(administrator=True)
    async def _autorole_humans_add(self, ctx, *, role: discord.Role):
        await self._change(ctx, "humans", role, True)

    @_autorole_humans.command(name="remove", help="Remove a role from human Autoroles.")
    @commands.cooldown(1, 3, commands.BucketType.user)
    @blacklist_check()
    @ignore_check()
    @commands.guild_only()
    @commands.has_permissions(administrator=True)
    async def _autorole_humans_remove(self, ctx, *, role: discord.Role):
        await self._change(ctx, "humans", role, False)

    @_autorole.group(name="bots", invoke_without_command=True, help="Setup autoroles for bots")
    @blacklist_check()
    @ignore_check()
    @commands.guild_only()
    @commands.has_permissions(administrator=True)
    async def _autorole_bots(self, ctx):
        await ctx.send_help(ctx.command)

    @_autorole_bots.command(name="add", help="Add role to bot Autoroles.")
    @commands.cooldown(1, 3, commands.BucketType.user)
    @blacklist_check()
    @ignore_check()
    @commands.guild_only()
    @commands.has_permissions(administrator=True)
    async def _autorole_bots_add(self, ctx, *, role: discord.Role):
        await self._change(ctx, "bots", role, True)

    @_autorole_bots.command(name="remove", help="Remove a role from bot Autoroles.")
    @commands.cooldown(1, 3, commands.BucketType.user)
    @blacklist_check()
    @ignore_check()
    @commands.guild_only()
    @commands.has_permissions(administrator=True)
    async def _autorole_bots_remove(self, ctx, *, role: discord.Role):
        await self._change(ctx, "bots", role, False)

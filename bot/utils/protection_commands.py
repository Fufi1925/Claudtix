"""Shared answers and menus of the Anti-Nuke and AutoMod commands."""
from __future__ import annotations

import discord
from discord.ext import commands

from utils.protection_cards import NO_PINGS, card, link, tr
from utils.links import guild_dashboard_url
from utils.Tools import blacklist_check, ignore_check


def setup_command(*, seconds: int = 5, administrator: bool = True):
    """The checks every command here shares."""
    def wrap(function):
        if administrator:
            function = commands.has_permissions(administrator=True)(function)
        for check in (commands.guild_only(), commands.cooldown(1, seconds, commands.BucketType.user), ignore_check(), blacklist_check()):
            function = check(function)
        return function
    return wrap


def words(ctx, de: str, en: str) -> str:
    return tr(ctx.guild.id, de, en)


async def say(ctx, symbol: str, title: tuple[str, str], text: tuple[str, str] = ("", ""), rows=(), *, page: str = ""):
    buttons = [link(words(ctx, "Im Dashboard öffnen", "Open in the dashboard"), guild_dashboard_url(ctx.guild.id, page))] if page else ()
    return await ctx.send(view=card(symbol, words(ctx, *title), rows, text=words(ctx, *text), buttons=buttons, banner=False), allowed_mentions=NO_PINGS)


async def refuse(ctx, error) -> None:
    """Something the service did not accept. The text already names the reason."""
    await say(ctx, "warning", ("Nicht gespeichert", "Not saved"), (error.de, error.en))


class Menu(discord.ui.LayoutView):
    """One choice or question, only for the person who asked."""

    def __init__(self, ctx, symbol: str, title: str, text: str, items, *, seconds: int = 60):
        super().__init__(timeout=seconds)
        self.ctx, self.value, self.interaction = ctx, None, None
        box = discord.ui.Container(accent_colour=discord.Colour(0xC7C7CC))
        from utils.protection_cards import icon
        box.add_item(discord.ui.TextDisplay(f"### {icon(symbol)} {title}\n{text}"))
        for item in items:
            box.add_item(discord.ui.ActionRow(*(item if isinstance(item, (list, tuple)) else (item,))))
        self.add_item(box)
        self._cloudtix_own_design = True

    async def interaction_check(self, interaction) -> bool:
        if interaction.user.id == self.ctx.author.id:
            return True
        await interaction.response.send_message(words(self.ctx, "Dieses Menü gehört jemand anderem.", "This menu belongs to somebody else."), ephemeral=True)
        return False

    async def choose(self, interaction, value) -> None:
        self.value, self.interaction = value, interaction
        await interaction.response.defer()
        self.stop()


def button(menu_ref: list, label: str, value, style=discord.ButtonStyle.secondary) -> discord.ui.Button:
    item = discord.ui.Button(label=label, style=style)

    async def pressed(interaction):
        await menu_ref[0].choose(interaction, value)
    item.callback = pressed
    return item


def select(menu_ref: list, placeholder: str, options: list[discord.SelectOption], *, most: int = 1) -> discord.ui.Select:
    item = discord.ui.Select(placeholder=placeholder, options=options, min_values=1, max_values=min(most, len(options)))

    async def picked(interaction):
        await menu_ref[0].choose(interaction, list(item.values))
    item.callback = picked
    return item


async def ask(ctx, symbol: str, title: tuple[str, str], text: tuple[str, str], build, *, seconds: int = 60):
    """Show a menu and wait. Returns the choice, or None. The menu disappears afterwards."""
    holder: list = []
    menu = Menu(ctx, symbol, words(ctx, *title), words(ctx, *text), build(holder), seconds=seconds)
    holder.append(menu)
    message = await ctx.send(view=menu, allowed_mentions=NO_PINGS)
    await menu.wait()
    try:
        await message.delete()
    except discord.HTTPException:
        pass
    return menu.value


async def confirm(ctx, title: tuple[str, str], text: tuple[str, str], yes: tuple[str, str]) -> bool:
    return bool(await ask(ctx, "question", title, text, lambda menu: [[
        button(menu, words(ctx, *yes), True, discord.ButtonStyle.danger), button(menu, words(ctx, "Abbrechen", "Cancel"), False)]]))

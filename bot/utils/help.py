# ╔══════════════════════════════════════════════════════════════════╗
# ║                                                                  ║
# ║   ░█▀▀░█▀█░█▀▄░█▀▀░█░█   ░█▀▄░█▀▀░█░█░█▀▀                     ║
# ║   ░█░░░█░█░█░█░█▀▀░▄▀▄   ░█░█░█▀▀░▀▄▀░▀▀█                     ║
# ║   ░▀▀▀░▀▀▀░▀▀░░▀▀▀░▀░▀   ░▀▀░░▀▀▀░░▀░░▀▀▀                     ║
# ║                                                                  ║
# ║            © 2026 CloudTIX Devs — All Rights Reserved              ║
# ║                                                                  ║
# ║   discord  ──  https://discord.gg/F3TedBAVZT                      ║
# ║   youtube  ──  https://youtube.com/@UniversityBotDevs                   ║
# ║   github   ──  https://github.com/UniversityBot                        ║
# ║                                                                  ║
# ╚══════════════════════════════════════════════════════════════════╝

import discord
from utils.Tools import *
from utils.cv2 import build_container
from utils.emoji import REWIND, PREVIOUS, NEXT, FORWARD, DELETE, PC
from discord.ui import LayoutView, TextDisplay, Separator, ActionRow

from utils import links
from utils import emoji as icons

import re as _re

# Discord accepts either a plain unicode emoji or <:name:id> / <a:name:id>
# in a select option, and validates it strictly.
_CUSTOM_EMOJI = _re.compile(r"^<a?:[A-Za-z0-9_]{2,32}:\d{15,25}>$")


def safe_emoji(value):
    """
    An emoji Discord will accept, or None.

    One bad entry used to take the whole help menu down with a 400
    "Invalid emoji" -- every category became unreachable because a
    single cog had a trailing space in its emoji. Dropping just that
    icon is always better than losing the menu.
    """
    if value is None:
        return None

    # A discord.Emoji/PartialEmoji is already valid; only strings are
    # hand-written and therefore suspect.
    if not isinstance(value, str):
        return value

    text = value.strip()
    if not text:
        return None
    if _CUSTOM_EMOJI.match(text):
        return text
    # A unicode emoji is one or two codepoints plus optional modifiers;
    # anything longer is a broken custom-emoji string.
    if "<" not in text and ":" not in text and len(text) <= 8 and any(ord(c) >= 0x2000 for c in text):
        return text
    return None


# Semantic keys resolve against the active application, never another bot's IDs.
CATEGORY_ICONS = {
    "Home": "home", "Moderation": "gavel", "Tickets": "ticket",
    "Schutz": "security", "Level": "star", "Musik": "headphone",
    "Aktivität": "statistics", "Willkommen": "welcome", "Automatisch": "bot",
    "Benachrichtigungen": "bell", "Logs": "audit", "Sprache": "globe",
    "Allgemein": "info", "Rollen": "custom_role", "KI": "ai",
    "Werkzeuge": "tools", "Slash": "developer", "Spaß": "party",
    "Spiele": "game", "Weitere Befehle": "book", "Besitzer": "owner",
    "Team": "staff", "Bewerbungen": "mail",
}


def glyph(key):
    # Until an upload completes, prefer a plain text label to coloured Unicode.
    return icons.EMOJIS.get("help_" + key, "")


def category_icon_for(label):
    return glyph(CATEGORY_ICONS.get(label, "book"))


FEATURES = (
    ("cloud", "Main Features", (
        ("security", "Security", "antinuke"), ("bot", "Automoderation", "automod"),
        ("tools", "Utility", "ping"), ("headphone", "Music", "play"),
        ("repeat", "Autoreact & responder", "react autoresponder"),
        ("gavel", "Moderation", "warn mute kick ban clear"),
        ("role", "Autorole & Invc", "autorole vcrole"), ("party", "Fun", "hug"),
        ("game", "Games", "chess"), ("eye", "Ignore Channels", "ignore"),
        ("info", "Server", "serverinfo userinfo avatar"), ("mic", "Voice", "voice"),
        ("welcome", "Welcomer", "greet"), ("gift", "Giveaway", "gstart"),
        ("ticket", "Ticket", "ticket"), ("invite", "Invite Tracker", "invites"),
    )),
    ("book", "Extra Features", (
        ("audit", "Advance Logging", "log"), ("owner", "Vanityroles", "vanity"),
        ("count", "Counting", "counting"), ("headphone", "J2C", "j2csetup"),
        ("ai", "AI", "ai"), ("boost", "Boost", "boost"),
        ("star", "Leveling", "level"), ("pin", "Sticky", "stickymessage"),
        ("verify", "Verification", "verification"), ("lock", "Encryption", "encryption"),
        ("pickaxe", "Minecraft", "minecraft"), ("message", "Joindm", "joindm"),
        ("custom_role", "Customrole", "customrole role"),
    )),
)


def quick_commands(prefix, available):
    for icon, heading, entries in FEATURES:
        rows = []
        for key, label, names in entries:
            live = [f"`{prefix}{name}`" for name in names.split() if name in available]
            if label == "Ticket" and "ticket create" in available:
                live = [f"`{prefix}ticket create`"]
            if live:
                rows.append(f"{glyph(key)} `»` {label}  " + " ".join(live))
        if rows:
            yield f"{glyph(icon)} **{heading}**\n>>> " + "\n".join(rows)


class Dropdown(discord.ui.Select):

    def __init__(self, ctx, options, placeholder="Choose a Category for Help"):
        super().__init__(placeholder=placeholder,
                         min_values=1,
                         max_values=1,
                         options=options)
        self.invoker = ctx.author

    async def callback(self, interaction: discord.Interaction):
        if self.invoker == interaction.user:
            index = self.view.find_index_from_select(self.values[0])
            if not index:
                index = 0
            await self.view.set_page(index, interaction)
        else:
            await interaction.response.send_message(
                "You must run this command to interact with it.", ephemeral=True)


class View(LayoutView):

    def __init__(self, mapping: dict, ctx, homeembed, ui: int):
        super().__init__(timeout=None)
        self.mapping = mapping
        self.ctx = ctx
        self.index = 0
        self.current_page = 0
        self.ui = ui

        self.options, self.pages, self.total_pages = self.gen_pages(homeembed)
        self.pages[0]['footer'] = f"• Help page 1/{self.total_pages} | Requested by: {self.ctx.author.display_name}"
        self._rebuild()

    def _rebuild(self):
        self.clear_items()
        page = self.pages[self.index]
        page['footer'] = f"• Help page {self.index + 1}/{self.total_pages} | Requested by: {self.ctx.author.display_name}"

        # Build container items (text content)
        items = []
        if page.get('title'):
            items.append(TextDisplay(f"**{page['title']}**"))
        if page.get('description'):
            if items:
                items.append(Separator(visible=True))
            items.append(TextDisplay(page['description']))
        for block in page.get('shortcuts', []):
            items.append(TextDisplay(block))
        for name, value in page.get('fields', []):
            items.append(Separator(visible=True))
            items.append(TextDisplay(f"**{name}**\n{value}"))

        # Build buttons
        is_first = self.index == 0
        is_last = self.index >= len(self.pages) - 1

        def control(key, label, disabled=False):
            emoji = glyph(key)
            return discord.ui.Button(label=None if emoji else label, emoji=emoji or None,
                                     style=discord.ButtonStyle.secondary, disabled=disabled)

        homeB = control("home", "Home", is_first)
        backB = control("prev", "Back", is_first)
        quitB = control("close", "Close")
        nextB = control("next", "Next", is_last)
        lastB = control("last", "Last", is_last)

        homeB.callback = self._home_cb
        backB.callback = self._back_cb
        quitB.callback = self._quit_cb
        nextB.callback = self._next_cb
        lastB.callback = self._last_cb

        # Add buttons ActionRow inside the container
        items.append(ActionRow(homeB, backB, quitB, nextB, lastB))

        # The dashboard, on its own row.
        #
        # It cannot join the row above: Discord allows five buttons per
        # ActionRow and the navigation already uses all five, so adding
        # a sixth raises "maximum number of children exceeded" before
        # the message is ever sent.
        #
        # Left out entirely when there is no dashboard address rather
        # than rendered as a dead link.
        dashboard = (
            links.guild_dashboard_url(self.ctx.guild.id)
            if getattr(self.ctx, "guild", None)
            else links.dashboard_url()
        )
        if dashboard:
            items.append(ActionRow(discord.ui.Button(
                label="Dashboard",
                emoji=glyph("dashboard") or None,
                style=discord.ButtonStyle.link,
                url=dashboard,
            )))

        # Add dropdowns inside the container
        if self.ui == 0:
            items.append(ActionRow(Dropdown(ctx=self.ctx, options=self.options)))
        elif self.ui == 2:
            mid = min(25, max(1, len(self.options) // 2))
            o1, o2 = self.options[:mid], self.options[mid:]
            if o1:
                items.append(ActionRow(Dropdown(ctx=self.ctx, options=o1, placeholder="Main Commands")))
            if o2:
                items.append(ActionRow(Dropdown(ctx=self.ctx, options=o2, placeholder="Extra Commands")))
        elif self.ui == 3:
            items.append(ActionRow(Dropdown(ctx=self.ctx, options=self.options)))

        if self.index == 0:
            page['footer'] += f" | [Support]({links.support_url() or 'https://discord.gg/F3TedBAVZT'})"
        # Add footer after controls
        if page.get('footer'):
            items.append(Separator(visible=True))
            items.append(TextDisplay(f"*{page['footer']}*"))

        # Build the single container with everything inside
        self.add_item(build_container(*items))

    async def _check(self, interaction):
        if interaction.user != self.ctx.author:
            await interaction.response.send_message("You must run this command to interact with it.", ephemeral=True)
            return False
        return True

    async def _home_cb(self, interaction):
        if await self._check(interaction):
            await self.set_page(0, interaction)

    async def _back_cb(self, interaction):
        if await self._check(interaction):
            await self.set_page(self.index - 1 if self.index > 0 else len(self.pages) - 1, interaction)

    async def _quit_cb(self, interaction):
        if await self._check(interaction):
            await interaction.response.defer()
            await interaction.delete_original_response()

    async def _next_cb(self, interaction):
        if await self._check(interaction):
            await self.set_page(self.index + 1 if self.index < len(self.pages) - 1 else 0, interaction)

    async def _last_cb(self, interaction):
        if await self._check(interaction):
            await self.set_page(len(self.pages) - 1, interaction)

    def find_index_from_select(self, value):
        return self.category_indexes.get(value, 0)

    def get_cogs(self):
        return list(self.mapping.keys())

    def gen_pages(self, homeembed):
        options, pages = [], []
        total_pages = 0

        options.append(discord.SelectOption(
            label="Home", emoji=safe_emoji(category_icon_for("Home")), description=""))

        # Convert homeembed (CV2Embed) to page data
        if hasattr(homeembed, '_title'):
            home_page = {
                'title': homeembed._title or '',
                'description': homeembed._description or '',
                'fields': list(homeembed._fields) if hasattr(homeembed, '_fields') else [],
                'footer': None
            }
        else:
            home_page = {
                'title': getattr(homeembed, 'title', '') or '',
                'description': getattr(homeembed, 'description', '') or '',
                'fields': [(f.name, f.value) for f in homeembed.fields] if hasattr(homeembed, 'fields') and homeembed.fields else [],
                'footer': homeembed.footer.text if hasattr(homeembed, 'footer') and homeembed.footer else None
            }

        pages.append(home_page)
        total_pages += 1

        from utils.command_catalog import KATEGORIEN, prefix_commands, public_slash_commands, slash_signature
        from utils.command_metadata import command_description
        # Select values identify categories, not the ordering rank of each cog.
        # E.g. Snipe and Moderation belong in the same menu entry.
        grouped = {}
        ranks = {}
        for command in prefix_commands(self.ctx.bot):
            category, rank = KATEGORIEN.get(command.cog_name or "", ("Weitere Befehle", 50))
            ranks[category] = min(rank, ranks.get(category, rank))
            grouped.setdefault(category, []).append(command)
        from types import SimpleNamespace
        prefix_names = {command.qualified_name for commands in grouped.values() for command in commands}
        shortcuts = list(quick_commands(self.ctx.prefix or ">", prefix_names))
        home_page["shortcuts"] = shortcuts
        slash = public_slash_commands(self.ctx.bot)
        for name, command in slash.items():
            if name in prefix_names: continue
            signature = slash_signature(command)
            ranks['Slash'] = 8
            grouped.setdefault('Slash', []).append(SimpleNamespace(qualified_name=name, signature=signature,
                help=command.description, description=command.description, parent=None, with_app_command=True))
        self.category_indexes = {"Home": 0}
        for category, commands_in_category in sorted(grouped.items(), key=lambda item: (ranks[item[0]], item[0])):
            self.category_indexes[category] = len(pages)
            category_icon = category_icon_for(category)
            options.append(discord.SelectOption(label=category[:100], value=category,
                emoji=safe_emoji(category_icon), description=f"{len(commands_in_category)} commands"))
            for offset in range(0, len(commands_in_category), 6):
                fields = []
                for command in commands_in_category[offset:offset + 6]:
                    usage = f"{'/' if category == 'Slash' else self.ctx.prefix}{command.qualified_name} {command.signature}".strip()
                    description = (command_description(command).splitlines() or ["Details: " + (self.ctx.prefix or '>') + "help " + command.qualified_name])[0][:180]
                    badge = "nur `/`" if category == 'Slash' else ("`/` + Prefix" if command.qualified_name in slash else "nur Prefix")
                    fields.append((usage[:230], f"{description}\n{badge}"))
                pages.append({'title': f"{category_icon} {category}",
                    'description': f"{self.ctx.prefix}help <command> · <required> [optional]",
                    'fields': fields, 'footer': None})
        total_pages = len(pages)
        return options, pages, total_pages

    async def set_page(self, page, interaction):
        self.index = page
        self.current_page = page
        self._rebuild()
        await interaction.response.edit_message(view=self)

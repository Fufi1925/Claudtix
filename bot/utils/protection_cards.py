"""One look for everything Anti-Nuke and AutoMod post on a server.

A title with its icon, short rows with a label, at most three links and the
server's banner. Both languages are written by the module, nothing here is
translated afterwards. Which banner appears, if any, is decided for all modules
in utils/server_banner.py right before sending.
"""
from __future__ import annotations

import discord
from discord.ui import ActionRow, Button, Container, LayoutView, MediaGallery, Separator, TextDisplay

from utils import guild_locale
from utils.advertising_banner import PUBLIC_URL
from utils.application_emojis import load_collection
from utils.dm_i18n import preserve
from utils.message_style import GREY

NO_PINGS = discord.AllowedMentions.none()


def german(guild_id) -> bool:
    return guild_locale.language(guild_id) == "de"


def tr(guild_id, de: str, en: str) -> str:
    return de if german(guild_id) else en


def icon(key: str) -> str:
    return load_collection()[f"mono_{key}"]


def link(label: str, url: str | None) -> Button | None:
    return Button(label=label, url=url) if url else None


def name_of(person) -> str:
    """Mention plus ID, so the line still says who it was after the account left."""
    return f"<@{person.id}> (`{person.id}`)"


def card(symbol: str, title: str, rows, *, text: str = "", buttons=(), banner: bool = True, footer: str = "") -> LayoutView:
    """``rows`` are (icon, label, value). Empty values are left out."""
    view = LayoutView(timeout=None)
    box = Container(accent_colour=discord.Colour(GREY))
    box.add_item(TextDisplay(f"### {icon(symbol)} {title}" + (f"\n{text}" if text else "")))
    lines = [f"{icon(key)} **{label}:** {value}" for key, label, value in rows if value]
    if lines:
        box.add_item(Separator())
        box.add_item(TextDisplay("\n".join(lines)[:3500]))
    if footer:
        box.add_item(TextDisplay(f"-# {footer}"))
    links = [button for button in buttons if button is not None][:5]
    if links:
        box.add_item(ActionRow(*links))
    if banner:
        box.add_item(MediaGallery(discord.MediaGalleryItem(PUBLIC_URL)))
    view.add_item(box)
    view._cloudtix_own_design = True
    return preserve(view)

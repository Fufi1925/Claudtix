"""CloudTIX's Premium link card, using current bot statistics and V2 controls."""

from __future__ import annotations

import logging
import re
from urllib.parse import urlsplit

import discord

from utils.application_emojis import load_collection
from utils.branding import BRAND_ASSET_VERSION
from utils.command_stats import total_uses
from utils.links import PUBLIC_WEBSITE_URL, dashboard_url, support_url
from utils.panels import container

LOG = logging.getLogger(__name__)
PREVIEW_VERSION = "20261011"
_URL = re.compile(r"https://[^\s<>]+", re.IGNORECASE)
_HIDDEN = re.compile(r"```[\s\S]*?```|`[^`\n]*`|\|\|[\s\S]*?\|\||<https?://[^>]+>")
_CUSTOM_EMOJI = re.compile(r"<a?:[A-Za-z0-9_]+:\d+>")

COPY = {
    "de": {
        "title": "CloudTIX Premium für deine Server",
        "description": (
            "Mehr Funktionen und höhere Limits für drei Discord-Server. "
            "30 Tage, ein Jahr oder Lifetime – ohne automatische Verlängerung."
        ),
        "servers": "Server",
        "members": "Mitglieder",
        "commands": "Befehlsnutzungen",
        "dashboard": "Dashboard öffnen",
        "invite": "Zu Discord hinzufügen",
        "support": "Support-Server",
        "logo": "CloudTIX-Logo",
        "image": "CloudTIX Premium: Ticket-KI, Backups und eigenes Bot-Design",
    },
    "en": {
        "title": "CloudTIX Premium for your servers",
        "description": (
            "More features and higher limits for three Discord servers. "
            "30 days, one year or lifetime – without automatic renewal."
        ),
        "servers": "servers",
        "members": "members",
        "commands": "commands used",
        "dashboard": "Open dashboard",
        "invite": "Add to Discord",
        "support": "Support server",
        "logo": "CloudTIX logo",
        "image": "CloudTIX Premium: ticket AI, backups and custom bot branding",
    },
}


def premium_link(content: str) -> str | None:
    """Recognize only our public Premium page; honor suppressed/code links."""
    origins = {
        urlsplit(PUBLIC_WEBSITE_URL).netloc.lower(),
        urlsplit(dashboard_url() or PUBLIC_WEBSITE_URL).netloc.lower(),
    }
    for match in _URL.finditer(_HIDDEN.sub("", content)):
        candidate = match.group().rstrip(".,;:!?)\"]}")
        try:
            parts = urlsplit(candidate)
            if (
                parts.scheme.lower() == "https"
                and parts.netloc.lower() in origins
                and not parts.username
                and not parts.password
                and parts.path.rstrip("/") == "/premium"
            ):
                return candidate
        except ValueError:
            continue
    return None


def _number(value: int, language: str) -> str:
    result = f"{value:,}"
    return result.replace(",", ".") if language == "de" else result


async def build_premium_card(bot, *, language: str = "de") -> discord.ui.LayoutView:
    """Read live values at delivery time; never invent counts on DB failure."""
    language = language if language in COPY else "de"
    copy = COPY[language]
    base = dashboard_url() or PUBLIC_WEBSITE_URL
    premium_url = f"{base}/premium"
    application_id = bot.application_id or bot.user.id
    emojis = load_collection(application_id)

    def emoji(key: str, fallback: str) -> str:
        value = emojis.get(key, "")
        return value if _CUSTOM_EMOJI.fullmatch(value) else fallback

    try:
        uses = await total_uses(strict=True)
        commands = _number(uses, language)
    except Exception:
        LOG.warning("Premium preview command statistics are unavailable", exc_info=True)
        commands = "—"

    servers = _number(len(bot.guilds), language)
    members = _number(sum(guild.member_count or 0 for guild in bot.guilds), language)
    stats = (
        f"{emoji('neutral_servers', '🌐')} **{servers}** {copy['servers']}　"
        f"{emoji('neutral_members', '👥')} **{members}** {copy['members']}\n"
        f"{emoji('neutral_statistics', '📊')} **{commands}** {copy['commands']}"
    )
    view = discord.ui.LayoutView(timeout=None)
    view.add_item(
        container(
            discord.ui.Section(
                discord.ui.TextDisplay(f"## [{copy['title']}]({premium_url})"),
                discord.ui.TextDisplay(copy["description"]),
                discord.ui.TextDisplay(stats),
                accessory=discord.ui.Thumbnail(
                    f"{base}/icon-192.png?v={BRAND_ASSET_VERSION}",
                    description=copy["logo"],
                ),
            ),
            discord.ui.MediaGallery(
                discord.MediaGalleryItem(
                    f"{base}/premium/opengraph-image?v={PREVIEW_VERSION}",
                    description=copy["image"],
                )
            ),
            discord.ui.Separator(),
            discord.ui.ActionRow(
                discord.ui.Button(
                    label=copy["dashboard"],
                    style=discord.ButtonStyle.link,
                    emoji=emoji("neutral_settings", "⚙️"),
                    url=f"{base}/dashboard",
                )
            ),
            discord.ui.ActionRow(
                discord.ui.Button(
                    label=copy["invite"],
                    style=discord.ButtonStyle.link,
                    emoji=emoji("neutral_plus", "➕"),
                    url=(
                        "https://discord.com/oauth2/authorize"
                        f"?client_id={application_id}&permissions=8"
                        "&scope=bot+applications.commands"
                    ),
                )
            ),
            discord.ui.ActionRow(
                discord.ui.Button(
                    label=copy["support"],
                    style=discord.ButtonStyle.link,
                    emoji=emoji("neutral_discord", "💬"),
                    url=support_url() or "https://discord.gg/F3TedBAVZT",
                )
            ),
            accent_color=0xB8B8B8,
        )
    )
    # This layout owns its translations and branding, including in DMs.
    view._university_dm_custom_copy = True
    view._university_dm_branded = True
    return view

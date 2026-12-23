"""Private verification receipts and staff-only audit cards."""
import time

import discord
from discord import ui

from utils import emoji
from utils.cv2 import build_container


def clean(value):
    return discord.utils.escape_markdown(discord.utils.escape_mentions(str(value)))


def icon(key):
    value = emoji.EMOJIS.get("neutral_" + key, "")
    if value.startswith(("<:", "<a:")):
        return value
    return {"check": emoji.TICK, "cross": emoji.CROSS_ALT}.get(key, "")


class Receipt(ui.LayoutView):
    def __init__(self, symbol, title, body, *, guild_id=None, extra="", audit=False):
        super().__init__(timeout=None)
        self.heading = f"### {icon(symbol)} {title}"[:300]
        footer = f"-# {icon('audit')} Discord OAuth2 · <t:{int(time.time())}:f>" if audit else "-# Powered by CloudTIX"
        # Discord budgets all TextDisplays together, including headings and footers.
        room = 3900 - len(self.heading) - len(footer)
        body = str(body).strip()[:room]
        extra = str(extra)[:max(0, room - len(body))]
        card = build_container(ui.TextDisplay(self.heading))
        for text in (body, extra):
            if text.strip():
                card.add_item(ui.Separator(visible=True))
                card.add_item(ui.TextDisplay(text))
        if guild_id:
            card.add_item(ui.ActionRow(ui.Button(
                label="Open server", url=f"https://discord.com/channels/{int(guild_id)}",
            )))
        card.add_item(ui.TextDisplay(footer))
        self.add_item(card)


def audit_card(user_id, title, detail, *, symbol="audit"):
    return Receipt(symbol, title, f"{icon('member')} <@{user_id}> · `{user_id}`",
                   extra=detail, audit=True)

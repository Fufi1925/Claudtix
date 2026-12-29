"""Components V2 designs a connected AI can store for panels and greetings.

One description for posts, ticket panels, welcome and goodbye messages. The
live parts stay with the bot: ``tickets`` marks where the working ticket
controls go, ``banner`` where the greeting picture goes.
"""
from __future__ import annotations

import json
import re

import discord
from discord.ui import ActionRow, Container, LayoutView, MediaGallery, Section, Separator, TextDisplay, Thumbnail

from utils import message_colors

MAX_BLOCKS = 20
MAX_TEXT = 4000
MAX_COMPONENTS = 40
TICKETS = "tickets"
BANNER = "banner"
AVAILABILITY = "{availability}"
_FIELDS = {
    "text": {"text"}, "divider": {"invisible", "large"}, "image": {"url", "description"},
    "gallery": {"images"}, "section": {"text", "thumbnail", "button"}, "buttons": {"buttons"},
    TICKETS: set(), BANNER: set(),
}
_CUSTOM_EMOJI = re.compile(r"<a?:[A-Za-z0-9_]{1,32}:\d{5,22}>")


def _text(value, limit, name="text"):
    if not isinstance(value, str) or not value.strip() or len(value) > limit or "\x00" in value:
        raise ValueError(f"Invalid {name}")
    if re.search(r"@(everyone|here)\b", value):
        raise ValueError("Mass mentions are not allowed")
    return value.strip()


def _url(value, dynamic=False):
    value = _text(value, 2000, "link")
    if dynamic and value in ("{user_avatar}", "{server_icon}"):
        return value
    if not re.fullmatch(r"https://[^\s/@<>\"]+\.[^\s/@<>\"]+(/[^\s<>\"]*)?", value):
        raise ValueError("Use https links")
    return value


def _button(value):
    if not isinstance(value, dict) or set(value) - {"label", "url", "emoji"}:
        raise ValueError("Buttons need label and url")
    button = {"label": _text(value.get("label"), 80, "button label"), "url": _url(value.get("url"))}
    if value.get("emoji"):
        emoji = _text(value["emoji"], 100, "button emoji")
        if not _CUSTOM_EMOJI.fullmatch(emoji) and (emoji.isascii() or len(emoji) > 32):
            raise ValueError("Invalid button emoji")
        button["emoji"] = emoji
    return button


def _block(block, slots, dynamic):
    if not isinstance(block, dict) or not isinstance(block.get("type"), str):
        raise ValueError("Every block needs a type")
    kind = block["type"]
    if kind not in _FIELDS or kind in (TICKETS, BANNER) and kind not in slots:
        raise ValueError("Unknown block type")
    if set(block) - {"type"} - _FIELDS[kind]:
        raise ValueError("Unexpected block field")
    result = {"type": kind}
    if kind == "text":
        result["text"] = _text(block.get("text"), MAX_TEXT)
    elif kind == "divider":
        for key in ("invisible", "large"):
            if key in block:
                if type(block[key]) is not bool:
                    raise ValueError("Invalid divider")
                result[key] = block[key]
    elif kind == "image":
        result["url"] = _url(block.get("url"), dynamic)
        if block.get("description"):
            result["description"] = _text(block["description"], 256, "image description")
    elif kind == "gallery":
        images = block.get("images")
        if not isinstance(images, list) or not 1 <= len(images) <= 10:
            raise ValueError("A gallery needs one to ten images")
        result["images"] = [_url(url) for url in images]
    elif kind == "section":
        result["text"] = _text(block.get("text"), MAX_TEXT)
        if ("thumbnail" in block) == ("button" in block):
            raise ValueError("A section needs one thumbnail or one button")
        if "thumbnail" in block:
            result["thumbnail"] = _url(block["thumbnail"], dynamic)
        else:
            result["button"] = _button(block["button"])
    elif kind == "buttons":
        buttons = block.get("buttons")
        if not isinstance(buttons, list) or not 1 <= len(buttons) <= 5:
            raise ValueError("Use one to five buttons per row")
        result["buttons"] = [_button(button) for button in buttons]
    return result


def normalize(raw, *, slots=(), dynamic=False):
    """Validate a design and return the stored form. Repeating it changes nothing."""
    if not isinstance(raw, dict) or set(raw) - {"kind", "color", "blocks"} or raw.get("kind", "v2") != "v2":
        raise ValueError("Use kind v2 with color and blocks")
    blocks = raw.get("blocks")
    if not isinstance(blocks, list) or not 1 <= len(blocks) <= MAX_BLOCKS:
        raise ValueError("Use one to twenty blocks")
    clean = [_block(block, slots, dynamic) for block in blocks]
    kinds = [block["type"] for block in clean]
    if any(kinds.count(slot) > 1 for slot in (TICKETS, BANNER)):
        raise ValueError("Use tickets and banner once")
    if TICKETS in slots and TICKETS not in kinds:
        clean.append({"type": TICKETS})
    if all(kind in ("divider", TICKETS) for kind in kinds):
        raise ValueError("Add text or an image")
    if sum(len(block.get("text", "")) for block in clean) > MAX_TEXT:
        raise ValueError("Use at most four thousand characters")
    result = {"kind": "v2", "blocks": clean}
    color = raw.get("color")
    if color is not None:
        if not isinstance(color, str) or not re.fullmatch(r"none|#?[0-9a-fA-F]{6}", color):
            raise ValueError("Invalid accent color")
        result["color"] = color if color == "none" else "#" + color.lstrip("#").upper()
    if len(json.dumps(result)) > 30000:
        raise ValueError("Design is too large")
    try:
        build(result)
    except (ValueError, TypeError):
        raise ValueError("Design exceeds the Discord component limit") from None
    return result


def _link(button):
    return discord.ui.Button(label=button["label"], url=button["url"], emoji=button.get("emoji"),
                             style=discord.ButtonStyle.link)


def build(layout, *, rows=(), banner=None, fill=None, accent=None):
    """The Discord view. ``rows`` replaces the ticket slot, ``banner`` is an attachment URL."""
    fill = fill or (lambda text: text)
    color = message_colors.parse_colour(layout["color"], 0) if "color" in layout else accent
    box = Container(accent_color=message_colors.discord_colour(color))
    remaining = MAX_TEXT

    def display(text):
        nonlocal remaining
        text = fill(text).strip()[:remaining]
        remaining -= len(text)
        return text

    for block in layout["blocks"]:
        kind = block["type"]
        if kind == "text":
            if text := display(block["text"]):
                box.add_item(TextDisplay(text))
        elif kind == "divider":
            box.add_item(Separator(visible=not block.get("invisible"), spacing=(
                discord.SeparatorSpacing.large if block.get("large") else discord.SeparatorSpacing.small)))
        elif kind == "image":
            box.add_item(MediaGallery(discord.MediaGalleryItem(fill(block["url"]), description=block.get("description"))))
        elif kind == "gallery":
            box.add_item(MediaGallery(*(discord.MediaGalleryItem(url) for url in block["images"])))
        elif kind == "section":
            if text := display(block["text"]):
                accessory = Thumbnail(fill(block["thumbnail"])) if "thumbnail" in block else _link(block["button"])
                box.add_item(Section(TextDisplay(text), accessory=accessory))
        elif kind == "buttons":
            box.add_item(ActionRow(*(_link(button) for button in block["buttons"])))
        elif kind == TICKETS:
            for row in rows:
                box.add_item(row)
        elif kind == BANNER and banner:
            box.add_item(MediaGallery(discord.MediaGalleryItem(banner)))
    view = LayoutView(timeout=None)
    view.add_item(box)
    view._cloudtix_own_design = True
    return view


def ticket_view(layout, controls, availability=(), accent=None):
    """A ticket panel in the stored design with the bot's own working controls."""
    from utils.component_emojis import normalize_controls
    from utils.panels import _rows
    lines = "\n".join(availability)[:1500]
    return build(layout, rows=[normalize_controls(row) for row in _rows(controls)], accent=accent,
                 fill=lambda text: text.replace(AVAILABILITY, lines))


def greeting_payload(layout, member, banner=None):
    """Welcome and goodbye share the placeholders of the classic messages."""
    from utils import greet_render
    values = greet_render.placeholders(member)
    wanted = banner is not None and any(block["type"] == BANNER for block in layout["blocks"])
    payload = {
        "view": build(layout, banner=f"attachment://{banner.filename}" if wanted else None,
                      fill=lambda text: greet_render.fill(text, values)),
        "allowed_mentions": discord.AllowedMentions(users=[member], roles=False, everyone=False),
    }
    if wanted:
        payload["file"] = banner
    return payload

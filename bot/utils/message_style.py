"""Every bot message in one look: Components V2, CloudTIX grey, no old embeds.

This works on the finished JSON right before Discord receives it. Buttons and
menus keep their custom IDs, so discord.py still finds every callback, and no
sender can forget it. Messages the bot already builds as Components V2 only
get their colours adjusted.
"""
from __future__ import annotations

from collections import OrderedDict
from contextlib import contextmanager
from contextvars import ContextVar
import copy
import re

V2 = 1 << 15
SUPPRESS_EMBEDS = 1 << 2
VOICE_MESSAGE = 1 << 13
GREY = 0xC7C7CC
# Colours the bot itself used before. Server owners' own picks stay, see
# message_colors.chosen() and own_design().
HOUSE = frozenset({
    0xFF0000, 0xED4245, 0xEF4444, 0xE74C3C, 0xE11D48, 0x5865F2, 0x3D7CFF, 0x3B82F6, 0x2563EB, 0x3498DB,
    0x2ECC71, 0x57F287, 0x22C55E, 0x1DB954, 0x83C8A1, 0xF1C40F, 0xFEE75C, 0xFAA61A, 0xF59E0B, 0xF97316,
    0xE67E22, 0xEB459E, 0x64748B, 0x737373, 0x909090, 0x808080, 0x555555, 0xBDBDBD, 0x99AAB5, 0x7289DA,
})
# Direct messages have no stripe, not even the former black or dark grey one.
_DARK = frozenset({0x000000, 0x202124, 0x2B2D31, 0x2F3136, 0x101113})
_mode = ContextVar("cloudtix_message_mode", default=None)
_states: OrderedDict[str, dict] = OrderedDict()
_IMAGE = (".png", ".jpg", ".jpeg", ".gif", ".webp")
_VIDEO = (".mp4", ".webm", ".mov")
_MENTIONS = re.compile(r"^(?:\s|<@[!&]?\d+>|<#\d+>|@everyone|@here)*$")
_BARE_URL = re.compile(r"(?<![<(\[])https?://[^\s<>)\]]+")
_LEADING_ICON = re.compile(r"^\s*(?:>\s*|#{1,3}\s+|-#\s+|[*_]{1,2})*(?:<a?:\w+:\d+>|[^\w\s`*_<>\"'„“#\-+(\[@&/.,:;!?$%=|~\\{}])")


@contextmanager
def _use(mode):
    token = _mode.set(mode)
    try:
        yield
    finally:
        _mode.reset(token)


def own_design():
    """Text or design a server owner wrote. Its emojis and colours stay untouched."""
    return _use("own")


def chat():
    """Free text such as an AI answer. It gets the card, but no status icon."""
    return _use("chat")


def raw():
    """The exact classic text is required, for example a trigger for another bot."""
    return _use("raw")


def mode():
    return _mode.get()


# ── building blocks ─────────────────────────────────────────────────


def _text(content):
    return {"type": 10, "content": content}


def _line():
    return {"type": 14, "divider": True, "spacing": 1}


def _gallery(*urls):
    return {"type": 12, "items": [{"media": {"url": url}} for url in urls]}


def _walk(rows):
    for row in rows or []:
        yield row
        yield from _walk(row.get("components"))
        if isinstance(row.get("accessory"), dict):
            yield row["accessory"]


def _rows(components):
    """Only the interactive rows of any message."""
    found = []
    for row in components or []:
        if row.get("type") == 1:
            found.append(row)
        else:
            found.extend(_rows(row.get("components")))
    return found


def _static(components):
    """A V2 body without its rows. Empty separators at the end disappear."""
    result = []
    for row in components or []:
        if row.get("type") == 1:
            continue
        item = copy.deepcopy(row)
        if isinstance(item.get("components"), list) and item.get("type") == 17:
            item["components"] = _static(item["components"])
            if not item["components"]:
                continue
        result.append(item)
    while result and result[-1].get("type") == 14:
        result.pop()
    return result


def _is_v2(components):
    return any(row.get("type") != 1 for row in components or [])


def status_icon(text):
    """An icon for short results that have none. Nothing is guessed when unclear."""
    if len(text) > 300 or "\n\n" in text or _LEADING_ICON.match(text) or text.startswith(("```", "http", "#", "-#")):
        return None
    from utils import emoji as icons
    low = text.casefold()
    if re.search(r"\b(?:nicht|kein\w*|fehl\w*|ungültig\w*|error|invalid|failed|cannot|can't|couldn't|could not|don't|doesn't|not|no|unable|missing|denied|must|already|bereits|only|nur|unknown|unbekannt\w*)\b", low):
        return icons.WARNING
    if re.search(r"\b(?:gespeichert|erfolgreich|erledigt|aktualisiert|gelöscht|entfernt|erstellt|hinzugefügt|gesendet|aktiviert|saved|success\w*|done|updated|deleted|removed|created|added|sent|enabled|reset|set)\b", low):
        return icons.TICK
    return None


def _embed(embed):
    """One classic embed as a card. Every visible part of the embed is kept."""
    import datetime
    items = []
    author = embed.get("author") or {}
    if author.get("name"):
        items.append(_text("-# " + (f"[{author['name']}]({author['url']})" if author.get("url") else author["name"])))
    title = str(embed.get("title") or "").strip()
    body = str(embed.get("description") or "").strip()
    if title:
        items.append(_text("## " + (f"[{title}]({embed['url']})" if embed.get("url") else title)))
        if body:
            items.append(_line())
    if body:
        items.append(_text(body))
    run = []

    def flush():
        if run:
            if items:
                items.append(_line())
            items.append(_text("\n\n".join(run)))
            run.clear()
    for field in embed.get("fields") or []:
        name, value = (str(field.get(k) or "").replace("\u200b", "").strip() for k in ("name", "value"))
        block = f"**{name}**\n{value}" if name and value else (f"**{name}**" if name else value)
        if not block:
            continue
        if not field.get("inline"):
            flush()
        run.append(block)
        if not field.get("inline"):
            flush()
    flush()
    thumbnail = (embed.get("thumbnail") or {}).get("url")
    if thumbnail:
        at = next((i for i, item in enumerate(items) if item["type"] == 10 and not item["content"].startswith("-#")), None)
        if at is None:
            items.append(_gallery(thumbnail))
        else:
            items[at] = {"type": 9, "components": [items[at]], "accessory": {"type": 11, "media": {"url": thumbnail}}}
    image = (embed.get("image") or {}).get("url")
    if image:
        items.append(_gallery(image))
    footer = str((embed.get("footer") or {}).get("text") or "").strip()
    if embed.get("timestamp"):
        try:
            when = datetime.datetime.fromisoformat(str(embed["timestamp"]).replace("Z", "+00:00"))
            footer += (" • " if footer else "") + f"<t:{int(when.timestamp())}:f>"
        except ValueError:
            pass
    if footer:
        items.append(_text("-# " + footer.replace("\n", "\n-# ")))
    if not items:
        return None
    card = {"type": 17, "components": items}
    if embed.get("color") is not None:
        card["accent_color"] = embed["color"]
    return card


def _limits_ok(components):
    nodes = list(_walk(components))
    return len(nodes) <= 40 and sum(len(str(n.get("content", ""))) for n in nodes if n.get("type") == 10) <= 4000


def _preview_only(content):
    """Links whose preview is the point of the message."""
    urls = _BARE_URL.findall(content)
    return bool(urls) and (mode() == "own" or bool(_MENTIONS.match(_BARE_URL.sub("", content))))


def _mentions(message, content):
    """Text in an old embed never notified anyone. Keep it that way."""
    allowed = message.get("allowed_mentions")
    if not message.get("embeds"):
        return
    allowed = dict(allowed) if isinstance(allowed, dict) else {"parse": ["everyone", "roles", "users"]}
    parse = set(allowed.get("parse") or ())
    users = set(re.findall(r"<@!?(\d+)>", content))
    roles = set(re.findall(r"<@&(\d+)>", content))
    result = {"parse": ["everyone"] if "everyone" in parse and re.search(r"@(?:everyone|here)", content) else [],
              "users": sorted(users if "users" in parse else users & {str(i) for i in allowed.get("users") or ()})[:100],
              "roles": sorted(roles if "roles" in parse else roles & {str(i) for i in allowed.get("roles") or ()})[:100]}
    if "replied_user" in allowed:
        result["replied_user"] = allowed["replied_user"]
    message["allowed_mentions"] = result


def render(state, attachments=()):
    """Classic content, embeds and rows as V2 components, or None when impossible."""
    content = str(state.get("content") or "")
    embeds = [e for e in state.get("embeds") or [] if e.get("type", "rich") == "rich"]
    given = state.get("components") or []
    body = _static(given) if _is_v2(given) else []
    cards = [card for card in map(_embed, embeds) if card]
    if content.strip():
        url = content.strip()
        if re.fullmatch(r"https?://\S+", url) and re.sub(r"[?#].*", "", url).lower().endswith(_IMAGE):
            cards.insert(0, {"type": 17, "components": [_gallery(url)]})
        elif _MENTIONS.match(content):
            cards.insert(0, _text(content.strip()))
        else:
            icon = status_icon(content) if mode() is None and not cards and not body else None
            card = {"type": 17, "components": [_text(f"{icon} {content}" if icon else content)]}
            if mode() is None and (cards or body):
                cards.insert(0, _text(content))
            else:
                cards.insert(0, card)
    components = cards + body
    known = {str((n.get("media") or n.get("file") or {}).get("url")) for n in _walk(components)}
    known |= {str((i.get("media") or {}).get("url")) for n in _walk(components) for i in n.get("items") or []}
    media, files = [], []
    for name in attachments:
        url = "attachment://" + name
        if url not in known:
            (media if name.lower().endswith(_IMAGE + _VIDEO) else files).append(url)
    rows = _rows(given)
    extra = ([_gallery(*media[:10])] if media else []) + [{"type": 13, "file": {"url": url}} for url in files]
    if not components and not extra and not rows:
        return None
    home = next((c for c in reversed(components) if c.get("type") == 17), None)
    if home is None and (extra or rows):
        home = {"type": 17, "components": []}
        components.append(home)
    if home is not None:
        home["components"].extend(extra)
        if rows:
            if home["components"]:
                home["components"].append(_line())
            home["components"].extend(copy.deepcopy(rows))
    # Plain answers carry the CloudTIX grey as well.
    if mode() != "own":
        for card in components:
            if card.get("type") == 17 and "accent_color" not in card and not body:
                card["accent_color"] = GREY
    return components if _limits_ok(components) else None


def restyle(components, *, dm=False):
    """House colours become grey. Direct messages carry no colour at all."""
    for item in _walk(components):
        if item.get("type") == 17 and mode() != "own":
            colour = item.get("accent_color")
            if colour in HOUSE or dm and (colour == GREY or colour in _DARK):
                if dm:
                    item.pop("accent_color")
                else:
                    item["accent_color"] = GREY
        if item.get("type") == 2 and item.get("style") == 4:
            item["style"] = 2


_REQUESTED = re.compile(r"^(?:-#\s*)?[*_]{0,2}(?:Requested by|Angefragt von|Action by|Aktion von|Ausgeführt von)\b[^\n]*$", re.I)


def personalise(components, look):
    """The server's own choices: colour, short form, no 'Requested by …' line."""
    if not look or mode() == "own":
        return components
    def shorten(rows, top):
        result = []
        for row in rows:
            row = dict(row)
            kind = row.get("type")
            if kind == 10 and not look["footer"]:
                kept = "\n".join(line for line in str(row.get("content") or "").split("\n") if not _REQUESTED.match(line.strip()))
                if not kept.strip():
                    continue
                row["content"] = kept
            if kind == 9 and look["compact"] and (row.get("accessory") or {}).get("type") == 11:
                result.extend(shorten(row.get("components") or [], False))
                continue
            if kind == 17:
                row["components"] = shorten(row.get("components") or [], True)
                if not row["components"]:
                    continue
                if look["color"] is not None and row.get("accent_color") == GREY:
                    row["accent_color"] = look["color"]
            result.append(row)
        if top and look["compact"]:
            # The footer is the last text of the card, in small print.
            at = next((i for i in range(len(result) - 1, 0, -1) if result[i].get("type") not in (1, 14)), None)
            if at and result[at].get("type") == 10 and all(line.startswith("-#") for line in result[at]["content"].split("\n") if line.strip()):
                result.pop(at)
        # No line at the end and never two in a row after something was removed.
        tidy = [row for i, row in enumerate(result) if row.get("type") != 14 or i + 1 < len(result) and result[i + 1].get("type") != 14]
        return tidy
    short = shorten(components or [], False)
    return short or components


# ── the wire ────────────────────────────────────────────────────────


def remember(key, state):
    if key:
        _states[str(key)] = state
        _states.move_to_end(str(key))
        while len(_states) > 4000:
            _states.popitem(last=False)


def recall(key):
    return _states.get(str(key)) if key else None


def forget(key):
    _states.pop(str(key), None)


def missing_parts(message, *, edit):
    """True when an edit changes only a part and the rest has to be known."""
    if not edit or _is_v2(message.get("components")):
        return False  # discord.py repeats the V2 flag of the edited message
    keys = {"content", "embeds", "components"}
    given = keys & message.keys()
    return bool(given) and given != keys


def convert(message, *, edit=False, state=None, dm=False, look=None):
    """Return (message, classic state). The state is None when nothing was rebuilt."""
    if mode() == "raw" or not isinstance(message, dict):
        return message, None
    flags = message.get("flags") or 0
    components = message.get("components")
    if _is_v2(components):
        result = dict(message)
        if result.get("content") or result.get("embeds"):
            merged = render({"content": result.get("content"), "embeds": result.get("embeds"), "components": components})
            if merged:
                _mentions(result, str(result.get("content") or ""))
                result["components"] = merged
                result.pop("content", None)
                result.pop("embeds", None)
        if edit:
            # A message that used embeds before can only change with both cleared.
            result["content"], result["embeds"] = None, []
        restyle(result.get("components"), dm=dm)
        if not dm:
            result["components"] = personalise(result.get("components"), look)
        return result, None
    if message.get("poll") or message.get("sticker_ids") or flags & VOICE_MESSAGE or (message.get("message_reference") or {}).get("type") == 1:
        return message, None
    if not {"content", "embeds", "components"} & message.keys() and not (message.get("attachments") and not edit):
        return message, None
    full = {**(state or {}), **{k: message[k] for k in ("content", "embeds", "components") if k in message}}
    content = str(full.get("content") or "")
    if not full.get("embeds") and not flags & SUPPRESS_EMBEDS and _preview_only(content):
        url = content.strip()
        image = re.fullmatch(r"https?://\S+", url) and re.sub(r"[?#].*", "", url).lower().endswith(_IMAGE)
        if not image and not (edit and state and state.get("v2")):
            return message, None
    names = [a["filename"] for a in message.get("attachments") or [] if a.get("filename")]
    rendered = render(full, names)
    if rendered is None:
        return message, None
    result = {k: v for k, v in message.items() if k not in ("content", "embeds", "components", "tts")}
    if full.get("embeds"):
        probe = {"embeds": True, "allowed_mentions": message.get("allowed_mentions")}
        _mentions(probe, content)
        result["allowed_mentions"] = probe["allowed_mentions"]
    result["components"] = rendered
    result["flags"] = flags & ~SUPPRESS_EMBEDS | V2
    if edit:
        result["content"], result["embeds"] = None, []
    restyle(rendered, dm=dm)
    if not dm:
        result["components"] = personalise(rendered, look)
    return result, {k: full.get(k) for k in ("content", "embeds", "components")} | {"v2": True}


def live_state(message):
    """The classic parts of a fetched message, for edits after a restart."""
    components = message.get("components") or []
    if (message.get("flags") or 0) & V2 or _is_v2(components):
        return {"content": "", "embeds": [], "components": components, "v2": True}
    return {"content": message.get("content") or "", "embeds": message.get("embeds") or [], "components": components}


def merge_live(message, live):
    """New text replaces the old card, untouched buttons stay below it."""
    if not live or not _is_v2(live.get("components")):
        return live
    live = dict(live)
    if message.get("content") or message.get("embeds"):
        live["components"] = _rows(live["components"])
    elif "components" in message:
        body = _static(live["components"])
        rows = copy.deepcopy(message["components"] or [])
        if rows:
            home = next((c for c in reversed(body) if c.get("type") == 17), None)
            if home is not None:
                home["components"] += [_line(), *rows]
            else:
                body += rows
        message["components"] = body
    return live


def as_embed(message):
    """Title, text and picture of an own V2 message for code that extends it."""
    import discord
    if message.embeds:
        return message.embeds[0].copy()
    title, parts, image, accent = None, [], None, None
    for item in _walk([c.to_dict() for c in message.components]):
        if item.get("type") == 17 and accent is None:
            accent = item.get("accent_color")
        elif item.get("type") == 10:
            text = item["content"]
            heading = re.match(r"^#{1,3}\s+(.+)", text)
            if title is None and heading:
                title = heading[1]
                text = text[heading.end():].strip()
            if text:
                parts.append(text)
        elif item.get("type") == 12 and item.get("items"):
            image = item["items"][0]["media"]["url"]
    embed = discord.Embed(title=title and title[:256], description="\n\n".join(parts)[:4096] or None, colour=accent)
    if image:
        embed.set_image(url=image)
    return embed

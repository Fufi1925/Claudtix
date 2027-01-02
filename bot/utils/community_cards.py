"""One message and one banner for server events such as boosts and joins.

Booster and the invite log store the same fields, so dashboard, commands and
connected AIs share one set of rules. ``None`` means "the CloudTIX text in the
server language". An empty title or footer means "leave it out".
"""
from __future__ import annotations

from contextlib import contextmanager
import io
import os
import re
import sqlite3
from typing import Any

import discord
from discord.ui import Container, LayoutView, MediaGallery, Section, TextDisplay, Thumbnail

from utils import advertising_banner, message_colors
from utils.teamlist_media import decode_upload, image_url

MODES = ("cloudtix", "custom", "none")
GREY = 0xC7C7CC
MAX_TEXT, MAX_TITLE, MAX_FOOTER, MAX_DELETE = 2000, 256, 500, 86400
# Vercel refuses request bodies above 4.5 MB and Base64 adds a third.
MAX_BANNER_BYTES = 3 * 1024 * 1024
MIN_BANNER = (300, 60)
CARD = {"message": None, "title": None, "color": "", "footer": "", "image": "", "thumbnail": "",
        "embed": True, "ping": False, "ping_role": None, "autodel": 0}
BANNER = {"mode": "cloudtix", "url": ""}
# Pictures Discord knows itself. They follow the member and the server.
PICTURES = ("{user.avatar}", "{server.icon}")
_TOKEN = re.compile(r"\{[a-z]+\.[a-z_]+\}")


class CardError(ValueError):
    """A value the server team can correct. The text is shown as it is."""


def _text(value, limit):
    if not isinstance(value, str):
        raise CardError("Bitte einen Text eingeben.")
    value = value.replace("\x00", "").replace("\r\n", "\n").strip()
    if len(value) > limit:
        raise CardError(f"Der Text darf höchstens {limit} Zeichen lang sein.")
    return value


def clean(patch: dict, *, pictures: tuple[str, ...] = PICTURES) -> dict[str, Any]:
    """Validate the message fields of one change. Unknown fields are ignored."""
    result: dict[str, Any] = {}
    for key, value in patch.items():
        if key == "message":
            result[key] = None if value is None else _text(value, MAX_TEXT) or None
        elif key == "title":
            result[key] = None if value is None else _text(value, MAX_TITLE)
        elif key == "footer":
            result[key] = _text(value or "", MAX_FOOTER)
        elif key == "color":
            value = str(value or "").strip()
            if value and not re.fullmatch(r"none|#?[0-9a-fA-F]{6}", value):
                raise CardError("Farbe: Bitte einen Wert wie #C7C7CC verwenden.")
            result[key] = value if value in ("", "none") else "#" + value.lstrip("#").upper()
        elif key in ("image", "thumbnail"):
            value = str(value or "").strip()
            try:
                result[key] = value if value in pictures else image_url(value)
            except ValueError as error:
                raise CardError(str(error)) from None
        elif key in ("embed", "ping"):
            if type(value) is not bool:
                raise CardError("Bitte einen Schalter mit An oder Aus senden.")
            result[key] = value
        elif key == "ping_role":
            value = str(value or "")
            if value and not re.fullmatch(r"[1-9]\d{16,19}", value):
                raise CardError("Erwähnte Rolle: Bitte eine Rolle auswählen.")
            result[key] = value or None
        elif key == "autodel":
            if type(value) is not int or not 0 <= value <= MAX_DELETE:
                raise CardError("Automatisch löschen: Bitte 0 bis 86400 Sekunden angeben.")
            result[key] = value
    return result


def stored(raw: Any) -> dict[str, Any]:
    """Read saved fields. One damaged value must never lose the others."""
    card = dict(CARD)
    for key, value in (raw if isinstance(raw, dict) else {}).items():
        if key in ("image", "thumbnail") and str(value).startswith("http://"):
            card[key] = str(value)  # Saved by an older version, still works in Discord.
            continue
        if key in ("embed", "ping"):
            value = bool(value)
        if key == "autodel":
            value = int(value) if str(value).isdigit() else 0
        if key in CARD:
            try:
                card.update(clean({key: value}))
            except CardError:
                pass
    return card


_ready: set[tuple] = set()


@contextmanager
def transaction(path: str, schema, marker: str, *, write=True):
    """One short transaction. Writers queue up at the start instead of failing halfway."""
    os.makedirs(os.path.dirname(path) or ".", exist_ok=True)
    db = sqlite3.connect(path, timeout=10)
    try:
        key = (os.path.realpath(path), marker, sqlite3.connect)
        db.execute("BEGIN IMMEDIATE" if write or key not in _ready else "BEGIN")
        if key not in _ready or not db.execute("SELECT 1 FROM sqlite_master WHERE type='table' AND name=?", (marker,)).fetchone():
            schema(db)
        yield db
        db.commit()
        _ready.add(key)
    finally:
        db.close()


# ── Banner ──────────────────────────────────────────────────────────


def banner_schema(db: sqlite3.Connection, table: str) -> None:
    db.execute(f"CREATE TABLE IF NOT EXISTS {table} (guild_id INTEGER PRIMARY KEY, digest TEXT NOT NULL,"
               " mime TEXT NOT NULL, extension TEXT NOT NULL, name TEXT NOT NULL, width INTEGER, height INTEGER,"
               " data BLOB NOT NULL)")


def clean_banner(raw: Any) -> tuple[dict, dict | None, bool]:
    """Returns the stored choice, a checked upload and whether to drop the old image."""
    if not isinstance(raw, dict) or raw.get("mode") not in MODES:
        raise CardError("Banner: Bitte CloudTIX-Banner, eigenes Bild oder kein Banner wählen.")
    try:
        url = image_url(raw.get("url") or "")
    except ValueError as error:
        raise CardError(str(error)) from None
    upload = None
    if raw.get("upload") is not None:
        data = raw["upload"].get("data_url") if isinstance(raw["upload"], dict) else None
        if isinstance(data, str) and len(data) > MAX_BANNER_BYTES * 4 // 3 + 200:
            raise CardError("Banner: Das Bild darf höchstens 3 MB groß sein.")
        try:
            upload = decode_upload(raw["upload"])
        except ValueError as error:
            raise CardError(str(error)) from None
        if upload["width"] < MIN_BANNER[0] or upload["height"] < MIN_BANNER[1]:
            raise CardError("Banner: Das Bild muss mindestens 300 × 60 Pixel groß sein.")
        url = ""
    return {"mode": raw["mode"], "url": url}, upload, raw.get("remove") is True


def save_banner(db, table: str, guild_id: int, choice: dict, upload: dict | None, remove: bool) -> None:
    """Call inside the transaction that saves the choice."""
    if upload:
        db.execute(f"INSERT OR REPLACE INTO {table} (guild_id,digest,mime,extension,name,width,height,data)"
                   " VALUES (?,?,?,?,?,?,?,?)", (guild_id, *(upload[key] for key in (
                       "digest", "mime", "extension", "name", "width", "height", "data"))))
    elif remove:
        db.execute(f"DELETE FROM {table} WHERE guild_id=?", (guild_id,))
    if choice["mode"] == "custom" and not choice["url"] and not db.execute(
            f"SELECT 1 FROM {table} WHERE guild_id=?", (guild_id,)).fetchone():
        raise CardError("Banner: Bitte zuerst ein Bild hochladen.")


def banner_info(db, table: str, guild_id: int) -> dict | None:
    row = db.execute(f"SELECT digest,name,width,height FROM {table} WHERE guild_id=?", (guild_id,)).fetchone()
    return dict(zip(("digest", "name", "width", "height"), tuple(row))) if row else None


def banner_file(db, table: str, guild_id: int) -> dict | None:
    row = db.execute(f"SELECT data,mime,extension,digest FROM {table} WHERE guild_id=?", (guild_id,)).fetchone()
    return dict(zip(("data", "mime", "extension", "digest"), tuple(row))) if row else None


def banner_media(choice: dict, image: dict | None) -> tuple[str | None, discord.File | None]:
    """A fresh file per message: discord.py closes it after sending."""
    if choice["mode"] == "cloudtix":
        return advertising_banner.ATTACHMENT_URL, discord.File(advertising_banner.FOOTER, filename=advertising_banner.FILENAME)
    if choice["mode"] == "custom":
        if choice["url"]:
            return choice["url"], None
        if image:
            name = f"event-banner.{image['extension']}"
            return f"attachment://{name}", discord.File(io.BytesIO(image["data"]), filename=name)
    return None, None


# ── Discord message ─────────────────────────────────────────────────


def fill(text: str, values: dict[str, str]) -> str:
    """One pass only: a member named "{server.owner}" stays exactly that."""
    return _TOKEN.sub(lambda match: values.get(match[0], match[0]), text)


def member_values(member) -> dict[str, str]:
    guild = member.guild
    safe = discord.utils.escape_markdown
    when = lambda moment: f"<t:{int(moment.timestamp())}:D>" if moment else "–"
    return {
        "{user.mention}": member.mention, "{user.name}": safe(member.display_name), "{user.tag}": safe(str(member)),
        "{user.id}": str(member.id), "{user.avatar}": str(member.display_avatar.url),
        "{user.created_at}": when(getattr(member, "created_at", None)),
        "{user.joined_at}": when(getattr(member, "joined_at", None)),
        "{user.top_role}": safe(getattr(getattr(member, "top_role", None), "name", "") or "–"),
        "{server.name}": safe(guild.name), "{server.id}": str(guild.id),
        "{server.owner}": safe(str(getattr(guild, "owner", None) or "–")),
        "{server.icon}": str(guild.icon.url) if getattr(guild, "icon", None) else "",
        "{server.member_count}": str(guild.member_count or 0),
        "{server.boost_count}": str(guild.premium_subscription_count or 0),
        "{server.boost_level}": f"Level {guild.premium_tier}",
    }


def build(card: dict, defaults: dict, values: dict[str, str], member, banner: str | None, *, notify=True, buttons=()):
    """The finished view and who may be notified by it. Messages about no member pass None."""
    view = LayoutView(timeout=None)
    body = fill(card["message"] or defaults["message"], values)[:3000]
    title = fill(defaults["title"] if card["title"] is None else card["title"], values)[:300]
    footer = fill(card["footer"], values)[:500]
    role = card["ping_role"]
    notified = [mention for mention, wanted in ((member and member.mention, member and card["ping"]), (f"<@&{role}>", role)) if wanted]
    missing = " ".join(mention for mention in notified if mention not in body)
    if missing:
        view.add_item(TextDisplay(missing))
    if card["embed"]:
        colour = message_colors.parse_colour(card["color"], GREY)
        box = Container(accent_color=message_colors.discord_colour(colour))
        copy = TextDisplay(f"### {title}\n{body}" if title else body)
        thumbnail = fill(card["thumbnail"], values)
        box.add_item(Section(copy, accessory=Thumbnail(thumbnail)) if thumbnail else copy)
        for picture in (fill(card["image"], values), banner):
            if picture:
                box.add_item(MediaGallery(discord.MediaGalleryItem(picture)))
        if footer:
            box.add_item(TextDisplay(f"-# {footer}"))
        if buttons:
            box.add_item(discord.ui.ActionRow(*buttons))
        view.add_item(box)
    else:
        view.add_item(TextDisplay(body))
        if banner:
            view.add_item(MediaGallery(discord.MediaGalleryItem(banner)))
        if buttons:
            view.add_item(discord.ui.ActionRow(*buttons))
    allowed = discord.AllowedMentions(
        everyone=False, users=[member] if notify and member and card["ping"] else False,
        roles=[discord.Object(int(role))] if notify and role else False)
    return view, allowed


async def send(channel, card, defaults, values, member, choice, image, *, notify=True):
    """Send one message. The wording belongs to the server and is never translated."""
    from utils import dm_i18n, message_style
    url, file = banner_media(choice, image)
    if file and not channel.permissions_for(member.guild.me).attach_files:
        # Without uploads the public copy still works; an own image has none.
        file.close()
        url, file = (advertising_banner.PUBLIC_URL if choice["mode"] == "cloudtix" else None), None
    view, allowed = build(card, defaults, values, member, url, notify=notify)
    options = {"file": file} if file else {}
    if card["autodel"]:
        options["delete_after"] = card["autodel"]
    try:
        with message_style.own_design():
            return await channel.send(view=dm_i18n.preserve(view), allowed_mentions=allowed, **options)
    finally:
        if file:
            file.close()


def channel_problem(guild, channel_id, *, files=False) -> str | None:
    channel = guild.get_channel(int(channel_id))
    if channel is None or not hasattr(channel, "send"):
        return "channel_missing"
    allowed = channel.permissions_for(guild.me)
    if not allowed.view_channel:
        return "channel_hidden"
    if not allowed.send_messages:
        return "channel_silent"
    return "channel_files" if files and not allowed.attach_files else None


def role_problem(guild, role_id) -> str | None:
    """Whether a role can really be notified."""
    role = guild.get_role(int(role_id))
    if role is None:
        return "ping_missing"
    return None if role.mentionable or guild.me.guild_permissions.mention_everyone else "ping_denied"


def error_code(error: BaseException) -> str:
    if isinstance(error, discord.Forbidden):
        return "forbidden"
    if isinstance(error, discord.NotFound):
        return "missing"
    return "discord" if isinstance(error, discord.HTTPException) else "internal"

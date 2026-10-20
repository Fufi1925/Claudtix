"""Language-aware stock greetings; preserve custom text and artwork."""
from __future__ import annotations

import json
import re
from pathlib import Path

WELCOME_TEXT = "Welcome {user} to **{server_name}**! Make yourself at home."
GOODBYE_TEXT = "**{user_nick}** has left **{server_name}**. Thanks for being part of us."
BANNER_DIR = Path(__file__).resolve().parents[1] / "assets" / "greetings"
BANNER_FILES = {"welcome": "welcome-cloudtix-v1.gif", "leave": "goodbye-cloudtix-v1.gif"}

BANNER_FILES_DE = {"welcome": "welcome-de-cloudtix-v1.gif", "leave": "goodbye-de-cloudtix-v1.gif"}


def banner_file(kind="welcome", guild_id=None):
    from utils import guild_locale
    return (BANNER_FILES_DE if guild_locale.language(guild_id) == "de" else BANNER_FILES)[kind]


def _localized(value):
    from utils import guild_i18n, guild_locale
    return guild_i18n.translate(value, guild_locale.language())


def _plain(text):
    # IDs change when application emojis are uploaded to another bot.
    return " ".join(re.sub(r"<a?:[A-Za-z0-9_]+:[0-9]+>", "", str(text or "")).split())


def standard_text(text, kind="welcome"):
    legacy = {
        "welcome": {
            "Willkommen {user} auf **{server_name}**! Du bist Mitglied Nummer {server_membercount}.",
            "Willkommen {user} auf {server_name}!",
        },
        "leave": {
            "**{user.display}** hat den Server verlassen.",
            "**{user_nick}** hat **{server_name}** verlassen. Alles Gute!",
        },
    }
    standard = WELCOME_TEXT if kind == "welcome" else GOODBYE_TEXT
    from utils import guild_i18n
    known = {_plain(standard), _plain(guild_i18n.translate(standard, "de"))}
    if not text or _plain(text) in legacy.get(kind, set()) | known:
        return _localized(standard)
    return text


def standard_embed(raw, kind="welcome"):
    """Only complete known title/body pairs count as a legacy standard."""
    if not raw:
        return raw
    try:
        info = json.loads(raw) if isinstance(raw, str) else dict(raw)
        if not isinstance(info, dict):
            return raw
    except (ValueError, TypeError):
        return raw
    title, body = _plain(info.get("title")), _plain(info.get("description"))
    replacements = {
        "welcome": {
            ("Willkommen auf {server_name}!", "Schön, dass du da bist, {user}! Schau dich ruhig um — du bist unser {server_membercount}. Mitglied."):
                ("Welcome to {server_name}!", "Glad you're here, {user}!\n\nMake yourself at home. You're member #{server_membercount}."),
            ("Neues Mitglied", "{user} ist dem Server beigetreten."):
                ("New member", "{user} has joined the server."),
            ("Willkommen, {user_name}!", "Schön, dass du zu **{server_name}** gefunden hast. Du bist unser {server_membercount}. Mitglied."):
                ("Welcome, {user_name}!", "Glad you found **{server_name}**, {user}!\n\nYou're member #{server_membercount}."),
        },
        "leave": {
            ("Auf Wiedersehen, {user_nick}!", "Danke für deine Zeit auf **{server_name}**."):
                ("Goodbye, {user_nick}!", "Thanks for being part of **{server_name}**."),
            ("Mitglied hat den Server verlassen", "{user_name} · {user_id}"):
                ("Member left the server", "{user_name} · {user_id}"),
        },
    }
    replacement = replacements.get(kind, {}).get((title, body))
    if replacement:
        info["title"], info["description"] = replacement
        footer = info.get("footer_text", "")
        for old, new in {
            "Beigetreten am {user_joindate}": "Joined on {user_joindate}",
            "Mitglied #{server_membercount}": "Member #{server_membercount}",
            "{server_membercount} Mitglieder": "{server_membercount} members",
        }.items():
            if footer == old:
                info["footer_text"] = new
        return json.dumps(info) if isinstance(raw, str) else info
    return raw


CARD_COLOUR = "#000000"
CARD_DEFAULTS_VERSION = 2


def default_card(kind="welcome"):
    from utils.links import PUBLIC_WEBSITE_URL, dashboard_url

    base = (dashboard_url() or PUBLIC_WEBSITE_URL).rstrip("/")
    return {
        "title": _localized("Welcome" if kind == "welcome" else "Goodbye"),
        "description": _localized(WELCOME_TEXT if kind == "welcome" else GOODBYE_TEXT),
        "color": CARD_COLOUR,
        "thumbnail": "{user_avatar}",
        "image": f"{base}/greetings/{banner_file(kind)}",
    }


def is_standard_banner(url, kind="welcome"):
    from urllib.parse import urlsplit

    try:
        return urlsplit(str(url or "")).path in {f"/greetings/{BANNER_FILES[kind]}", f"/greetings/{BANNER_FILES_DE[kind]}"}
    except ValueError:
        return False


def card_data(raw, kind="welcome", text=None):
    fallback = default_card(kind)
    if text:
        fallback["description"] = standard_text(text, kind)
    if not raw:
        return fallback
    result = json.loads(raw) if isinstance(raw, str) else dict(raw)
    if not isinstance(result, dict):
        raise ValueError("Invalid greeting card.")
    if not any(value not in (None, "") for value in result.values()):
        return fallback
    from utils import guild_i18n
    for key in ("title", "description", "footer_text"):
        base = default_card(kind).get(key)
        if base and result.get(key) in {base, guild_i18n.translate(base, "en"), guild_i18n.translate(base, "de")}:
            result[key] = _localized(base)
    if is_standard_banner(result.get("image"), kind):
        result["image"] = fallback["image"]
    colour = result.get("color")
    if isinstance(colour, int) and not isinstance(colour, bool) and 0 <= colour <= 0xFFFFFF:
        colour = f"#{colour:06x}"
    return {**result, "color": colour or CARD_COLOUR}


async def apply_card_defaults(db, kind="welcome", guild_id=None):
    """Upgrade old untouched simple standards once; later choices stay saved.

    Separate revision table: old welcome commands still unpack SELECT * from
    the original six-column table. Never add a column to that table.
    """
    table, type_col, text_col, data_col = (
        ("welcome", "welcome_type", "welcome_message", "embed_data") if kind == "welcome"
        else ("greet_extras", "leave_type", "leave_message", "leave_embed_data")
    )
    async with db.execute("SELECT 1 FROM sqlite_master WHERE type='table' AND name=?", (table,)) as cursor:
        if not await cursor.fetchone():
            return
    await db.execute("CREATE TABLE IF NOT EXISTS greeting_card_defaults (guild_id INTEGER PRIMARY KEY, version INTEGER NOT NULL)")
    await db.commit()
    await db.execute("BEGIN IMMEDIATE")
    try:
        query = f"SELECT guild_id, {type_col}, {text_col}, {data_col}, COALESCE((SELECT version FROM greeting_card_defaults WHERE guild_id = {table}.guild_id), 0) FROM {table} WHERE guild_id NOT IN (SELECT guild_id FROM greeting_card_defaults WHERE version >= ?)"
        params = (CARD_DEFAULTS_VERSION,)
        if guild_id is not None:
            query += " AND guild_id = ?"
            params += (guild_id,)
        async with db.execute(query, params) as cursor:
            rows = await cursor.fetchall()
        standard = WELCOME_TEXT if kind == "welcome" else GOODBYE_TEXT
        extra_standard = "Welcome {user} to **{server_name}**! Make yourself at home. You are member #{server_membercount}."
        for gid, current_type, text, raw, revision in rows:
            try:
                data = json.loads(raw) if isinstance(raw, str) else dict(raw or {})
            except (ValueError, TypeError):
                data = {"invalid": True}
            plain = _plain(text)
            is_standard = not text or standard_text(text, kind) != text or plain == standard
            if kind == "welcome":
                is_standard = is_standard or plain == extra_standard
            empty_card = isinstance(data, dict) and not any(value not in (None, "") for value in data.values())
            normalized = standard_embed(data, kind) if isinstance(data, dict) else {}
            known_pairs = {
                "welcome": {
                    ("Welcome to {server_name}!", "Glad you're here, {user}! Make yourself at home. You are member #{server_membercount}."),
                    ("Welcome to {server_name}!", "Glad you're here, {user}! Make yourself at home. You're member #{server_membercount}."),
                    ("New member", "{user} has joined the server."),
                    ("Welcome, {user_name}!", "Glad you found **{server_name}**, {user}. Make yourself at home. You are member #{server_membercount}."),
                    ("Welcome, {user_name}!", "Glad you found **{server_name}**, {user}! You're member #{server_membercount}."),
                },
                "leave": {
                    ("Goodbye, {user_nick}!", "Thanks for being part of **{server_name}**."),
                    ("Member left the server", "{user_name} · {user_id}"),
                },
            }
            known_card = (
                (_plain(normalized.get("title")), _plain(normalized.get("description"))) in known_pairs[kind]
                and not any(normalized.get(key) for key in ("message", "image", "author_name", "author_icon", "footer_icon"))
                and normalized.get("thumbnail") in (None, "", "{user_avatar}")
                and normalized.get("color") in (None, "", "#5865f2", "#f43f5e", "#2f3136", "#fbbf24", "#000000")
                and normalized.get("footer_text") in (None, "", "Member #{server_membercount}", "Joined on {user_joindate}", "{server_membercount} members")
            )
            if (revision < 1 and current_type in (None, "", "simple", "embed") and ((is_standard and empty_card) or (current_type == "embed" and known_card))):
                await db.execute(f"UPDATE {table} SET {type_col} = 'embed', {text_col} = ?, {data_col} = ? WHERE guild_id = ?",
                                 (standard, json.dumps(default_card(kind)), gid))
            elif (current_type == "embed" and isinstance(data, dict)
                  and data.get("title") == ("Welcome" if kind == "welcome" else "Goodbye")
                  and data.get("description") == standard
                  and data.get("color") in ("#000000", 0)
                  and is_standard_banner(data.get("image"), kind)
                  and not any(data.get(key) for key in ("thumbnail", "message", "footer_text", "footer_icon", "author_name", "author_icon"))):
                # Revision 2 adds only the avatar to the previous untouched
                # CloudTIX standard. Keep every other field and later choices.
                await db.execute(f"UPDATE {table} SET {data_col} = ? WHERE guild_id = ?",
                                 (json.dumps({**data, "thumbnail": "{user_avatar}"}), gid))
            await db.execute("INSERT OR REPLACE INTO greeting_card_defaults (guild_id, version) VALUES (?, ?)", (gid, CARD_DEFAULTS_VERSION))
        await db.commit()
    except BaseException:
        await db.rollback()
        raise

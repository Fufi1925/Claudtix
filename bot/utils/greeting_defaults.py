"""English standard messages; exact legacy templates are upgraded on read."""
from __future__ import annotations

import json
import re
from pathlib import Path

WELCOME_TEXT = "Welcome {user} to **{server_name}**! Make yourself at home."
GOODBYE_TEXT = "**{user_nick}** has left **{server_name}**. Thanks for being part of us."
BANNER_DIR = Path(__file__).resolve().parents[1] / "assets" / "greetings"
BANNER_FILES = {"welcome": "welcome-cloudtix-v1.gif", "leave": "goodbye-cloudtix-v1.gif"}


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
    if not text or _plain(text) in legacy.get(kind, set()):
        return WELCOME_TEXT if kind == "welcome" else GOODBYE_TEXT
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

"""Recognise an explicit request to visit an existing CloudTIX page.

This module returns catalogue IDs only. It cannot navigate, change a setting,
choose a server or turn model-generated text into an action.
"""
from __future__ import annotations

import re
import unicodedata
from typing import Any


def _normalise(value: str) -> str:
    value = value.casefold().replace("ß", "ss")
    value = "".join(char for char in unicodedata.normalize("NFKD", value) if not unicodedata.combining(char))
    return re.sub(r"[^a-z0-9]+", " ", value).strip()


ALIASES = {
    "home": ("home", "homepage", "home page", "startseite"),
    "dashboard": ("dashboard", "dashbord", "dachbord", "dachboard", "dash board"),
    "guilds": ("serverauswahl", "server auswahl", "server picker", "server selection"),
    "overview": ("server uberblick", "server overview", "uberblick", "overview"),
    "tickets": ("ticket", "tickets", "ticket system", "ticketsystem"),
    "ticket-ai": ("ticket ki", "ticket ai"),
    "antinuke": ("anti nuke", "antinuke", "anti nuker"),
    "automod": ("auto mod", "automod", "automoderation"),
    "verification": ("verifizierung", "verification", "verify"),
    "leveling": ("leveling", "levelsystem", "level system"),
    "logging": ("logging", "logs", "protokolle"),
    "settings": ("server einstellungen", "server settings", "einstellungen", "settings"),
    "help": ("hilfe", "help", "server hilfe", "server help"),
    "premium": ("premium",),
    "account": ("konto", "account", "profil", "profile", "cloudy einstellungen", "cloudy settings"),
    "commands": ("befehle", "commands", "kommandos"),
    "ideas": ("ideen", "ideas"),
    "admin": ("admin", "admin dashboard", "admin dachbord", "admin dashbord"),
    "admin-botsettings": ("bot einstellungen", "bot settings", "botsettings", "admin bot einstellungen", "admin bot settings", "admin botsettings"),
    "admin-tester": ("tester", "changelog", "chanlogs", "admin tester", "admin changelog", "admin chanlogs"),
}


def requested_destinations(message: str, entries: list[dict[str, Any]]) -> list[str] | None:
    """Return named destinations for a deliberate navigation request, else None.

    Negated commands, explanatory questions, examples and combined setting
    changes deliberately do not initiate a journey. Multiple destinations are
    returned for a clarification instead of guessing which one to activate.
    """
    text = _normalise(message)
    if re.search(r"\b(?:nicht|kein|keine|keinen|niemals|ohne|not|never|dont|don t|do not|without)\b", text):
        return None
    if re.search(r"\b(?:wie|warum|wo|wohin|wieso|erklar\w*|beschreib\w*|erzahl\w*|sag(?:e|en)?|lern\w*|zitier\w*|how|why|where|explain|describe|tell|say|learn\w*|repeat|quote)\b", text):
        return None
    if re.search(r"\b(?:wenn|falls|beispiel|zum beispiel|example|if|when|suppose)\b", text):
        return None
    if re.search(r"\b(?:speicher\w*|aktivier\w*|deaktivier\w*|schalt\w*|losch\w*|erstelle\w*|andere|andern|setze|anlegen|schliesse|bestatige|installier\w*|aktualisier\w*|save|enable|disable|activate|deactivate|toggle|turn|switch|delete|remove|create|submit|edit|change|set|update|close|confirm|install)\b", text):
        return None
    if re.search(r"\bmach(?:e)?\b.*\b(?:an|aus)\b", text):
        return None
    # A standalone command or a direct polite request is required. Merely
    # mentioning "open" while discussing a page never produces an action.
    lead = re.sub(r"^(?:hey|hallo|hello|hi)\s+", "", text)
    lead = re.sub(r"^(?:(?:cloudy|bitte|please)\s+){1,3}", "", lead)
    direct = re.match(r"^(?:offne|oeffne|offe|open|geh(?:e)?\s+(?:bitte\s+)?(?:zu|zum|zur)|navigiere\s+(?:zu|zum|zur)|bring\s+mich\s+(?:zu|zum|zur)|fuhre\s+mich\s+(?:zu|zum|zur)|go\s+to|take\s+me\s+to|bring\s+me\s+to|navigate\s+to)\b", lead)
    polite = re.match(r"^(?:kannst|konntest|wurdest|can|could|would|will)\s+(?:du|you)\b", lead) and re.search(r"\b(?:offnen|oeffnen|offne|oeffne|offe|open|navigieren|bringen|fuhren|take|bring|navigate)\b", lead)
    wish = re.match(r"^(?:ich\s+(?:mochte|will)|i\s+(?:want|would like))\b", lead) and re.search(r"\b(?:offnen|oeffnen|open|navigieren|navigate)\b", lead)
    if not (direct or polite or wish):
        return None
    occurrences: dict[str, set[tuple[int, int]]] = {}
    for entry in entries:
        key = entry.get("id")
        if not isinstance(key, str) or not entry.get("path") or key in {"other", "cloudy"}:
            continue
        aliases = ALIASES.get(key, (key, *entry.get("title", [])))
        spans = set()
        for alias in aliases:
            name = _normalise(alias)
            if name:
                spans.update(match.span() for match in re.finditer(r"\b" + re.escape(name) + r"\b", text))
        if spans:
            occurrences[key] = spans
    # A shorter label is shadowed only when every mention belongs to a longer
    # qualified label. "Open admin and dashboard" and "open ticket AI and
    # tickets" still name two pages and must ask which one to visit first.
    # This also handles other qualified catalogue names, e.g. custom commands.
    found = [key for key, spans in occurrences.items() if not all(
        any(
            outer_start <= start and end <= outer_end
            and (outer_start < start or end < outer_end)
            for other, outer_spans in occurrences.items() if other != key
            for outer_start, outer_end in outer_spans
        )
        for start, end in spans
    )]
    return found or None

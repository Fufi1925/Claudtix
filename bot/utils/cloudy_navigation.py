"""Bounded, spelling-tolerant recognition of explicit CloudTIX navigation.

Only catalogue IDs are returned. Recognition neither grants access nor opens a
page; the browser resolves real, authorised controls immediately before use.
"""
from __future__ import annotations

import re
import unicodedata
from difflib import SequenceMatcher
from typing import Any
from urllib.parse import urlsplit


def _normalise(value: str) -> str:
    value = value.casefold().replace("ß", "ss")
    value = "".join(char for char in unicodedata.normalize("NFKD", value) if not unicodedata.combining(char))
    return re.sub(r"[^\w]+", " ", value.replace("_", " "), flags=re.UNICODE).strip()


def unquoted_text(message: str) -> str:
    """Mask quoted payloads without changing offsets or word apostrophes."""
    return re.sub(r"(?<!\w)([\"'`]).*?\1(?!\w)", lambda match: " " * len(match.group(0)), message, flags=re.S)


def local_request_text(message: str) -> str | None:
    """Replace own-site URLs with their path; foreign URLs are not actions."""
    from utils.links import PUBLIC_WEBSITE_URL, dashboard_url
    origins = set()
    for origin in (PUBLIC_WEBSITE_URL, dashboard_url()):
        try:
            parsed = urlsplit(origin or "")
            if parsed.hostname:
                origins.add((parsed.scheme.lower(), parsed.hostname.lower(), parsed.port or (443 if parsed.scheme == "https" else 80)))
        except ValueError:
            continue
    rejected = False
    def replace(match: re.Match) -> str:
        nonlocal rejected
        raw = match.group(0).rstrip(".,;!?)]}")
        try:
            parsed = urlsplit("https://" + raw if raw.startswith("www.") else raw)
            origin = (parsed.scheme.lower(), (parsed.hostname or "").lower(), parsed.port or (443 if parsed.scheme == "https" else 80))
            if parsed.username is not None or parsed.password is not None or origin not in origins:
                rejected = True
                return " "
            return (parsed.path or "/") + ("#" + parsed.fragment if parsed.fragment else "")
        except ValueError:
            rejected = True
            return " "
    value = re.sub(r"(?:https?://|www\.)[^\s<>\"'`]+", replace, message, flags=re.I)
    return None if rejected else value


# Catalogue titles and IDs always supplement this vocabulary. These labels
# handle conversational synonyms, not an independent list of executable URLs.
ALIASES = {
    "home": ("home", "homepage", "home page", "startseite", "hauptseite", "landing page", "landingpage"),
    "dashboard": ("dashboard", "dashbord", "dachbord", "dachboard", "dash board"),
    "guilds": ("serverauswahl", "server auswahl", "server picker", "server selection", "meine server",
               "alle server", "alle meine server", "all servers", "all my servers", "my servers", "servers", "serverliste",
               "server liste", "server list", "serverubersicht", "server ubersicht", "server auswahlen", "server wechseln"),
    "overview": ("server uberblick", "server overview", "uberblick", "overview"),
    "tickets": ("ticket", "tickets", "ticket system", "ticketsystem", "support tickets", "nutzerauswahl", "member selection", "teambeschwerde", "complaint tickets", "panel senden", "send panel"),
    "ticket-ai": ("ticket ki", "ticket ai", "ticket kunstliche intelligenz"),
    "antinuke": ("anti nuke", "antinuke", "anti nuker"),
    "automod": ("auto mod", "automod", "automoderation", "automoderator"),
    "verification": ("verifizierung", "verification", "verify"),
    "leveling": ("leveling", "levelsystem", "level system", "leveln"),
    "logging": ("logging", "logs", "protokolle"),
    "settings": ("server einstellungen", "server settings", "einstellungen", "settings"),
    "help": ("hilfe", "help", "server hilfe", "server help"),
    "premium": ("premium",),
    "account": ("konto", "account", "profil", "profile", "cloudy einstellungen", "cloudy settings"),
    "commands": ("befehle", "commands", "kommandos", "befehlsliste"),
    "ideas": ("ideen", "ideas", "vorschlage", "suggestions"),
    "team": ("team", "team page", "teamseite", "entwickler", "developers", "developer", "unser team"),
    "admin": ("admin", "admin panel", "admin dashboard", "admin dachbord", "admin dashbord", "administrator"),
    "admin-botsettings": ("bot einstellungen", "bot settings", "botsettings", "admin bot einstellungen", "admin bot settings", "admin botsettings"),
    "admin-tester": ("tester", "changelog", "chanlogs", "admin tester", "admin changelog", "admin chanlogs"),
    "admin-guilds": ("admin server", "alle server", "all servers", "serververwaltung", "server management"),
    "admin-users": ("admin user", "benutzerverwaltung", "user management"),
    "welcome": ("willkommen", "welcome", "willkommensnachricht", "begrussung"),
    "leave": ("abschied", "abschiedsnachricht", "goodbye", "leave"),
    "joindm": ("join dm", "beitritts dm", "join nachricht"),
    "nightmode": ("nachtmodus", "night mode", "nightmode"),
    "emergency": ("notfall", "notfallmodus", "emergency", "emergency mode"),
    "reactionroles": ("reaktionsrollen", "reaktions rollen", "reaction roles"),
    "customroles": ("eigene rollen", "custom roles"),
    "custom-commands": ("eigene befehle", "custom commands"),
    "server-stats": ("server stats", "serverstatistiken", "statistiken"),
    "j2c": ("join to create", "join2create", "j2c", "temporare sprachkanale"),
    "supportqueue": ("support warteraum", "support warteschlange", "support queue"),
    "activity-check": ("aktivitats check", "aktivitatscheck", "aktivitaetscheck", "activity check", "team activity", "aktivitatsprufung"),
    "shifts": ("schichtsystem", "schichten", "schicht", "on shift", "off shift", "shift system", "shifts"),
    "nickname": ("nickname", "nicknames", "nickname regeln", "nicknamen", "namen andern"),
    "teamlist": ("teamliste", "team liste", "teamlist", "team list", "team directory"),
    "sticky": ("sticky", "sticky messages", "sticky nachrichten", "sticky nachricht"),
}

NAVIGATION_VERBS = {
    "zeig", "zeigst", "zeigen", "wechsel", "wechsle", "spring", "springe", "jump", "flieg", "fliege", "fly",
    "offne", "oeffne", "offe", "offnen", "offn", "oeffn", "oeffnen", "open", "geh", "gehe",
    "gehn", "navigiere", "navigieren", "navigate", "bring", "bringe", "bringen",
    "fuhre", "fuhren", "zeige", "zeigen", "show", "go", "take", "bring", "visit",
}
CHANGE_VERBS = {
    "speichere", "speicher", "aktivier", "aktiviere", "aktivieren", "deaktivier",
    "deaktiviere", "deaktivieren", "schalte", "schalt", "schalten", "andere", "andern",
    "stelle", "stell", "stellen", "setze", "setz", "setzen", "konfiguriere",
    "konfigurieren", "richte", "richten", "mach", "mache", "enable", "disable",
    "activate", "deactivate", "toggle", "turn", "switch", "edit", "change", "set",
    "update", "configure", "setup", "save", "create", "erstelle",
}
MODERATION_VERBS = {
    "banne", "ban", "bann", "bannen", "sperre", "kick", "kicke", "kicken", "wirf",
    "mute", "mutee", "stummschalte", "timeout", "unmute", "entmute",
    "verwarne", "warn", "warnen", "warne",
}
SEARCH_VERBS = {"suche", "such", "suchen", "search", "find", "finde", "finden"}


def _verb(word: str, vocabulary: set[str]) -> bool:
    if word in vocabulary:
        return True
    # Typos are tolerated only for reasonably long imperative words. Short
    # words like 'an', 'war' and 'can' must never turn into commands.
    return len(word) >= 5 and any(
        abs(len(candidate) - len(word)) <= 2
        and SequenceMatcher(None, word, candidate, autojunk=False).ratio() >= .83
        for candidate in vocabulary if len(candidate) >= 5
    )


def command_words(message: str) -> tuple[str, set[str]] | None:
    """Recognise deliberate requests; explanations and negations stay inert."""
    request = local_request_text(unquoted_text(message))
    if request is None:
        return None
    text = _normalise(request)
    if not text or re.search(r"\b(?:nicht|kein|keine|keinen|niemals|ohne|not|never|dont|don t|do not|without)\b", text):
        return None
    if re.search(r"\b(?:wenn|falls|beispiel|beispielsweise|example|if|when|suppose|quote|zitier\w*)\b", text):
        return None
    if re.search(r"\b(?:erklar\w*|explain|beschreib\w*|describe|erzahl\w*|tell|teach|learn|lernen|was passiert|what happens)\b", text):
        return None
    if re.match(r"^(?:wie|warum|wieso|how|why|what|wo|where)\b", text):
        return None
    lead = re.sub(r"^(?:(?:hey|hallo|hello|hi|cloudy|bitte|please)\s+){1,5}", "", text)
    words = lead.split()
    vocabularies = {"navigate": NAVIGATION_VERBS, "configure": CHANGE_VERBS, "moderate": MODERATION_VERBS, "search": SEARCH_VERBS}
    direct = bool(words and any(_verb(words[0], vocabulary) for vocabulary in vocabularies.values()))
    polite = bool(re.match(r"^(?:kannst|konntest|wurdest|can|could|would|will)\s+(?:du|you)\b", lead))
    wish = bool(re.match(r"^(?:ich\s+(?:mochte|will)|i\s+(?:want|would like))\b", lead))
    if not (direct or polite or wish):
        return None
    def first_kind(clause: str, first: bool) -> str | None:
        tokens = clause.split()[:120]
        if not tokens:
            return None
        # Polite requests can place their real action after the page name.
        # Direct commands and later conjunction clauses must start with it.
        scan = tokens if first and (polite or wish) else tokens[:1]
        for word in scan:
            exact = next((kind for kind, vocabulary in vocabularies.items() if word in vocabulary), None)
            if exact:
                return exact
            fuzzy = [kind for kind, vocabulary in vocabularies.items() if _verb(word, vocabulary)]
            if len(fuzzy) == 1:
                return fuzzy[0]
        return None
    clauses = re.split(r"\b(?:und|and)\b|;", lead)
    kinds = {kind for index, clause in enumerate(clauses) if (kind := first_kind(clause.strip(), index == 0))}
    return (text, kinds) if kinds else None


def name_score(query: str, candidate: str) -> float:
    """Deterministic ranking for a name picker; it never selects an identity."""
    left, right = _normalise(query[:200]), _normalise(candidate[:200])
    if not left or not right:
        return 0.0
    if left == right:
        return 1.0
    if left in right:
        return .94 - min(.10, (len(right) - len(left)) / max(1, len(right)) * .1)
    if len(left) < 4:
        return 0.0
    ratio = SequenceMatcher(None, left, right, autojunk=False).ratio()
    words = right.split()[:32]
    lengths = {max(1, len(left.split()) - 1), len(left.split()), len(left.split()) + 1}
    for length in lengths:
        for start in range(len(words) - length + 1):
            ratio = max(ratio, SequenceMatcher(None, left, " ".join(words[start:start + length]), autojunk=False).ratio())
    return ratio if ratio >= .70 else 0.0


def _aliases(entry: dict[str, Any]) -> set[str]:
    key = entry["id"]
    titles = entry.get("title", [])
    if isinstance(titles, str):
        titles = [titles]
    labels = {key.replace("-", " "), *ALIASES.get(key, ()), *(title for title in titles if isinstance(title, str))}
    # A public short path is another real catalogue name, not a supplied URL.
    path = entry.get("path", "")
    if isinstance(path, str) and re.fullmatch(r"/[a-zA-Z0-9_-]+", path):
        labels.add(path[1:].replace("-", " "))
    return {_normalise(label) for label in labels if label}


def matched_destinations(message: str, entries: list[dict[str, Any]]) -> list[str]:
    """Find catalogue names, preferring exact qualified names over prefixes."""
    request = local_request_text(message)
    if request is None:
        return []
    text = _normalise(request)
    candidates = [entry for entry in entries if isinstance(entry.get("id"), str) and entry.get("path") and entry["id"] not in {"other", "cloudy"}]
    # A concrete inventoried route is more precise than its component words.
    # For example /dashboard/admin/louckup is one target, not three page names.
    shortcuts = {"/dashboard/admin/louckup": "admin-louckup", "/dashboard/admin/dashboard-settings": "admin-dashboard-settings", "/account": "account"}
    route_targets = []
    for match in re.finditer(r"(?<![\w/])/[A-Za-z0-9_/-]+(?:#[A-Za-z0-9_-]+)?", unquoted_text(request)):
        path = match.group(0).rstrip("/") or "/"
        shortcut = shortcuts.get(path)
        if shortcut and any(entry["id"] == shortcut for entry in candidates):
            if shortcut not in route_targets:
                route_targets.append(shortcut)
            continue
        for entry in candidates:
            template = re.escape(entry["path"].rstrip("/") or "/").replace(re.escape("{guildId}"), r"\d{15,22}")
            if re.fullmatch(template, path) and entry["id"] not in route_targets:
                route_targets.append(entry["id"])
    if route_targets:
        return route_targets
    occurrences: dict[str, set[tuple[int, int]]] = {}
    for entry in candidates:
        spans = set()
        for alias in _aliases(entry):
            spans.update(match.span() for match in re.finditer(r"\b" + re.escape(alias) + r"\b", text))
        if spans:
            occurrences[entry["id"]] = spans
    if occurrences:
        return [key for key, spans in occurrences.items() if not all(
            any(start <= inner_start and inner_end <= end and (start < inner_start or inner_end < end)
                for other, outer in occurrences.items() if other != key for start, end in outer)
            for inner_start, inner_end in spans
        )]
    # No exact label: rank bounded word windows. Similar destinations remain a
    # clarification rather than selecting an arbitrary module.
    words = text.split()[:120]
    scored: dict[str, float] = {}
    for entry in candidates:
        best = 0.0
        for alias in _aliases(entry):
            if len(alias) < 4:
                continue
            length = len(alias.split())
            for size in {max(1, length - 1), length, length + 1}:
                for index in range(len(words) - size + 1):
                    piece = " ".join(words[index:index + size])
                    if len(piece) >= 4 and abs(len(piece) - len(alias)) <= max(3, len(alias) // 4):
                        score = SequenceMatcher(None, alias, piece, autojunk=False).ratio()
                        if score >= (.83 if len(alias) < 8 else .80):
                            best = max(best, score)
        if best:
            scored[entry["id"]] = best
    if not scored:
        return []
    best = max(scored.values())
    return [key for key, score in sorted(scored.items(), key=lambda item: (-item[1], item[0])) if score >= best - .05]


def requested_destinations(message: str, entries: list[dict[str, Any]]) -> list[str] | None:
    """Compatibility entry point for navigation-only chat responses."""
    command = command_words(message)
    if not command or "navigate" not in command[1] or command[1] & {"configure", "moderate"}:
        return None
    return matched_destinations(message, entries) or None

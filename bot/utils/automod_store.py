"""What a server decided about AutoMod, and what AutoMod did.

Rules from the chat command and from earlier dashboards are adopted once. Their
tables stay, and so do the numbers a server never touched. Message texts are
never stored, neither here nor anywhere else.
"""
from __future__ import annotations

import copy
import json
import re
import threading
import time
from typing import Any

from utils.community_cards import transaction

DB_PATH = "db/automod.db"
ACTIONS = ("log", "delete", "warn", "mute", "kick", "ban")   # weakest first
MAX_DURATION = 40320            # Discord ends a timeout after 28 days at the latest
MAX_IGNORED, MAX_DOMAINS = 50, 50
MAX_WORD_RULES, MAX_WORDS, MAX_WORD = 10, 50, 60
EVENT_DAYS, EVENT_ROWS = 30, 500
CACHE_SECONDS = 15.0

# ``limit`` is (default, lowest, highest). ``window`` only exists where time matters.
RULES: dict[str, dict[str, Any]] = {
    "spam": {"de": "Spam", "en": "Spam", "de_text": "Zu viele Nachrichten in kurzer Zeit.", "en_text": "Too many messages in a short time.",
             "limit": (5, 3, 20), "window": 10, "duration": 12, "de_unit": "Nachrichten erlaubt", "en_unit": "messages allowed", "reason": "Spam", "recommended": True},
    "duplicates": {"de": "Wiederholungen", "en": "Repetition", "de_text": "Dieselbe Nachricht mehrmals, auch in verschiedenen Kanälen.", "en_text": "The same message several times, also in different channels.",
                   "limit": (4, 2, 10), "window": 60, "duration": 12, "de_unit": "gleiche Nachrichten", "en_unit": "identical messages", "reason": "Wiederholte Nachricht", "recommended": True},
    "invites": {"de": "Fremde Einladungen", "en": "Other servers’ invites", "de_text": "Einladungen zu anderen Servern. Der eigene Server ist erlaubt.", "en_text": "Invites to other servers. Your own server is allowed.",
                "limit": (1, 1, 10), "window": None, "duration": 12, "de_unit": "Einladungen", "en_unit": "invites", "reason": "Server-Einladung", "recommended": True},
    "mentions": {"de": "Massen-Erwähnungen", "en": "Mass mentions", "de_text": "Viele Personen oder Rollen in einer Nachricht.", "en_text": "Many people or roles in one message.",
                 "limit": (5, 3, 25), "window": None, "duration": 3, "de_unit": "Erwähnungen", "en_unit": "mentions", "reason": "Massen-Erwähnung", "recommended": True},
    "links": {"de": "Links", "en": "Links", "de_text": "Links zu Websites. Discord, Spotify und GIFs bleiben erlaubt.", "en_text": "Links to websites. Discord, Spotify and GIFs stay allowed.",
              "limit": (1, 1, 10), "window": None, "duration": 7, "de_unit": "Links", "en_unit": "links", "reason": "Link gepostet", "recommended": False},
    "emoji": {"de": "Emoji-Flut", "en": "Emoji floods", "de_text": "Nachrichten voller Emojis.", "en_text": "Messages full of emojis.",
              "limit": (5, 3, 30), "window": None, "duration": 1, "de_unit": "Emojis erlaubt", "en_unit": "emojis allowed", "reason": "Zu viele Emojis", "recommended": False},
    "caps": {"de": "Großbuchstaben", "en": "Capital letters", "de_text": "Lange Nachrichten fast nur in Großbuchstaben.", "en_text": "Long messages almost only in capital letters.",
             "limit": (70, 40, 100), "window": None, "duration": 1, "de_unit": "% erlaubt", "en_unit": "% allowed", "reason": "Zu viele Großbuchstaben", "recommended": False},
}
# Written into automod_punishments by the chat command of former versions.
LEGACY_EVENTS = {"spam": "Anti spam", "caps": "Anti caps", "links": "Anti link", "invites": "Anti invites",
                 "mentions": "Anti mass mention", "emoji": "Anti emoji spam"}
LEGACY_NSFW = "Anti NSFW link"
ALIASES = {
    **{key: key for key in RULES}, **{name.lower(): key for key, name in LEGACY_EVENTS.items()},
    "anti_spam": "spam", "anti_caps": "caps", "anti_links": "links", "anti_link": "links", "link": "links", "anti_invites": "invites", "invite": "invites",
    "anti_mentions": "mentions", "anti_mass_mention": "mentions", "anti_emoji": "emoji",
}
OPTIONS: dict[str, Any] = {"protect_staff": True, "notify": True, "allowed_domains": [], "explicit": False}
_DOMAIN = re.compile(r"(?=.{4,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z][a-z0-9-]{1,62}")


class AutomodError(ValueError):
    """Something the server team can correct. Both texts are shown as they are."""

    def __init__(self, de: str, en: str, code: str = "invalid"):
        super().__init__(de)
        self.de, self.en, self.code = de, en, code


def normalise_rule(name: Any) -> str | None:
    return ALIASES.get(str(name or "").strip().lower())


def _action(value: Any) -> str:
    text = str(value or "").strip().lower()
    return text if text in ACTIONS else "mute"


def _bounded(value: Any, low: int, high: int, default: int) -> int:
    try:
        return max(low, min(high, int(value))) if value is not None else default
    except (TypeError, ValueError):
        return default


def schema(db) -> None:
    db.execute("CREATE TABLE IF NOT EXISTS automod (guild_id INTEGER PRIMARY KEY, enabled INTEGER DEFAULT 0)")
    db.execute("CREATE TABLE IF NOT EXISTS automod_punishments (guild_id INTEGER, event TEXT, punishment TEXT)")
    db.execute("CREATE TABLE IF NOT EXISTS automod_ignored (guild_id INTEGER, type TEXT, id INTEGER)")
    db.execute("CREATE TABLE IF NOT EXISTS automod_logging (guild_id INTEGER, log_channel INTEGER)")
    db.execute("CREATE TABLE IF NOT EXISTS automod_rules (guild_id INTEGER NOT NULL, rule TEXT NOT NULL, enabled INTEGER DEFAULT 0,"
               " punishment TEXT DEFAULT 'mute', threshold INTEGER, window INTEGER, duration INTEGER, PRIMARY KEY (guild_id, rule))")
    db.execute("CREATE TABLE IF NOT EXISTS automod_options (guild_id INTEGER PRIMARY KEY, options TEXT NOT NULL DEFAULT '{}', words TEXT NOT NULL DEFAULT '[]')")
    db.execute("CREATE TABLE IF NOT EXISTS automod_events (id INTEGER PRIMARY KEY AUTOINCREMENT, guild_id INTEGER NOT NULL, user_id INTEGER NOT NULL, user_name TEXT NOT NULL DEFAULT '',"
               " rules TEXT NOT NULL, action TEXT NOT NULL, result TEXT NOT NULL, messages INTEGER NOT NULL DEFAULT 1, channel_id INTEGER, at REAL NOT NULL)")
    db.execute("CREATE INDEX IF NOT EXISTS automod_events_guild ON automod_events (guild_id, at DESC)")
    db.execute("CREATE INDEX IF NOT EXISTS automod_events_at ON automod_events (at)")


_cache: dict[int, tuple[float, dict[str, Any]]] = {}
_lock = threading.Lock()


def forget(guild_id: int | None = None) -> None:
    with _lock:
        _cache.clear() if guild_id is None else _cache.pop(int(guild_id), None)


def cached(guild_id: int) -> dict[str, Any] | None:
    """The settings without touching the disk, or None. Never change the result."""
    with _lock:
        entry = _cache.get(int(guild_id))
    return entry[1] if entry and entry[0] > time.monotonic() else None


def _json(text: Any, kind: type):
    try:
        value = json.loads(text or "null")
    except (TypeError, ValueError):
        value = None
    return value if isinstance(value, kind) else kind()


def _read(db, guild_id: int) -> dict[str, Any]:
    row = db.execute("SELECT enabled FROM automod WHERE guild_id=?", (guild_id,)).fetchone()
    saved = {line[0]: line for line in db.execute("SELECT rule,enabled,punishment,threshold,window,duration FROM automod_rules WHERE guild_id=?", (guild_id,)).fetchall()}
    legacy = db.execute("SELECT event,punishment FROM automod_punishments WHERE guild_id=?", (guild_id,)).fetchall()
    if not saved:
        # A row existing was the former "on".
        saved = {key: (key, 1, punishment, None, None, None) for event, punishment in legacy if (key := normalise_rule(event))}
    rules = {}
    for key, spec in RULES.items():
        _, on, action, limit, window, duration = saved.get(key) or (key, 0, "mute", None, None, None)
        default, low, high = spec["limit"]
        rules[key] = {"enabled": bool(on), "punishment": _action(action), "threshold": _bounded(limit, low, high, default),
                      "window": _bounded(window, 2, 120, spec["window"] or 10), "duration": _bounded(duration, 1, MAX_DURATION, spec["duration"])}
    options, words = db.execute("SELECT options, words FROM automod_options WHERE guild_id=?", (guild_id,)).fetchone() or ("{}", "[]")
    ignored = db.execute("SELECT type,id FROM automod_ignored WHERE guild_id=?", (guild_id,)).fetchall()
    log = db.execute("SELECT log_channel FROM automod_logging WHERE guild_id=?", (guild_id,)).fetchone()
    chosen = {**OPTIONS, **{key: value for key, value in _json(options, dict).items() if key in OPTIONS and type(value) is type(OPTIONS[key])}}
    if options == "{}":
        chosen["explicit"] = any(event == LEGACY_NSFW for event, _ in legacy)
    return {"configured": bool(row is not None or saved), "enabled": bool(row and row[0]), "rules": rules, "words": _json(words, list),
            "ignored_roles": list(dict.fromkeys(int(item) for kind, item in ignored if kind == "role" and item)),
            "ignored_channels": list(dict.fromkeys(int(item) for kind, item in ignored if kind == "channel" and item)),
            "log_channel": int(log[0]) if log and log[0] else None, **copy.deepcopy(chosen)}


def load(guild_id: int) -> dict[str, Any]:
    guild_id = int(guild_id)
    with transaction(DB_PATH, schema, "automod_events", write=False) as db:
        settings = _read(db, guild_id)
    with _lock:
        if len(_cache) >= 4096:
            _cache.pop(next(iter(_cache)))
        _cache[guild_id] = (time.monotonic() + CACHE_SECONDS, settings)
    return copy.deepcopy(settings)


# ── changes ─────────────────────────────────────────────────────────


def _flag(value) -> bool:
    if type(value) is not bool:
        raise AutomodError("Bitte An oder Aus senden.", "Please send on or off.")
    return value


def _number(value, low: int, high: int, de: str, en: str) -> int:
    if type(value) is not int or not low <= value <= high:
        raise AutomodError(f"{de}: Bitte {low} bis {high} angeben.", f"{en}: Please enter {low} to {high}.")
    return value


def _consequence(target: dict, change: dict, de: str, en: str) -> None:
    if "enabled" in change:
        target["enabled"] = _flag(change["enabled"])
    if "punishment" in change:
        if change["punishment"] not in ACTIONS:
            raise AutomodError("Diese Maßnahme gibt es nicht.", "This action does not exist.")
        target["punishment"] = change["punishment"]
    if "duration" in change:
        target["duration"] = _number(change["duration"], 1, MAX_DURATION, f"{de}, Dauer", f"{en}, duration")


def _ids(values, known) -> list[int]:
    if not isinstance(values, (list, tuple)):
        raise AutomodError("Bitte eine Liste senden.", "Please send a list.")
    found = []
    for value in values:
        if isinstance(value, bool) or not str(value).isdigit() or not 0 < int(value) < 2 ** 63:
            raise AutomodError("Diese Discord-ID ist ungültig.", "This Discord ID is not valid.")
        if int(value) not in found:
            found.append(int(value))
    if len(found) > max(MAX_IGNORED, len(known)):
        raise AutomodError(f"Höchstens {MAX_IGNORED} Ausnahmen sind möglich.", f"Up to {MAX_IGNORED} exceptions are possible.")
    return found


def domain(value: Any) -> str:
    """"https://www.Example.com/page" and "example.com" are the same entry."""
    text = str(value or "").strip().lower()
    text = re.sub(r"^[a-z][a-z0-9+.-]*://", "", text).split("/")[0].split("?")[0].split("#")[0].rsplit("@", 1)[-1].split(":")[0].removeprefix("www.").rstrip(".")
    try:
        text = text.encode("idna").decode()
    except UnicodeError:
        pass
    if not _DOMAIN.fullmatch(text):
        raise AutomodError("Bitte eine Adresse wie example.com eingeben.", "Please enter an address such as example.com.")
    return text


def _word_rules(values) -> list[dict[str, Any]]:
    if not isinstance(values, list) or len(values) > MAX_WORD_RULES:
        raise AutomodError(f"Höchstens {MAX_WORD_RULES} eigene Regeln sind möglich.", f"Up to {MAX_WORD_RULES} own rules are possible.")
    result = []
    for value in values:
        if not isinstance(value, dict) or value.keys() - {"id", "name", "words", "whole", "enabled", "punishment", "duration"}:
            raise AutomodError("Diese Wortregel ist ungültig.", "This word rule is not valid.")
        name = " ".join(str(value.get("name") or "").split())
        if not 1 <= len(name) <= 40:
            raise AutomodError("Der Name einer Wortregel braucht 1 bis 40 Zeichen.", "The name of a word rule needs 1 to 40 characters.")
        if not isinstance(value.get("words"), list):
            raise AutomodError(f"{name}: Bitte Wörter eingeben.", f"{name}: Please enter words.")
        words = list(dict.fromkeys(" ".join(str(word).split()).casefold() for word in value["words"] if str(word).strip()))
        # One letter would hit nearly every message.
        if not words or len(words) > MAX_WORDS or any(not 2 <= len(word) <= MAX_WORD for word in words):
            raise AutomodError(f"{name}: 1 bis {MAX_WORDS} Wörter mit 2 bis {MAX_WORD} Zeichen sind möglich.", f"{name}: 1 to {MAX_WORDS} words with 2 to {MAX_WORD} characters are possible.")
        rule = {"id": str(value.get("id") or "") if re.fullmatch(r"w[0-9]{1,4}", str(value.get("id") or "")) else "", "name": name, "words": words,
                "whole": _flag(value.get("whole", True)), "enabled": True, "punishment": "delete", "duration": 10}
        _consequence(rule, value, name, name)
        result.append(rule)
    used = {rule["id"] for rule in result if rule["id"]}
    if len(used) != sum(bool(rule["id"]) for rule in result):
        raise AutomodError("Diese Wortregel ist doppelt.", "This word rule exists twice.")
    for rule in result:
        if not rule["id"]:
            rule["id"] = next(f"w{number}" for number in range(1, 9999) if f"w{number}" not in used)
            used.add(rule["id"])
    return result


def merge(before: dict[str, Any], patch: dict[str, Any]) -> dict[str, Any]:
    """The settings after one change. Refuses what makes no sense, corrects nothing."""
    after = copy.deepcopy(before)
    if patch.keys() - {"enabled", "rules", "words", "ignored_roles", "ignored_channels", "log_channel", *OPTIONS}:
        raise AutomodError("Diese Einstellung gibt es nicht.", "This setting does not exist.")
    for key in ("enabled", "protect_staff", "notify", "explicit"):
        if key in patch:
            after[key] = _flag(patch[key])
    rules = patch.get("rules") or {}
    if not isinstance(rules, dict):
        raise AutomodError("Die Regeln sind ungültig.", "The rules are not valid.")
    for name, change in rules.items():
        key = normalise_rule(name)
        if key is None or not isinstance(change, dict) or change.keys() - {"enabled", "punishment", "threshold", "window", "duration"}:
            raise AutomodError("Diese Regel gibt es nicht.", "This rule does not exist.")
        rule, spec = after["rules"][key], RULES[key]
        _consequence(rule, change, spec["de"], spec["en"])
        if "threshold" in change:
            rule["threshold"] = _number(change["threshold"], spec["limit"][1], spec["limit"][2], spec["de"], spec["en"])
        if "window" in change and spec["window"]:
            rule["window"] = _number(change["window"], 2, 120, f"{spec['de']}, Sekunden", f"{spec['en']}, seconds")
    for key in ("ignored_roles", "ignored_channels"):
        if key in patch:
            after[key] = _ids(patch[key], before[key])
    if "log_channel" in patch:
        after["log_channel"] = None if patch["log_channel"] in (None, "", "0", 0) else _ids([patch["log_channel"]], ())[0]
    if "allowed_domains" in patch:
        if not isinstance(patch["allowed_domains"], list) or len(patch["allowed_domains"]) > MAX_DOMAINS:
            raise AutomodError(f"Höchstens {MAX_DOMAINS} Adressen sind möglich.", f"Up to {MAX_DOMAINS} addresses are possible.")
        after["allowed_domains"] = list(dict.fromkeys(domain(value) for value in patch["allowed_domains"]))
    if "words" in patch:
        after["words"] = _word_rules(patch["words"])
    return after


def save(guild_id: int, patch: dict[str, Any]) -> tuple[dict[str, Any], dict[str, Any]]:
    guild_id = int(guild_id)
    with transaction(DB_PATH, schema, "automod_events") as db:
        before = _read(db, guild_id)
        after = merge(before, patch)
        db.execute("INSERT INTO automod (guild_id,enabled) VALUES (?,?) ON CONFLICT(guild_id) DO UPDATE SET enabled=excluded.enabled", (guild_id, int(after["enabled"])))
        for key, rule in after["rules"].items():
            db.execute("INSERT OR REPLACE INTO automod_rules (guild_id,rule,enabled,punishment,threshold,window,duration) VALUES (?,?,?,?,?,?,?)",
                       (guild_id, key, int(rule["enabled"]), rule["punishment"], rule["threshold"], rule["window"], rule["duration"]))
        db.execute("DELETE FROM automod_ignored WHERE guild_id=?", (guild_id,))
        db.executemany("INSERT INTO automod_ignored (guild_id,type,id) VALUES (?,?,?)",
                       [(guild_id, kind, item) for kind in ("role", "channel") for item in after[f"ignored_{kind}s"]])
        db.execute("DELETE FROM automod_logging WHERE guild_id=?", (guild_id,))
        if after["log_channel"]:
            db.execute("INSERT INTO automod_logging (guild_id,log_channel) VALUES (?,?)", (guild_id, after["log_channel"]))
        db.execute("INSERT OR REPLACE INTO automod_options (guild_id,options,words) VALUES (?,?,?)",
                   (guild_id, json.dumps({key: after[key] for key in OPTIONS}), json.dumps(after["words"], ensure_ascii=False)))
        after = _read(db, guild_id)
    forget(guild_id)
    return before, after


def active(settings: dict[str, Any], key: str) -> bool:
    return bool(settings["enabled"] and settings["rules"][key]["enabled"])


# ── what happened ───────────────────────────────────────────────────


def record(guild_id: int, user_id: int, name: str, rules: list[str], action: str, result: str, messages: int, channel_id: int | None) -> None:
    now = time.time()
    with transaction(DB_PATH, schema, "automod_events") as db:
        db.execute("INSERT INTO automod_events (guild_id,user_id,user_name,rules,action,result,messages,channel_id,at) VALUES (?,?,?,?,?,?,?,?,?)",
                   (guild_id, user_id, str(name)[:100], ",".join(rules), action, result, messages, channel_id, now))
        db.execute("DELETE FROM automod_events WHERE at < ?", (now - EVENT_DAYS * 86400,))
        db.execute("DELETE FROM automod_events WHERE guild_id=? AND id NOT IN (SELECT id FROM automod_events WHERE guild_id=? ORDER BY id DESC LIMIT ?)", (guild_id, guild_id, EVENT_ROWS))


def history(guild_id: int, limit: int = 20) -> dict[str, Any]:
    """The newest incidents and how often each rule was needed in the last 30 days."""
    since = time.time() - EVENT_DAYS * 86400
    with transaction(DB_PATH, schema, "automod_events", write=False) as db:
        rows = db.execute("SELECT id,user_id,user_name,rules,action,result,messages,channel_id,at FROM automod_events WHERE guild_id=? AND at>=? ORDER BY id DESC LIMIT ?",
                          (guild_id, since, limit)).fetchall()
        counted = db.execute("SELECT rules, COUNT(*), SUM(messages), SUM(at >= ?) FROM automod_events WHERE guild_id=? AND at>=? GROUP BY rules",
                             (time.time() - 7 * 86400, guild_id, since)).fetchall()
    per_rule: dict[str, int] = {}
    for rules, count, _, _ in counted:
        for key in rules.split(","):
            per_rule[key] = per_rule.get(key, 0) + count
    return {"events": [dict(zip(("id", "user_id", "name", "rules", "action", "result", "messages", "channel_id", "at"), row)) | {"rules": row[3].split(",")} for row in rows],
            "total": sum(row[1] for row in counted), "week": sum(row[3] or 0 for row in counted), "messages": sum(row[2] or 0 for row in counted), "per_rule": per_rule}


def erase_user(user_id: int) -> int:
    with transaction(DB_PATH, schema, "automod_events") as db:
        return db.execute("DELETE FROM automod_events WHERE user_id=?", (int(user_id),)).rowcount


def remove_guild(guild_id: int) -> None:
    """The bot was removed from the server."""
    with transaction(DB_PATH, schema, "automod_events") as db:
        for table in ("automod", "automod_rules", "automod_punishments", "automod_ignored", "automod_logging", "automod_options", "automod_events"):
            db.execute(f"DELETE FROM {table} WHERE guild_id=?", (int(guild_id),))
    forget(guild_id)

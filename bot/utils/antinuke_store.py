"""What a server decided about Anti-Nuke. One small cached read per event.

The tables are older than this file and keep their shape, so every existing
server continues exactly as before. Only ``antinuke_config`` is new. Without a
row there, an area without its own limit acts on the first change, as it always
did.
"""
from __future__ import annotations

import copy
import threading
import time
from typing import Any

from utils import nuke_thresholds
from utils.community_cards import transaction

DB_PATH = "db/anti.db"
RESPONSES = ("ban", "kick", "strip", "observe")
PRESETS = ("strict", "balanced", "relaxed")
MAX_TRUSTED = 50
MAX_LIMIT, MAX_WINDOW = 100, 3600
CACHE_SECONDS = 15.0

# key: (German, English, German explanation, English explanation, allowed actions, seconds)
# The keys are column names in ``whitelisted_users``. The last two numbers are
# the recommended limit: as many actions are normal work, the next one is not.
AREAS: dict[str, tuple[str, str, str, str, int, int]] = {
    "chdl": ("Kanäle löschen", "Deleting channels", "Gelöschte Kanäle werden wieder angelegt.", "Deleted channels are created again.", 2, 60),
    "rldl": ("Rollen löschen", "Deleting roles", "Gelöschte Rollen kommen zurück, auch bei ihren Mitgliedern.", "Deleted roles come back, including for their members.", 2, 60),
    "ban": ("Mitglieder bannen", "Banning members", "Zu viele Banns werden aufgehoben.", "Too many bans are lifted.", 4, 60),
    "kick": ("Mitglieder kicken", "Kicking members", "Gekickte Mitglieder kann niemand zurückholen.", "Kicked members cannot be brought back.", 4, 60),
    "prune": ("Mitglieder bereinigen", "Pruning members", "Entfernt viele inaktive Mitglieder auf einmal.", "Removes many inactive members at once.", 0, 60),
    "botadd": ("Bots hinzufügen", "Adding bots", "Nicht freigegebene Bots werden wieder entfernt.", "Bots that are not approved are removed again.", 1, 600),
    "memup": ("Teamrechte vergeben", "Granting team permissions", "Rollen mit Rechten wie Verwalten oder Bannen.", "Roles with permissions such as managing or banning.", 1, 60),
    "rlup": ("Rollen ändern", "Changing roles", "Namen und Rechte von Rollen.", "Names and permissions of roles.", 4, 60),
    "rlcr": ("Rollen anlegen", "Creating roles", "Massenhaft angelegte Rollen werden gelöscht.", "Roles created in bulk are deleted.", 5, 60),
    "chup": ("Kanäle ändern", "Changing channels", "Namen und Zugriffsrechte von Kanälen.", "Names and access of channels.", 8, 60),
    "chcr": ("Kanäle anlegen", "Creating channels", "Massenhaft angelegte Kanäle werden gelöscht.", "Channels created in bulk are deleted.", 5, 60),
    "serverup": ("Server ändern", "Changing the server", "Name, Bilder und Sicherheitsstufe.", "Name, pictures and security level.", 2, 60),
    "mngweb": ("Webhooks und Integrationen", "Webhooks and integrations", "Neue oder geänderte Webhooks.", "New or changed webhooks.", 2, 60),
    "meneve": ("@everyone erwähnen", "Mentioning @everyone", "Nachrichten an alle. Die Person bekommt eine Stunde Timeout.", "Messages to everyone. The person is timed out for an hour.", 1, 60),
}
# In the table since the beginning, never read by anything.
UNUSED_COLUMNS = ("mngstemo",)
COLUMNS = (*AREAS, *UNUSED_COLUMNS)
DEFAULTS: dict[str, Any] = {"response": "ban", "restore": True}


class AntinukeError(ValueError):
    """Something the server team can correct. Both texts are shown as they are."""

    def __init__(self, de: str, en: str, code: str = "invalid"):
        super().__init__(de)
        self.de, self.en, self.code = de, en, code


def preset_limits(name: str) -> dict[str, tuple[int, int] | None]:
    """(allowed, seconds) per area. None acts on the first change."""
    if name == "strict":
        return dict.fromkeys(AREAS)
    factor = 2 if name == "relaxed" else 1
    return {key: (area[4] * factor, area[5]) for key, area in AREAS.items()}


def preset_of(settings: dict[str, Any]) -> str:
    now = {key: (rule["limit"], rule["window"]) if rule["limit"] is not None else None for key, rule in settings["areas"].items()}
    return next((name for name in PRESETS if preset_limits(name) == now), "custom")


def schema(db) -> None:
    db.execute("CREATE TABLE IF NOT EXISTS antinuke (guild_id INTEGER PRIMARY KEY, status BOOLEAN)")
    db.execute("CREATE TABLE IF NOT EXISTS antinuke_modules (guild_id INTEGER, action TEXT, enabled BOOLEAN NOT NULL DEFAULT 1, PRIMARY KEY (guild_id, action))")
    db.execute(nuke_thresholds.SCHEMA)
    db.execute("CREATE TABLE IF NOT EXISTS whitelisted_users (guild_id INTEGER, user_id INTEGER, "
               + ", ".join(f"{name} BOOLEAN DEFAULT FALSE" for name in COLUMNS) + ", PRIMARY KEY (guild_id, user_id))")
    db.execute("CREATE TABLE IF NOT EXISTS extraowners (guild_id INTEGER, owner_id INTEGER, PRIMARY KEY (guild_id, owner_id))")
    if sum(1 for column in db.execute("PRAGMA table_info(extraowners)").fetchall() if column[5]) < 2:
        # Former versions could only keep one trusted person per server.
        db.execute("ALTER TABLE extraowners RENAME TO extraowners_single")
        db.execute("CREATE TABLE extraowners (guild_id INTEGER, owner_id INTEGER, PRIMARY KEY (guild_id, owner_id))")
        db.execute("INSERT OR IGNORE INTO extraowners SELECT guild_id, owner_id FROM extraowners_single WHERE owner_id IS NOT NULL")
        db.execute("DROP TABLE extraowners_single")
    db.execute("CREATE TABLE IF NOT EXISTS antinuke_config (guild_id INTEGER PRIMARY KEY, response TEXT NOT NULL DEFAULT 'ban',"
               " restore INTEGER NOT NULL DEFAULT 1, updated_at REAL NOT NULL DEFAULT 0)")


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


def _read(db, guild_id: int) -> dict[str, Any]:
    row = db.execute("SELECT status FROM antinuke WHERE guild_id=?", (guild_id,)).fetchone()
    config = db.execute("SELECT response, restore FROM antinuke_config WHERE guild_id=?", (guild_id,)).fetchone()
    switches = dict(db.execute("SELECT action, enabled FROM antinuke_modules WHERE guild_id=?", (guild_id,)).fetchall())
    limits = {line[0]: nuke_thresholds.value(line[1:]) for line in db.execute(
        "SELECT action,advanced,action_limit,window_seconds,revision FROM antinuke_thresholds WHERE guild_id=?", (guild_id,)).fetchall()}
    areas = {}
    for key in AREAS:
        saved = limits.get(key) or nuke_thresholds.DEFAULTS
        areas[key] = {"enabled": bool(switches.get(key, True)), "limit": saved["limit"] if saved["advanced"] else None,
                      "window": saved["window_seconds"], "revision": saved["revision"]}
    people = {}
    for user_id, *flags in db.execute(f"SELECT user_id, {', '.join(AREAS)} FROM whitelisted_users WHERE guild_id=?", (guild_id,)).fetchall():
        people[int(user_id)] = {key for key, flag in zip(AREAS, flags) if flag}
    # A switch of the report settings that always decided about this part.
    alerts = db.execute("SELECT 1 FROM sqlite_master WHERE type='table' AND name='nuke_alerts'").fetchone()
    clean = db.execute("SELECT clean_channels FROM nuke_alerts WHERE guild_id=?", (guild_id,)).fetchone() if alerts else None
    trusted = [int(line[0]) for line in db.execute("SELECT owner_id FROM extraowners WHERE guild_id=?", (guild_id,)).fetchall() if line[0]]
    return {"configured": row is not None or config is not None, "enabled": bool(row and row[0]),
            "response": config[0] if config and config[0] in RESPONSES else DEFAULTS["response"],
            "restore": bool(config[1]) if config else DEFAULTS["restore"],
            "clean_channels": not (clean and clean[0] == 0), "areas": areas, "exceptions": people, "trusted": trusted}


def load(guild_id: int) -> dict[str, Any]:
    guild_id = int(guild_id)
    with transaction(DB_PATH, schema, "antinuke_config", write=False) as db:
        settings = _read(db, guild_id)
    with _lock:
        if len(_cache) >= 4096:
            _cache.pop(next(iter(_cache)))
        _cache[guild_id] = (time.monotonic() + CACHE_SECONDS, settings)
    return copy.deepcopy(settings)


def _number(value, low: int, high: int, de: str, en: str) -> int:
    if type(value) is not int or not low <= value <= high:
        raise AntinukeError(f"{de}: Bitte {low} bis {high} angeben.", f"{en}: Please enter {low} to {high}.")
    return value


def _ids(values, known) -> list[int]:
    if not isinstance(values, (list, tuple)):
        raise AntinukeError("Bitte eine Liste senden.", "Please send a list.")
    found = []
    for value in values:
        if isinstance(value, bool) or not str(value).isdigit() or not 0 < int(value) < 2 ** 63:
            raise AntinukeError("Diese Discord-ID ist ungültig.", "This Discord ID is not valid.")
        if int(value) not in found:
            found.append(int(value))
    if len(found) > max(MAX_TRUSTED, len(known)):
        raise AntinukeError(f"Höchstens {MAX_TRUSTED} Personen sind möglich.", f"Up to {MAX_TRUSTED} people are possible.")
    return found


def merge(before: dict[str, Any], patch: dict[str, Any]) -> dict[str, Any]:
    """The settings after one change. Refuses what makes no sense, corrects nothing."""
    after = copy.deepcopy(before)
    if patch.keys() - {"enabled", "response", "restore", "preset", "areas", "exceptions", "trusted"}:
        raise AntinukeError("Diese Einstellung gibt es nicht.", "This setting does not exist.")
    for key in ("enabled", "restore"):
        if key in patch:
            if type(patch[key]) is not bool:
                raise AntinukeError("Bitte An oder Aus senden.", "Please send on or off.")
            after[key] = patch[key]
    if "response" in patch:
        if patch["response"] not in RESPONSES:
            raise AntinukeError("Diese Maßnahme gibt es nicht.", "This action does not exist.")
        after["response"] = patch["response"]
    if "preset" in patch:
        if patch["preset"] not in PRESETS:
            raise AntinukeError("Diese Stufe gibt es nicht.", "This level does not exist.")
        for key, limit in preset_limits(patch["preset"]).items():
            after["areas"][key]["limit"] = limit[0] if limit else None
            if limit:
                after["areas"][key]["window"] = limit[1]
    areas = patch.get("areas", {})
    if not isinstance(areas, dict):
        raise AntinukeError("Die Schutzbereiche sind ungültig.", "The protected areas are not valid.")
    for key, change in areas.items():
        if key not in AREAS or not isinstance(change, dict) or change.keys() - {"enabled", "limit", "window"}:
            raise AntinukeError("Diesen Schutzbereich gibt es nicht.", "This protected area does not exist.")
        area, (de, en, *_rest) = after["areas"][key], AREAS[key]
        if "enabled" in change:
            if type(change["enabled"]) is not bool:
                raise AntinukeError("Bitte An oder Aus senden.", "Please send on or off.")
            area["enabled"] = change["enabled"]
        if "limit" in change:
            area["limit"] = None if change["limit"] is None else _number(change["limit"], 0, MAX_LIMIT, de, en)
        if "window" in change:
            area["window"] = _number(change["window"], 1, MAX_WINDOW, de, en)
    if "trusted" in patch:
        after["trusted"] = _ids(patch["trusted"], before["trusted"])
    people = patch.get("exceptions", {})
    if not isinstance(people, dict):
        raise AntinukeError("Die Ausnahmen sind ungültig.", "The exceptions are not valid.")
    for user_id, allowed in people.items():
        (number,) = _ids([user_id], ())
        if allowed is None:
            after["exceptions"].pop(number, None)
            continue
        if not isinstance(allowed, (list, tuple, set)) or set(allowed) - set(AREAS):
            raise AntinukeError("Diesen Schutzbereich gibt es nicht.", "This protected area does not exist.")
        after["exceptions"][number] = set(allowed)
    if len(after["exceptions"]) > max(MAX_TRUSTED, len(before["exceptions"])):
        raise AntinukeError(f"Höchstens {MAX_TRUSTED} Personen sind möglich.", f"Up to {MAX_TRUSTED} people are possible.")
    return after


def save(guild_id: int, patch: dict[str, Any], *, allow=None) -> tuple[dict[str, Any], dict[str, Any]]:
    """One transaction. ``allow(before, after)`` may refuse with what is stored right now."""
    guild_id = int(guild_id)
    with transaction(DB_PATH, schema, "antinuke_config") as db:
        before = _read(db, guild_id)
        after = merge(before, patch)
        if allow:
            allow(before, after)
        db.execute("INSERT INTO antinuke (guild_id,status) VALUES (?,?) ON CONFLICT(guild_id) DO UPDATE SET status=excluded.status", (guild_id, int(after["enabled"])))
        db.execute("INSERT INTO antinuke_config (guild_id,response,restore,updated_at) VALUES (?,?,?,?) ON CONFLICT(guild_id) DO UPDATE SET"
                   " response=excluded.response, restore=excluded.restore, updated_at=excluded.updated_at", (guild_id, after["response"], int(after["restore"]), time.time()))
        for key, area in after["areas"].items():
            # A switch or limit that moved starts counting from zero.
            if area == before["areas"][key] and after["enabled"] == before["enabled"]:
                continue
            db.execute("INSERT INTO antinuke_modules (guild_id,action,enabled) VALUES (?,?,?) ON CONFLICT(guild_id,action) DO UPDATE SET enabled=excluded.enabled",
                       (guild_id, key, int(area["enabled"])))
            db.execute("INSERT INTO antinuke_thresholds (guild_id,action,advanced,action_limit,window_seconds,revision) VALUES (?,?,?,?,?,1)"
                       " ON CONFLICT(guild_id,action) DO UPDATE SET advanced=excluded.advanced, action_limit=excluded.action_limit,"
                       " window_seconds=excluded.window_seconds, revision=antinuke_thresholds.revision+1",
                       (guild_id, key, int(area["limit"] is not None), area["limit"] if area["limit"] is not None else nuke_thresholds.DEFAULTS["limit"], area["window"]))
        for user_id in before["exceptions"].keys() - after["exceptions"].keys():
            db.execute("DELETE FROM whitelisted_users WHERE guild_id=? AND user_id=?", (guild_id, user_id))
        for user_id, allowed in after["exceptions"].items():
            if before["exceptions"].get(user_id) != allowed:
                db.execute(f"INSERT INTO whitelisted_users (guild_id,user_id,{','.join(AREAS)}) VALUES (?,?,{','.join('?' * len(AREAS))})"
                           f" ON CONFLICT(guild_id,user_id) DO UPDATE SET {','.join(f'{key}=excluded.{key}' for key in AREAS)}",
                           (guild_id, user_id, *(int(key in allowed) for key in AREAS)))
        if after["trusted"] != before["trusted"]:
            db.execute("DELETE FROM extraowners WHERE guild_id=?", (guild_id,))
            db.executemany("INSERT OR IGNORE INTO extraowners (guild_id,owner_id) VALUES (?,?)", [(guild_id, user_id) for user_id in after["trusted"]])
        after = _read(db, guild_id)
    forget(guild_id)
    return before, after


def weakens(before: dict[str, Any], after: dict[str, Any]) -> list[str]:
    """Every way in which a change protects less than before."""
    found = []
    if before["enabled"] and not after["enabled"]:
        found.append("off")
    if any(allowed - before["exceptions"].get(user, set()) for user, allowed in after["exceptions"].items()):
        found.append("exceptions")
    if set(after["trusted"]) != set(before["trusted"]):
        found.append("trusted")
    if not before["enabled"]:
        return found
    if RESPONSES.index(after["response"]) > RESPONSES.index(before["response"]):
        found.append("response")
    if before["restore"] and not after["restore"]:
        found.append("restore")
    for key, old in before["areas"].items():
        new = after["areas"][key]
        if not old["enabled"]:
            continue
        # A rate is weaker when more is allowed, or when it is forgotten sooner.
        looser = new["limit"] is not None and (old["limit"] is None or new["limit"] > old["limit"] or new["window"] < old["window"])
        if not new["enabled"] or looser:
            found.append("areas")
            break
    return found

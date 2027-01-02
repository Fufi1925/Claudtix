"""Auto roles: which roles new members and new bots receive, and who still waits.

The table ``autorole`` is as old as the module. ``config`` holds everything that
came later, so rules from before keep working. Storage functions are
synchronous; callers use asyncio.to_thread.
"""
from __future__ import annotations

import json
import time
from datetime import date, datetime, timedelta, timezone
from typing import Any

from utils import community_cards as cards
from utils.role_id_lists import parse_role_ids

DB_PATH = "db/autorole.db"
GROUPS = ("humans", "bots")
MAX_ROLES, MAX_EXEMPT, MAX_DELAY, MAX_AGE = 3, 50, 86400, 365
HISTORY_DAYS = 30
DEFAULTS: dict[str, Any] = {
    "humans_enabled": True, "bots_enabled": True,
    "delay": 0,                 # Seconds between joining and the roles.
    "min_account_days": 0,      # Younger accounts receive nothing. Never applies to bots.
    "wait_for_rules": False,    # Wait until somebody accepted the server rules in Discord.
    "exempt_users": [],
    "log_channel_id": None, "log_given": True, "log_failed": True,
    "retry": True,              # Try again when Discord itself had a problem.
}
_FLAGS = ("humans_enabled", "bots_enabled", "wait_for_rules", "log_given", "log_failed", "retry")


class AutoroleError(ValueError):
    """A value the server team can correct. Both languages are shown as they are."""

    def __init__(self, de: str, en: str, code: str = "invalid"):
        super().__init__(de)
        self.de, self.en, self.code = de, en, code


def _schema(db) -> None:
    db.execute("CREATE TABLE IF NOT EXISTS autorole (guild_id INTEGER PRIMARY KEY, bots TEXT NOT NULL DEFAULT '[]',"
               " humans TEXT NOT NULL DEFAULT '[]', config TEXT)")
    if "config" not in {row[1] for row in db.execute("PRAGMA table_info(autorole)")}:
        db.execute("ALTER TABLE autorole ADD COLUMN config TEXT")
    db.execute("CREATE TABLE IF NOT EXISTS autorole_days (guild_id INTEGER NOT NULL, day TEXT NOT NULL, given INTEGER NOT NULL DEFAULT 0,"
               " failed INTEGER NOT NULL DEFAULT 0, error TEXT, PRIMARY KEY (guild_id, day))")
    # Only people who still wait. A row disappears with its last role. due NULL: waits for the server rules.
    db.execute("CREATE TABLE IF NOT EXISTS autorole_queue (guild_id INTEGER NOT NULL, user_id INTEGER NOT NULL, due REAL,"
               " attempts INTEGER NOT NULL DEFAULT 0, roles TEXT, PRIMARY KEY (guild_id, user_id))")


def connect(*, write=True):
    return cards.transaction(DB_PATH, _schema, "autorole_queue", write=write)


def _ids(raw) -> list[int]:
    try:
        return parse_role_ids(raw)
    except ValueError:
        return []


def _clean(key: str, value: Any) -> Any:
    if key in _FLAGS:
        if type(value) is not bool:
            raise AutoroleError("Sende An oder Aus.", "Send on or off.")
        return value
    if key == "delay":
        if type(value) is not int or not 0 <= value <= MAX_DELAY:
            raise AutoroleError("Die Wartezeit liegt zwischen 0 Sekunden und 24 Stunden.", "The delay is between 0 seconds and 24 hours.")
        return value
    if key == "min_account_days":
        if type(value) is not int or not 0 <= value <= MAX_AGE:
            raise AutoroleError("Das Mindestalter liegt zwischen 0 und 365 Tagen.", "The minimum age is between 0 and 365 days.")
        return value
    if key == "log_channel_id":
        if value in (None, ""):
            return None
        if not str(value).isdigit():
            raise AutoroleError("Wähle einen Kanal aus der Liste.", "Choose a channel from the list.")
        return str(value)
    if not isinstance(value, list) or any(not str(item).isdigit() for item in value):
        raise AutoroleError("Wähle Mitglieder aus der Liste.", "Choose members from the list.")
    value = list(dict.fromkeys(map(str, value)))
    if len(value) > MAX_EXEMPT:
        raise AutoroleError(f"Höchstens {MAX_EXEMPT} Ausnahmen sind möglich.", f"Up to {MAX_EXEMPT} exceptions are possible.")
    return value


def _read(row) -> dict[str, Any]:
    """Damaged values fall back to their default and never stop the others."""
    result = {"bots": _ids(row[0]) if row else [], "humans": _ids(row[1]) if row else [], **DEFAULTS, "exempt_users": []}
    try:
        config = json.loads(row[2] or "{}") if row else {}
    except (TypeError, ValueError):
        config = {}
    config = config if isinstance(config, dict) else {}
    for key in DEFAULTS:
        if key in config:
            try:
                result[key] = _clean(key, config[key])
            except AutoroleError:
                pass
    # Servers that emptied their lists on purpose are not greeted as new again.
    result["configured"] = bool(result["humans"] or result["bots"] or config.get("ready"))
    return result


def _row(db, guild_id):
    return db.execute("SELECT bots,humans,config FROM autorole WHERE guild_id=?", (guild_id,)).fetchone()


def load(guild_id: int) -> dict[str, Any]:
    with connect(write=False) as db:
        return _read(_row(db, guild_id))


def clean_roles(value: Any, before: list[int]) -> list[int]:
    """At most three. Longer lists from before the limit may stay or shrink, never grow."""
    if not isinstance(value, list) or any(isinstance(item, bool) or not str(item).isdigit() for item in value):
        raise AutoroleError("Wähle Rollen aus der Liste.", "Choose roles from the list.")
    roles = [int(item) for item in value]
    if len(set(roles)) != len(roles):
        raise AutoroleError("Jede Rolle darf nur einmal vorkommen.", "Each role can only appear once.", "duplicate")
    if len(roles) > MAX_ROLES and not set(roles) <= set(before):
        raise AutoroleError(f"Höchstens {MAX_ROLES} Rollen sind möglich.", f"Up to {MAX_ROLES} roles are possible.", "too_many")
    return roles


def merge(before: dict[str, Any], patch: dict[str, Any]) -> dict[str, Any]:
    """Check one change. Unknown fields are ignored."""
    result = dict(before)
    for key, value in patch.items():
        if key in GROUPS:
            result[key] = clean_roles(value, before[key])
        elif key in DEFAULTS:
            result[key] = _clean(key, value)
    return result


def save(guild_id: int, patch: dict[str, Any]) -> dict[str, Any]:
    """Change only what was sent."""
    with connect() as db:
        result = merge(_read(_row(db, guild_id)), patch)
        db.execute("INSERT INTO autorole (guild_id,bots,humans,config) VALUES (?,?,?,?) ON CONFLICT(guild_id) DO UPDATE SET"
                   " bots=excluded.bots, humans=excluded.humans, config=excluded.config",
                   (guild_id, json.dumps(result["bots"]), json.dumps(result["humans"]),
                    json.dumps({"ready": True, **{key: result[key] for key in DEFAULTS}})))
        return {**result, "configured": True}


# ── Waiting members ─────────────────────────────────────────────────


def waiting(guild_id: int | None = None) -> dict[tuple[int, int], dict[str, Any]]:
    with connect(write=False) as db:
        rows = db.execute("SELECT guild_id,user_id,due,attempts,roles FROM autorole_queue" + (" WHERE guild_id=?" if guild_id is not None else ""),
                          (guild_id,) if guild_id is not None else ()).fetchall()
    return {(int(row[0]), int(row[1])): {"due": row[2], "attempts": int(row[3]), "roles": _ids(row[4]) or None} for row in rows}


def wait(guild_id: int, user_id: int, entry: dict[str, Any]) -> None:
    with connect() as db:
        db.execute("INSERT OR REPLACE INTO autorole_queue (guild_id,user_id,due,attempts,roles) VALUES (?,?,?,?,?)",
                   (guild_id, user_id, entry["due"], entry["attempts"], json.dumps(entry["roles"]) if entry["roles"] else None))


def forget(guild_id: int, user_id: int) -> None:
    with connect() as db:
        db.execute("DELETE FROM autorole_queue WHERE guild_id=? AND user_id=?", (guild_id, user_id))


# ── Numbers ─────────────────────────────────────────────────────────


def today() -> date:
    return datetime.now(timezone.utc).date()


def count(guild_id: int, given: int, failed: int, error: str | None = None) -> None:
    """Numbers per day. They do not say who joined."""
    with connect() as db:
        db.execute("INSERT INTO autorole_days (guild_id,day,given,failed,error) VALUES (?,?,?,?,?) ON CONFLICT(guild_id,day) DO UPDATE SET"
                   " given=given+excluded.given, failed=failed+excluded.failed, error=COALESCE(excluded.error,error)",
                   (guild_id, today().isoformat(), given, failed, error))


def history(guild_id: int) -> dict[str, Any]:
    first = today() - timedelta(days=HISTORY_DAYS - 1)
    with connect(write=False) as db:
        rows = {row[0]: row for row in db.execute("SELECT day,given,failed,error FROM autorole_days WHERE guild_id=? AND day>=?",
                                                  (guild_id, first.isoformat()))}
    days = [(first + timedelta(days=index)).isoformat() for index in range(HISTORY_DAYS)]
    return {"days": [{"day": day, "given": rows[day][1] if day in rows else 0, "failed": rows[day][2] if day in rows else 0} for day in days],
            "given": sum(row[1] for row in rows.values()), "failed": sum(row[2] for row in rows.values()),
            "last_error": next((rows[day][3] for day in reversed(days) if day in rows and rows[day][3]), None)}


def purge(now: float | None = None) -> None:
    """Old numbers, and entries nobody works on any more because the bot left the server."""
    with connect() as db:
        db.execute("DELETE FROM autorole_days WHERE day<?", ((today() - timedelta(days=HISTORY_DAYS)).isoformat(),))
        db.execute("DELETE FROM autorole_queue WHERE due IS NOT NULL AND due<?", ((now or time.time()) - HISTORY_DAYS * 86400,))

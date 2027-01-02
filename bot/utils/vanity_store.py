"""Vanity roles: rules, who holds a role because of them, and what happened.

A rule connects a text in a member's Discord status with a role. Storage
functions are synchronous; callers use asyncio.to_thread. Every write is one
short transaction, because the whole file is stored as one record.
"""
from __future__ import annotations

import json
import re
import time
from typing import Any

from utils import community_cards as cards

DB_PATH = "db/vanity.db"
MAX_RULES, MAX_EXEMPT, MAX_TRIGGER, MAX_DELAY = 20, 50, 60, 1440
HISTORY_DAYS = 30
# invite: the text has to look like an invite. text: the word alone is enough.
MATCHES = ("invite", "text")
DEFAULTS: dict[str, Any] = {
    "log_granted": True, "log_removed": True, "exempt_roles": [], "exempt_users": [],
    # Minutes the text has to be gone before the role is taken away.
    "remove_after": 1,
    # Give the role again after somebody took it away by hand.
    "restore": False,
}
KINDS = ("granted", "removed")

_PREFIX = re.compile(r"^(?:https?://)?(?:www\.)?(?:discord(?:app)?\.com/invite/|discord\.gg/|\.?gg/|/)", re.I)
_INVITE = r"(?:^|[^\w./-])(?:https?://)?(?:www\.)?(?:discord(?:app)?\.com/invite|discord\.gg|\.?gg)?/"
_WORD = r"(?:^|[^\w/.])"


class VanityError(ValueError):
    """A value the server team can correct. Both languages are shown as they are."""

    def __init__(self, de: str, en: str, code: str = "invalid"):
        super().__init__(de)
        self.de, self.en, self.code = de, en, code


# ── What a status says ──────────────────────────────────────────────


def normalise_trigger(text: str) -> str:
    """`.gg/MeinServer`, `https://discord.gg/meinserver` and `meinserver` are one rule."""
    value = " ".join(str(text or "").replace("\x00", "").split()).lower()
    return _PREFIX.sub("", value, count=1).split("?")[0].split("/")[0].strip()


def status_text(member) -> str:
    """Everything the member's presence says, in lower case."""
    parts = []
    for activity in getattr(member, "activities", None) or ():
        for attribute in ("name", "state", "details"):
            value = getattr(activity, attribute, None)
            if isinstance(value, str) and value:
                parts.append(value)
    return " ".join(dict.fromkeys(parts)).lower()


def presence_known(member) -> bool:
    """Offline and invisible members have no readable status. That is not an empty one."""
    return str(getattr(member, "status", "offline")) not in ("offline", "invisible")


def matches(trigger: str, text: str, match: str = "text") -> bool:
    """Never inside a longer word: `gg` does not match "gaming"."""
    trigger = normalise_trigger(trigger)
    if not trigger or not text:
        return False
    text, end = str(text).lower(), re.escape(trigger) + r"(?![\w-])"
    return bool(re.search(_INVITE + end, text) or match == "text" and re.search(_WORD + end, text))


# ── Schema ──────────────────────────────────────────────────────────


def _schema(db) -> None:
    db.execute("CREATE TABLE IF NOT EXISTS vanity_roles (guild_id INTEGER NOT NULL, vanity TEXT NOT NULL, role_id INTEGER NOT NULL,"
               " log_channel_id INTEGER, current_status TEXT, enabled INTEGER DEFAULT 1, created_at REAL, granted_total INTEGER DEFAULT 0,"
               " removed_total INTEGER DEFAULT 0, config TEXT, PRIMARY KEY (guild_id, vanity))")
    columns = {row[1] for row in db.execute("PRAGMA table_info(vanity_roles)")}
    for name, kind in (("enabled", "INTEGER DEFAULT 1"), ("created_at", "REAL"), ("granted_total", "INTEGER DEFAULT 0"),
                       ("removed_total", "INTEGER DEFAULT 0"), ("config", "TEXT")):
        if name not in columns:
            db.execute(f"ALTER TABLE vanity_roles ADD COLUMN {name} {kind}")
    if any(row[1] == "log_channel_id" and row[3] for row in db.execute("PRAGMA table_info(vanity_roles)")):
        # The oldest servers were created with a mandatory log channel.
        names = "guild_id,vanity,role_id,log_channel_id,current_status,enabled,created_at,granted_total,removed_total,config"
        db.execute("ALTER TABLE vanity_roles RENAME TO vanity_roles_old")
        db.execute("CREATE TABLE vanity_roles (guild_id INTEGER NOT NULL, vanity TEXT NOT NULL, role_id INTEGER NOT NULL,"
                   " log_channel_id INTEGER, current_status TEXT, enabled INTEGER DEFAULT 1, created_at REAL, granted_total INTEGER DEFAULT 0,"
                   " removed_total INTEGER DEFAULT 0, config TEXT, PRIMARY KEY (guild_id, vanity))")
        db.execute(f"INSERT OR IGNORE INTO vanity_roles ({names}) SELECT {names} FROM vanity_roles_old WHERE guild_id IS NOT NULL")
        db.execute("DROP TABLE vanity_roles_old")
    db.execute("CREATE TABLE IF NOT EXISTS vanity_holders (guild_id INTEGER NOT NULL, vanity TEXT NOT NULL, user_id INTEGER NOT NULL,"
               " since REAL NOT NULL, state TEXT NOT NULL DEFAULT 'granted', PRIMARY KEY (guild_id, vanity, user_id))")
    if "state" not in {row[1] for row in db.execute("PRAGMA table_info(vanity_holders)")}:
        db.execute("ALTER TABLE vanity_holders ADD COLUMN state TEXT NOT NULL DEFAULT 'granted'")
    db.execute("CREATE TABLE IF NOT EXISTS vanity_events (id INTEGER PRIMARY KEY AUTOINCREMENT, guild_id INTEGER NOT NULL,"
               " vanity TEXT NOT NULL, user_id INTEGER, kind TEXT NOT NULL, error TEXT, created_at INTEGER NOT NULL)")
    db.execute("CREATE INDEX IF NOT EXISTS vanity_events_guild ON vanity_events(guild_id, created_at)")
    db.execute("CREATE TABLE IF NOT EXISTS vanity_settings (guild_id INTEGER PRIMARY KEY, config TEXT NOT NULL)")


def connect(*, write=True):
    return cards.transaction(DB_PATH, _schema, "vanity_settings", write=write)


# ── Rules ───────────────────────────────────────────────────────────


def _object(raw) -> dict:
    try:
        value = json.loads(raw or "{}")
    except (TypeError, ValueError):
        value = {}
    return value if isinstance(value, dict) else {}


_RULE = ("SELECT guild_id,vanity,role_id,log_channel_id,COALESCE(enabled,1),created_at,COALESCE(granted_total,0),"
         "COALESCE(removed_total,0),config FROM vanity_roles")


def _rule(row) -> dict[str, Any]:
    config = _object(row[8])
    return {"guild_id": int(row[0]), "vanity": row[1], "role_id": int(row[2]), "log_channel_id": int(row[3]) if row[3] else None,
            "enabled": bool(row[4]), "created_at": float(row[5] or 0), "granted_total": int(row[6]), "removed_total": int(row[7]),
            # Rules from before this option existed also counted the bare word.
            "match": config.get("match") if config.get("match") in MATCHES else "text", "ending": config.get("ending") is True}


def _rules(db, guild_id=None) -> list[dict]:
    rows = db.execute(_RULE + (" WHERE guild_id=?" if guild_id is not None else "") + " ORDER BY COALESCE(created_at,0), vanity",
                      (guild_id,) if guild_id is not None else ()).fetchall()
    return [_rule(row) for row in rows]


def list_rules(guild_id: int) -> list[dict]:
    with connect(write=False) as db:
        return [rule for rule in _rules(db, guild_id) if not rule["ending"]]


def save_rule(guild_id: int, trigger: str, patch: dict, *, previous: str | None = None) -> tuple[dict, bool]:
    """Create or change one rule. Only the sent fields change. Returns the rule and whether it is new."""
    trigger = normalise_trigger(trigger)
    if not trigger:
        raise VanityError("Gib deinen Einladungslink oder den Text ein, den Mitglieder im Status tragen sollen.",
                          "Enter your invite link or the text members should have in their status.", "trigger_missing")
    if len(trigger) > MAX_TRIGGER:
        raise VanityError(f"Der Text darf höchstens {MAX_TRIGGER} Zeichen lang sein.", f"The text can be up to {MAX_TRIGGER} characters long.")
    if patch.get("match", "text") not in MATCHES:
        raise VanityError("Wähle, wie der Text im Status stehen muss.", "Choose how the text has to appear in the status.")
    with connect() as db:
        rules = {rule["vanity"]: rule for rule in _rules(db, guild_id)}
        old = normalise_trigger(previous) if previous else trigger
        current = rules.get(old)
        if previous and current is None:
            raise VanityError("Diese Regel gibt es nicht mehr.", "This rule no longer exists.", "rule_missing")
        if trigger != old and trigger in rules:
            raise VanityError("Für diesen Text gibt es schon eine Regel.", "There is already a rule for this text.", "rule_exists")
        if current is None and sum(not rule["ending"] for rule in rules.values()) >= MAX_RULES:
            raise VanityError(f"Höchstens {MAX_RULES} Regeln sind möglich.", f"Up to {MAX_RULES} rules are possible.", "too_many")
        new = current is None
        rule = current or {"role_id": None, "log_channel_id": None, "enabled": True, "created_at": time.time(), "match": "invite"}
        rule = {**rule, **{key: patch[key] for key in ("role_id", "log_channel_id", "enabled", "match") if key in patch}}
        if not rule["role_id"]:
            raise VanityError("Wähle eine Rolle.", "Choose a role.", "role_missing")
        if current and trigger != old:
            # The same people keep their role under the corrected text.
            for table in ("vanity_roles", "vanity_holders", "vanity_events"):
                db.execute(f"UPDATE {table} SET vanity=? WHERE guild_id=? AND vanity=?", (trigger, guild_id, old))
        if current and int(rule["role_id"]) != current["role_id"]:
            # These people hold the former role. Who still qualifies receives the new one.
            db.execute("DELETE FROM vanity_holders WHERE guild_id=? AND vanity=?", (guild_id, trigger))
        db.execute("INSERT INTO vanity_roles (guild_id,vanity,role_id,log_channel_id,enabled,created_at,config) VALUES (?,?,?,?,?,?,?)"
                   " ON CONFLICT(guild_id,vanity) DO UPDATE SET role_id=excluded.role_id, log_channel_id=excluded.log_channel_id,"
                   " enabled=excluded.enabled, config=excluded.config",
                   (guild_id, trigger, int(rule["role_id"]), int(rule["log_channel_id"]) if rule["log_channel_id"] else None,
                    int(bool(rule["enabled"])), rule["created_at"] or time.time(), json.dumps({"match": rule["match"]})))
        return next(rule for rule in _rules(db, guild_id) if rule["vanity"] == trigger), new


def end_rule(guild_id: int, trigger: str, *, take_back: bool) -> bool:
    """Delete a rule. With take_back it stays until the bot collected its roles."""
    trigger = normalise_trigger(trigger)
    with connect() as db:
        rule = next((rule for rule in _rules(db, guild_id) if rule["vanity"] == trigger), None)
        if rule is None:
            return False
        if take_back and db.execute("SELECT 1 FROM vanity_holders WHERE guild_id=? AND vanity=? AND state='granted'", (guild_id, trigger)).fetchone():
            db.execute("UPDATE vanity_roles SET enabled=0, config=? WHERE guild_id=? AND vanity=?",
                       (json.dumps({"match": rule["match"], "ending": True}), guild_id, trigger))
        else:
            for table in ("vanity_roles", "vanity_holders"):
                db.execute(f"DELETE FROM {table} WHERE guild_id=? AND vanity=?", (guild_id, trigger))
        return True


def set_log_channel(guild_id: int, channel_id: int | None) -> None:
    with connect() as db:
        db.execute("UPDATE vanity_roles SET log_channel_id=? WHERE guild_id=?", (channel_id, guild_id))


# ── Settings ────────────────────────────────────────────────────────


def _settings(raw) -> dict[str, Any]:
    raw = _object(raw)
    result = {**DEFAULTS, "granted": cards.stored(raw.get("granted")), "removed": cards.stored(raw.get("removed"))}
    for key in DEFAULTS:
        if key in raw:
            try:
                result[key] = _clean_setting(key, raw[key])
            except VanityError:
                pass
    return result


def _clean_setting(key: str, value: Any) -> Any:
    if key in ("log_granted", "log_removed", "restore"):
        if type(value) is not bool:
            raise VanityError("Sende An oder Aus.", "Send on or off.")
        return value
    if key == "remove_after":
        if type(value) is not int or not 0 <= value <= MAX_DELAY:
            raise VanityError("Die Wartezeit liegt zwischen 0 und 1440 Minuten.", "The wait is between 0 and 1440 minutes.")
        return value
    if not isinstance(value, list) or any(not str(item).isdigit() for item in value):
        raise VanityError("Wähle Rollen und Mitglieder aus der Liste.", "Choose roles and members from the list.")
    value = list(dict.fromkeys(map(str, value)))
    if len(value) > MAX_EXEMPT:
        raise VanityError(f"Höchstens {MAX_EXEMPT} Einträge sind möglich.", f"Up to {MAX_EXEMPT} entries are possible.")
    return value


def clean_settings(patch: dict) -> dict[str, Any]:
    """Check one change. Unknown fields are ignored."""
    result = {key: _clean_setting(key, value) for key, value in patch.items() if key in DEFAULTS}
    for kind in KINDS:
        if kind in patch:
            if not isinstance(patch[kind], dict):
                raise VanityError("Die Nachricht ist ungültig.", "The message is invalid.")
            result[kind] = cards.clean(patch[kind])
    return result


def merge_settings(settings: dict, patch: dict) -> dict[str, Any]:
    clean = clean_settings(patch)
    return {**settings, **{key: {**settings[key], **value} if key in KINDS else value for key, value in clean.items()}}


def load_settings(guild_id: int) -> dict[str, Any]:
    with connect(write=False) as db:
        row = db.execute("SELECT config FROM vanity_settings WHERE guild_id=?", (guild_id,)).fetchone()
        return _settings(row[0] if row else None)


def save_settings(guild_id: int, patch: dict) -> dict[str, Any]:
    with connect() as db:
        row = db.execute("SELECT config FROM vanity_settings WHERE guild_id=?", (guild_id,)).fetchone()
        settings = merge_settings(_settings(row[0] if row else None), patch)
        db.execute("INSERT OR REPLACE INTO vanity_settings (guild_id,config) VALUES (?,?)", (guild_id, json.dumps(settings)))
        return settings


def reset_settings(guild_id: int, scope: str) -> dict[str, Any]:
    """Back to the defaults: one message or every advanced setting. Rules and people stay."""
    if scope == "all":
        with connect() as db:
            db.execute("DELETE FROM vanity_settings WHERE guild_id=?", (guild_id,))
        return _settings(None)
    if scope not in KINDS:
        raise VanityError("Wähle, was zurückgesetzt werden soll.", "Choose what to reset.")
    return save_settings(guild_id, {scope: dict(cards.CARD)})


# ── People and history ──────────────────────────────────────────────


def snapshot(guild_id: int | None = None) -> dict[int, dict[str, Any]]:
    """Everything the running bot keeps in memory, for one server or all of them."""
    with connect(write=False) as db:
        rules = _rules(db, guild_id)
        where, values = ("WHERE guild_id=?", (guild_id,)) if guild_id is not None else ("", ())
        people = db.execute(f"SELECT guild_id,vanity,user_id,state FROM vanity_holders {where}", values).fetchall()
        settings = dict(db.execute(f"SELECT guild_id,config FROM vanity_settings {where}", values).fetchall())
    result: dict[int, dict[str, Any]] = {}
    for rule in rules:
        entry = result.setdefault(rule["guild_id"], {"rules": [], "holders": {}, "settings": _settings(settings.get(rule["guild_id"]))})
        entry["rules"].append(rule)
        entry["holders"][rule["vanity"]] = {}
    for gid, vanity, user_id, state in people:
        if vanity in result.get(int(gid), {"holders": {}})["holders"]:
            result[int(gid)]["holders"][vanity][int(user_id)] = state
    return result


def commit(guild_id: int, *, states=(), gone=(), events=(), now: float | None = None) -> None:
    """One transaction for a whole batch of finished changes."""
    now = time.time() if now is None else now
    with connect() as db:
        db.executemany("INSERT INTO vanity_holders (guild_id,vanity,user_id,since,state) VALUES (?,?,?,?,?)"
                       " ON CONFLICT(guild_id,vanity,user_id) DO UPDATE SET state=excluded.state",
                       [(guild_id, vanity, user_id, now, state) for vanity, user_id, state in states])
        db.executemany("DELETE FROM vanity_holders WHERE guild_id=? AND vanity=? AND user_id=?",
                       [(guild_id, vanity, user_id) for vanity, user_id in gone])
        db.executemany("INSERT INTO vanity_events (guild_id,vanity,user_id,kind,error,created_at) VALUES (?,?,?,?,?,?)",
                       [(guild_id, vanity, user_id, kind, error, int(now)) for vanity, user_id, kind, error in events])
        for kind in KINDS:
            for vanity in {event[0] for event in events if event[2] == kind}:
                count = sum(event[0] == vanity and event[2] == kind for event in events)
                db.execute(f"UPDATE vanity_roles SET {kind}_total=COALESCE({kind}_total,0)+? WHERE guild_id=? AND vanity=?", (count, guild_id, vanity))


def finish_ending(guild_id: int, trigger: str) -> None:
    with connect() as db:
        for table in ("vanity_roles", "vanity_holders"):
            db.execute(f"DELETE FROM {table} WHERE guild_id=? AND vanity=?", (guild_id, trigger))


def holders(guild_id: int, trigger: str) -> list[dict]:
    with connect(write=False) as db:
        return [{"user_id": int(row[0]), "since": float(row[1]), "state": row[2]} for row in db.execute(
            "SELECT user_id,since,state FROM vanity_holders WHERE guild_id=? AND vanity=? AND state IN ('granted','manual') ORDER BY since DESC",
            (guild_id, normalise_trigger(trigger)))]


def holder_counts(guild_id: int) -> dict[str, int]:
    with connect(write=False) as db:
        return {row[0]: int(row[1]) for row in db.execute(
            "SELECT vanity,COUNT(*) FROM vanity_holders WHERE guild_id=? AND state IN ('granted','manual') GROUP BY vanity", (guild_id,))}


def history(guild_id: int, limit: int = 20, now: int | None = None) -> dict[str, Any]:
    now = int(time.time()) if now is None else now
    with connect(write=False) as db:
        rows = db.execute("SELECT id,vanity,user_id,kind,error,created_at FROM vanity_events WHERE guild_id=? ORDER BY created_at DESC, id DESC LIMIT ?",
                          (guild_id, limit)).fetchall()
        recent = db.execute("SELECT kind,created_at FROM vanity_events WHERE guild_id=? AND created_at>?", (guild_id, now - HISTORY_DAYS * 86400)).fetchall()
        first = db.execute("SELECT MIN(created_at) FROM vanity_events WHERE guild_id=?", (guild_id,)).fetchone()[0]
    days = {kind: [0] * HISTORY_DAYS for kind in KINDS}
    for kind, moment in recent:
        if kind in days:
            days[kind][HISTORY_DAYS - 1 - min(HISTORY_DAYS - 1, max(0, (now - moment) // 86400))] += 1
    return {"events": [dict(zip(("id", "vanity", "user_id", "kind", "error", "at"), row)) for row in rows],
            "days": days, "granted": sum(days["granted"]), "removed": sum(days["removed"]), "since": first}


def purge(now: int | None = None) -> int:
    limit = (int(time.time()) if now is None else now) - HISTORY_DAYS * 86400
    with connect(write=False) as db:
        if not db.execute("SELECT 1 FROM vanity_events WHERE created_at<? LIMIT 1", (limit,)).fetchone():
            return 0
    with connect() as db:
        return db.execute("DELETE FROM vanity_events WHERE created_at<?", (limit,)).rowcount

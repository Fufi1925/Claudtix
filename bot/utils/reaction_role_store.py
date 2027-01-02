"""Role panels: one message, its roles and how members pick them.

A panel works with reactions, buttons or a menu. It either owns its message or
adds reactions to one that exists already. Entries from before this table are
adopted on first use: ``reaction_roles`` in this file and ``selfrole_panels`` of
the server setup. Storage functions are synchronous; use asyncio.to_thread.
"""
from __future__ import annotations

from collections import Counter
import json
import os
import re
import secrets
import sqlite3
import time
from typing import Any

from utils import community_cards as cards

DB_PATH = "rr.db"
SELFROLES_DB = "db/selfroles.db"
KINDS = ("reaction", "button", "menu")
MODES = ("multi", "single")
MAX_PANELS, MAX_GATES = 25, 10
LIMITS = {"reaction": 20, "button": 25, "menu": 25}      # What Discord allows on one message.
CARD_KEYS = ("title", "message", "footer", "color", "image", "thumbnail", "embed")
RULES: dict[str, Any] = {
    "mode": "multi",            # single: a new role replaces the former one.
    "max_roles": 0,             # 0: as many as the panel offers.
    "required_roles": [],       # One of them is enough.
    "blocked_roles": [],
    "removable": True,          # Removing the reaction or clicking again takes the role away.
}
CUSTOM = re.compile(r"<(a?):(\w{2,32}):([1-9]\d{14,20})>")


class PanelError(ValueError):
    """A value the server team can correct. Both languages are shown as they are."""

    def __init__(self, de: str, en: str, code: str = "invalid"):
        super().__init__(de)
        self.de, self.en, self.code = de, en, code


def emoji_key(value: Any) -> str:
    """Discord sends the same emoji with and without its variation mark or a new name."""
    text = str(value or "").strip()
    match = CUSTOM.fullmatch(text)
    return match[3] if match else text.replace("\ufe0f", "")


# ── Checking ────────────────────────────────────────────────────────


def _text(value: Any, limit: int) -> str:
    if not isinstance(value, str):
        raise PanelError("Bitte einen Text eingeben.", "Please enter a text.")
    value = " ".join(value.replace("\x00", "").split())
    if len(value) > limit:
        raise PanelError(f"Der Text darf höchstens {limit} Zeichen lang sein.", f"The text can be up to {limit} characters long.")
    return value


def _role_ids(value: Any, limit: int) -> list[str]:
    if not isinstance(value, list) or any(not str(item).isdigit() for item in value):
        raise PanelError("Wähle Rollen aus der Liste.", "Choose roles from the list.")
    value = list(dict.fromkeys(map(str, value)))
    if len(value) > limit:
        raise PanelError(f"Höchstens {limit} Rollen sind möglich.", f"Up to {limit} roles are possible.")
    return value


def _emoji(value: Any) -> str:
    value = str(value or "").strip()
    if value and not CUSTOM.fullmatch(value) and (len(value) > 16 or re.search(r"[\sA-Za-z<>:@]", value)):
        raise PanelError("Wähle genau ein Emoji.", "Choose exactly one emoji.", "emoji")
    return value


def clean_roles(value: Any, kind: str) -> list[dict[str, Any]]:
    if not isinstance(value, list) or any(not isinstance(item, dict) for item in value):
        raise PanelError("Wähle Rollen aus der Liste.", "Choose roles from the list.")
    if not value:
        raise PanelError("Füge mindestens eine Rolle hinzu.", "Add at least one role.", "no_roles")
    if len(value) > LIMITS[kind]:
        raise PanelError(f"Hier sind höchstens {LIMITS[kind]} Rollen möglich.", f"Up to {LIMITS[kind]} roles are possible here.", "too_many")
    rows = []
    for item in value:
        role_id = str(item.get("role_id") or "")
        if not role_id.isdigit():
            raise PanelError("Wähle für jeden Eintrag eine Rolle.", "Choose a role for every entry.")
        style = item.get("style", 2)
        rows.append({"role_id": role_id, "emoji": _emoji(item.get("emoji")), "label": _text(item.get("label") or "", 80),
                     "description": _text(item.get("description") or "", 100), "style": style if type(style) is int and 1 <= style <= 4 else 2})
    if max(Counter(row["role_id"] for row in rows).values()) > 1:
        raise PanelError("Jede Rolle darf nur einmal vorkommen.", "Each role can only appear once.", "duplicate")
    if kind == "reaction":
        if any(not row["emoji"] for row in rows):
            raise PanelError("Jede Rolle braucht ein Emoji.", "Every role needs an emoji.", "emoji")
        if max(Counter(emoji_key(row["emoji"]) for row in rows).values()) > 1:
            raise PanelError("Jedes Emoji darf nur einmal vorkommen.", "Each emoji can only appear once.", "duplicate")
    return rows


def _rule(key: str, value: Any) -> Any:
    if key == "mode":
        if value not in MODES:
            raise PanelError("Wähle, ob mehrere Rollen erlaubt sind.", "Choose whether several roles are allowed.")
        return value
    if key == "max_roles":
        if type(value) is not int or not 0 <= value <= 25:
            raise PanelError("Die Höchstzahl liegt zwischen 0 und 25.", "The maximum is between 0 and 25.")
        return value
    if key == "removable":
        if type(value) is not bool:
            raise PanelError("Sende An oder Aus.", "Send on or off.")
        return value
    return _role_ids(value, MAX_GATES)


def merge(before: dict[str, Any] | None, patch: dict[str, Any]) -> dict[str, Any]:
    """The complete panel after one change. Unknown fields are ignored."""
    panel = dict(before) if before else {
        "panel_id": "", "channel_id": None, "message_id": None, "kind": "button", "own": True, "enabled": True, "gone": False, "created_at": 0.0,
        "name": "", "roles": [], "card": {key: cards.CARD[key] for key in CARD_KEYS}, **RULES}
    kind = patch.get("kind", panel["kind"])
    if kind not in KINDS:
        raise PanelError("Wähle Reaktionen, Buttons oder ein Menü.", "Choose reactions, buttons or a menu.")
    own = panel["own"] if before else patch.get("own", True) is not False
    if not own and kind != "reaction":
        raise PanelError("Auf einer vorhandenen Nachricht gehen nur Reaktionen.", "An existing message only works with reactions.", "kind")
    panel |= {"kind": kind, "own": own}
    if "name" in patch:
        panel["name"] = _text(patch["name"] or "", 80)
    if "enabled" in patch:
        panel["enabled"] = _rule("removable", patch["enabled"])
    for key in RULES:
        if key in patch:
            panel[key] = _rule(key, patch[key])
    if isinstance(patch.get("card"), dict):
        try:
            panel["card"] = {**panel["card"], **cards.clean({key: value for key, value in patch["card"].items() if key in CARD_KEYS}, pictures=("{server.icon}",))}
        except cards.CardError as error:
            raise PanelError(str(error), "The message contains an invalid value. Check colour, links and length.", "card") from None
    panel["roles"] = clean_roles(patch.get("roles", panel["roles"]), kind)
    if set(panel["required_roles"]) & set(panel["blocked_roles"]):
        raise PanelError("Eine Rolle kann nicht zugleich Voraussetzung und Ausschluss sein.", "A role cannot be required and blocked at the same time.", "duplicate")
    return panel


# ── Storage ─────────────────────────────────────────────────────────


def _schema(db) -> None:
    # The former cog and older backups know these two tables.
    db.execute("CREATE TABLE IF NOT EXISTS reaction_roles (guild_id INTEGER, message_id INTEGER, emoji TEXT, role_id INTEGER)")
    db.execute("CREATE TABLE IF NOT EXISTS rr_settings (guild_id INTEGER PRIMARY KEY, dm_enabled INTEGER DEFAULT 1)")
    if "adopted" not in {row[1] for row in db.execute("PRAGMA table_info(reaction_roles)")}:
        db.execute("ALTER TABLE reaction_roles ADD COLUMN adopted INTEGER NOT NULL DEFAULT 0")
    db.execute("CREATE TABLE IF NOT EXISTS reaction_panels (guild_id INTEGER NOT NULL, panel_id TEXT NOT NULL, channel_id INTEGER, message_id INTEGER,"
               " kind TEXT NOT NULL, own INTEGER NOT NULL DEFAULT 1, enabled INTEGER NOT NULL DEFAULT 1, gone INTEGER NOT NULL DEFAULT 0,"
               " created_at REAL NOT NULL, config TEXT NOT NULL, PRIMARY KEY (guild_id, panel_id))")
    db.execute("CREATE UNIQUE INDEX IF NOT EXISTS reaction_panels_message ON reaction_panels(guild_id, message_id)")


def connect(*, write=True):
    return cards.transaction(DB_PATH, _schema, "reaction_panels", write=write)


_COLUMNS = "guild_id,panel_id,channel_id,message_id,kind,own,enabled,gone,created_at,config"


def _panel(row) -> dict[str, Any]:
    try:
        config = json.loads(row[9])
    except (TypeError, ValueError):
        config = {}
    config = config if isinstance(config, dict) else {}
    stored = cards.stored(config.get("card"))
    return {"guild_id": int(row[0]), "panel_id": row[1], "channel_id": int(row[2]) if row[2] else None, "message_id": int(row[3]) if row[3] else None,
            "kind": row[4], "own": bool(row[5]), "enabled": bool(row[6]), "gone": bool(row[7]), "created_at": float(row[8]),
            "name": str(config.get("name") or ""), "roles": list(config.get("roles") or []), "card": {key: stored[key] for key in CARD_KEYS},
            **{key: config.get(key, default) for key, default in RULES.items()}}


def _write(db, guild_id: int, panel: dict[str, Any], *, ignore=False) -> None:
    config = {key: panel[key] for key in ("name", "roles", "card", *RULES)}
    db.execute(f"INSERT OR {'IGNORE' if ignore else 'REPLACE'} INTO reaction_panels ({_COLUMNS}) VALUES (?,?,?,?,?,?,?,?,?,?)",
               (guild_id, panel["panel_id"], panel["channel_id"], panel["message_id"], panel["kind"], int(panel["own"]), int(panel["enabled"]),
                int(panel["gone"]), panel["created_at"], json.dumps(config)))


def _adopt(db) -> None:
    """Former entries become panels once. They stay in their table for an older version."""
    found: dict[tuple[int, int], list[dict]] = {}
    for guild_id, message_id, emoji, role_id in db.execute(
            "SELECT guild_id,message_id,emoji,role_id FROM reaction_roles WHERE adopted=0 AND guild_id IS NOT NULL AND message_id IS NOT NULL ORDER BY rowid").fetchall():
        rows = found.setdefault((int(guild_id), int(message_id)), [])
        if role_id and all(emoji_key(row["emoji"]) != emoji_key(emoji) for row in rows):
            rows.append({"role_id": str(role_id), "emoji": str(emoji), "label": "", "description": "", "style": 2})
    base = {"channel_id": None, "enabled": True, "gone": False, "name": "", "card": {key: cards.CARD[key] for key in CARD_KEYS}, **RULES}
    for (guild_id, message_id), rows in found.items():
        existing = db.execute(f"SELECT {_COLUMNS} FROM reaction_panels WHERE guild_id=? AND message_id=?", (guild_id, message_id)).fetchone()
        if existing:
            # An older version of the bot added to a message that is a panel already.
            panel = _panel(existing)
            known = {emoji_key(row["emoji"]) for row in panel["roles"]}
            panel["roles"] += [row for row in rows if emoji_key(row["emoji"]) not in known]
            _write(db, guild_id, panel)
        elif rows:
            _write(db, guild_id, {**base, "panel_id": secrets.token_hex(6), "message_id": message_id, "kind": "reaction", "own": False,
                                  "created_at": time.time(), "roles": rows})
    db.execute("UPDATE reaction_roles SET adopted=1 WHERE adopted=0")


def _adopt_selfroles(db) -> None:
    """Menus of the server setup lived in a file of their own."""
    if not os.path.exists(SELFROLES_DB):
        return
    other = sqlite3.connect(SELFROLES_DB, timeout=10)
    try:
        if not other.execute("SELECT 1 FROM sqlite_master WHERE type='table' AND name='selfrole_panels'").fetchone():
            return
        if "adopted" not in {row[1] for row in other.execute("PRAGMA table_info(selfrole_panels)")}:
            other.execute("ALTER TABLE selfrole_panels ADD COLUMN adopted INTEGER NOT NULL DEFAULT 0")
        found: dict[tuple[int, int], list[dict]] = {}
        for guild_id, message_id, role_id, label, emoji in other.execute(
                "SELECT guild_id,message_id,role_id,label,emoji FROM selfrole_panels WHERE adopted=0 ORDER BY rowid").fetchall():
            found.setdefault((int(guild_id), int(message_id)), []).append(
                {"role_id": str(role_id), "emoji": str(emoji or ""), "label": str(label or "")[:80], "description": "", "style": 2})
        for (guild_id, message_id), rows in found.items():
            _write(db, guild_id, {"panel_id": secrets.token_hex(6), "channel_id": None, "message_id": message_id, "kind": "menu", "own": True,
                                  "enabled": True, "gone": False, "created_at": time.time(), "name": "", "roles": rows[:25],
                                  "card": {key: cards.CARD[key] for key in CARD_KEYS}, **RULES}, ignore=True)
        # First the new table, then the mark. A crash in between only repeats an ignored insert.
        db.commit()
        other.execute("UPDATE selfrole_panels SET adopted=1 WHERE adopted=0")
        other.commit()
        db.execute("BEGIN IMMEDIATE")
    finally:
        other.close()


def snapshot(guild_id: int | None = None) -> dict[int, dict[int, dict[str, Any]]]:
    """Every panel with a message: server -> message -> panel. Adopts former entries first."""
    with connect() as db:
        _adopt(db)
        _adopt_selfroles(db)
        rows = db.execute(f"SELECT {_COLUMNS} FROM reaction_panels WHERE message_id IS NOT NULL" + (" AND guild_id=?" if guild_id is not None else ""),
                          (guild_id,) if guild_id is not None else ()).fetchall()
    result: dict[int, dict[int, dict[str, Any]]] = {}
    for panel in map(_panel, rows):
        result.setdefault(panel["guild_id"], {})[panel["message_id"]] = panel
    return result


def panels(guild_id: int) -> list[dict[str, Any]]:
    with connect(write=False) as db:
        return [_panel(row) for row in db.execute(f"SELECT {_COLUMNS} FROM reaction_panels WHERE guild_id=? ORDER BY created_at,panel_id", (guild_id,))]


def get(guild_id: int, panel_id: str) -> dict[str, Any]:
    with connect(write=False) as db:
        row = db.execute(f"SELECT {_COLUMNS} FROM reaction_panels WHERE guild_id=? AND panel_id=?", (guild_id, str(panel_id))).fetchone()
    if row is None:
        raise PanelError("Dieses Panel gibt es nicht mehr.", "This panel no longer exists.", "missing")
    return _panel(row)


def room(guild_id: int, message_id: int | None = None) -> None:
    """Before anything is posted: is there space, and is the message still free?"""
    with connect(write=False) as db:
        if db.execute("SELECT COUNT(*) FROM reaction_panels WHERE guild_id=?", (guild_id,)).fetchone()[0] >= MAX_PANELS:
            raise PanelError(f"Höchstens {MAX_PANELS} Panels sind möglich.", f"Up to {MAX_PANELS} panels are possible.", "too_many")
        if message_id and db.execute("SELECT 1 FROM reaction_panels WHERE guild_id=? AND message_id=?", (guild_id, message_id)).fetchone():
            raise PanelError("Für diese Nachricht gibt es schon ein Panel. Bearbeite es in der Übersicht.",
                             "There is already a panel for this message. Edit it in the overview.", "exists")


def save(guild_id: int, panel: dict[str, Any]) -> dict[str, Any]:
    panel = {**panel, "panel_id": panel["panel_id"] or secrets.token_hex(6), "created_at": panel["created_at"] or time.time()}
    with connect() as db:
        _write(db, guild_id, panel)
        row = db.execute(f"SELECT {_COLUMNS} FROM reaction_panels WHERE guild_id=? AND panel_id=?", (guild_id, panel["panel_id"])).fetchone()
    return _panel(row)


def delete(guild_id: int, panel_id: str) -> None:
    with connect() as db:
        row = db.execute("SELECT message_id FROM reaction_panels WHERE guild_id=? AND panel_id=?", (guild_id, panel_id)).fetchone()
        db.execute("DELETE FROM reaction_panels WHERE guild_id=? AND panel_id=?", (guild_id, panel_id))
        if row and row[0]:
            db.execute("DELETE FROM reaction_roles WHERE guild_id=? AND message_id=?", (guild_id, row[0]))


def located(guild_id: int, message_id: int, channel_id: int) -> None:
    with connect() as db:
        db.execute("UPDATE reaction_panels SET channel_id=?, gone=0 WHERE guild_id=? AND message_id=?", (channel_id, guild_id, message_id))


def lost(guild_id: int, message_ids) -> None:
    """The message is gone. The panel stays and can be sent again."""
    with connect() as db:
        db.executemany("UPDATE reaction_panels SET gone=1 WHERE guild_id=? AND message_id=?", [(guild_id, message_id) for message_id in message_ids])


def dm_enabled(guild_id: int) -> bool:
    with connect(write=False) as db:
        row = db.execute("SELECT dm_enabled FROM rr_settings WHERE guild_id=?", (guild_id,)).fetchone()
    return bool(row[0]) if row else True


def set_dm(guild_id: int, enabled: bool) -> None:
    with connect() as db:
        db.execute("INSERT OR REPLACE INTO rr_settings (guild_id,dm_enabled) VALUES (?,?)", (guild_id, int(bool(enabled))))

"""Small cross-device preference store for the signed-in account page."""

from __future__ import annotations

import os
import json
import re
import sqlite3
import time
import threading
import unicodedata
import uuid
from contextlib import contextmanager
from typing import Any

DB_PATH = "db/account_preferences.db"
CLOUDY_INTRO_VERSION = 1
CLOUDY_HATS = {"none", "cap", "party", "top", "beanie", "beret", "crown", "flower", "wizard", "pirate", "headphones", "halo", "bunny", "cat", "chef", "explorer", "sprout", "graduate", "cowboy", "viking", "mushroom"}
CLOUDY_OUTFITS = {"none", "scarf", "sweater", "hoodie", "raincoat", "cape", "overalls", "sailor", "vest", "poncho", "astronaut", "apron", "rainbow", "wings", "robe", "tuxedo", "dino", "swimring"}
CLOUDY_SKINS = {"classic", "dawn", "candy", "lavender", "sky", "mint", "gold", "night"}


def _cloudy_accessories(value: Any) -> dict[str, Any]:
    """Keep legacy looks intact and never expose malformed accessory values."""
    look = value if isinstance(value, dict) else {}
    hat, outfit, skin = look.get("hat"), look.get("outfit"), look.get("skin")
    return {
        "skin": skin if isinstance(skin, str) and skin in CLOUDY_SKINS else "classic",
        "hat": hat if isinstance(hat, str) and hat in CLOUDY_HATS else "none",
        "outfit": outfit if isinstance(outfit, str) and outfit in CLOUDY_OUTFITS else "none",
        "bow": look.get("bow") is True,
        "glasses": look.get("glasses") is True,
        "moustache": look.get("moustache") is True,
        "balloon": look.get("balloon") is True,
    }

DEFAULTS: dict[str, str] = {
    "language": "de",
    "theme": "dark",
    "admin_accent": "white",
    "timezone": "Europe/Berlin",
    "number_format": "de-DE",
    "date_format": "medium",
    "start_page": "/dashboard",
}
ALLOWED = {
    "language": {"de", "en"},
    "theme": {"dark", "light"},
    "admin_accent": {"white", "orange"},
    "timezone": {"Europe/Berlin", "Europe/London", "UTC", "America/New_York", "America/Los_Angeles", "Asia/Tokyo"},
    "number_format": {"de-DE", "en-GB", "en-US"},
    "date_format": {"short", "medium", "long", "iso"},
    "start_page": {"/dashboard", "/dashboard/guilds", "/konto", "/status"},
}


@contextmanager
def _connect():
    os.makedirs(os.path.dirname(DB_PATH) or ".", exist_ok=True)
    conn = sqlite3.connect(DB_PATH, timeout=10)
    conn.row_factory = sqlite3.Row
    try:
        with conn:yield conn
    finally:conn.close()


_schema_key=None
_schema_lock=threading.RLock()


def ensure(*,force=False) -> None:
    global _schema_key
    key=(os.path.realpath(DB_PATH),os.getenv('DATA_DIR',''),sqlite3.connect,_connect)
    with _schema_lock:
        if force or key!=_schema_key:
            _initialize()
            _schema_key=key


def _initialize() -> None:
    with _connect() as conn:
        conn.execute('BEGIN IMMEDIATE')
        conn.execute(
            "CREATE TABLE IF NOT EXISTS account_preferences ("
            "user_id TEXT PRIMARY KEY, language TEXT NOT NULL DEFAULT 'de',"
            "theme TEXT NOT NULL DEFAULT 'dark', timezone TEXT NOT NULL DEFAULT 'Europe/Berlin',"
            "number_format TEXT NOT NULL DEFAULT 'de-DE', date_format TEXT NOT NULL DEFAULT 'medium',"
            "start_page TEXT NOT NULL DEFAULT '/dashboard', updated_at INTEGER NOT NULL DEFAULT 0)"
        )
        columns = {row[1] for row in conn.execute("PRAGMA table_info(account_preferences)")}
        for key, definition in (
            ("admin_accent", "TEXT NOT NULL DEFAULT 'white'"),
            ("cloudy_enabled", "INTEGER NOT NULL DEFAULT 1"),
            ("cloudy_movement_ms", "INTEGER NOT NULL DEFAULT 225"),
            ("cloudy_intro_version", "INTEGER NOT NULL DEFAULT 0"),
            ("cloudy_accessories", "TEXT NOT NULL DEFAULT '{}'"),
            ("cloudy_gallery", "TEXT NOT NULL DEFAULT '[]'"),
            ("cloudy_intro_step", "TEXT"),
            ("cloudy_intro_page", "TEXT"),
        ):
            if key not in columns:
                conn.execute(f"ALTER TABLE account_preferences ADD COLUMN {key} {definition}")


# The gallery shares the account's export and erasure lifecycle. It is never
# included in the companion settings cached by every page of the website.
GALLERY_LIMIT = 50


class GalleryFull(Exception):
    """All available slots are in use."""


class OutfitConflict(Exception):
    """This copy is out of date, e.g. after an edit on another device."""


def _outfit_name(value: Any) -> str:
    if not isinstance(value, str):
        raise ValueError("Ungültiger Outfitname.")
    name = value.strip()
    if not 1 <= len(name) <= 40 or any(
        unicodedata.category(c) in {"Cc", "Cs", "Zl", "Zp"} or c in "\u202a\u202b\u202c\u202d\u202e\u2066\u2067\u2068\u2069"
        for c in name
    ):
        raise ValueError("Der Outfitname muss 1 bis 40 Zeichen lang sein.")
    return name


def _outfit_look(value: Any) -> dict[str, Any]:
    # Unlike a legacy companion patch, a saved snapshot must be complete.
    look = _cloudy_accessories(value)
    if not isinstance(value, dict) or value != look or any(
        type(value[key]) is not bool for key in ("bow", "glasses", "moustache", "balloon")
    ):
        raise ValueError("Ungültiges Outfit.")
    return look


def _gallery(conn, uid: str) -> list[dict[str, Any]]:
    row = conn.execute("SELECT cloudy_gallery FROM account_preferences WHERE user_id=?", (uid,)).fetchone()
    if not row:
        return []
    # Never overwrite an unreadable gallery with an empty list.
    try:
        entries = json.loads(row["cloudy_gallery"])
        if not isinstance(entries, list) or len(entries) > GALLERY_LIMIT:
            raise ValueError
        for item in entries:
            if (not isinstance(item, dict) or set(item) != {"id", "revision", "name", "look", "favorite"}
                    or not re.fullmatch(r"[a-f0-9]{32}", item["id"])
                    or type(item["revision"]) is not int or item["revision"] < 1
                    or type(item["favorite"]) is not bool):
                raise ValueError
            _outfit_name(item["name"])
            _outfit_look(item["look"])
    except (ValueError, TypeError):
        raise RuntimeError("Die Outfit-Galerie ist nicht lesbar.") from None
    return entries


def get_outfits(user_id: str) -> dict[str, Any]:
    ensure()
    with _connect() as conn:
        return {"outfits": _gallery(conn, str(user_id)), "limit": GALLERY_LIMIT}


def update_outfits(user_id: str, data: dict[str, Any]) -> dict[str, Any]:
    """Apply just one change under the account lock, preserving unrelated outfits."""
    op = data.get("op")
    fields = {
        "create": {"name", "look"}, "edit": {"id", "revision", "name", "look"},
        "favorite": {"id", "revision", "favorite"}, "delete": {"id", "revision"},
    }
    if (not isinstance(op, str) or op not in fields
            or set(data) - {"actor", "op"} != fields[op]):
        raise ValueError("Unbekannte Outfit-Aktion.")
    if op != "create" and (
        not isinstance(data["id"], str) or not re.fullmatch(r"[a-f0-9]{32}", data["id"])
        or type(data["revision"]) is not int or data["revision"] < 1
    ):
        raise ValueError("Ungültige Outfit-Version.")
    if op == "favorite" and type(data["favorite"]) is not bool:
        raise ValueError("Ungültiger Favorit.")
    if op in ("create", "edit"):
        name = _outfit_name(data["name"])
        look = _outfit_look(data["look"])

    uid = str(user_id)
    ensure()
    with _connect() as conn:
        conn.execute("BEGIN IMMEDIATE")
        entries = _gallery(conn, uid)
        if op in ("create", "edit") and any(
            entry["id"] != data.get("id") and entry["look"] == look for entry in entries
        ):
            raise OutfitConflict
        if op == "create":
            if len(entries) >= GALLERY_LIMIT:
                raise GalleryFull("Die Galerie ist voll.")
            entries.insert(0, {"id": uuid.uuid4().hex, "revision": 1, "name": name, "look": look, "favorite": False})
            conn.execute("INSERT OR IGNORE INTO account_preferences(user_id) VALUES(?)", (uid,))
        else:
            item = next((e for e in entries if e["id"] == data["id"]), None)
            if item is None or item["revision"] != data["revision"]:
                raise OutfitConflict
            if op == "delete":
                entries.remove(item)
            else:
                if op == "edit":
                    item.update(name=name, look=look)
                else:
                    item["favorite"] = data["favorite"]
                item["revision"] += 1
        conn.execute("UPDATE account_preferences SET cloudy_gallery=?,updated_at=? WHERE user_id=?",
                     (json.dumps(entries, ensure_ascii=False, separators=(",", ":")), int(time.time()), uid))
        stored = _gallery(conn, uid)
        if stored != entries:
            raise RuntimeError("Speichern fehlgeschlagen.")
    return {"outfits": stored, "limit": GALLERY_LIMIT}


def get_companion(user_id: str) -> dict[str, Any]:
    ensure()
    with _connect() as conn:
        row = conn.execute("SELECT cloudy_enabled,cloudy_movement_ms,cloudy_intro_version,cloudy_accessories,cloudy_intro_step,cloudy_intro_page FROM account_preferences WHERE user_id=?", (str(user_id),)).fetchone()
    accessories = _cloudy_accessories(None)
    if row:
        try:
            accessories = _cloudy_accessories(json.loads(row["cloudy_accessories"]))
        except (ValueError, TypeError):
            pass
    return {"enabled": bool(row["cloudy_enabled"]) if row else True,
            "movement_ms": row["cloudy_movement_ms"] if row and type(row["cloudy_movement_ms"]) is int and 50 <= row["cloudy_movement_ms"] <= 1000 else 225,
            "intro_version": int(row["cloudy_intro_version"]) if row else 0,
            "accessories": accessories,
            # The website shows its default look until one was saved here.
            "look_chosen": bool(row and row["cloudy_accessories"] not in (None, "", "{}")),
            "intro_step": row["cloudy_intro_step"] if row else None,
            "intro_page": row["cloudy_intro_page"] if row else None}


def save_companion(user_id: str, values: dict[str, Any]) -> dict[str, Any]:
    """Update only companion columns; other account preferences stay intact."""
    allowed = {"enabled", "movement_ms", "complete_intro", "actor", "accessories", "intro_step", "intro_page"}
    if set(values) - allowed:
        raise ValueError("Unbekannte Cloudy-Einstellung.")
    for key in ("enabled", "complete_intro"):
        if key in values and not isinstance(values[key], bool):
            raise ValueError(f"{key} muss ein Wahrheitswert sein.")
    if "movement_ms" in values and (type(values["movement_ms"]) is not int or not 50 <= values["movement_ms"] <= 1000):
        raise ValueError("Cloudys Bewegung muss zwischen 50 und 1000 ms pro 100 Pixel liegen.")
    accessories = values.get("accessories")
    if "accessories" in values:
        if (not isinstance(accessories, dict)
                or not {"hat", "bow", "glasses"}.issubset(accessories)
                or set(accessories) - {"hat", "bow", "glasses", "moustache", "balloon", "outfit", "skin"}
                or not isinstance(accessories.get("hat"), str)
                or accessories.get("hat") not in CLOUDY_HATS
                or not isinstance(accessories.get("bow"), bool) or not isinstance(accessories.get("glasses"), bool)
                or any(not isinstance(accessories[key], bool) for key in ("moustache", "balloon") if key in accessories)
                or ("outfit" in accessories and (not isinstance(accessories["outfit"], str) or accessories["outfit"] not in CLOUDY_OUTFITS))
                or ("skin" in accessories and (not isinstance(accessories["skin"], str) or accessories["skin"] not in CLOUDY_SKINS))):
            raise ValueError("Ungültige Cloudy-Accessoires.")
    step = values.get("intro_step")
    if step is not None and (not isinstance(step, str) or not re.fullmatch(r"[a-z][a-z0-9-]{0,49}", step)):
        raise ValueError("Ungültiger Einführungsschritt.")
    page = values.get("intro_page")
    if page is not None and (not isinstance(page, str) or not re.fullmatch(r"/dashboard(?:/[A-Za-z0-9_-]+)*", page) or len(page) > 200):
        raise ValueError("Ungültige Einführungsseite.")
    ensure()
    with _connect() as conn:
        conn.execute("INSERT OR IGNORE INTO account_preferences(user_id) VALUES(?)", (str(user_id),))
        if "enabled" in values:
            conn.execute("UPDATE account_preferences SET cloudy_enabled=?,updated_at=? WHERE user_id=?", (int(values["enabled"]), int(time.time()), str(user_id)))
        if "movement_ms" in values:
            conn.execute("UPDATE account_preferences SET cloudy_movement_ms=?,updated_at=? WHERE user_id=?", (values["movement_ms"], int(time.time()), str(user_id)))
        if "accessories" in values:
            # Older clients only send the original three fields. Preserve the
            # independent outfit and colour rather than silently undressing Cloudy.
            row = conn.execute("SELECT cloudy_accessories FROM account_preferences WHERE user_id=?", (str(user_id),)).fetchone()
            try:
                previous = _cloudy_accessories(json.loads(row["cloudy_accessories"]))
            except (ValueError, TypeError):
                previous = _cloudy_accessories(None)
            look = {**previous, **accessories}
            conn.execute("UPDATE account_preferences SET cloudy_accessories=?,updated_at=? WHERE user_id=?", (json.dumps(look), int(time.time()), str(user_id)))
        for key in ("intro_step", "intro_page"):
            if key in values:
                conn.execute(f"UPDATE account_preferences SET cloudy_{key}=?,updated_at=? WHERE user_id=?", (values[key], int(time.time()), str(user_id)))
        if values.get("complete_intro"):
            conn.execute("UPDATE account_preferences SET cloudy_intro_version=MAX(cloudy_intro_version,?),updated_at=? WHERE user_id=?", (CLOUDY_INTRO_VERSION, int(time.time()), str(user_id)))
            if not values.get("intro_step"):
                conn.execute("UPDATE account_preferences SET cloudy_intro_step=NULL,cloudy_intro_page=NULL WHERE user_id=?", (str(user_id),))
    return get_companion(user_id)


def get(user_id: str) -> dict[str, Any]:
    ensure()
    with _connect() as conn:
        row = conn.execute(
            "SELECT language,theme,admin_accent,timezone,number_format,date_format,start_page,updated_at "
            "FROM account_preferences WHERE user_id=?", (str(user_id),)
        ).fetchone()
    return {**DEFAULTS, **(dict(row) if row else {}), "user_id": str(user_id)}


def save(user_id: str, values: dict[str, Any]) -> dict[str, Any]:
    current = get(user_id)
    for key, choices in ALLOWED.items():
        if key not in values:
            continue
        value = str(values[key])
        if value not in choices:
            raise ValueError(f"Ungültige Einstellung: {key}")
        current[key] = value
    current["updated_at"] = int(time.time())
    with _connect() as conn:
        conn.execute(
            "INSERT INTO account_preferences(user_id,language,theme,admin_accent,timezone,number_format,date_format,start_page,updated_at) "
            "VALUES(?,?,?,?,?,?,?,?,?) ON CONFLICT(user_id) DO UPDATE SET "
            "language=excluded.language,theme=excluded.theme,timezone=excluded.timezone,"
            "admin_accent=excluded.admin_accent,"
            "number_format=excluded.number_format,date_format=excluded.date_format,"
            "start_page=excluded.start_page,updated_at=excluded.updated_at",
            (str(user_id), current["language"], current["theme"], current["admin_accent"], current["timezone"],
             current["number_format"], current["date_format"], current["start_page"], current["updated_at"]),
        )
    return get(user_id)


def erase_subject(user_id: str) -> int:
    ensure()
    with _connect() as conn:
        cursor = conn.execute("DELETE FROM account_preferences WHERE user_id=?", (str(user_id),))
        return cursor.rowcount or 0

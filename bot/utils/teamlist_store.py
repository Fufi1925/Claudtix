"""Persistente Teamliste mit Team-Ebenen, Rollengruppen und Nachrichtenbesitz.

Standard: Components-v2-Karten mit Baumzeilen, eindeutigen Ebenenzählern,
Rollen-Erwähnungen und optionalen Discord-Benutzernamen. Konfiguration,
Reihenfolge und alle verwalteten Nachrichten stehen in db/teamlist.db.
Bestehende Einrichtungen werden additiv übernommen. Vorschau und moderne
Veröffentlichung werden gemeinsam durch teamlist_render aufgebaut.
"""

from __future__ import annotations

import json
import time
import re
import asyncio
from contextlib import asynccontextmanager
from pathlib import Path

import aiosqlite
from utils.schema_once import SchemaOnce

DB_PATH = "db/teamlist.db"

# Textlimit fuer Components-v2-Nachrichten.
MAX_MESSAGE = 4000

# Grenzen fuer die Einrichtung. Sie stehen hier und nicht in der
# Route, damit das Dashboard dieselben Zahlen anzeigen kann.
MAX_GROUPS = 60
MAX_SECTIONS = 12
MAX_PAGES = 40
MAX_TITLE = 200
MAX_TEXT = 1000

# Wie lange nach einer Rollenaenderung gewartet wird, bevor die
# Nachricht neu geschrieben wird.
#
# Wer fuenf Leuten nacheinander eine Rolle gibt, loest fuenf
# Ereignisse aus. Ohne diese Sammelpause schriebe der Bot fuenfmal --
# und liefe in Discords Bearbeitungsgrenze (5 Bearbeitungen pro 5
# Sekunden je Nachricht). Drei Sekunden fassen eine solche Serie
# zusammen und sind kurz genug, dass es sich noch nach "sofort"
# anfuehlt.
DEBOUNCE_SECONDS = 3.0

# Zusaetzlich alle 15 Minuten neu schreiben.
#
# Nicht als Ersatz fuer die Ereignisse, sondern als Netz darunter: ein
# Neustart mitten in einer Aenderung, ein verpasstes Gateway-Ereignis
# oder ein Mitglied, das der Bot nicht im Zwischenspeicher hatte --
# dann steht die Liste sonst dauerhaft falsch da, ohne dass es jemand
# merkt.
REFRESH_SECONDS = 15 * 60


# ── Schema ───────────────────────────────────────────────────────────


_schema = SchemaOnce()


async def ensure_schema(db: aiosqlite.Connection) -> None:
    await _schema.ensure(db, DB_PATH, _ensure_schema)


async def _ensure_schema(db: aiosqlite.Connection) -> None:
    await db.execute("BEGIN IMMEDIATE")
    await db.execute(
        """
        CREATE TABLE IF NOT EXISTS teamlist (
            guild_id INTEGER PRIMARY KEY,
            enabled INTEGER DEFAULT 0,
            channel_id INTEGER,
            message_id INTEGER,
            title TEXT DEFAULT '',
            intro TEXT DEFAULT '',
            footer TEXT DEFAULT '',
            style TEXT DEFAULT 'quote',
            show_empty INTEGER DEFAULT 0,
            show_counts INTEGER DEFAULT 1,
            show_status INTEGER DEFAULT 0,
            use_embed INTEGER DEFAULT 0,
            colour TEXT DEFAULT '',
            updated_at REAL DEFAULT 0
        )
        """
    )
    # Die Gruppen: je Rolle eine Zeile, mit Reihenfolge.
    #
    # Eigene Tabelle statt einer JSON-Spalte, weil die Reihenfolge
    # veraenderbar sein muss und einzelne Gruppen geloescht werden --
    # beides waere in einem JSON-Feld Handarbeit mit Fehlerpotenzial.
    await db.execute(
        """
        CREATE TABLE IF NOT EXISTS teamlist_groups (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            guild_id INTEGER NOT NULL,
            role_id INTEGER NOT NULL,
            emoji TEXT DEFAULT '',
            label TEXT DEFAULT '',
            position INTEGER DEFAULT 0
        )
        """
    )
    await db.execute(
        "CREATE INDEX IF NOT EXISTS idx_teamlist_groups "
        "ON teamlist_groups (guild_id, position)"
    )
    async with db.execute("PRAGMA table_info(teamlist)") as cursor:
        columns = {row[1] for row in await cursor.fetchall()}
    for name, definition in EXTRA_COLUMNS.items():
        if name not in columns:
            await db.execute(f"ALTER TABLE teamlist ADD COLUMN {name} {definition}")
    async with db.execute("PRAGMA table_info(teamlist_groups)") as cursor:
        group_columns = {row[1] for row in await cursor.fetchall()}
    if "section_key" not in group_columns:
        await db.execute("ALTER TABLE teamlist_groups ADD COLUMN section_key TEXT NOT NULL DEFAULT ''")
    await db.execute("""CREATE TABLE IF NOT EXISTS teamlist_messages (
        guild_id INTEGER NOT NULL, channel_id INTEGER NOT NULL,
        message_id INTEGER PRIMARY KEY, position INTEGER NOT NULL DEFAULT 0,
        delete_pending INTEGER NOT NULL DEFAULT 0)""")
    await db.execute("""CREATE TABLE IF NOT EXISTS teamlist_images (
        guild_id INTEGER PRIMARY KEY, digest TEXT NOT NULL, mime TEXT NOT NULL,
        extension TEXT NOT NULL, name TEXT NOT NULL, width INTEGER NOT NULL,
        height INTEGER NOT NULL, animated INTEGER NOT NULL, data BLOB NOT NULL)""")
    # Preserve historical channel/message identity once, before upgrading defaults.
    await db.execute("""INSERT OR IGNORE INTO teamlist_messages(guild_id,channel_id,message_id)
        SELECT guild_id,channel_id,message_id FROM teamlist
        WHERE layout_version=0 AND channel_id IS NOT NULL AND message_id IS NOT NULL""")
    await db.execute("""UPDATE teamlist SET style='tree',show_empty=1,show_counts=1,colour='#000000'
        WHERE layout_version=0 AND style='quote' AND use_embed=0 AND show_empty=0
        AND show_counts=1 AND show_status=0 AND (title='' OR title='Unser Team')
        AND intro='' AND footer='' AND colour=''""")
    await db.execute("UPDATE teamlist SET layout_version=1 WHERE layout_version=0")
    await db.commit()


# ── Lesen ────────────────────────────────────────────────────────────


def _row_to_config(row) -> dict:
    result = {
        "enabled": bool(row["enabled"]),
        # IDs als Text. 17-20 Ziffern sind groesser als
        # Number.MAX_SAFE_INTEGER -- als Zahl ausgeliefert rundet
        # JavaScript sie stillschweigend und die letzte Stelle stimmt
        # nicht mehr.
        "channel_id": str(row["channel_id"] or ""),
        "message_id": str(row["message_id"] or ""),
        "title": row["title"] or "",
        "intro": row["intro"] or "",
        "footer": row["footer"] or "",
        "style": row["style"] or "quote",
        "show_empty": bool(row["show_empty"]),
        "show_counts": bool(row["show_counts"]),
        "show_status": bool(row["show_status"]),
        "use_embed": bool(row["use_embed"]),
        "colour": row["colour"] or "#000000",
        "updated_at": row["updated_at"],
    }

    for key in EXTRA_COLUMNS:
        if key == "sections_json":
            try:
                result["sections"] = json.loads(row[key]) if row[key] else default_sections()
            except (ValueError, TypeError):
                result["sections"] = default_sections()
        elif key in {"show_usernames", "show_nicknames", "show_image", "show_role_mentions", "show_role_counts", "show_footer", "deduplicate"}:
            result[key] = bool(row[key])
        else:
            result[key] = row[key]
    return result


DEFAULTS = {
    "enabled": True,
    "channel_id": "",
    "message_id": "",
    "title": "Unser Team",
    "intro": "",
    "footer": "",
    "style": "tree",
    "show_empty": True,
    "show_counts": True,
    "show_status": False,
    "use_embed": False,
    "colour": "#000000",
    "image_source": "default", "image_url": "", "image_key": "",
    "show_usernames": True, "show_nicknames": True, "show_image": True, "show_role_mentions": True, "show_role_counts": False,
    "show_footer": True, "deduplicate": False, "language": "de", "layout_version": 1,
    "updated_at": 0,
}


async def get_config(db: aiosqlite.Connection, guild_id: int) -> dict:
    """Die Einstellungen. Nie None -- ein leerer Server bekommt die
    Voreinstellungen, damit das Dashboard keinen Sonderfall braucht."""

    db.row_factory = aiosqlite.Row
    async with db.execute(
        "SELECT * FROM teamlist WHERE guild_id = ?", (guild_id,)
    ) as cursor:
        row = await cursor.fetchone()

    from utils import guild_locale
    return {**(_row_to_config(row) if row else {**DEFAULTS, "sections": default_sections()}), "language": guild_locale.language(guild_id)}


async def get_groups(db: aiosqlite.Connection, guild_id: int) -> list[dict]:
    """Die Rollengruppen, in ihrer Reihenfolge."""

    db.row_factory = aiosqlite.Row
    async with db.execute(
        "SELECT * FROM teamlist_groups WHERE guild_id = ? "
        "ORDER BY position, id",
        (guild_id,),
    ) as cursor:
        rows = await cursor.fetchall()

    return [
        {
            "id": row["id"],
            "role_id": str(row["role_id"]),
            "emoji": row["emoji"] or "",
            "label": row["label"] or "",
            "position": int(row["position"] or 0),
            "section_key": row["section_key"] or "",
        }
        for row in rows
    ]


# ── Schreiben ────────────────────────────────────────────────────────

_FIELDS = (
    "enabled", "channel_id", "message_id", "title", "intro", "footer",
    "style", "show_empty", "show_counts", "show_status", "use_embed",
    "colour",
)


async def save_config(
    db: aiosqlite.Connection, guild_id: int, data: dict
) -> None:
    """Einstellungen sichern. Nur bekannte Felder."""

    current = await get_config(db, guild_id)
    merged = {**current, **{key: value for key, value in data.items() if key in CONFIG_FIELDS}}
    columns = ["guild_id", *_FIELDS, *EXTRA_COLUMNS, "updated_at"]
    values = [guild_id]
    for key in columns[1:]:
        if key == "sections_json":
            value = json.dumps(merged.get("sections", default_sections()), ensure_ascii=False)
        elif key == "updated_at":
            value = time.time()
        elif key in {"channel_id", "message_id"}:
            value = int(merged[key]) if merged.get(key) else None
        else:
            value = merged.get(key, DEFAULTS.get(key))
        values.append(value)
    await db.execute(
        f"INSERT INTO teamlist ({','.join(columns)}) VALUES ({','.join('?' for _ in columns)}) "
        f"ON CONFLICT(guild_id) DO UPDATE SET {','.join(f'{key}=excluded.{key}' for key in columns[1:])}", values)
    await db.commit()


async def set_message(
    db: aiosqlite.Connection, guild_id: int, channel_id, message_id
) -> None:
    """Merken, wo die Nachricht steht.

    Getrennt von `save_config`, weil der Bot das nach dem Senden
    aufruft -- und dabei nicht versehentlich Einstellungen
    ueberschreiben soll, die der Nutzer inzwischen geaendert hat.
    """

    def _id(value):
        try:
            return int(value) if value else None
        except (TypeError, ValueError):
            return None

    await db.execute(
        "UPDATE teamlist SET channel_id = ?, message_id = ?, updated_at = ? "
        "WHERE guild_id = ?",
        (_id(channel_id), _id(message_id), time.time(), guild_id),
    )
    await db.commit()


async def save_groups(
    db: aiosqlite.Connection, guild_id: int, groups: list
) -> None:
    """Die Rollengruppen ersetzen.

    Alles loeschen und neu schreiben ist hier richtig: die Liste ist
    kurz (hoechstens 60), und die Reihenfolge zaehlt. Einzelne Zeilen
    abzugleichen waere mehr Code und mehr Gelegenheit, die Reihenfolge
    durcheinanderzubringen.
    """

    await db.execute("DELETE FROM teamlist_groups WHERE guild_id = ?", (guild_id,))

    seen: set[int] = set()
    position = 0
    for entry in (groups or [])[:MAX_GROUPS]:
        try:
            role_id = int((entry or {}).get("role_id") or 0)
        except (TypeError, ValueError):
            continue
        if not role_id:
            continue
        # Dieselbe Rolle zweimal waere eine Gruppe, die sich selbst
        # wiederholt -- und beim Anwenden staenden die Mitglieder
        # doppelt in der Liste.
        if role_id in seen:
            continue
        seen.add(role_id)

        await db.execute(
            "INSERT INTO teamlist_groups "
            "(guild_id, role_id, emoji, label, position, section_key) VALUES (?, ?, ?, ?, ?, ?)",
            (
                guild_id,
                role_id,
                str((entry or {}).get("emoji") or "")[:100],
                str((entry or {}).get("label") or "")[:100],
                position,
                str(entry.get("section_key") or ""),
            ),
        )
        position += 1

    await db.commit()


async def clear(db: aiosqlite.Connection, guild_id: int) -> None:
    """Alles zu diesem Server vergessen."""

    await db.execute("DELETE FROM teamlist_images WHERE guild_id = ?", (guild_id,))
    await db.execute("DELETE FROM teamlist WHERE guild_id = ?", (guild_id,))
    await db.execute(
        "DELETE FROM teamlist_groups WHERE guild_id = ?", (guild_id,)
    )
    await db.commit()


async def all_enabled(db: aiosqlite.Connection) -> list[int]:
    """Welche Server eine eingeschaltete Teamliste haben.

    Fuer die regelmaessige Auffrischung -- sie muss wissen, wen sie
    ueberhaupt ansehen soll, ohne jeden Server einzeln abzufragen.
    """

    async with db.execute(
        "SELECT guild_id FROM teamlist WHERE enabled = 1 "
        "AND channel_id IS NOT NULL"
    ) as cursor:
        rows = await cursor.fetchall()
    return [int(row[0]) for row in rows]


# ── Die Nachricht bauen ──────────────────────────────────────────────

# Wie eine Mitgliederzeile aussieht.
#
# `quote` ist Discords Zitat-Strich: eine senkrechte Linie neben der
# Zeile, eingerueckt. Genau das gibt der Liste ohne weiteres Zutun ihre
# Form.
STYLES = {
    "tree": "╰ {member}",
    "quote": "> {member}",
    "quote_dash": "> — {member}",
    "bullet": "• {member}",
    "plain": "{member}",
    "code": "`»` {member}",
}


def _clip(text: str, limit: int) -> str:
    """Text kuerzen, ohne mitten in einer Zeile abzubrechen."""

    if len(text) <= limit:
        return text
    cut = text[: limit - 20]
    # An der letzten vollstaendigen Zeile abschneiden -- ein halber
    # Erwaehnungs-Code (`<@1234`) waere sichtbarer Muell.
    if "\n" in cut:
        cut = cut[: cut.rindex("\n")]
    return cut + "\n…"


def build_lines(
    config: dict,
    groups: list[dict],
    members_by_role: dict[str, list[dict]],
) -> str:
    """Den Text der Teamliste bauen.

    `members_by_role` ist Rollen-ID (als Text) -> Liste von
    Mitgliedern, jedes mit `mention` und optional `status`.

    Bewusst ohne Discord-Objekte: so laesst sich das Ergebnis in
    einem Test pruefen, ohne einen Server nachzubauen -- und das
    Dashboard kann dieselbe Funktion fuer seine Vorschau benutzen,
    statt das Format ein zweites Mal (und leicht anders) zu bauen.
    """

    template = STYLES.get(config.get("style") or "quote", STYLES["quote"])
    parts: list[str] = []

    title = str(config.get("title") or "").strip()
    if title and not config.get("use_embed"):
        parts.append(f"## {title}")

    intro = str(config.get("intro") or "").strip()
    if intro:
        parts.append(intro)

    for group in groups:
        members = members_by_role.get(str(group["role_id"])) or []

        # Eine leere Gruppe ist meist ein Versehen -- die Rolle hat
        # gerade niemand. Sie trotzdem zu zeigen ist eine Entscheidung,
        # keine Voreinstellung.
        if not members and not config.get("show_empty"):
            continue

        emoji = str(group.get("emoji") or "").strip()
        label = str(group.get("label") or "").strip() or group.get(
            "role_name"
        ) or "Rolle"

        head = f"{emoji} " if emoji else ""
        head += f"**{label}**"
        if config.get("show_counts"):
            head += f" `{len(members)}`"
        parts.append(head)

        if not members:
            parts.append("> *niemand*")
        else:
            for member in members:
                line = template.format(member=member.get("mention") or "")
                status = member.get("status")
                if config.get("show_status") and status:
                    line += f" {status}"
                parts.append(line)

        # Leerzeile zwischen den Gruppen. Ohne sie kleben die Bloecke
        # aneinander und der Zitat-Strich laeuft durch.
        parts.append("")

    footer = str(config.get("footer") or "").strip()
    if footer:
        parts.append(footer)

    text = "\n".join(parts).strip()
    return _clip(text, MAX_MESSAGE) if text else "*Noch keine Gruppen eingerichtet.*"


EXTRA_COLUMNS = {
    "sections_json": "TEXT NOT NULL DEFAULT ''",
    "show_usernames": "INTEGER NOT NULL DEFAULT 1",
    "show_nicknames": "INTEGER NOT NULL DEFAULT 1",
    "show_image": "INTEGER NOT NULL DEFAULT 1",
    "image_source": "TEXT NOT NULL DEFAULT 'default'",
    "image_url": "TEXT NOT NULL DEFAULT ''",
    "image_key": "TEXT NOT NULL DEFAULT ''",
    "show_role_mentions": "INTEGER NOT NULL DEFAULT 1",
    "show_role_counts": "INTEGER NOT NULL DEFAULT 0",
    "show_footer": "INTEGER NOT NULL DEFAULT 1",
    "deduplicate": "INTEGER NOT NULL DEFAULT 0",
    "language": "TEXT NOT NULL DEFAULT 'de'",
    "layout_version": "INTEGER NOT NULL DEFAULT 0",
}
CONFIG_FIELDS = set(_FIELDS) - {"message_id"} | (set(EXTRA_COLUMNS) - {"sections_json", "layout_version", "image_key"}) | {"sections"}


def default_sections():
    return [{"id": key, "name": name, "emoji": icon, "show_count": key != "side"}
        for key, name, icon in [
            ("leadership", "Leitungs-Ebene", "👑"), ("management", "Chef-Ebene", "⭐"),
            ("high", "High-Team", "⚔️"), ("mid", "Mid-Team", "💬"),
            ("low", "Low-Team", "🤝"), ("side", "Nebenrollen", "")]]


def infer_section(name):
    name = str(name).casefold()
    for key, words in [
        ("leadership", ("inhaber", "owner", "projektleitung", "founder")),
        ("management", ("manager", "teamleitung", "supervisor")),
        ("high", ("ausbilder", "builder", "fraktion", "event management", "high-team")),
        ("mid", ("admin", "moderator", "moderation", "mid-team")),
        ("low", ("support", "helper", "low-team")),
    ]:
        if any(word in name for word in words):
            return key
    return "side"


def validate_config(raw, current):
    if not isinstance(raw, dict):
        raise ValueError("Ungültige Teamlisten-Einstellungen.")
    out = {key: value for key, value in raw.items() if key in CONFIG_FIELDS}
    for key in ("enabled", "show_empty", "show_counts", "show_status", "use_embed", "show_usernames", "show_nicknames", "show_image", "show_role_mentions", "show_role_counts", "show_footer", "deduplicate"):
        if key in out and not isinstance(out[key], bool):
            raise ValueError("Bitte einen gültigen Schalterwert verwenden.")
    for key, limit in (("title", MAX_TITLE), ("intro", MAX_TEXT), ("footer", MAX_TEXT)):
        if key in out and (not isinstance(out[key], str) or len(out[key]) > limit):
            raise ValueError("Ein Textfeld ist zu lang oder ungültig.")
    if "style" in out and out["style"] not in STYLES:
        raise ValueError("Unbekanntes Teamlisten-Layout.")
    if "language" in out and out["language"] not in {"de", "en"}:
        raise ValueError("Bitte Deutsch oder Englisch auswählen.")
    if "colour" in out and out["colour"] != "none" and not re.fullmatch(r"#[0-9a-fA-F]{6}", str(out["colour"])):
        raise ValueError("Bitte eine gültige Hex-Farbe verwenden.")
    if "channel_id" in out and out["channel_id"] and not re.fullmatch(r"[1-9][0-9]{0,18}", str(out["channel_id"])):
        raise ValueError("Bitte einen gültigen Textkanal auswählen.")
    if "image_source" in out and (not isinstance(out["image_source"], str) or out["image_source"] not in {"default", "upload", "url"}):
        raise ValueError("Bitte Standardbild, Upload oder Bildlink auswählen.")
    if "image_url" in out:
        from utils import teamlist_media
        out["image_url"] = teamlist_media.image_url(out["image_url"])
    if "sections" in out:
        sections, seen = out["sections"], set()
        if not isinstance(sections, list) or not 1 <= len(sections) <= MAX_SECTIONS:
            raise ValueError("Es sind 1 bis 12 Team-Ebenen möglich.")
        clean = []
        for entry in sections:
            if not isinstance(entry, dict):
                raise ValueError("Ungültige Team-Ebene.")
            key, name = str(entry.get("id", "")), str(entry.get("name", "")).strip()
            if not re.fullmatch(r"[a-zA-Z0-9_-]{1,64}", key) or key in seen or not 1 <= len(name) <= 80:
                raise ValueError("Jede Team-Ebene benötigt eine eindeutige ID und einen Namen.")
            icon = str(entry.get("emoji", ""))
            if len(icon) > 100 or not isinstance(entry.get("show_count", True), bool):
                raise ValueError("Ungültige Team-Ebene.")
            seen.add(key)
            clean.append({"id": key, "name": name, "emoji": icon, "show_count": entry.get("show_count", True)})
        out["sections"] = clean
    return {**current, **out}


def validate_groups(raw, config, guild):
    if not isinstance(raw, list) or len(raw) > MAX_GROUPS:
        raise ValueError("Es sind maximal 60 Teamrollen möglich.")
    keys = {section["id"] for section in config["sections"]}
    clean, seen = [], set()
    for entry in raw:
        if not isinstance(entry, dict):
            raise ValueError("Ungültige Teamrolle.")
        role_id = str(entry.get("role_id", ""))
        if not re.fullmatch(r"[1-9][0-9]{0,18}", role_id) or role_id in seen:
            raise ValueError("Bitte jede Teamrolle nur einmal auswählen.")
        role = guild.get_role(int(role_id))
        if role is None or role.is_default() or role.managed:
            raise ValueError("Bitte eine vorhandene, nicht verwaltete Teamrolle auswählen.")
        section = str(entry.get("section_key") or infer_section(role.name))
        if section not in keys:
            raise ValueError("Bitte jede Rolle einer vorhandenen Team-Ebene zuordnen.")
        label, icon = str(entry.get("label", "")), str(entry.get("emoji", ""))
        if len(label) > 100 or len(icon) > 100:
            raise ValueError("Rollenname oder Emoji ist zu lang.")
        seen.add(role_id)
        clean.append({"role_id": role_id, "section_key": section, "label": label, "emoji": icon})
    return clean


@asynccontextmanager
async def connection():
    Path(DB_PATH).parent.mkdir(parents=True, exist_ok=True)
    async with aiosqlite.connect(DB_PATH, timeout=20) as db:
        db.row_factory = aiosqlite.Row
        await ensure_schema(db)
        yield db


async def message_refs(db, guild_id):
    async with db.execute("SELECT * FROM teamlist_messages WHERE guild_id=? ORDER BY position,message_id", (guild_id,)) as cursor:
        return [dict(row) for row in await cursor.fetchall()]


async def remember_message(db, guild_id, channel_id, message_id, position):
    await db.execute("""INSERT INTO teamlist_messages VALUES (?,?,?,?,0)
        ON CONFLICT(message_id) DO UPDATE SET position=excluded.position,delete_pending=0""",
        (guild_id, channel_id, message_id, position))
    await db.commit()


async def forget_message(db, guild_id, message_id):
    await db.execute("DELETE FROM teamlist_messages WHERE guild_id=? AND message_id=?", (guild_id, message_id))
    await db.commit()


async def mark_surplus(db, guild_id, keep):
    if keep:
        await db.execute(f"UPDATE teamlist_messages SET delete_pending=1 WHERE guild_id=? AND message_id NOT IN ({','.join('?' for _ in keep)})", (guild_id, *keep))
    else:
        await db.execute("UPDATE teamlist_messages SET delete_pending=1 WHERE guild_id=?", (guild_id,))
    await db.commit()


async def image_metadata(db, guild_id):
    async with db.execute("SELECT digest,mime,extension,name,width,height,animated,length(data) AS bytes FROM teamlist_images WHERE guild_id=?", (guild_id,)) as cursor:
        row = await cursor.fetchone()
    return dict(row) if row else None


async def get_image(db, guild_id, digest):
    async with db.execute("SELECT * FROM teamlist_images WHERE guild_id=? AND digest=?", (guild_id,digest)) as cursor:
        row = await cursor.fetchone()
    return dict(row) if row else None


async def set_image(db, guild_id, image):
    if image is None:
        await db.execute("DELETE FROM teamlist_images WHERE guild_id=?", (guild_id,))
    else:
        await db.execute("""INSERT OR REPLACE INTO teamlist_images
            (guild_id,digest,mime,extension,name,width,height,animated,data) VALUES (?,?,?,?,?,?,?,?,?)""",
            (guild_id, image["digest"], image["mime"], image["extension"], image["name"], image["width"], image["height"], int(image["animated"]), image["data"]))
    await db.execute("UPDATE teamlist SET image_key=? WHERE guild_id=?", (image["digest"] if image else "",guild_id))
    await db.commit()

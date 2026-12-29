"""Persistente Einstellungen für die Statistik-Sprachkanäle eines Servers.

Jeder aktivierte Zähler besitzt genau einen vom Bot verwalteten
Sprachkanal. Die Kanal-IDs werden gespeichert, damit deaktivierte Zähler
nur ihre eigenen Kanäle entfernen und niemals einen fremden Kanal.
"""

from __future__ import annotations

import aiosqlite
import json
import re
import time
import unicodedata
from utils.schema_once import SchemaOnce

_schema = SchemaOnce()

MAX_CUSTOM_COUNTERS = 20

DB_PATH = "db/server_stats.db"
MAIN_SUPPORT_GUILD_ID = 1530378233579704370
FREE_KINDS = ("humans", "bots", "boosts")
PREMIUM_KINDS = ("online", "roles", "channels")
LOCAL_KINDS = FREE_KINDS + PREMIUM_KINDS
GLOBAL_KINDS = ("global_servers", "global_users", "global_commands")
KINDS = LOCAL_KINDS + GLOBAL_KINDS
DEFAULTS = {
    **{f"{kind}_enabled": False for kind in KINDS},
    **{f"{kind}_channel_id": None for kind in KINDS},
    # None: never chosen, 0: deliberately without a category.
    "category_id": None,
}

DEFAULT_LABELS = {
    "humans": ("👤", "Nutzer", "Members"),
    "bots": ("🤖", "Bots", "Bots"),
    "boosts": ("🚀", "Boosts", "Boosts"),
    "online": ("🟢", "Online", "Online"),
    "roles": ("🎭", "Rollen", "Roles"),
    "channels": ("📚", "Kanäle", "Channels"),
    "global_servers": ("🌐", "Alle Server", "All servers"),
    "global_users": ("👥", "Alle Nutzer", "All members"),
    "global_commands": ("⌨️", "Befehle", "Commands"),
}


def default_styles(language: str) -> dict:
    return {
        kind: {"emoji": labels[0], "name": labels[1 if language == "de" else 2]}
        for kind, labels in DEFAULT_LABELS.items()
    }


def normalize_styles(raw, allowed_kinds=KINDS) -> dict:
    """Partial update: null resets one counter, omitted kinds stay unchanged."""
    if not isinstance(raw, dict) or any(kind not in allowed_kinds for kind in raw):
        raise ValueError("Ungültiger Statistik-Zähler.")
    result = {}
    for kind, entry in raw.items():
        if entry is None:
            result[kind] = None
            continue
        if not isinstance(entry, dict):
            raise ValueError("Ungültige Zähler-Gestaltung.")
        name, emoji = entry.get("name"), entry.get("emoji")
        if not isinstance(name, str) or not isinstance(emoji, str):
            raise ValueError("Name und Emoji müssen Text sein.")
        name, emoji = name.strip(), emoji.strip()
        if not 1 <= len(name) <= 60 or any(
            unicodedata.category(char).startswith("C") for char in name
        ) or any(char in name for char in "<>"):
            raise ValueError("Der Zählername muss 1 bis 60 Zeichen enthalten, ohne Steuerzeichen oder Discord-Codes.")
        if not valid_channel_emoji(emoji):
            raise ValueError("Bitte ein normales Emoji statt eines Custom-Emoji-Codes verwenden.")
        result[kind] = {"name": name, "emoji": emoji}
    return result


def valid_channel_emoji(emoji: str) -> bool:
    return len(emoji) <= 16 and all(
        unicodedata.category(char) in {"So", "Sk", "Mn", "Me"}
        or char == "\u200d"
        or (char in "0123456789#*" and "\u20e3" in emoji)
        for char in emoji
    )


async def counter_styles(guild_id: int) -> dict:
    async with aiosqlite.connect(DB_PATH) as db:
        db.row_factory = aiosqlite.Row
        await _ensure(db)
        async with db.execute(
            "SELECT kind, name, emoji, configured_by FROM server_stats_styles WHERE guild_id=?",
            (int(guild_id),),
        ) as cursor:
            return {row["kind"]: dict(row) for row in await cursor.fetchall()}


async def save_styles(guild_id: int, updates: dict, actor: str) -> None:
    updates = normalize_styles(updates)
    async with aiosqlite.connect(DB_PATH) as db:
        await _ensure(db)
        await db.execute("BEGIN IMMEDIATE")
        for kind, entry in updates.items():
            if entry is None:
                await db.execute("DELETE FROM server_stats_styles WHERE guild_id=? AND kind=?", (int(guild_id), kind))
            else:
                await db.execute(
                    """INSERT INTO server_stats_styles(guild_id,kind,name,emoji,configured_by)
                    VALUES(?,?,?,?,?) ON CONFLICT(guild_id,kind) DO UPDATE SET
                    name=excluded.name,emoji=excluded.emoji,configured_by=excluded.configured_by""",
                    (int(guild_id), kind, entry["name"], entry["emoji"], str(actor)),
                )
        await db.commit()


async def _ensure(db: aiosqlite.Connection) -> None:
    await _schema.ensure(db, DB_PATH, _initialize_schema)


async def _initialize_schema(db: aiosqlite.Connection) -> None:
    await db.execute("BEGIN IMMEDIATE")
    await db.execute('''CREATE TABLE IF NOT EXISTS team_stat_panels(
        guild_id INTEGER NOT NULL,channel_id INTEGER NOT NULL,role_id INTEGER NOT NULL,
        message_id INTEGER NOT NULL,updated_at REAL NOT NULL,retry_at REAL NOT NULL DEFAULT 0,
        PRIMARY KEY(guild_id,channel_id,role_id))''')
    await db.execute("CREATE TABLE IF NOT EXISTS server_stats_rename_budget (channel_id INTEGER PRIMARY KEY, attempts TEXT NOT NULL, updated_at REAL NOT NULL)")
    await db.execute("""CREATE TABLE IF NOT EXISTS server_stats_styles (
        guild_id INTEGER NOT NULL, kind TEXT NOT NULL, name TEXT NOT NULL,
        emoji TEXT NOT NULL DEFAULT '', configured_by TEXT NOT NULL DEFAULT '',
        PRIMARY KEY(guild_id,kind)
    )""")
    await db.execute("""CREATE TABLE IF NOT EXISTS server_stats_custom (
        guild_id INTEGER NOT NULL, id TEXT NOT NULL, name TEXT NOT NULL,
        emoji TEXT NOT NULL DEFAULT '', role_id INTEGER NOT NULL,
        enabled INTEGER NOT NULL DEFAULT 1, channel_id INTEGER,
        deleted INTEGER NOT NULL DEFAULT 0, configured_by TEXT NOT NULL DEFAULT '',
        PRIMARY KEY (guild_id, id)
    )""")
    await db.execute(
        """
        CREATE TABLE IF NOT EXISTS server_stats (
            guild_id INTEGER PRIMARY KEY,
            humans_enabled INTEGER NOT NULL DEFAULT 0,
            bots_enabled INTEGER NOT NULL DEFAULT 0,
            boosts_enabled INTEGER NOT NULL DEFAULT 0,
            online_enabled INTEGER NOT NULL DEFAULT 0,
            roles_enabled INTEGER NOT NULL DEFAULT 0,
            channels_enabled INTEGER NOT NULL DEFAULT 0,
            humans_channel_id INTEGER,
            bots_channel_id INTEGER,
            boosts_channel_id INTEGER,
            online_channel_id INTEGER,
            roles_channel_id INTEGER,
            channels_channel_id INTEGER
        )
        """
    )

    # Jede neue Statistik lässt sich ohne Datenverlust an eine bereits
    # bestehende Installation anhängen.
    async with db.execute("PRAGMA table_info(server_stats)") as cursor:
        columns = {str(row[1]) for row in await cursor.fetchall()}
    for kind in KINDS:
        enabled = f"{kind}_enabled"
        channel = f"{kind}_channel_id"
        if enabled not in columns:
            await db.execute(
                f"ALTER TABLE server_stats ADD COLUMN {enabled} INTEGER NOT NULL DEFAULT 0"
            )
            columns.add(enabled)
        if channel not in columns:
            await db.execute(f"ALTER TABLE server_stats ADD COLUMN {channel} INTEGER")
            columns.add(channel)

    if "category_id" not in columns:
        await db.execute("ALTER TABLE server_stats ADD COLUMN category_id INTEGER")

    # Migration der kurzzeitig ausgelieferten Variante mit `total_*`:
    # Der vorhandene Kanal wird zum Boost-Zähler, statt unverwaltet auf
    # dem Server zurückzubleiben.
    if "total_enabled" in columns:
        await db.execute(
            """UPDATE server_stats SET boosts_enabled = total_enabled
               WHERE boosts_enabled = 0 AND total_enabled = 1"""
        )
    if "total_channel_id" in columns:
        await db.execute(
            """UPDATE server_stats SET boosts_channel_id = total_channel_id
               WHERE boosts_channel_id IS NULL AND total_channel_id IS NOT NULL"""
        )
    await db.commit()


async def reserve_rename(channel_id: int, *, now=None) -> bool:
    """Two reservations per 610s, shared across writers and process restarts."""
    stamp = time.time() if now is None else float(now)
    async with aiosqlite.connect(DB_PATH) as db:
        await _ensure(db)
        await db.execute("BEGIN IMMEDIATE")
        async with db.execute("SELECT attempts FROM server_stats_rename_budget WHERE channel_id=?", (int(channel_id),)) as cursor:
            row = await cursor.fetchone()
        recent = [value for value in json.loads(row[0] if row else '[]') if stamp - value < 610]
        if len(recent) >= 2:
            await db.rollback()
            return False
        await db.execute("INSERT OR REPLACE INTO server_stats_rename_budget VALUES(?,?,?)", (int(channel_id), json.dumps([*recent, stamp]), stamp))
        await db.execute("DELETE FROM server_stats_rename_budget WHERE updated_at<?", (stamp - 86400,))
        await db.commit()
        return True


async def manages_counter(guild_id: int, channel_id: int) -> bool:
    settings = await get(guild_id)
    if any(settings.get(f"{kind}_enabled") and settings.get(f"{kind}_channel_id") == channel_id for kind in KINDS):
        return True
    return any(item.get('enabled') and not item.get('deleted') and item.get('channel_id') == channel_id for item in await custom_entries(guild_id))


async def get(guild_id: int) -> dict:
    async with aiosqlite.connect(DB_PATH) as db:
        db.row_factory = aiosqlite.Row
        await _ensure(db)
        async with db.execute(
            "SELECT * FROM server_stats WHERE guild_id = ?", (int(guild_id),)
        ) as cursor:
            row = await cursor.fetchone()

    if row is None:
        return dict(DEFAULTS)

    result = dict(DEFAULTS)
    for kind in KINDS:
        result[f"{kind}_enabled"] = bool(row[f"{kind}_enabled"])
        channel_id = row[f"{kind}_channel_id"]
        result[f"{kind}_channel_id"] = int(channel_id) if channel_id else None
    result["category_id"] = None if row["category_id"] is None else int(row["category_id"])
    return result


async def set_category(guild_id: int, category_id: int | None) -> None:
    """Remember where counters belong. None means deliberately no category."""
    await save(guild_id, {})
    async with aiosqlite.connect(DB_PATH) as db:
        await _ensure(db)
        await db.execute("UPDATE server_stats SET category_id=? WHERE guild_id=?", (int(category_id or 0), int(guild_id)))
        await db.commit()


def counter_channels(guild, settings: dict, custom: list[dict]) -> list:
    """Existing channels of all managed counters."""
    ids = [settings.get(f"{kind}_channel_id") for kind in KINDS] + [entry["channel_id"] for entry in custom]
    return [channel for channel in (guild.get_channel(i) for i in ids if i) if channel is not None]


def category_of(guild, settings: dict, custom: list[dict]):
    """The chosen category, else the one all existing counters already share."""
    chosen = settings.get("category_id")
    if chosen is None:
        shared = {getattr(channel, "category_id", None) for channel in counter_channels(guild, settings, custom)}
        chosen = shared.pop() if len(shared) == 1 else None
    category = guild.get_channel(chosen) if chosen else None
    return category if str(getattr(category, "type", "")) == "category" else None


async def save(guild_id: int, updates: dict) -> dict:
    """Speichert nur übermittelte Schalter; Kanal-IDs bleiben erhalten."""
    current = await get(guild_id)
    for kind in KINDS:
        key = f"{kind}_enabled"
        if key in updates:
            current[key] = bool(updates[key])

    enabled_columns = [f"{kind}_enabled" for kind in KINDS]
    channel_columns = [f"{kind}_channel_id" for kind in KINDS]
    columns = ["guild_id", *enabled_columns, *channel_columns]
    values = [int(guild_id)]
    values.extend(int(current[name]) for name in enabled_columns)
    values.extend(current[name] for name in channel_columns)
    assignments = ", ".join(f"{name} = excluded.{name}" for name in enabled_columns)

    async with aiosqlite.connect(DB_PATH) as db:
        await _ensure(db)
        await db.execute(
            f"""
            INSERT INTO server_stats ({', '.join(columns)})
            VALUES ({', '.join('?' for _ in columns)})
            ON CONFLICT(guild_id) DO UPDATE SET {assignments}
            """,
            values,
        )
        await db.commit()
    return await get(guild_id)


async def set_channel(guild_id: int, kind: str, channel_id: int | None) -> None:
    if kind not in KINDS:
        raise ValueError(f"Unbekannter Server-Stats-Typ: {kind}")
    # `save` legt die Zeile an, ohne bestehende Schalter zurückzusetzen.
    await save(guild_id, {})
    async with aiosqlite.connect(DB_PATH) as db:
        await _ensure(db)
        await db.execute(
            f"UPDATE server_stats SET {kind}_channel_id = ? WHERE guild_id = ?",
            (int(channel_id) if channel_id else None, int(guild_id)),
        )
        await db.commit()


async def enabled_guild_ids() -> list[int]:
    where = " OR ".join(f"{kind}_enabled = 1" for kind in KINDS)
    async with aiosqlite.connect(DB_PATH) as db:
        await _ensure(db)
        async with db.execute(
            f"SELECT guild_id FROM server_stats WHERE {where} UNION "
            "SELECT guild_id FROM server_stats_custom WHERE enabled=1 OR channel_id IS NOT NULL OR deleted=1"
        ) as cursor:
            return [int(row[0]) for row in await cursor.fetchall()]


def normalize_custom(raw) -> list[dict]:
    if not isinstance(raw, list) or len(raw) > MAX_CUSTOM_COUNTERS:
        raise ValueError("Es sind maximal 20 eigene Rollen-Zähler möglich.")
    result, seen = [], set()
    for entry in raw:
        if not isinstance(entry, dict):
            raise ValueError("Ungültiger Rollen-Zähler.")
        key = str(entry.get("id", ""))
        if not re.fullmatch(r"[a-zA-Z0-9_-]{1,64}", key) or key in seen:
            raise ValueError("Ungültige oder doppelte Zähler-ID.")
        seen.add(key)
        name = str(entry.get("name", "")).strip()
        if not name or len(name) > 60 or any(unicodedata.category(c).startswith("C") for c in name):
            raise ValueError("Der Zählername muss 1 bis 60 Zeichen lang sein und darf keine Steuerzeichen enthalten.")
        icon = str(entry.get("emoji", "")).strip()
        # Voice-channel names render Unicode only, never Discord custom markup.
        if len(icon) > 16 or any(
            not (unicodedata.category(c) in {"So", "Sk", "Mn", "Me"} or c == "\u200d" or
                 (c in "0123456789#*" and "\u20e3" in icon)) for c in icon
        ):
            raise ValueError("Bitte ein normales Emoji statt eines Custom-Emoji-Codes verwenden.")
        role = str(entry.get("role_id", ""))
        if not re.fullmatch(r"[1-9][0-9]{0,19}", role) or int(role) >= 2**63:
            raise ValueError("Bitte eine gültige Serverrolle auswählen.")
        enabled = entry.get("enabled", True)
        if not isinstance(enabled, bool):
            raise ValueError("Der Aktivierungsstatus muss ein Schalterwert sein.")
        result.append({"id": key, "name": name, "emoji": icon, "role_id": int(role), "enabled": enabled})
    return result


def custom_channel_name(entry: dict, count: int) -> str:
    return f"{entry['emoji'] + ' ' if entry.get('emoji') else ''}{entry['name']}: {int(count)}"[:100]


async def custom_entries(guild_id: int, *, include_deleted=False) -> list[dict]:
    async with aiosqlite.connect(DB_PATH) as db:
        db.row_factory = aiosqlite.Row
        await _ensure(db)
        async with db.execute(
            "SELECT * FROM server_stats_custom WHERE guild_id=?" + ("" if include_deleted else " AND deleted=0") + " ORDER BY rowid",
            (int(guild_id),),
        ) as cursor:
            return [dict(row) for row in await cursor.fetchall()]


async def save_custom(guild_id: int, entries: list[dict], actor: str) -> None:
    """Server-owned channel IDs survive edits; removals remain queued until cleanup."""
    async with aiosqlite.connect(DB_PATH) as db:
        await _ensure(db)
        await db.execute("BEGIN IMMEDIATE")
        keep = [entry["id"] for entry in entries]
        if keep:
            await db.execute(
                f"UPDATE server_stats_custom SET deleted=1,enabled=0 WHERE guild_id=? AND id NOT IN ({','.join('?' for _ in keep)})",
                (guild_id, *keep),
            )
        else:
            await db.execute("UPDATE server_stats_custom SET deleted=1,enabled=0 WHERE guild_id=?", (guild_id,))
        for entry in entries:
            await db.execute("""INSERT INTO server_stats_custom(guild_id,id,name,emoji,role_id,enabled,configured_by)
                VALUES (?,?,?,?,?,?,?) ON CONFLICT(guild_id,id) DO UPDATE SET
                name=excluded.name,emoji=excluded.emoji,role_id=excluded.role_id,
                enabled=excluded.enabled,configured_by=excluded.configured_by,deleted=0""",
                (guild_id, entry["id"], entry["name"], entry["emoji"], entry["role_id"], int(entry["enabled"]), actor))
        await db.commit()


async def set_custom_channel(guild_id: int, key: str, channel_id: int | None) -> None:
    async with aiosqlite.connect(DB_PATH) as db:
        await _ensure(db)
        await db.execute("UPDATE server_stats_custom SET channel_id=? WHERE guild_id=? AND id=?", (channel_id, guild_id, key))
        await db.commit()


async def finish_custom_removal(guild_id: int, key: str) -> None:
    async with aiosqlite.connect(DB_PATH) as db:
        await _ensure(db)
        await db.execute("DELETE FROM server_stats_custom WHERE guild_id=? AND id=? AND deleted=1", (guild_id, key))
        await db.commit()


async def role_counts(guild) -> dict[int, int]:
    """Count human role holders only after completing the guild member cache."""
    import asyncio
    expected = getattr(guild, "member_count", None)
    if expected is not None and len(guild.members) < expected:
        await asyncio.wait_for(guild.chunk(cache=True), timeout=20)
        if len(guild.members) < (getattr(guild, "member_count", None) or expected):
            raise RuntimeError("Die Rollen-Zähler sind noch nicht verfügbar: Die Mitgliederliste ist unvollständig.")
    counts = {role.id: 0 for role in guild.roles}
    for member in guild.members:
        if not member.bot:
            for role in member.roles:
                counts[role.id] = counts.get(role.id, 0) + 1
    return counts

"""Saved state of the statistic channels. The rules are in server_stats_service.py.

Every active statistic owns one voice channel. Channel IDs are stored, so the
bot only ever removes channels it created. A channel the server picked itself is
listed in ``server_stats_channels`` and is handed back instead of deleted.
"""

from __future__ import annotations

import aiosqlite
import json
import re
import time
import unicodedata
from utils.schema_once import SchemaOnce

_schema = SchemaOnce()

# Statistics a server designs itself. Built-in ones do not use a place.
FREE_CUSTOM_COUNTERS = 3
MAX_CUSTOM_COUNTERS = 13
# Servers from before the limit may keep more saved. They are paused, not deleted.
STORED_CUSTOM_COUNTERS = 20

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



class Invalid(ValueError):
    """A value somebody sent cannot be stored. Says why in both languages."""

    def __init__(self, de: str, en: str):
        self.en = en
        super().__init__(de)


SOURCES = ("members", "online", "voice", "joined", "emojis", "stickers")
MEMBER_SOURCES = SOURCES[:4]
PREMIUM_SOURCES = ("online",)
PEOPLE = ("humans", "bots", "all")
MATCHES = ("any", "all")
MAX_FILTER_ROLES = 10

INTERVALS = (0, 10, 15, 30, 60, 360)
OPTIONS = {
    "interval": 0,             # minutes between two renames, 0 = as soon as Discord allows
    "number_format": "plain",  # plain 12345, grouped 12.345, short 12,3 Tsd.
    "on_deleted": "recreate",  # or "disable"
    "auto_repair": True,       # restore the bot's own access and the join lock
    "sync_order": True,        # move the Discord channels when the order changes
    "setup_done": False,
    "order": [],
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
        raise Invalid("Ungültiger Statistik-Zähler.", "Invalid statistics counter.")
    result = {}
    for kind, entry in raw.items():
        if entry is None:
            result[kind] = None
            continue
        if not isinstance(entry, dict):
            raise Invalid("Ungültige Zähler-Gestaltung.", "Invalid counter design.")
        name, emoji = clean_text(entry.get("name"), entry.get("emoji"))
        if "<" in name or ">" in name:
            raise Invalid("Der Name darf keine Discord-Codes enthalten.", "The name must not contain Discord codes.")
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
    await write(guild_id, styles=normalize_styles(updates), actor=actor)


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
    await db.execute("""CREATE TABLE IF NOT EXISTS server_stats_options (
        guild_id INTEGER PRIMARY KEY, data TEXT NOT NULL DEFAULT '{}',
        configured_by TEXT NOT NULL DEFAULT '{}'
    )""")
    await db.execute("""CREATE TABLE IF NOT EXISTS server_stats_channels (
        guild_id INTEGER NOT NULL, channel_id INTEGER NOT NULL, before TEXT NOT NULL DEFAULT '{}',
        PRIMARY KEY (guild_id, channel_id)
    )""")
    async with db.execute("PRAGMA table_info(server_stats_custom)") as cursor:
        known = {str(row[1]) for row in await cursor.fetchall()}
    for column, kind in (("source", "TEXT NOT NULL DEFAULT 'members'"), ("filters", "TEXT NOT NULL DEFAULT '{}'")):
        if column not in known:
            await db.execute(f"ALTER TABLE server_stats_custom ADD COLUMN {column} {kind}")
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


async def reserve_rename(channel_id: int, *, now=None, spacing: float = 0) -> bool:
    """Two reservations per 610s, shared across writers and process restarts."""
    stamp = time.time() if now is None else float(now)
    async with aiosqlite.connect(DB_PATH) as db:
        await _ensure(db)
        await db.execute("BEGIN IMMEDIATE")
        attempts = await _attempts(db, channel_id)
        if _wait(attempts, stamp, spacing) > 0:
            await db.rollback()
            return False
        kept = [*attempts, stamp][-3:]
        await db.execute("INSERT OR REPLACE INTO server_stats_rename_budget VALUES(?,?,?)", (int(channel_id), json.dumps(kept), stamp))
        await db.execute("DELETE FROM server_stats_rename_budget WHERE updated_at<?", (stamp - 86400,))
        await db.commit()
        return True


async def _attempts(db, channel_id: int) -> list[float]:
    async with db.execute("SELECT attempts FROM server_stats_rename_budget WHERE channel_id=?", (int(channel_id),)) as cursor:
        row = await cursor.fetchone()
    return json.loads(row[0]) if row else []


def _wait(attempts: list[float], now: float, spacing: float = 0) -> float:
    recent = [stamp for stamp in attempts if now - stamp < 610]
    limit = recent[-2] + 610 - now if len(recent) >= 2 else 0
    return max(0, limit, attempts[-1] + spacing - now if attempts and spacing else 0)


async def rename_times(channel_ids) -> dict[int, dict]:
    """When each channel was last renamed and how long Discord wants us to wait."""
    ids = [int(i) for i in channel_ids if i]
    if not ids:
        return {}
    async with aiosqlite.connect(DB_PATH) as db:
        await _ensure(db)
        async with db.execute(f"SELECT channel_id, attempts FROM server_stats_rename_budget WHERE channel_id IN ({','.join('?' * len(ids))})", ids) as cursor:
            rows = await cursor.fetchall()
    now = time.time()
    return {int(row[0]): {"at": json.loads(row[1])[-1], "attempts": json.loads(row[1]), "wait": _wait(json.loads(row[1]), now)}
            for row in rows if json.loads(row[1])}


async def rename_wait(channel_id: int, spacing: float = 0) -> float:
    saved = (await rename_times([channel_id])).get(int(channel_id))
    return _wait(saved["attempts"], time.time(), spacing) if saved else 0


async def manages_counter(guild_id: int, channel_id: int) -> bool:
    settings = await get(guild_id)
    if any(settings.get(f"{kind}_enabled") and settings.get(f"{kind}_channel_id") == channel_id for kind in KINDS):
        return True
    return any(item.get('enabled') and not item.get('deleted') and item.get('channel_id') == channel_id for item in await custom_entries(guild_id))


def _settings(row) -> dict:
    result = dict(DEFAULTS)
    if row is None:
        return result
    for kind in KINDS:
        result[f"{kind}_enabled"] = bool(row[f"{kind}_enabled"])
        channel_id = row[f"{kind}_channel_id"]
        result[f"{kind}_channel_id"] = int(channel_id) if channel_id else None
    result["category_id"] = None if row["category_id"] is None else int(row["category_id"])
    return result


async def get(guild_id: int) -> dict:
    async with aiosqlite.connect(DB_PATH) as db:
        db.row_factory = aiosqlite.Row
        await _ensure(db)
        async with db.execute("SELECT * FROM server_stats WHERE guild_id = ?", (int(guild_id),)) as cursor:
            return _settings(await cursor.fetchone())


async def set_category(guild_id: int, category_id: int | None) -> None:
    """Remember where counters belong. None means deliberately no category."""
    await write(guild_id, category=category_id)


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
    """Save only the switches that were sent. Channel IDs stay."""
    await write(guild_id, switches={kind: updates[f"{kind}_enabled"] for kind in KINDS if f"{kind}_enabled" in updates})
    return await get(guild_id)


async def set_channel(guild_id: int, kind: str, channel_id: int | None) -> None:
    if kind not in KINDS:
        raise ValueError(f"Unbekannter Server-Stats-Typ: {kind}")
    async with aiosqlite.connect(DB_PATH) as db:
        await _ensure(db)
        await db.execute("INSERT OR IGNORE INTO server_stats(guild_id) VALUES(?)", (int(guild_id),))
        await db.execute(f"UPDATE server_stats SET {kind}_channel_id=? WHERE guild_id=?", (int(channel_id) if channel_id else None, int(guild_id)))
        await db.commit()


async def enabled_guild_ids() -> list[int]:
    return sorted(await watched())


async def watched() -> dict[int, dict[str, set]]:
    """What each server counts and in which channels. One query keeps every other event free."""
    result: dict[int, dict[str, set]] = {}
    kinds = ", ".join(f"{kind}_enabled, {kind}_channel_id" for kind in KINDS)
    entry = lambda guild_id: result.setdefault(int(guild_id), {"needs": set(), "channels": set()})  # noqa: E731
    async with aiosqlite.connect(DB_PATH) as db:
        await _ensure(db)
        async with db.execute(f"SELECT guild_id, {kinds} FROM server_stats") as cursor:
            async for row in cursor:
                needs = {kind for index, kind in enumerate(KINDS) if row[1 + index * 2]}
                channels = {int(row[2 + index * 2]) for index in range(len(KINDS)) if row[2 + index * 2]}
                if needs or channels:  # A leftover channel of a switched off statistic still has to go.
                    entry(row[0])["needs"] |= needs
                    entry(row[0])["channels"] |= channels
        async with db.execute("SELECT guild_id, enabled, source, filters, channel_id FROM server_stats_custom WHERE enabled=1 OR channel_id IS NOT NULL OR deleted=1") as cursor:
            async for guild_id, enabled, source, filters, channel_id in cursor:
                found = entry(guild_id)
                if channel_id:
                    found["channels"].add(int(channel_id))
                if enabled:
                    found["needs"].add(f"custom_{source}")
                    if source in MEMBER_SOURCES:
                        found["needs"].add("member_roles")
    return result


def read_filters(raw, role_id: int = 0) -> dict:
    """Saved filters with whole-number role IDs. Old rows only know ``role_id``."""
    try:
        data = json.loads(raw or "{}") if not isinstance(raw, dict) else raw
    except ValueError:
        data = {}
    ids = lambda key: [int(i) for i in data.get(key) or () if str(i).isdigit()]  # noqa: E731
    roles = ids("roles") or ([int(role_id)] if role_id else [])
    return {"roles": roles, "exclude": ids("exclude"),
            "match": data.get("match") if data.get("match") in MATCHES else "any",
            "people": data.get("people") if data.get("people") in PEOPLE else "humans"}


def clean_text(name, emoji) -> tuple[str, str]:
    if not isinstance(name, str) or not isinstance(emoji, str):
        raise Invalid("Name und Emoji müssen Text sein.", "Name and emoji must be text.")
    name, emoji = name.strip(), emoji.strip()
    if not 1 <= len(name) <= 60 or any(unicodedata.category(char).startswith("C") for char in name):
        raise Invalid("Der Name darf 1 bis 60 Zeichen lang sein und keine Steuerzeichen enthalten.", "The name can have 1 to 60 characters and no control characters.")
    if not valid_channel_emoji(emoji):  # Channel names render Unicode only, never Discord's custom markup.
        raise Invalid("Bitte ein normales Emoji statt eines Custom-Emoji-Codes verwenden.", "Please use a regular emoji instead of a custom emoji code.")
    return name, emoji


def _role_ids(raw) -> list[int]:
    if not isinstance(raw, (list, tuple)) or len(raw) > MAX_FILTER_ROLES:
        raise Invalid("Es sind höchstens 10 Rollen je Filter möglich.", "A filter can have up to 10 roles.")
    result = []
    for value in raw:
        if not re.fullmatch(r"[1-9][0-9]{0,19}", str(value)) or int(value) >= 2**63:
            raise Invalid("Bitte eine gültige Serverrolle auswählen.", "Please select a valid server role.")
        if int(value) not in result:
            result.append(int(value))
    return result


def clean_custom(entry) -> dict:
    """One statistic in the form it is stored. ``role_id`` alone means one role."""
    if not isinstance(entry, dict):
        raise Invalid("Ungültige Statistik.", "Invalid statistic.")
    key = str(entry.get("id", ""))
    if not re.fullmatch(r"[a-zA-Z0-9_-]{1,64}", key):
        raise Invalid("Ungültige oder doppelte Kennung einer Statistik.", "Invalid or duplicate statistic ID.")
    name, emoji = clean_text(entry.get("name", ""), entry.get("emoji", ""))
    source, people, match = entry.get("source", "members"), entry.get("people", "humans"), entry.get("match", "any")
    if source not in SOURCES or people not in PEOPLE or match not in MATCHES:
        raise Invalid("Diese Statistik gibt es nicht.", "This statistic does not exist.")
    enabled = entry.get("enabled", True)
    if not isinstance(enabled, bool):
        raise Invalid("Der Aktivierungsstatus muss ein Schalterwert sein.", "The enabled setting must be on or off.")
    roles = entry.get("roles")
    if roles is None:
        roles = [] if entry.get("role_id") in (None, "", 0, "0") else [entry["role_id"]]
    roles, exclude = _role_ids(roles), _role_ids(entry.get("exclude") or [])
    if source not in MEMBER_SOURCES:
        roles, exclude, people, match = [], [], "all", "any"
    if set(roles) & set(exclude):
        raise Invalid("Eine Rolle kann nicht gleichzeitig zählen und ausgenommen sein.", "A role cannot be counted and excluded at the same time.")
    return {"id": key, "name": name, "emoji": emoji, "source": source, "roles": roles, "exclude": exclude,
            "match": match, "people": people, "enabled": enabled}


def normalize_custom(raw) -> list[dict]:
    if not isinstance(raw, list) or len(raw) > STORED_CUSTOM_COUNTERS:
        raise Invalid("Es sind höchstens 13 eigene Statistiken möglich.", "Up to 13 statistics of your own are possible.")
    result = [clean_custom(entry) for entry in raw]
    if len({entry["id"] for entry in result}) != len(result):
        raise Invalid("Ungültige oder doppelte Kennung einer Statistik.", "Invalid or duplicate statistic ID.")
    return result


def clean_options(raw, current: dict | None = None) -> dict:
    """Merge a partial change. Unknown or wrong values are refused, not guessed."""
    if not isinstance(raw, dict) or raw.keys() - OPTIONS.keys():
        raise Invalid("Diese Einstellung gibt es nicht.", "This setting does not exist.")
    result = {**OPTIONS, **(current or {}), **raw}
    if type(result["interval"]) is not int or result["interval"] not in INTERVALS:
        raise Invalid("Dieser Abstand ist nicht möglich.", "This interval is not possible.")
    if result["number_format"] not in ("plain", "grouped", "short") or result["on_deleted"] not in ("recreate", "disable"):
        raise Invalid("Diese Einstellung gibt es nicht.", "This setting does not exist.")
    if any(type(result[key]) is not bool for key in ("auto_repair", "sync_order", "setup_done")):
        raise Invalid("Diese Einstellung gibt es nicht.", "This setting does not exist.")
    order = result["order"]
    if not isinstance(order, list) or len(order) > 40 or any(not isinstance(key, str) or len(key) > 80 for key in order):
        raise Invalid("Diese Reihenfolge ist nicht möglich.", "This order is not possible.")
    result["order"] = list(dict.fromkeys(order))
    return result


def default_channel_name(emoji: str, name: str, shown: str) -> str:
    return f"{emoji + ' ' if emoji else ''}{name}: {shown}"[:100]


def _custom_row(row) -> dict:
    entry = dict(row)
    filters = read_filters(entry.pop("filters", None), entry["role_id"] if entry.get("source", "members") in MEMBER_SOURCES else 0)
    return {**entry, **filters, "enabled": bool(entry["enabled"]), "deleted": bool(entry["deleted"])}


async def custom_entries(guild_id: int, *, include_deleted=False) -> list[dict]:
    async with aiosqlite.connect(DB_PATH) as db:
        db.row_factory = aiosqlite.Row
        await _ensure(db)
        return await _custom(db, guild_id, include_deleted)


async def _custom(db, guild_id: int, include_deleted: bool) -> list[dict]:
    async with db.execute(
        "SELECT * FROM server_stats_custom WHERE guild_id=?" + ("" if include_deleted else " AND deleted=0") + " ORDER BY rowid",
        (int(guild_id),),
    ) as cursor:
        return [_custom_row(row) for row in await cursor.fetchall()]


async def load(guild_id: int) -> dict:
    """Everything one server saved, read in a single connection."""
    gid = (int(guild_id),)
    async with aiosqlite.connect(DB_PATH) as db:
        db.row_factory = aiosqlite.Row
        await _ensure(db)
        async with db.execute("SELECT * FROM server_stats WHERE guild_id=?", gid) as cursor:
            settings = _settings(await cursor.fetchone())
        async with db.execute("SELECT kind, name, emoji, configured_by FROM server_stats_styles WHERE guild_id=?", gid) as cursor:
            styles = {row["kind"]: dict(row) for row in await cursor.fetchall()}
        async with db.execute("SELECT data, configured_by FROM server_stats_options WHERE guild_id=?", gid) as cursor:
            row = await cursor.fetchone()
        async with db.execute("SELECT channel_id, before FROM server_stats_channels WHERE guild_id=?", gid) as cursor:
            adopted = {int(entry["channel_id"]): json.loads(entry["before"]) for entry in await cursor.fetchall()}
        entries = await _custom(db, guild_id, True)
    saved = json.loads(row["data"]) if row else {}
    options = {**OPTIONS, **{key: value for key, value in saved.items() if key in OPTIONS}}
    try:
        options = clean_options(options)
    except ValueError:  # A template from elsewhere must not stop the counters.
        options = dict(OPTIONS)
    return {"settings": settings, "styles": styles, "options": options, "adopted": adopted,
            "premium_by": json.loads(row["configured_by"]) if row else {},
            "custom": [entry for entry in entries if not entry["deleted"]],
            "removed": [entry for entry in entries if entry["deleted"]]}


async def write(guild_id: int, *, switches=None, styles=None, custom=None, options=None, premium_by=None, category=..., actor="") -> None:
    """One transaction for one change, so nobody ever sees half of it."""
    gid = int(guild_id)
    async with aiosqlite.connect(DB_PATH) as db:
        await _ensure(db)
        await db.execute("BEGIN IMMEDIATE")
        if switches or category is not ... or custom is not None:
            await db.execute("INSERT OR IGNORE INTO server_stats(guild_id) VALUES(?)", (gid,))
            for kind, enabled in (switches or {}).items():
                if kind not in KINDS:
                    raise Invalid("Ungültiger Statistik-Zähler.", "Invalid statistics counter.")
                await db.execute(f"UPDATE server_stats SET {kind}_enabled=? WHERE guild_id=?", (int(enabled), gid))
            if category is not ...:
                await db.execute("UPDATE server_stats SET category_id=? WHERE guild_id=?", (int(category or 0), gid))
        for kind, entry in (styles or {}).items():
            if entry is None:
                await db.execute("DELETE FROM server_stats_styles WHERE guild_id=? AND kind=?", (gid, kind))
            else:
                await db.execute("INSERT OR REPLACE INTO server_stats_styles(guild_id,kind,name,emoji,configured_by) VALUES(?,?,?,?,?)",
                                 (gid, kind, entry["name"], entry["emoji"], str(actor)))
        if custom is not None:
            await _write_custom(db, gid, custom, str(actor))
        if options is not None or premium_by is not None:
            await db.execute("INSERT OR IGNORE INTO server_stats_options(guild_id) VALUES(?)", (gid,))
            for column, value in (("data", options), ("configured_by", premium_by)):
                if value is not None:
                    await db.execute(f"UPDATE server_stats_options SET {column}=? WHERE guild_id=?", (json.dumps(value), gid))
        await db.commit()


async def _write_custom(db, guild_id: int, entries: list[dict], actor: str) -> None:
    """Channel IDs survive edits. Removed entries stay queued until their channel is gone."""
    keep = [entry["id"] for entry in entries]
    await db.execute(
        "UPDATE server_stats_custom SET deleted=1,enabled=0 WHERE guild_id=?" + (f" AND id NOT IN ({','.join('?' * len(keep))})" if keep else ""),
        (guild_id, *keep),
    )
    for entry in entries:
        filters = json.dumps({"roles": [str(i) for i in entry["roles"]], "exclude": [str(i) for i in entry["exclude"]],
                              "match": entry["match"], "people": entry["people"]})
        row = (entry["name"], entry["emoji"], entry["roles"][0] if entry["roles"] else 0, entry["source"], filters, int(entry["enabled"]))
        # Only a real change passes on who is responsible for the entry.
        await db.execute("""INSERT INTO server_stats_custom(name,emoji,role_id,source,filters,enabled,guild_id,id,configured_by)
            VALUES (?,?,?,?,?,?,?,?,?) ON CONFLICT(guild_id,id) DO UPDATE SET
            name=excluded.name,emoji=excluded.emoji,role_id=excluded.role_id,source=excluded.source,filters=excluded.filters,
            enabled=excluded.enabled,configured_by=CASE WHEN ? THEN configured_by ELSE excluded.configured_by END,deleted=0""",
            (*row, guild_id, entry["id"], actor, int(bool(entry.get("unchanged")))))


async def save_custom(guild_id: int, entries: list[dict], actor: str) -> None:
    await write(guild_id, custom=normalize_custom(entries), actor=actor)


async def set_custom_channel(guild_id: int, key: str, channel_id: int | None) -> None:
    async with aiosqlite.connect(DB_PATH) as db:
        await _ensure(db)
        await db.execute("UPDATE server_stats_custom SET channel_id=? WHERE guild_id=? AND id=?", (channel_id, guild_id, key))
        await db.commit()


async def switch_off(guild_id: int, key: str) -> None:
    """Somebody deleted the channel and the server wants it to stay away."""
    async with aiosqlite.connect(DB_PATH) as db:
        await _ensure(db)
        if key in KINDS:
            await db.execute(f"UPDATE server_stats SET {key}_enabled=0,{key}_channel_id=NULL WHERE guild_id=?", (guild_id,))
        else:
            await db.execute("UPDATE server_stats_custom SET enabled=0,channel_id=NULL WHERE guild_id=? AND id=?", (guild_id, key.removeprefix("custom:")))
        await db.commit()


async def set_adopted(guild_id: int, channel_id: int, before: dict | None) -> None:
    """Remember a channel the server chose itself, or forget it with None."""
    async with aiosqlite.connect(DB_PATH) as db:
        await _ensure(db)
        if before is None:
            await db.execute("DELETE FROM server_stats_channels WHERE guild_id=? AND channel_id=?", (guild_id, channel_id))
        else:
            await db.execute("INSERT OR REPLACE INTO server_stats_channels VALUES(?,?,?)", (guild_id, channel_id, json.dumps(before)))
        await db.commit()


async def finish_custom_removal(guild_id: int, key: str) -> None:
    async with aiosqlite.connect(DB_PATH) as db:
        await _ensure(db)
        await db.execute("DELETE FROM server_stats_custom WHERE guild_id=? AND id=? AND deleted=1", (guild_id, key))
        await db.commit()

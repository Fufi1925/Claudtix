"""
Per-guild behaviour settings.

The registry for everything the settings tab, the connected AI and Cloudy can
change. A setting only belongs here when code reads it: the places are listed
in cogs/events/guild_settings_enforcement.py.

Everything lives in one table so a single query loads a guild's whole
behaviour profile, and it is cached because some of these are checked on
every message.
"""

from __future__ import annotations

import logging
import os
import re
import time
from dataclasses import dataclass
from typing import Any

import aiosqlite

DB_PATH = "db/settings.db"
TABLE = "guild_behaviour"
MAX_DISABLED = 50
LOG = logging.getLogger(__name__)


@dataclass(frozen=True)
class GuildSetting:
    key: str
    label: str
    group: str
    description: str
    kind: str            # "bool" | "number" | "text" | "choice" | "channel" | "role" | "color"
    default: Any
    choices: tuple[str, ...] = ()
    minimum: int = 0
    maximum: int = 0


GROUP_COMMANDS = "Commands"
GROUP_MODERATION = "Moderation"
GROUP_MESSAGES = "Messages"
GROUP_MUSIC = "Music"

MAX_MUTE_MINUTES = 40320  # Discord's own limit of 28 days.
WARN_ACTIONS = ("none", "mute", "kick", "ban")

SETTINGS: tuple[GuildSetting, ...] = (
    # ── Commands ──────────────────────────────────────────────────────────
    GuildSetting(
        "mention_prefix_response", "Reply to mentions", GROUP_COMMANDS,
        "Answer with the current prefix when somebody just pings the bot.",
        "bool", True,
    ),
    GuildSetting(
        "delete_command_messages", "Delete command messages", GROUP_COMMANDS,
        "Remove the message a member sent to run a command.",
        "bool", False,
    ),
    GuildSetting(
        "delete_command_delay", "Delete after", GROUP_COMMANDS,
        "Seconds to wait before deleting the command message. 0 deletes immediately.",
        "number", 0, minimum=0, maximum=60,
    ),
    GuildSetting(
        "command_cooldown", "Command cooldown", GROUP_COMMANDS,
        "Minimum seconds between two commands from the same member. 0 disables it. "
        "Staff with Manage Messages are exempt.",
        "number", 0, minimum=0, maximum=60,
    ),
    GuildSetting(
        "disabled_commands", "Disabled commands", GROUP_COMMANDS,
        "Command names that cannot be used on this server, comma separated.",
        "text", "",
    ),

    # ── Moderation ────────────────────────────────────────────────────────
    GuildSetting(
        "dm_mod_actions", "Notify on punishment", GROUP_MODERATION,
        "Send the member a DM when they are warned, muted, kicked or banned.",
        "bool", True,
    ),
    GuildSetting(
        "require_reason_moderation", "Require a reason", GROUP_MODERATION,
        "Ban, kick, mute and warn refuse to run without a reason.",
        "bool", False,
    ),
    GuildSetting(
        "protect_admin_roles", "Protect staff", GROUP_MODERATION,
        "Administrators cannot be punished through the bot. Only the server owner can.",
        "bool", True,
    ),
    GuildSetting(
        "mod_log_channel", "Moderation log", GROUP_MODERATION,
        "Text channel that receives a message for every moderation action.",
        "channel", "",
    ),
    GuildSetting(
        "warn_threshold", "Warnings before action", GROUP_MODERATION,
        "How many active warnings trigger warn_action. 0 disables it.",
        "number", 0, minimum=0, maximum=20,
    ),
    GuildSetting(
        "warn_action", "Escalation", GROUP_MODERATION,
        "What happens when a member reaches the warning threshold.",
        "choice", "none", choices=WARN_ACTIONS,
    ),
    GuildSetting(
        "warn_mute_minutes", "Timeout length", GROUP_MODERATION,
        "Minutes of the timeout when warn_action is mute.",
        "number", 60, minimum=1, maximum=MAX_MUTE_MINUTES,
    ),

    # ── Messages ──────────────────────────────────────────────────────────
    GuildSetting(
        "embed_color", "Message colour", GROUP_MESSAGES,
        "Accent colour of the bot's messages on this server, six hex digits. Empty keeps the CloudTIX grey.",
        "color", "",
    ),
    GuildSetting(
        "compact_embeds", "Compact messages", GROUP_MESSAGES,
        "Shorter messages without thumbnails and footers.",
        "bool", False,
    ),
    GuildSetting(
        "show_command_footer", "Show command footer", GROUP_MESSAGES,
        "Keep 'Requested by …' underneath command responses.",
        "bool", True,
    ),

    # ── Music ─────────────────────────────────────────────────────────────
    GuildSetting(
        "same_voice_only", "Same channel only", GROUP_MUSIC,
        "Only members in the bot's voice channel may control playback.",
        "bool", True,
    ),
    GuildSetting(
        "dj_role", "DJ role", GROUP_MUSIC,
        "Role required for playback control. Empty means everyone. Managers are exempt.",
        "role", "",
    ),
    GuildSetting(
        "queue_limit", "Queue limit", GROUP_MUSIC,
        "How many tracks the queue may hold on this server. 0 uses the CloudTIX limit.",
        "number", 0, minimum=0, maximum=500,
    ),
)

# Switches of earlier versions that never did anything. Old dashboards may still
# send them; they are ignored instead of failing the whole save.
RETIRED = frozenset({"log_dashboard_changes", "auto_cleanup_invites", "ignore_bots", "max_queue_size"})
# The former queue limit was stored with every save, although nobody had touched it.
_OLD_QUEUE_DEFAULT = 100
_LEGACY_SWITCHES = ("delete_command_messages", "mention_prefix_response", "same_voice_only")

SETTINGS_BY_KEY: dict[str, GuildSetting] = {s.key: s for s in SETTINGS}
SETTING_GROUPS: tuple[str, ...] = tuple(dict.fromkeys(s.group for s in SETTINGS))
DEFAULTS: dict[str, Any] = {s.key: s.default for s in SETTINGS}

# guild_id -> {key: value}
_cache: dict[int, dict[str, Any]] = {}
# The API runs on its own event loop, so an asyncio lock cannot guard the cache.
# A save raises the version instead: a slower read from before never overwrites it.
_versions: dict[int, int] = {}


async def _ensure_table(db: aiosqlite.Connection) -> None:
    await db.execute(
        f"CREATE TABLE IF NOT EXISTS {TABLE} ("
        " guild_id INTEGER NOT NULL,"
        " key TEXT NOT NULL,"
        " value TEXT,"
        " PRIMARY KEY (guild_id, key))"
    )
    await db.commit()


def both(de: str, en: str) -> tuple[str, str]:
    return de, en


class SettingError(ValueError):
    """A value that cannot be saved, in both languages."""

    def __init__(self, key: str, de: str, en: str):
        super().__init__(en)
        self.key, self.de, self.en = key, de, en


def _coerce(setting: GuildSetting, raw: Any) -> Any:
    """Turn a stored string back into the declared type."""
    if raw is None:
        return setting.default
    if setting.kind == "bool":
        return str(raw).strip().lower() in ("true", "1", "yes", "on")
    if setting.kind == "number":
        try:
            return max(setting.minimum, min(int(raw), setting.maximum))
        except (TypeError, ValueError):
            return setting.default
    if setting.kind == "choice":
        return raw if raw in setting.choices else setting.default
    if setting.kind == "color":
        return _color(raw) or ""
    return str(raw)


def _color(raw: Any) -> str | None:
    """Six hex digits, empty for the default, None when it is no colour."""
    text = str(raw or "").strip().lstrip("#").upper()
    if text in ("", "NONE"):
        return ""
    return text if re.fullmatch(r"[0-9A-F]{6}", text) else None


def clean(updates: dict[str, Any], *, commands: set[str] | None = None) -> dict[str, Any]:
    """Check everything before anything is written. None restores the default."""
    result: dict[str, Any] = {}
    for key, value in updates.items():
        if key in RETIRED:
            continue
        setting = SETTINGS_BY_KEY.get(key)
        if setting is None:
            raise SettingError(key, f"Die Einstellung „{key}“ gibt es nicht.", f"There is no setting called “{key}”.")
        if value is None:
            result[key] = None
            continue
        problem = None
        if setting.kind == "bool":
            if type(value) is not bool:
                problem = both("Hier ist nur An oder Aus möglich.", "Only on or off is possible here.")
        elif setting.kind == "number":
            if type(value) is not int or not setting.minimum <= value <= setting.maximum:
                problem = both(f"Erlaubt sind {setting.minimum} bis {setting.maximum}.", f"Choose {setting.minimum} to {setting.maximum}.")
        elif setting.kind == "choice":
            if value not in setting.choices:
                problem = both("Diese Auswahl gibt es nicht.", "This choice does not exist.")
        elif setting.kind == "color":
            value = _color(value)
            if value is None:
                problem = both("Bitte eine Farbe aus sechs Hex-Zeichen wählen.", "Choose a colour of six hex digits.")
        elif setting.kind in ("channel", "role"):
            value = str(value).strip()
            if value and not re.fullmatch(r"\d{17,20}", value):
                problem = both("Bitte aus der Liste wählen.", "Choose from the list.")
        elif key == "disabled_commands":
            names = list(dict.fromkeys(part.strip().lower() for part in str(value).split(",") if part.strip()))
            unknown = [name for name in names if commands is not None and name not in commands]
            if len(names) > MAX_DISABLED:
                problem = both(f"Höchstens {MAX_DISABLED} Befehle.", f"At most {MAX_DISABLED} commands.")
            elif unknown:
                shown = ", ".join(unknown[:5])[:120]
                problem = both(f"Unbekannter Befehl: {shown}", f"Unknown command: {shown}")
            value = ", ".join(names)
        if problem:
            raise SettingError(key, *problem)
        result[key] = value
    return result


def reference_problem(guild, key: str, value: str) -> tuple[str, str] | None:
    """Why a chosen channel or role cannot work right now, or None."""
    if not value or guild is None:
        return None
    if SETTINGS_BY_KEY[key].kind == "role":
        role = guild.get_role(int(value))
        if role is None or role.is_default():
            return both("Die gewählte DJ-Rolle gibt es nicht mehr. Bis du eine neue wählst, darf jeder steuern.",
                        "The chosen DJ role no longer exists. Until you choose another, everyone may control playback.")
        return None
    channel = guild.get_channel(int(value))
    if channel is None:
        return both("Den Kanal für das Moderationsprotokoll gibt es nicht mehr.", "The moderation log channel no longer exists.")
    permissions = channel.permissions_for(guild.me)
    if not (permissions.view_channel and permissions.send_messages):
        return both(f"CloudTIX darf in #{channel.name} nicht schreiben.", f"CloudTIX cannot write in #{channel.name}.")
    return None


async def _read(db: aiosqlite.Connection, gid: int | None = None) -> dict[int, dict[str, Any]]:
    """Stored rows of one or of all servers, including the switches of the old table."""
    where, args = (" WHERE guild_id = ?", (gid,)) if gid is not None else ("", ())
    found: dict[int, dict[str, Any]] = {}
    old_limits: dict[int, int] = {}
    async with db.execute(f"SELECT guild_id, key, value FROM {TABLE}{where}", args) as cursor:
        async for guild_id, key, raw in cursor:
            if key in SETTINGS_BY_KEY:
                found.setdefault(int(guild_id), {})[key] = _coerce(SETTINGS_BY_KEY[key], raw)
            elif key == "max_queue_size" and str(raw).isdigit() and int(raw) != _OLD_QUEUE_DEFAULT:
                old_limits[int(guild_id)] = int(raw)
            if gid is not None:
                found.setdefault(int(guild_id), {})
    for guild_id, limit in old_limits.items():
        found.setdefault(guild_id, {}).setdefault("queue_limit", _coerce(SETTINGS_BY_KEY["queue_limit"], limit))
    async with db.execute("SELECT name FROM sqlite_master WHERE type='table' AND name='guild_extra_settings'") as cursor:
        legacy = await cursor.fetchone()
    if legacy:
        async with db.execute(f"SELECT guild_id, {', '.join(_LEGACY_SWITCHES)} FROM guild_extra_settings{where}", args) as cursor:
            async for guild_id, *switches in cursor:
                stored = found.setdefault(int(guild_id), {})
                for key, raw in zip(_LEGACY_SWITCHES, switches):
                    if raw is not None:
                        stored.setdefault(key, bool(raw))
    return found


async def load(guild_id: int, force: bool = False) -> dict[str, Any]:
    """Load one guild's settings, cached. With force a storage failure is raised."""
    gid = int(guild_id)
    if gid in _cache and not force:
        return dict(_cache[gid])
    version = _versions.get(gid, 0)
    os.makedirs("db", exist_ok=True)
    try:
        async with aiosqlite.connect(DB_PATH) as db:
            await _ensure_table(db)
            stored = await _read(db, gid)
    except Exception:
        if force:
            raise
        # Never cache a failure, or the server would run on defaults until a restart.
        LOG.exception("Could not load the settings of server %s", gid)
        return dict(_cache.get(gid, DEFAULTS))
    values = {**DEFAULTS, **stored.get(gid, {})}
    if version == _versions.get(gid, 0):
        _cache[gid] = values
    return dict(values)


async def load_all() -> None:
    """Fill the cache in one read, so hot paths know every server after a restart."""
    os.makedirs("db", exist_ok=True)
    async with aiosqlite.connect(DB_PATH) as db:
        await _ensure_table(db)
        stored = await _read(db)
    for gid, values in stored.items():
        _cache.setdefault(gid, {**DEFAULTS, **values})


def get(guild_id: int, key: str, fallback: Any = None) -> Any:
    """
    Synchronous read for hot paths.

    Falls back to the declared default when the guild is not cached yet, so
    a listener never blocks or raises just because nothing was loaded.
    """
    setting = SETTINGS_BY_KEY.get(key)
    if setting is None:
        return fallback

    cached = _cache.get(int(guild_id))
    if cached is None:
        return setting.default if fallback is None else fallback
    return cached.get(key, setting.default)


def get_bool(guild_id: int, key: str) -> bool:
    return bool(get(guild_id, key))


def get_int(guild_id: int, key: str) -> int:
    value = get(guild_id, key)
    try:
        return int(value)
    except (TypeError, ValueError):
        return 0


def get_id(guild_id: int, key: str) -> int:
    """Read a setting that holds a Discord snowflake."""
    raw = str(get(guild_id, key) or "").strip()
    return int(raw) if raw.isdigit() else 0


def message_look(guild_id: int | None) -> dict[str, Any] | None:
    """Colour and length of the bot's messages here. None when nothing was changed."""
    values = _cache.get(int(guild_id)) if guild_id else None
    if not values:
        return None
    color = values["embed_color"]
    if not color and not values["compact_embeds"] and values["show_command_footer"]:
        return None
    return {"color": int(color, 16) if color else None, "compact": values["compact_embeds"], "footer": values["show_command_footer"]}


def protected(guild, member, actor_id: int | str | None) -> bool:
    """Administrators are safe from punishments through the bot, except by the owner."""
    if guild is None or member is None or not get_bool(getattr(guild, "id", 0), "protect_admin_roles"):
        return False
    if str(actor_id or "") == str(getattr(guild, "owner_id", "")):
        return False
    permissions = getattr(member, "guild_permissions", None)
    return bool(permissions and permissions.administrator)


def disabled_commands(guild_id: int) -> set[str]:
    raw = str(get(guild_id, "disabled_commands") or "")
    return {part.strip().lower() for part in raw.split(",") if part.strip()}


async def set_values(guild_id: int, updates: dict[str, Any], *, commands: set[str] | None = None) -> dict[str, Any]:
    """Check, persist and refresh the cache. Returns what the server uses now."""
    gid = int(guild_id)
    values = clean(updates, commands=commands)
    if not values:
        return {}
    # The default is written instead of removing the row: otherwise a switch from
    # the old table would come back after "Restore default".
    final = {key: SETTINGS_BY_KEY[key].default if value is None else value for key, value in values.items()}
    async with aiosqlite.connect(DB_PATH) as db:
        await _ensure_table(db)
        for key, value in final.items():
            stored = str(value).lower() if isinstance(value, bool) else str(value)
            await db.execute(
                f"INSERT OR REPLACE INTO {TABLE} (guild_id, key, value) VALUES (?, ?, ?)",
                (gid, key, stored),
            )
        await db.commit()
    _versions[gid] = _versions.get(gid, 0) + 1
    # Read back instead of trusting the request: this is what the bot acts on.
    saved = await load(gid, force=True)
    return {key: saved[key] for key in final}


# ── guided setup per server and module ────────────────────────────────────

SETUP_STEPS = {"settings": ("commands", "moderation", "messages"), "design": ("name", "images", "bio")}


async def _ensure_setup(db: aiosqlite.Connection) -> None:
    await db.execute(
        "CREATE TABLE IF NOT EXISTS module_setup ("
        " guild_id INTEGER NOT NULL, module TEXT NOT NULL,"
        " step TEXT NOT NULL DEFAULT '', done_at INTEGER NOT NULL DEFAULT 0,"
        " PRIMARY KEY (guild_id, module))"
    )


async def setup_state(guild_id: int, module: str) -> dict[str, Any]:
    async with aiosqlite.connect(DB_PATH) as db:
        await _ensure_setup(db)
        async with db.execute("SELECT step, done_at FROM module_setup WHERE guild_id = ? AND module = ?", (int(guild_id), module)) as cursor:
            row = await cursor.fetchone()
    steps = SETUP_STEPS[module]
    return {"steps": list(steps), "step": row[0] if row and row[0] in steps else None, "done": bool(row and row[1])}


async def save_setup(guild_id: int, module: str, *, step: str | None = None, done: bool | None = None) -> dict[str, Any]:
    if step is not None and step not in SETUP_STEPS[module]:
        raise SettingError("step", "Diesen Schritt gibt es nicht.", "This step does not exist.")
    current = await setup_state(guild_id, module)
    finished = current["done"] if done is None else bool(done)
    async with aiosqlite.connect(DB_PATH) as db:
        await db.execute(
            "INSERT OR REPLACE INTO module_setup (guild_id, module, step, done_at) VALUES (?, ?, ?, ?)",
            (int(guild_id), module, step or current["step"] or "", int(time.time()) if finished else 0),
        )
        await db.commit()
    return await setup_state(guild_id, module)


async def has_rows(guild_id: int) -> bool:
    """Somebody already changed something here, even if it equals a default now."""
    async with aiosqlite.connect(DB_PATH) as db:
        await _ensure_table(db)
        return int(guild_id) in await _read(db, int(guild_id))


def invalidate(guild_id: int | None = None) -> None:
    if guild_id is None:
        _cache.clear()
    else:
        _cache.pop(int(guild_id), None)


def describe(values: dict[str, Any]) -> list[dict]:
    """Settings plus current values, for the dashboard."""
    return [
        {
            "key": s.key,
            "label": s.label,
            "group": s.group,
            "description": s.description,
            "kind": s.kind,
            "default": s.default,
            "value": values.get(s.key, s.default),
            "choices": list(s.choices),
            "min": s.minimum,
            "max": s.maximum,
        }
        for s in SETTINGS
    ]

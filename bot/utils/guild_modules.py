"""Persistent per-guild on/off gates for every dashboard module.

Missing rows preserve existing modules' enabled defaults. Data collection for
Voice Stats requires a saved opt-in.
"""
from __future__ import annotations

from utils.async_locks import CrossLoopLock
import os
import asyncio
from functools import lru_cache
from typing import Any, Optional

import aiosqlite

DB_PATH = os.path.join("db", "settings.db")

# Only real bot systems get a switch. Overview/help/settings, entitlement and
# access pages are navigation or administration and would have no meaningful
# runtime to turn off.
MODULE_KEYS = frozenset({
    "backup", "server-stats", "antinuke", "automod", "honeypot", "verification",
    "jail", "welcome", "applications", "leave",
    "joindm", "autorole", "reactionroles", "customroles", "vanityroles",
    "nickname", "leveling", "giveaways", "counting", "booster", "notify",
    "autoreact", "autoresponder", "custom-commands", "anonchat", "music", "j2c",
    "invcrole", "voice-stats", "tickets", "sticky", "invites", "tracking", "noprefix",
    "teamlist", "teamupdate", "logging",
    "supportqueue", "todo", "activity-check", "shifts", "ai-chat", "rp-assistant", "case-menu", "nicknames", "discord-control",
})

# Python module/cog names do not always match their dashboard route.
RUNTIME_ALIASES = {
    "claudex_chat": "ai-chat",
    "rp_assistant": "rp-assistant",
    "case_menu": "case-menu",
    "todo": "todo",
    "welcome": "welcome", "leave": "leave", "autorole": "autorole",
    "reactionroles": "reactionroles", "reaction_roles": "reactionroles",
    "customrole": "customroles", "vanity": "vanityroles", "nickname": "nickname",
    "leveling": "leveling", "giveaway": "giveaways", "giveaways": "giveaways",
    "counting": "counting", "nitro": "booster", "booster": "booster", "notify": "notify",
    "autoreact": "autoreact", "autoresponder": "autoresponder",
    "custom_command_panels": "custom-commands", "custom_commands": "custom-commands", "anonchat": "anonchat",
    "music": "music", "j2c": "j2c", "voice": "invcrole", "ticket": "tickets",
    "stickymessage": "sticky", "tracking": "tracking",
    "invites": "invites", "noprefix": "noprefix",
    "teamlist": "teamlist", "teamupdate": "teamupdate",
    "logging": "logging", "antinuke": "antinuke", "automod": "automod",
    "honeypot": "honeypot", "verification": "verification",
    "jail": "jail", "applications": "applications",
    "joindm": "joindm", "supportqueue": "supportqueue", "server_stats": "server-stats", "team_stats": "server-stats",
    "voice_stats": "voice-stats",
    "selfroles": "reactionroles", "verify": "verification", "backup": "backup",
}

_disabled: set[tuple[int, str]] = set()
DEFAULT_OFF = frozenset({"voice-stats"})
_opted_in: set[tuple[int, str]] = set()
_loaded = False
_lock = CrossLoopLock()


# Cogs with a live picture of Discord need to know when their gate moves.
_listeners: dict[str, list[Any]] = {}


def on_change(module: str, callback: Any) -> None:
    _listeners.setdefault(validate_key(module), []).append(callback)


def off_change(module: str, callback: Any) -> None:
    if callback in _listeners.get(module, []):
        _listeners[module].remove(callback)


def validate_key(module: str) -> str:
    key = str(module or "").strip().lower()
    if key not in MODULE_KEYS:
        raise ValueError(f"Unknown dashboard module: {module}")
    return key


async def ensure() -> None:
    os.makedirs(os.path.dirname(DB_PATH), exist_ok=True)
    async with aiosqlite.connect(DB_PATH) as db:
        await db.execute(
            """CREATE TABLE IF NOT EXISTS guild_module_states (
                guild_id INTEGER NOT NULL,
                module TEXT NOT NULL,
                enabled INTEGER NOT NULL DEFAULT 1,
                updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
                PRIMARY KEY (guild_id, module)
            )"""
        )
        await db.commit()


async def load() -> None:
    global _loaded
    async with _lock:
        await ensure()
        async with aiosqlite.connect(DB_PATH) as db:
            async with db.execute(
                "SELECT guild_id, module, enabled FROM guild_module_states WHERE enabled = 0 OR module = 'voice-stats'"
            ) as cursor:
                rows = await cursor.fetchall()
        _disabled.clear()
        _opted_in.clear()
        for guild_id, module, enabled in rows:
            key = str(module)
            # Follow-up migration: Pull and Verify now intentionally share one
            # switch; the same applies to the Leveling leaderboard page.
            if key == "verification-pull":
                key = "verification"
            elif key == "leveling-leaderboard":
                key = "leveling"
            if key in DEFAULT_OFF and enabled:
                _opted_in.add((int(guild_id), key))
            elif key in MODULE_KEYS and not enabled:
                _disabled.add((int(guild_id), key))
        _loaded = True


def is_enabled(guild_id: int | str | None, module: str | None) -> bool:
    """Hot-path lookup used by Discord command/listener dispatch."""
    if guild_id is None or not module:
        return True
    if module in DEFAULT_OFF:
        return (int(guild_id), module) in _opted_in
    return (int(guild_id), str(module)) not in _disabled


async def get_enabled(guild_id: int, module: str) -> bool:
    key = validate_key(module)
    if not _loaded:
        await load()
    enabled = is_enabled(guild_id, key)
    if key in {"verification", "honeypot", "supportqueue"}:
        from utils.dashboard_reads import module_switches
        flags = await asyncio.to_thread(module_switches, guild_id, (key,))
        enabled = enabled and flags[key]
    return enabled


async def get_states(guild_id: int) -> dict[str, bool]:
    """Return every real system in one request for the sidebar indicators."""
    if not _loaded:
        await load()
    states = {key: is_enabled(guild_id, key) for key in sorted(MODULE_KEYS)}
    from utils.dashboard_reads import module_switches
    flags = await asyncio.to_thread(module_switches, guild_id)
    for key, configured in flags.items():
        states[key] = states[key] and configured
    return states


async def refresh_opt_in(module: str) -> None:
    if module not in DEFAULT_OFF:
        raise ValueError(f"Module does not require opt-in: {module}")
    async with _lock, aiosqlite.connect(DB_PATH) as db:
        async with db.execute("SELECT guild_id FROM guild_module_states WHERE module = ? AND enabled = 1", (module,)) as cursor:
            rows = await cursor.fetchall()
        _opted_in.difference_update({entry for entry in _opted_in if entry[1] == module})
        _opted_in.update((int(guild_id), module) for guild_id, in rows)


async def set_enabled(guild_id: int, module: str, enabled: bool) -> bool:
    key = validate_key(module)
    if key == "verification":
        from utils import verify_store
        os.makedirs(os.path.dirname(verify_store.DB_PATH), exist_ok=True)
        async with aiosqlite.connect(verify_store.DB_PATH) as db:
            # Enabling must expose setup even before channel/role selection.
            # Verification's send/join paths still require a configured setup.
            await verify_store.save_settings(db, guild_id, {"enabled": bool(enabled)})
    if key == "supportqueue":
        from utils import support_queue
        os.makedirs(os.path.dirname(support_queue.DB_PATH), exist_ok=True)
        async with aiosqlite.connect(support_queue.DB_PATH) as db:
            await support_queue.ensure_schema(db)
            await support_queue.save(db, guild_id, enabled=bool(enabled))
    await ensure()
    async with _lock, aiosqlite.connect(DB_PATH) as db:
        await db.execute(
            """INSERT INTO guild_module_states (guild_id, module, enabled, updated_at)
               VALUES (?, ?, ?, CURRENT_TIMESTAMP)
               ON CONFLICT(guild_id, module) DO UPDATE SET
                 enabled = excluded.enabled,
                 updated_at = CURRENT_TIMESTAMP""",
            (int(guild_id), key, int(bool(enabled))),
        )
        await db.commit()
        marker = (int(guild_id), key)
        if key in DEFAULT_OFF:
            if enabled:
                _opted_in.add(marker)
            else:
                _opted_in.discard(marker)
        if enabled:
            _disabled.discard(marker)
        else:
            _disabled.add(marker)
    for callback in list(_listeners.get(key, ())):
        callback(int(guild_id), bool(enabled))
    return bool(enabled)


async def initialize_guild(guild_id: int) -> None:
    """Record module defaults on join without overwriting explicit choices."""
    await ensure()
    async with aiosqlite.connect(DB_PATH) as db:
        await db.executemany(
            "INSERT OR IGNORE INTO guild_module_states (guild_id, module, enabled) VALUES (?, ?, ?)",
            [(int(guild_id), key, int(key not in DEFAULT_OFF)) for key in sorted(MODULE_KEYS)],
        )
        await db.commit()


def module_for_callable(callback: Any) -> Optional[str]:
    """Map a bound cog/listener callback to its dashboard module."""
    # discord.py decorators wrap callbacks in _ItemCallback objects. Panels
    # may move the item into a generic LayoutView, so unwrap the real callback.
    if not isinstance(callback, type):
        callback = getattr(callback, "callback", callback)
    module_name = str(getattr(callback, "__module__", "")).lower()
    owner = getattr(callback, "__self__", None)
    if owner is not None:
        module_name += "." + owner.__class__.__name__.lower()
    return _module_named(module_name)


@lru_cache(maxsize=2048)
def _module_named(module_name: str) -> Optional[str]:
    for alias in sorted(RUNTIME_ALIASES, key=len, reverse=True):
        if alias in module_name:
            return RUNTIME_ALIASES[alias]
    return None


def guild_id_from_event(args: tuple[Any, ...]) -> Optional[int]:
    for value in args:
        guild = getattr(value, "guild", None)
        if guild is not None and getattr(guild, "id", None) is not None:
            return int(guild.id)
        if getattr(value, "guild_id", None) is not None:
            return int(value.guild_id)
    return None


def command_module(command: Any) -> Optional[str]:
    if command is None:
        return None
    binding = getattr(command, "binding", None) or getattr(command, "cog", None)
    module = module_for_callable(binding.__class__) if binding is not None else None
    if module:
        return module
    callback = getattr(command, "callback", None)
    module = module_for_callable(callback)
    if module:
        return module
    name = str(getattr(command, "qualified_name", "") or getattr(command, "name", "")).lower()
    for alias in sorted(RUNTIME_ALIASES, key=len, reverse=True):
        if alias.replace("_", "-") in name.replace("_", "-"):
            return RUNTIME_ALIASES[alias]
    return None


async def command_check(ctx: Any) -> bool:
    from utils.owner_commands import is_owner_actor
    if is_owner_actor(ctx.author):
        return True
    guild = getattr(ctx, "guild", None)
    module = command_module(getattr(ctx, "command", None))
    if guild is not None and not is_enabled(guild.id, module):
        from utils.interaction_notices import disabled_card
        # Slash commands receive their private response through the tree gate.
        # Prefix commands cannot create ephemeral messages; send only to the
        # invoking user's DM rather than publishing the notice in the channel.
        if getattr(ctx, "interaction", None) is not None:
            from utils.interaction_notices import notify
            await notify(ctx.interaction, module)
        else:
            import discord
            try:
                await ctx.author.send(view=disabled_card(module, ctx.author), allowed_mentions=discord.AllowedMentions.none())
            except discord.HTTPException:
                pass
        return False
    return True

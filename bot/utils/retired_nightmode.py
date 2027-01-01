"""Ends the removed night mode once, so no server stays locked because of it.

The module closed channels on a schedule and could take the administrator
permission away from roles. Both would last forever without the code that used
to undo them. After the update every affected server is put back:

  * channels the schedule had closed are writable again
  * roles get the administrator permission back, all others stay as they are

A row is deleted as soon as Discord confirmed its server. Whatever fails is
tried again at the next start. No other table is touched.
"""
from __future__ import annotations

import asyncio
import json
import logging
import os
import sqlite3
from contextlib import closing

import discord

from utils import guild_modules

log = logging.getLogger(__name__)
DB_PATH = "db/nightmode.db"
REASON = "CloudTIX: Nachtmodus wurde entfernt"
PAUSE = 0.6  # Editing a dozen channels at once trips the rate limit.


def _read() -> tuple[dict[int, list[int]], dict[int, list[int]]]:
    """Closed channels and stripped roles per server."""
    channels: dict[int, list[int]] = {}
    roles: dict[int, list[int]] = {}
    if not os.path.exists(DB_PATH):
        return channels, roles
    with closing(sqlite3.connect(DB_PATH, timeout=10)) as db:
        tables = {row[0] for row in db.execute("SELECT name FROM sqlite_master WHERE type='table'")}
        if "nightmode_schedule" in tables:
            # An open schedule has nothing to undo.
            db.execute("DELETE FROM nightmode_schedule WHERE COALESCE(active, 0) = 0")
            for guild_id, stored in db.execute("SELECT guild_id, channels FROM nightmode_schedule"):
                try:
                    ids = json.loads(stored or "[]")
                except ValueError:
                    ids = []
                channels[int(guild_id)] = [int(value) for value in ids if str(value).isdigit()]
        if "Nightmode" in tables:
            for guild_id, role_id, admin in db.execute("SELECT guildId, roleId, adminPermissions FROM Nightmode"):
                if admin and str(guild_id).isdigit() and str(role_id).isdigit():
                    roles.setdefault(int(guild_id), []).append(int(role_id))
        db.commit()
    return channels, roles


def _done(table: str, column: str, guild_id: int) -> None:
    with closing(sqlite3.connect(DB_PATH, timeout=10)) as db:
        db.execute(f"DELETE FROM {table} WHERE CAST({column} AS TEXT) = ?", (str(guild_id),))
        db.commit()


def _forget_switch() -> None:
    """The on/off state of a module that no longer exists."""
    if not os.path.exists(guild_modules.DB_PATH):
        return
    with closing(sqlite3.connect(guild_modules.DB_PATH, timeout=10)) as db:
        if db.execute("SELECT 1 FROM sqlite_master WHERE type='table' AND name='guild_module_states'").fetchone():
            db.execute("DELETE FROM guild_module_states WHERE module = 'nightmode'")
            db.commit()


async def _open_channels(guild, ids) -> bool:
    complete = True
    for channel_id in ids:
        channel = guild.get_channel(channel_id)
        if channel is None:
            continue
        overwrite = channel.overwrites_for(guild.default_role)
        if overwrite.send_messages is not False:
            continue  # Somebody already opened it.
        overwrite.send_messages = None
        try:
            await channel.set_permissions(guild.default_role, overwrite=overwrite, reason=REASON)
            await asyncio.sleep(PAUSE)
        except discord.HTTPException:
            complete = False
    return complete


async def _restore_roles(guild, ids) -> bool:
    complete = True
    for role_id in ids:
        role = guild.get_role(role_id)
        if role is None or role.permissions.administrator:
            continue
        permissions = discord.Permissions(role.permissions.value)
        permissions.administrator = True
        try:
            await role.edit(permissions=permissions, reason=REASON)
            await asyncio.sleep(PAUSE)
        except discord.HTTPException:
            complete = False
    return complete


async def finish(bot) -> dict[str, int]:
    """Undo every night mode that is still active. Safe to run at every start."""
    result = {"opened": 0, "restored": 0, "waiting": 0}
    try:
        channels, roles = await asyncio.to_thread(_read)
        await asyncio.to_thread(_forget_switch)
        if not channels and not roles:
            return result
        await bot.wait_until_ready()
        for stored, work, table, column, key in (
            (channels, _open_channels, "nightmode_schedule", "guild_id", "opened"),
            (roles, _restore_roles, "Nightmode", "guildId", "restored"),
        ):
            for guild_id, ids in stored.items():
                guild = bot.get_guild(guild_id)
                if guild is None or guild.unavailable or not await work(guild, ids):
                    result["waiting"] += 1
                    continue
                await asyncio.to_thread(_done, table, column, guild_id)
                result[key] += 1
        log.info("[nightmode] Entferntes Modul beendet: %s", result)
    except Exception as error:  # The bot must start, whatever an old file contains.
        log.warning("[nightmode] Entferntes Modul konnte nicht beendet werden: %s", error)
    return result

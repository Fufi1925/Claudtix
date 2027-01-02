"""Ends the removed voice-channel roles once and clears what they stored.

The module gave members a role while they sat in a voice channel. Without its
code nobody would take that role away again from the people who are in a voice
channel during the update, so this does it one last time.

Afterwards the tables, the module switch and nothing else are deleted. A
server Discord has not loaded yet is tried again at the next start.
"""
from __future__ import annotations

import asyncio
from contextlib import closing
import logging
import os
import sqlite3

import discord

from utils import bot_duties, guild_modules

log = logging.getLogger(__name__)
DB_PATH = "db/invc.db"
TABLES = ("vcrole_channels", "vcrole_roles", "vcroles")
REASON = "CloudTIX: Sprachrollen wurden entfernt"
PAUSE = 0.6


def _tables(db) -> set[str]:
    return {row[0] for row in db.execute("SELECT name FROM sqlite_master WHERE type='table'")} & set(TABLES)


def _read() -> dict[int, set[int]]:
    """Roles per server that the module was handing out when it ended."""
    if not os.path.exists(DB_PATH):
        return {}
    with closing(sqlite3.connect(DB_PATH, timeout=10)) as db:
        known = _tables(db)
        if "vcroles" not in known:
            return {}
        columns = {row[1] for row in db.execute("PRAGMA table_info(vcroles)")}
        active = "WHERE enabled = 1" if "enabled" in columns else ""
        found: dict[int, set[int]] = {}
        for guild_id, role_id in db.execute(f"SELECT guild_id, role_id FROM vcroles {active}"):
            found[int(guild_id)] = {int(role_id)} if role_id else set()
        if "vcrole_roles" in known:
            for guild_id, role_id in db.execute("SELECT guild_id, role_id FROM vcrole_roles"):
                if int(guild_id) in found:
                    found[int(guild_id)].add(int(role_id))
    return {guild_id: roles for guild_id, roles in found.items() if roles}


def _forget(guild_id: int) -> None:
    with closing(sqlite3.connect(DB_PATH, timeout=10)) as db:
        for table in _tables(db):
            db.execute(f"DELETE FROM {table} WHERE guild_id = ?", (guild_id,))
        db.commit()


def _drop() -> None:
    """Nothing is waiting any more: the tables themselves can go."""
    if os.path.exists(DB_PATH):
        with closing(sqlite3.connect(DB_PATH, timeout=10)) as db:
            for table in _tables(db):
                db.execute(f"DROP TABLE {table}")
            db.commit()
    if os.path.exists(guild_modules.DB_PATH):
        with closing(sqlite3.connect(guild_modules.DB_PATH, timeout=10)) as db:
            if db.execute("SELECT 1 FROM sqlite_master WHERE type='table' AND name='guild_module_states'").fetchone():
                db.execute("DELETE FROM guild_module_states WHERE module = 'invcrole'")
                db.commit()


async def _take_back(guild, role_ids) -> bool:
    me = guild.me
    if me is None or not me.guild_permissions.manage_roles:
        return True  # The bot could not have handed them out either.
    roles = [role for role in map(guild.get_role, role_ids) if role and not role.managed and role < me.top_role]
    complete = True
    for member in list(guild.members):
        held = [role for role in roles if role in member.roles]
        if member.bot or not held or member.voice is None or member.voice.channel is None:
            continue
        try:
            await member.remove_roles(*held, reason=REASON)
            await asyncio.sleep(PAUSE)
        except discord.NotFound:
            continue
        except discord.Forbidden:
            return True
        except discord.HTTPException:
            complete = False
    return complete


async def finish(bot) -> dict[str, int]:
    """Safe to run at every start; does nothing once everything is gone."""
    result = {"finished": 0, "waiting": 0}
    try:
        waiting = await asyncio.to_thread(_read)
        if waiting:
            await bot.wait_until_ready()
        for guild_id, roles in waiting.items():
            guild = bot.get_guild(guild_id)
            if guild is None and not bot_duties.handled_elsewhere(guild_id, bot):
                # The bot left this server; there is nothing to take back.
                await asyncio.to_thread(_forget, guild_id)
            elif guild is None or guild.unavailable or not await _take_back(guild, roles):
                result["waiting"] += 1
            else:
                await asyncio.to_thread(_forget, guild_id)
                result["finished"] += 1
        if not result["waiting"]:
            await asyncio.to_thread(_drop)
    except Exception as error:  # The bot must start, whatever an old file contains.
        log.warning("[voice-roles] Entferntes Modul konnte nicht beendet werden: %s", error)
    return result

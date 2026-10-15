"""Apply role-based nickname rules on the Discord loop with persistent originals."""
from __future__ import annotations

import asyncio
import logging
from contextlib import asynccontextmanager
from pathlib import Path
import time

import aiosqlite
import discord

from utils import guild_modules

DB_PATH = "db/nickname.db"
_locks: dict[int, asyncio.Lock] = {}
_jobs: dict[int, asyncio.Task] = {}
_status: dict[int, dict] = {}
_schema_lock = asyncio.Lock()


def guild_lock(guild_id):
    return _locks.setdefault(int(guild_id), asyncio.Lock())


@asynccontextmanager
async def connection():
    Path(DB_PATH).parent.mkdir(parents=True, exist_ok=True)
    async with aiosqlite.connect(DB_PATH, timeout=20) as db:
        db.row_factory = aiosqlite.Row
        async with _schema_lock:
            await db.execute("""CREATE TABLE IF NOT EXISTS nickname_rules (
                guild_id INTEGER NOT NULL, role_id INTEGER NOT NULL,
                prefix TEXT DEFAULT '', suffix TEXT DEFAULT '', enabled INTEGER DEFAULT 1,
                PRIMARY KEY (guild_id, role_id))""")
            await db.execute("""CREATE TABLE IF NOT EXISTS nickname_members (
                guild_id INTEGER NOT NULL, user_id INTEGER NOT NULL,
                original_nick TEXT, applied_nick TEXT, pending_nick TEXT,
                PRIMARY KEY (guild_id, user_id))""")
            await db.commit()
        yield db


async def rules_for(db, guild_id):
    async with db.execute("SELECT role_id,prefix,suffix,enabled FROM nickname_rules WHERE guild_id=? ORDER BY role_id", (guild_id,)) as cursor:
        return [{"role_id": str(row[0]), "prefix": row[1] or "", "suffix": row[2] or "", "enabled": bool(row[3])} for row in await cursor.fetchall()]


def validate(raw, guild):
    if not isinstance(raw, list) or len(raw) > 25:
        raise ValueError("Es sind maximal 25 Nickname-Regeln möglich.")
    clean, seen = [], set()
    for rule in raw:
        if not isinstance(rule, dict):
            raise ValueError("Ungültige Nickname-Regel.")
        role_id = str(rule.get("role_id", ""))
        if not role_id.isdigit() or len(role_id) > 19:
            raise ValueError("Bitte eine vorhandene Serverrolle auswählen.")
        role = guild.get_role(int(role_id))
        if role is None or role_id in seen:
            raise ValueError("Bitte jede vorhandene Serverrolle nur einmal auswählen.")
        prefix, suffix = rule.get("prefix", ""), rule.get("suffix", "")
        enabled = rule.get("enabled", True)
        if not isinstance(prefix, str) or not isinstance(suffix, str) or len(prefix) > 16 or len(suffix) > 16 or len(prefix) + len(suffix) >= 32:
            raise ValueError("Prefix und Suffix dürfen jeweils höchstens 16 und zusammen höchstens 31 Zeichen haben.")
        if any(ord(char) < 32 or ord(char) == 127 for char in prefix + suffix):
            raise ValueError("Prefix und Suffix dürfen keine Steuerzeichen enthalten.")
        if not isinstance(enabled, bool):
            raise ValueError("Der Aktivierungsstatus muss ein Schalterwert sein.")
        seen.add(role_id)
        clean.append({"role_id": role_id, "prefix": prefix, "suffix": suffix, "enabled": enabled})
    return clean


def matching_rule(guild, member, rules):
    assigned = {role.id for role in member.roles}
    # Empty rules must not shadow a lower role with an actual format.
    eligible = [rule for rule in rules if rule["enabled"] and
        (rule["prefix"] or rule["suffix"]) and int(rule["role_id"]) in assigned and
        guild.get_role(int(rule["role_id"])) is not None]
    return max(eligible, key=lambda rule: guild.get_role(int(rule["role_id"])), default=None)


def permissions(guild):
    me = guild.me
    return {"can_manage": bool(me and (me.guild_permissions.administrator or me.guild_permissions.manage_nicknames)),
        "module_enabled": guild_modules.is_enabled(guild.id, "nickname")}


def application(guild_id):
    state = _status.get(guild_id, {"state": "idle"})
    return {**state, "reasons": dict(state.get("reasons", {})),
        "rule_matches": dict(state.get("rule_matches", {}))}


def running(guild_id):
    return guild_id in _jobs and not _jobs[guild_id].done()


async def _apply_one(bot, guild, member, db, rules, legacy_rules=()):
    if member.bot:
        return "unchanged", None
    async with db.execute("SELECT * FROM nickname_members WHERE guild_id=? AND user_id=?", (guild.id, member.id)) as cursor:
        row = await cursor.fetchone()
    assigned = {role.id for role in member.roles}
    match = matching_rule(guild, member, rules)
    if match is None and row is None:
        return "unchanged", "no_rule"
    if not permissions(guild)["can_manage"]:
        return "blocked", "permissions"
    if member.id == guild.owner_id:
        return "blocked", "owner"
    if member.top_role >= guild.me.top_role:
        return "blocked", "hierarchy"

    current = member.nick
    managed = row is not None and (current == row["applied_nick"] or
        (row["pending_nick"] is not None and current == row["pending_nick"]))
    original = row["original_nick"] if managed else current
    if match is not None:
        # One-time transition for nicknames produced by the historical rule
        # implementation, which did not store original names.
        if not managed and original:
            candidates = list(rules if legacy_rules is None else legacy_rules)
            if row is not None:
                candidates.append(match)
            for old in sorted((rule for rule in candidates if rule["enabled"] and int(rule["role_id"]) in assigned),
                    key=lambda rule: (guild.get_role(int(rule["role_id"])).position if guild.get_role(int(rule["role_id"])) else -1), reverse=True):
                before = original
                if old["prefix"] and original.startswith(old["prefix"]):
                    original = original[len(old["prefix"]):]
                if old["suffix"] and original.endswith(old["suffix"]):
                    original = original[:-len(old["suffix"])]
                if original != before:
                    original = original.strip() or None
                    break
        base = original or member.global_name or member.name
        room = 32 - len(match["prefix"]) - len(match["suffix"])
        desired = match["prefix"] + base[:room] + match["suffix"]
        # Keep recovery data even if the process stops after Discord accepts.
        await db.execute("""INSERT INTO nickname_members VALUES (?,?,?,?,?)
            ON CONFLICT(guild_id,user_id) DO UPDATE SET original_nick=excluded.original_nick,
            applied_nick=excluded.applied_nick,pending_nick=excluded.pending_nick""",
            (guild.id, member.id, original, row["applied_nick"] if managed else current, desired))
        await db.commit()
    else:
        desired = original if managed else current

    changed = current != desired
    if changed:
        try:
            updated = await member.edit(nick=desired, reason="CloudTIX dashboard nickname rule")
            if updated is None or updated.nick != desired:
                return "failed", "not_confirmed"
        except discord.NotFound:
            await db.execute("DELETE FROM nickname_members WHERE guild_id=? AND user_id=?", (guild.id, member.id))
            await db.commit()
            return "unchanged", "left"
        except discord.Forbidden:
            return "blocked", "discord"
        except discord.HTTPException:
            return "failed", "discord"
    if match is None:
        await db.execute("DELETE FROM nickname_members WHERE guild_id=? AND user_id=?", (guild.id, member.id))
    else:
        await db.execute("UPDATE nickname_members SET applied_nick=?,pending_nick=NULL WHERE guild_id=? AND user_id=?", (desired, guild.id, member.id))
    await db.commit()
    return ("changed", None) if changed else ("unchanged", "already_correct")


async def apply_member(bot, member):
    guild = member.guild
    if member.bot or not guild_modules.is_enabled(guild.id, "nickname"):
        return
    async with guild_lock(guild.id), connection() as db:
        # Events can wait behind a bulk update. Read Discord's current state
        # so a queued old event cannot put a previous nickname back.
        try:
            member = await guild.fetch_member(member.id)
        except discord.NotFound:
            return
        result, reason = await _apply_one(bot, guild, member, db, await rules_for(db, guild.id))
        if result in {"failed", "blocked"}:
            logging.warning("Nickname rule guild=%s member=%s result=%s reason=%s", guild.id, member.id, result, reason)


def start_apply(bot, guild, *, legacy_rules=None):
    if running(guild.id):
        return application(guild.id)
    status = {"state": "running", "total": 0, "checked": 0, "changed": 0, "unchanged": 0,
        "blocked": 0, "failed": 0, "reasons": {}, "rule_matches": {}, "started_at": time.time(), "detail": ""}
    _status[guild.id] = status

    async def sweep():
        try:
            if not guild_modules.is_enabled(guild.id, "nickname"):
                status.update(state="paused", detail="Das Nickname-Modul ist deaktiviert.")
                return
            async with guild_lock(guild.id), connection() as db:
                rules = await rules_for(db, guild.id)
                # A full cache can still be stale. Always request fresh member
                # data and use the returned objects: discord.py's chunk cache
                # deliberately does not replace existing joined members.
                try:
                    snapshot = await asyncio.wait_for(guild.chunk(cache=True), 60)
                except (asyncio.TimeoutError, discord.ClientException, discord.HTTPException) as error:
                    raise ValueError("Die Mitgliederliste konnte nicht vollständig geladen werden. Bitte den Server Members Intent prüfen und erneut versuchen.") from error
                if len(snapshot) < (guild.member_count or 0):
                    raise ValueError("Die Mitgliederliste ist noch unvollständig. Bitte später erneut versuchen.")
                members = [member for member in snapshot if not member.bot]
                status["total"] = len(members)
                status["rule_matches"] = {rule["role_id"]: 0 for rule in rules}
                for member in members:
                    if not guild_modules.is_enabled(guild.id, "nickname"):
                        status.update(state="paused", detail="Das Nickname-Modul ist deaktiviert.")
                        return
                    match = matching_rule(guild, member, rules)
                    if match:
                        status["rule_matches"][match["role_id"]] += 1
                    result, reason = await _apply_one(bot, guild, member, db, rules, legacy_rules)
                    status[result] += 1
                    status["checked"] += 1
                    if reason:
                        status["reasons"][reason] = status["reasons"].get(reason, 0) + 1
                    # Discord's own rate limiter remains active. Avoid a burst
                    # of nickname PATCH requests on large servers.
                    if result == "changed":
                        await asyncio.sleep(.25)
            status["state"] = "done"
        except asyncio.CancelledError:
            status.update(state="error", detail="Die Übernahme wurde unterbrochen. Bitte erneut anwenden.")
            raise
        except Exception as error:
            status.update(state="error", detail=str(error) if isinstance(error, ValueError) else "Die Nicknames konnten nicht vollständig übernommen werden. Bitte erneut anwenden.")
            logging.exception("Nickname reconciliation failed for guild %s", guild.id)
        finally:
            status["finished_at"] = time.time()
            if _jobs.get(guild.id) is asyncio.current_task():
                _jobs.pop(guild.id, None)

    _jobs[guild.id] = asyncio.create_task(sweep())
    return application(guild.id)


async def configured_guilds():
    async with connection() as db:
        async with db.execute("SELECT guild_id FROM nickname_rules UNION SELECT guild_id FROM nickname_members") as cursor:
            return [int(row[0]) for row in await cursor.fetchall()]


def cancel_jobs():
    for task in list(_jobs.values()):
        task.cancel()

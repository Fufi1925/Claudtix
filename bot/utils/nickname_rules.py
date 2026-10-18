"""Apply role-based nickname rules on the Discord loop with persistent originals."""
from __future__ import annotations

import asyncio
import logging
from contextlib import asynccontextmanager, aclosing
from pathlib import Path
import time
import uuid
import os
import sqlite3

import aiosqlite
import discord

from utils import guild_modules
from utils.async_locks import CrossLoopLock

DB_PATH = "db/nickname.db"
_locks: dict[int, asyncio.Lock] = {}
_jobs: dict[int, asyncio.Task] = {}
_status: dict[int, dict] = {}
_schema_lock = CrossLoopLock()
_schema_key = None
_operation_locks: dict[int, asyncio.Lock] = {}
_member_tasks: dict[tuple[int,int], asyncio.Task] = {}
_expected: dict[tuple[int,int], tuple[str | None,float]] = {}
_member_locks: dict[tuple[int,int], asyncio.Lock] = {}
_member_dirty: set[tuple[int,int]] = set()
_member_lock_users: dict[tuple[int,int],int] = {}
_slots = asyncio.Semaphore(4)
READ_TIMEOUT = 12
EDIT_TIMEOUT = 20


def operation_lock(guild_id):
    return _operation_locks.setdefault(int(guild_id),asyncio.Lock())


def guild_lock(guild_id):
    return _locks.setdefault(int(guild_id), asyncio.Lock())


@asynccontextmanager
async def member_lock(guild_id,user_id):
    key=(guild_id,user_id)
    lock=_member_locks.setdefault(key,asyncio.Lock())
    _member_lock_users[key]=_member_lock_users.get(key,0)+1
    try:
        async with lock: yield
    finally:
        remaining=_member_lock_users[key]-1
        if remaining:
            _member_lock_users[key]=remaining
        else:
            _member_lock_users.pop(key,None)
            _member_locks.pop(key,None)


@asynccontextmanager
async def connection():
    global _schema_key
    Path(DB_PATH).parent.mkdir(parents=True, exist_ok=True)
    async with aiosqlite.connect(DB_PATH, timeout=20) as db:
        db.row_factory = aiosqlite.Row
        async with _schema_lock:
            key = (os.path.realpath(DB_PATH), os.getenv("DATA_DIR", ""), sqlite3.connect)
            if key != _schema_key:
                await db.execute("BEGIN")
                await db.execute("""CREATE TABLE IF NOT EXISTS nickname_rules (
                    guild_id INTEGER NOT NULL, role_id INTEGER NOT NULL,
                    prefix TEXT DEFAULT '', suffix TEXT DEFAULT '', enabled INTEGER DEFAULT 1,
                    PRIMARY KEY (guild_id, role_id))""")
                await db.execute("""CREATE TABLE IF NOT EXISTS nickname_members (
                    guild_id INTEGER NOT NULL, user_id INTEGER NOT NULL,
                    original_nick TEXT, applied_nick TEXT, pending_nick TEXT,
                    PRIMARY KEY (guild_id, user_id))""")
                await db.commit()
                _schema_key = key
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
        role_id = str(int(role_id))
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
    if not guild_modules.is_enabled(guild.id,"nickname"):
        return "unchanged", "paused"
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
        await db.execute("""INSERT INTO nickname_members (guild_id,user_id,original_nick,applied_nick,pending_nick) VALUES (?,?,?,?,?)
            ON CONFLICT(guild_id,user_id) DO UPDATE SET original_nick=excluded.original_nick,
            applied_nick=excluded.applied_nick,pending_nick=excluded.pending_nick""",
            (guild.id, member.id, original, row["applied_nick"] if managed else current, desired))
        await db.commit()
    else:
        desired = original if managed else current

    changed = current != desired
    if changed:
        try:
            _expected[(guild.id,member.id)] = (desired,time.monotonic()+30)
            updated = await asyncio.wait_for(member.edit(nick=desired, reason="CloudTIX dashboard nickname rule"),EDIT_TIMEOUT)
            if updated is None or updated.nick != desired:
                return "failed", "not_confirmed"
        except asyncio.TimeoutError:
            return "failed", "timeout"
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


def expected_update(before,after):
    key=(after.guild.id,after.id)
    expected=_expected.get(key)
    if expected is None: return False
    if expected[1]<time.monotonic():
        _expected.pop(key,None)
        return False
    return before.roles==after.roles and before.global_name==after.global_name and after.nick==expected[0]


async def apply_member(bot, member):
    guild=member.guild
    if member.bot or not guild_modules.is_enabled(guild.id,"nickname"): return
    key=(guild.id,member.id)
    # One delayed task per member absorbs duplicate gateway events.
    if key in _member_tasks and not _member_tasks[key].done():
        _member_dirty.add(key)
        return

    async def process():
        try:
            while True:
                _member_dirty.discard(key)
                await asyncio.sleep(.3)
                async with member_lock(*key),_slots,connection() as db:
                    if not guild_modules.is_enabled(guild.id,"nickname"): return
                    rules=await rules_for(db,guild.id)
                    if not rules:
                        async with db.execute("SELECT 1 FROM nickname_members WHERE guild_id=? AND user_id=?",key) as cursor:
                            if await cursor.fetchone() is None: return
                    current=await asyncio.wait_for(guild.fetch_member(member.id),READ_TIMEOUT)
                    rules=await rules_for(db,guild.id)
                    result,reason=await _apply_one(bot,guild,current,db,rules)
                    if result in {"failed","blocked"}:
                        logging.warning("Nickname guild=%s member=%s result=%s reason=%s",guild.id,member.id,result,reason)
                if key not in _member_dirty: break
        except discord.NotFound:
            async with connection() as db:
                await db.execute("DELETE FROM nickname_members WHERE guild_id=? AND user_id=?",key)
                await db.commit()
        except (asyncio.TimeoutError,discord.HTTPException):
            logging.warning("Nickname event could not be applied for guild=%s member=%s",*key)
        except Exception:
            logging.exception("Nickname event failed guild=%s member=%s",*key)
        finally:
            if _member_tasks.get(key) is asyncio.current_task(): _member_tasks.pop(key,None)
            _member_dirty.discard(key)

    _member_tasks[key]=asyncio.create_task(process())


async def stop_apply(guild_id):
    task=_jobs.get(guild_id)
    if task and not task.done():
        task.cancel()
        try: await task
        except asyncio.CancelledError: pass
    return application(guild_id)


async def member_stream(guild,status):
    """Use paginated HTTP instead of waiting for a gateway chunk response."""
    seen=set()
    iterator=guild.fetch_members(limit=None).__aiter__()
    try:
        while True:
            try: member=await asyncio.wait_for(iterator.__anext__(),READ_TIMEOUT)
            except StopAsyncIteration: break
            if member.id not in seen:
                seen.add(member.id)
                status["loaded"]+=1
                yield member,False
        status["complete"]=True
    except (asyncio.TimeoutError,discord.HTTPException,discord.ClientException) as error:
        logging.warning("Nickname member listing failed guild=%s kind=%s; checking cached members",guild.id,type(error).__name__)
        status["source"]="cache"
        status["detail"]="Discord hat die vollständige Mitgliederliste nicht geliefert. Bekannte Mitglieder werden trotzdem geprüft; die Auswertung ist unvollständig."
        for member in guild.members:
            if member.id not in seen:
                seen.add(member.id)
                status["loaded"]+=1
                yield member,True
    finally:
        await iterator.aclose()


def start_apply(bot, guild, *, legacy_rules=None):
    if running(guild.id): return application(guild.id)
    status={"id":uuid.uuid4().hex,"state":"running","phase":"loading","source":"http","complete":False,
        "loaded":0,"total":0,"checked":0,"changed":0,"unchanged":0,"blocked":0,"failed":0,
        "reasons":{},"rule_matches":{},"started_at":time.time(),"detail":""}
    _status[guild.id]=status

    def record(result,reason):
        status[result]+=1
        status["checked"]+=1
        if reason: status["reasons"][reason]=status["reasons"].get(reason,0)+1

    async def sweep():
        try:
            if not guild_modules.is_enabled(guild.id,"nickname"):
                status.update(state="paused",detail="Das Nickname-Modul ist deaktiviert.")
                return
            async with connection() as db:
                rules=await rules_for(db,guild.id)
                async with db.execute("SELECT user_id FROM nickname_members WHERE guild_id=?",(guild.id,)) as cursor:
                    managed_ids={row[0] for row in await cursor.fetchall()}
            status["rule_matches"]={rule["role_id"]:0 for rule in rules}
            if not any(rule["enabled"] and (rule["prefix"] or rule["suffix"]) for rule in rules) and not managed_ids:
                status.update(state="done",phase="done",complete=True,detail="Keine aktiven Nickname-Regeln und keine verwalteten Namen vorhanden.")
                return
            if not permissions(guild)["can_manage"]:
                status.update(state="error",detail="Dem Bot fehlt die Berechtigung Nicknames verwalten.")
                return
            async with aclosing(member_stream(guild,status)) as stream:
                async for member,cached in stream:
                    if not guild_modules.is_enabled(guild.id,"nickname"):
                        status.update(state="paused",detail="Das Nickname-Modul ist deaktiviert.")
                        return
                    if member.bot: continue
                    status["phase"]="applying"
                    status["total"]+=1
                    match=matching_rule(guild,member,rules)
                    if match is None and member.id not in managed_ids:
                        record("unchanged","no_rule")
                        continue
                    try:
                        # Network calls only hold this member's lock. Reads and
                        # configuration never wait for Discord rate limits.
                        async with member_lock(guild.id,member.id),_slots,connection() as db:
                            # The HTTP page is already fresh. Re-fetch only cached
                            # fallback data or a member with a concurrent event/edit.
                            key=(guild.id,member.id)
                            expected=_expected.get(key)
                            concurrent=key in _member_tasks or (expected and expected[1]>time.monotonic() and expected[0]!=member.nick)
                            if member.id!=guild.owner_id and (cached or concurrent):
                                member=await asyncio.wait_for(guild.fetch_member(member.id),READ_TIMEOUT)
                            match=matching_rule(guild,member,rules)
                            if match: status["rule_matches"][match["role_id"]]+=1
                            result,reason=await _apply_one(bot,guild,member,db,rules,legacy_rules)
                    except discord.NotFound:
                        result,reason="unchanged","left"
                    except asyncio.TimeoutError:
                        result,reason="failed","timeout"
                    except discord.Forbidden:
                        result,reason="blocked","discord"
                    except discord.HTTPException:
                        result,reason="failed","discord"
                    record(result,reason)
                    if reason=="paused":
                        status.update(state="paused",detail="Das Nickname-Modul ist deaktiviert.")
                        return
                    if result=="changed": await asyncio.sleep(.1)
            status["phase"]="done"
            status["state"]="done" if status["complete"] else "partial"
            if not status["loaded"] and not status["complete"]:
                status.update(state="error",detail="Discord-Mitglieder konnten nicht geladen werden. Bitte erneut anwenden; vorhandene Regeln bleiben gespeichert.")
        except asyncio.CancelledError:
            status.update(state="cancelled",phase="done",detail="Übernahme gestoppt. Deine Regeln bleiben gespeichert.")
            raise
        except Exception:
            status.update(state="error",detail="Die Nicknames konnten nicht vollständig übernommen werden. Bitte erneut anwenden.")
            logging.exception("Nickname reconciliation failed for guild %s",guild.id)
        finally:
            status["finished_at"]=time.time()
            if _jobs.get(guild.id) is asyncio.current_task(): _jobs.pop(guild.id,None)
            now=time.monotonic()
            for key,value in list(_expected.items()):
                if value[1]<now: _expected.pop(key,None)

    _jobs[guild.id]=asyncio.create_task(sweep())
    return application(guild.id)


async def configured_guilds():
    async with connection() as db:
        async with db.execute("SELECT guild_id FROM nickname_rules UNION SELECT guild_id FROM nickname_members") as cursor:
            return [int(row[0]) for row in await cursor.fetchall()]


def cancel_jobs():
    for task in [*list(_jobs.values()),*list(_member_tasks.values())]: task.cancel()

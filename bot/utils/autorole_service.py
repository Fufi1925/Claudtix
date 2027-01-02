"""Auto roles at work. Dashboard, commands and connected AIs use these functions.

* Nothing is ever taken away here. A member only receives roles.
* Somebody who has to wait is stored, so a restart loses nobody.
* A log message follows what Discord confirmed or refused, never an event.
"""
from __future__ import annotations

import asyncio
import logging
import time
from typing import Any

import discord

from utils import autorole_store as store, boost_service, bot_duties, community_cards as cards, guild_locale, guild_modules
from utils.panels import StatusCard
from utils.vanity_service import PROBLEMS as ROLE_PROBLEMS, role_problem

log = logging.getLogger(__name__)
REASON = "CloudTIX · Auto-Rolle"
MAX_ATTEMPTS = 4
LOG_PAUSE, SINGLE_LOGS = 3.0, 5
PROBLEMS = {**ROLE_PROBLEMS,
            "forbidden": ("Discord hat die Rolle verweigert. Prüfe „Rollen verwalten“ und die Reihenfolge.", "Discord refused the role. Check “Manage Roles” and the order."),
            "discord": ("Discord hat nicht geantwortet.", "Discord did not respond.")}


def new_role_problem(guild, actor, role) -> str | None:
    """Whether this person may add this role. Nobody gives away more than they hold."""
    return role_problem(guild, role) or boost_service.grant_problem(guild, actor, role)


def powerful(role) -> bool:
    return bool(role.permissions.value & boost_service._POWERFUL.value)


def check(guild, actor, before: dict[str, Any], patch: dict[str, Any]) -> None:
    """Refuse what could never work. Saved values stay untouched until they are replaced."""
    result = store.merge(before, patch)
    for group in store.GROUPS:
        for role_id in result[group]:
            if role_id in before[group]:
                continue
            role = guild.get_role(role_id)
            problem = new_role_problem(guild, actor, role)
            if problem:
                name = f"@{role.name}: " if role else ""
                raise store.AutoroleError(name + PROBLEMS[problem][0], name + PROBLEMS[problem][1], problem)
    channel = result["log_channel_id"]
    if channel and channel != before["log_channel_id"] and cards.channel_problem(guild, channel):
        raise store.AutoroleError("Der Bot kann in diesem Kanal nicht schreiben.", "The bot cannot write in this channel.", "channel")


async def save(bot, guild, actor, patch: dict[str, Any]) -> dict[str, Any]:
    check(guild, actor, await asyncio.to_thread(store.load, guild.id), patch)
    return await asyncio.to_thread(store.save, guild.id, patch)


def decide(member, settings: dict[str, Any]) -> tuple[list[int], str | None]:
    """The roles this member should have and, if there are none, why."""
    group = "bots" if member.bot else "humans"
    if not settings[f"{group}_enabled"] or not settings[group]:
        return [], "off"
    if str(member.id) in settings["exempt_users"]:
        return [], "exempt"
    if not member.bot and settings["min_account_days"] and (discord.utils.utcnow() - member.created_at).total_seconds() < settings["min_account_days"] * 86400:
        return [], "young"
    return settings[group], None


class Engine:
    """Gives roles at once or later. Waiting members are in memory and in the database."""

    def __init__(self, bot):
        self.bot = bot
        self.queue: dict[tuple[int, int], dict[str, Any]] = {}
        self.logs: dict[int, list] = {}
        self.log_due: dict[int, float] = {}
        self.wake = asyncio.Event()
        self.clock = time.time

    def active(self, guild_id: int) -> bool:
        return guild_modules.is_enabled(guild_id, "autorole") and bot_duties.responsible(guild_id, self.bot.user.id)

    async def load(self, guild_id: int | None = None) -> None:
        fresh = await asyncio.to_thread(store.waiting, guild_id)
        for key in [key for key in self.queue if guild_id is None or key[0] == guild_id]:
            del self.queue[key]
        self.queue.update(fresh)
        self.wake.set()

    async def _wait(self, key, due: float | None, attempts: int = 0, roles=None) -> None:
        entry = self.queue[key] = {"due": due, "attempts": attempts, "roles": roles}
        await asyncio.to_thread(store.wait, *key, entry)
        self.wake.set()

    async def forget(self, guild_id: int, user_id: int) -> None:
        if self.queue.pop((guild_id, user_id), None):
            await asyncio.to_thread(store.forget, guild_id, user_id)

    # ── what Discord reports ────────────────────────────────────────

    async def joined(self, member) -> None:
        settings = await asyncio.to_thread(store.load, member.guild.id)
        if not decide(member, settings)[0]:
            return
        key = (member.guild.id, member.id)
        if settings["wait_for_rules"] and not member.bot and member.pending:
            await self._wait(key, None)
        elif settings["delay"]:
            await self._wait(key, self.clock() + settings["delay"])
        else:
            await self.give(member, settings)

    async def accepted(self, member) -> None:
        """The member accepted the server rules."""
        key = (member.guild.id, member.id)
        if key in self.queue and self.queue[key]["due"] is None and not member.pending:
            settings = await asyncio.to_thread(store.load, member.guild.id)
            await self._wait(key, self.clock() + settings["delay"])

    async def catch_up(self, guild) -> None:
        """After a start: who accepted the rules or left in the meantime?"""
        for gid, uid in [key for key in self.queue if key[0] == guild.id]:
            member = guild.get_member(uid)
            if member is not None:
                await self.accepted(member)
            elif guild.chunked:
                await self.forget(gid, uid)

    # ── giving roles ────────────────────────────────────────────────

    async def give(self, member, settings: dict[str, Any], attempts: int = 0, only: list[int] | None = None) -> None:
        guild, key = member.guild, (member.guild.id, member.id)
        wanted = [role_id for role_id in decide(member, settings)[0] if only is None or role_id in only]
        given, refused, later = [], {}, []
        held = {role.id for role in member.roles}
        for role_id in wanted:
            if role_id in held:
                continue
            role = guild.get_role(role_id)
            problem = role_problem(guild, role)
            if problem:
                refused[role_id] = problem
                continue
            try:
                await member.add_roles(role, reason=REASON)
                given.append(role)
            except discord.NotFound:
                # Left again. Nothing to report, nobody did anything wrong.
                await self.forget(*key)
                return
            except discord.Forbidden:
                refused[role_id] = "forbidden"
            except (discord.HTTPException, OSError, asyncio.TimeoutError):
                if settings["retry"] and attempts + 1 < MAX_ATTEMPTS:
                    later.append(role_id)
                else:
                    refused[role_id] = "discord"
        if later:
            await self._wait(key, self.clock() + 30 * 2 ** attempts, attempts + 1, later)
        else:
            await self.forget(*key)
        if given or refused:
            await asyncio.to_thread(store.count, guild.id, len(given), len(refused), next(iter(refused.values()), None))
            if settings["log_channel_id"] and (given and settings["log_given"] or refused and settings["log_failed"]):
                self.logs.setdefault(guild.id, []).append((member, given, refused, settings))
                self.log_due.setdefault(guild.id, self.clock() + LOG_PAUSE)
                self.wake.set()

    # ── log messages ────────────────────────────────────────────────

    async def _tell(self, guild) -> None:
        rows = self.logs.pop(guild.id, [])
        self.log_due.pop(guild.id, None)
        if not rows:
            return
        settings = rows[-1][3]
        if cards.channel_problem(guild, settings["log_channel_id"]):
            return
        channel = guild.get_channel(int(settings["log_channel_id"]))
        good = [(member, roles) for member, roles, _, _ in rows if roles] if settings["log_given"] else []
        bad = [(member, refused) for member, _, refused, _ in rows if refused] if settings["log_failed"] else []
        en = guild_locale.language(guild.id) == "en"
        tr = lambda de, english: english if en else de
        messages = []
        if len(good) > SINGLE_LOGS:
            messages.append((tr("Auto-Rollen vergeben", "Auto roles given"), tr(f"{len(good)} neue Mitglieder haben ihre Rollen bekommen.", f"{len(good)} new members received their roles."), "success"))
        elif good:
            messages.append((tr("Auto-Rollen vergeben", "Auto roles given"), "\n".join(f"{member.mention} → {' '.join(role.mention for role in roles)}" for member, roles in good), "success"))
        if bad:
            lines = [f"{member.mention} → " + " ".join(f"<@&{role_id}>" for role_id in refused) for member, refused in bad[:SINGLE_LOGS]]
            if len(bad) > SINGLE_LOGS:
                lines.append(tr(f"und {len(bad) - SINGLE_LOGS} weitere", f"and {len(bad) - SINGLE_LOGS} more"))
            reasons = dict.fromkeys(PROBLEMS[problem][en] for _, refused in bad for problem in refused.values())
            messages.append((tr("Auto-Rolle nicht vergeben", "Auto role not given"), "\n".join([*lines, "", *reasons]), "warning"))
        for title, text, tone in messages:
            try:
                await channel.send(view=StatusCard(title, text, tone=tone), allowed_mentions=discord.AllowedMentions.none())
            except discord.HTTPException as failure:
                log.warning("Auto role log failed in server %s (%s)", guild.id, type(failure).__name__)

    # ── the worker ──────────────────────────────────────────────────

    async def tick(self) -> None:
        """Work off everything that is due."""
        now = self.clock()
        for key, entry in list(self.queue.items()):
            if entry["due"] is None or entry["due"] > now:
                continue
            guild = self.bot.get_guild(key[0])
            if guild is None or not self.active(key[0]):
                # Another bot handles this server, or the module is off. The database keeps the entry.
                del self.queue[key]
                continue
            member = guild.get_member(key[1])
            if guild.unavailable or member is None and not guild.chunked:
                entry["due"] = now + 30
                continue
            if member is None:
                await self.forget(*key)
                continue
            try:
                settings = await asyncio.to_thread(store.load, key[0])
                await self.give(member, settings, entry["attempts"], entry["roles"])
            except Exception:
                log.exception("Auto role failed in server %s", key[0])
                entry["due"] = now + 60
        for guild_id, due in list(self.log_due.items()):
            if due <= now:
                guild = self.bot.get_guild(guild_id)
                if guild:
                    await self._tell(guild)
                else:
                    self.logs.pop(guild_id, None)
                    del self.log_due[guild_id]

    async def run(self) -> None:
        while True:
            self.wake.clear()
            await self.tick()
            upcoming = [entry["due"] for entry in self.queue.values() if entry["due"] is not None] + list(self.log_due.values())
            pause = max(0.5, min(upcoming, default=self.clock() + 3600) - self.clock())
            try:
                await asyncio.wait_for(self.wake.wait(), pause)
            except asyncio.TimeoutError:
                pass


# ── For dashboard, commands and connected AIs ───────────────────────


def engine(bot) -> Engine | None:
    return getattr(bot.get_cog("Autorole2"), "engine", None)


def describe(guild, role_id: int) -> dict[str, Any]:
    role = guild.get_role(role_id)
    return {"id": str(role_id), "name": role.name if role else None, "colour": role.color.value if role else None,
            "problem": role_problem(guild, role), "powerful": bool(role and powerful(role))}


async def overview(bot, guild) -> dict[str, Any]:
    """Everything the dashboard and connected AIs show. Only measured values."""
    settings, past = await asyncio.gather(asyncio.to_thread(store.load, guild.id), asyncio.to_thread(store.history, guild.id))
    worker = engine(bot)
    me = guild.me

    def person(user_id):
        member = guild.get_member(int(user_id))
        return {"id": str(user_id), "name": member.display_name if member else None, "avatar": str(member.display_avatar.url) if member else None}

    channel = guild.get_channel(int(settings["log_channel_id"])) if settings["log_channel_id"] else None
    return {
        "version": 2, "guild_id": str(guild.id), "configured": settings["configured"], "max_roles": store.MAX_ROLES,
        # These two names and their plain lists are older than version 2.
        **{group: [str(role_id) for role_id in settings[group]] for group in store.GROUPS},
        "roles": {group: [describe(guild, role_id) for role_id in settings[group]] for group in store.GROUPS},
        "settings": {key: settings[key] for key in store.DEFAULTS},
        "exempt_people": [person(user_id) for user_id in settings["exempt_users"]],
        "log_channel": {"name": channel.name if channel else None, "problem": cards.channel_problem(guild, settings["log_channel_id"])} if settings["log_channel_id"] else None,
        "can_manage": bool(me and me.guild_permissions.manage_roles), "bot_role": me.top_role.name if me else None,
        "rules_screening": "MEMBER_VERIFICATION_GATE_ENABLED" in getattr(guild, "features", ()),
        "waiting": sum(key[0] == guild.id for key in worker.queue) if worker else 0,
        "history": past, "last_error": past["last_error"],
    }

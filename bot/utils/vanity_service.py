"""Vanity roles at work: read the status, move the role, tell the team.

Three rules keep the module quiet and correct:

* Unknown is not empty. Offline and invisible members have no readable status,
  so nothing happens until Discord shows one again.
* The store says who holds a role because of a rule. Restarts, reconnects and
  repeated events compare against it and find nothing to do.
* A log message follows a change that Discord confirmed, never an event.
"""
from __future__ import annotations

import asyncio
import logging
import time
from typing import Any, Iterable

import discord

from utils import community_cards as cards, guild_locale, guild_modules, message_colors, vanity_store as store

log = logging.getLogger(__name__)
TOKENS = ("{user.mention}", "{user.name}", "{user.tag}", "{user.id}", "{user.created_at}", "{user.joined_at}", "{user.top_role}",
          "{vanity.trigger}", "{vanity.role}", "{vanity.role_name}", "{vanity.count}", "{server.name}", "{server.member_count}", "{server.owner}")
TEXT = {
    "de": {"granted": {"title": "Vanity-Rolle vergeben", "message": "{user.mention} trägt **{vanity.trigger}** im Status und hat {vanity.role} bekommen."},
           "removed": {"title": "Vanity-Rolle entfernt", "message": "{user.mention} trägt **{vanity.trigger}** nicht mehr im Status. {vanity.role} ist weg."}},
    "en": {"granted": {"title": "Vanity role given", "message": "{user.mention} has **{vanity.trigger}** in their status and received {vanity.role}."},
           "removed": {"title": "Vanity role removed", "message": "{user.mention} no longer has **{vanity.trigger}** in their status. {vanity.role} is gone."}},
}
MIN_GONE = 30.0        # Coming online, Discord can send a presence without its status for a moment.
READY_DELAY = 20.0     # After a connect, presences arrive in bursts.
BROKEN_FOR = 900.0     # How long a rule rests after Discord refused it.
BATCH, SINGLE_LOGS = 20, 5
MAX_RETRIES = 4
REASON = {"granted": "CloudTIX · Vanity im Status", "removed": "CloudTIX · Vanity nicht mehr im Status"}


def defaults(guild_id: int) -> dict[str, dict[str, str]]:
    return TEXT[guild_locale.language(guild_id)]


def shown(rule: dict) -> str:
    """The trigger as members type it."""
    return rule["vanity"] if rule.get("match") == "text" else ".gg/" + rule["vanity"]


def role_problem(guild, role) -> str | None:
    if role is None:
        return "role_missing"
    if guild.me is None or not guild.me.guild_permissions.manage_roles:
        return "no_manage_roles"
    if role.managed or role.is_default():
        return "role_managed"
    return "role_high" if role >= guild.me.top_role else None


PROBLEMS = {
    "role_missing": ("Die Rolle gibt es nicht mehr.", "The role no longer exists."),
    "no_manage_roles": ("Dem Bot fehlt „Rollen verwalten“.", "The bot needs “Manage Roles”."),
    "role_managed": ("Diese Rolle gehört einer Integration und kann nicht vergeben werden.", "This role belongs to an integration and cannot be given."),
    "role_high": ("Die Rolle steht über der Bot-Rolle. Schiebe die Bot-Rolle in Discord darüber.", "The role is above the bot role. Move the bot role above it in Discord."),
    "role_actor": ("Diese Rolle steht über deiner höchsten Rolle.", "This role is above your highest role."),
    "role_power": ("Diese Rolle hat Rechte, die du selbst nicht hast.", "This role has permissions you do not have yourself."),
}


def values(member, rule: dict, role, count: int) -> dict[str, str]:
    safe = discord.utils.escape_markdown
    return {**cards.member_values(member), "{vanity.trigger}": safe(shown(rule)), "{vanity.role}": role.mention if role else "–",
            "{vanity.role_name}": safe(role.name) if role else "–", "{vanity.count}": str(count)}


class Engine:
    """Rules and holders in memory, one queue, one worker."""

    def __init__(self, bot):
        self.bot = bot
        self.guilds: dict[int, dict[str, Any]] = {}
        self.queue: dict[tuple[int, int], float] = {}          # (server, member) -> when to look again
        self.leaving: dict[tuple[int, int, str], float] = {}   # when a text was first seen missing
        self.retries: dict[tuple[int, int, str], int] = {}
        self.broken: dict[tuple[int, str], tuple[str, float]] = {}
        self.own_edits: set[tuple[int, int, int]] = set()
        self.locks: dict[int, asyncio.Lock] = {}
        self.wake = asyncio.Event()
        self.clock = time.monotonic

    # ── memory ──────────────────────────────────────────────────────

    async def load(self, guild_id: int | None = None) -> None:
        fresh = await asyncio.to_thread(store.snapshot, guild_id)
        if guild_id is None:
            self.guilds = fresh
            return
        if guild_id in fresh:
            self.guilds[guild_id] = fresh[guild_id]
        else:
            self.guilds.pop(guild_id, None)
        for key in [key for key in self.broken if key[0] == guild_id]:
            del self.broken[key]

    async def reload(self, guild_id: int) -> None:
        """Read one server again, never in the middle of a batch."""
        async with self.locks.setdefault(guild_id, asyncio.Lock()):
            await self.load(guild_id)

    def _rules(self, guild_id: int) -> list[dict]:
        entry = self.guilds.get(guild_id)
        if not entry or not guild_modules.is_enabled(guild_id, "vanityroles"):
            return []
        return [rule for rule in entry["rules"] if rule["enabled"]]

    def _push(self, guild_id: int, user_id: int, delay: float = 0) -> None:
        key, due = (guild_id, user_id), self.clock() + delay
        self.queue[key] = min(due, self.queue.get(key, due))
        self.wake.set()

    # ── what Discord reports ────────────────────────────────────────

    def presence(self, before, after) -> None:
        """Runs for every presence of every member. No storage, no requests."""
        guild = after.guild
        if after.bot or guild is None or not (rules := self._rules(guild.id)):
            return
        if not store.presence_known(after):
            return
        text = store.status_text(after)
        if store.presence_known(before) and store.status_text(before) == text:
            return
        held = self.guilds[guild.id]["holders"]
        for rule in rules:
            wanted = store.matches(rule["vanity"], text, rule["match"])
            if wanted != (after.id in held.get(rule["vanity"], {})) or wanted and (guild.id, after.id, rule["vanity"]) in self.leaving:
                self._push(guild.id, after.id)
                return

    def joined(self, member) -> None:
        if not member.bot and self._rules(member.guild.id) and store.presence_known(member):
            self._push(member.guild.id, member.id)

    async def left(self, guild_id: int, user_id: int) -> None:
        """Somebody who leaves loses every role with it."""
        entry = self.guilds.get(guild_id)
        gone = [(vanity, user_id) for vanity, people in (entry["holders"] if entry else {}).items() if user_id in people]
        self._forget_timers(guild_id, user_id)
        if gone:
            await asyncio.to_thread(store.commit, guild_id, gone=gone)
            for vanity, _ in gone:
                entry["holders"][vanity].pop(user_id, None)

    async def roles_changed(self, before, after) -> None:
        """A role somebody took away by hand stays away until the text is gone, unless the server wants it back."""
        entry = self.guilds.get(after.guild.id)
        if not entry or len(before.roles) <= len(after.roles) and {role.id for role in before.roles} <= {role.id for role in after.roles}:
            return
        lost = {role.id for role in before.roles} - {role.id for role in after.roles}
        declined = []
        for rule in entry["rules"]:
            if rule["role_id"] in lost and (after.guild.id, after.id, rule["role_id"]) not in self.own_edits \
                    and entry["holders"][rule["vanity"]].get(after.id) in ("granted", "manual"):
                if entry["settings"]["restore"]:
                    self._push(after.guild.id, after.id)
                else:
                    declined.append((rule["vanity"], after.id, "declined"))
        if declined:
            await asyncio.to_thread(store.commit, after.guild.id, states=declined)
            for vanity, user_id, state in declined:
                entry["holders"][vanity][user_id] = state

    # ── decisions ───────────────────────────────────────────────────

    def _forget_timers(self, guild_id: int, user_id: int) -> None:
        self.queue.pop((guild_id, user_id), None)
        for store_ in (self.leaving, self.retries):
            for key in [key for key in store_ if key[:2] == (guild_id, user_id)]:
                del store_[key]

    def _resting(self, guild_id: int, vanity: str) -> bool:
        until = self.broken.get((guild_id, vanity), ("", 0))[1]
        return until > self.clock()

    def decide(self, member, *, patient: bool = True) -> list[tuple[str, dict]]:
        """What to do for one member. Empty means: everything is as it should be."""
        guild, entry = member.guild, self.guilds.get(member.guild.id)
        rules = self._rules(guild.id)
        if not entry or not rules or member.bot:
            return []
        settings, now = entry["settings"], self.clock()
        roles = {role.id for role in member.roles}
        if str(member.id) in settings["exempt_users"] or roles & {int(role) for role in settings["exempt_roles"]}:
            return []
        known, text, todo = store.presence_known(member), store.status_text(member), []
        moving: set[int] = set()
        for rule in rules:
            vanity, key = rule["vanity"], (guild.id, member.id, rule["vanity"])
            state = entry["holders"].setdefault(vanity, {}).get(member.id)
            if not known:
                # Coming back later starts a new wait. Offline time never counts.
                self.leaving.pop(key, None)
                continue
            if self._resting(guild.id, vanity):
                continue
            if store.matches(vanity, text, rule["match"]):
                self.leaving.pop(key, None)
                has = rule["role_id"] in roles
                if state is None and (rule["role_id"] in moving or has and any(
                        other["role_id"] == rule["role_id"] and entry["holders"].get(other["vanity"], {}).get(member.id) == "granted" for other in rules)):
                    todo.append(("confirm", rule))  # Another rule already gave this role.
                elif state is None or state == "pending" and not has:
                    todo.append(("keep" if has else "grant", rule))
                    moving.add(rule["role_id"])
                elif state == "pending":
                    todo.append(("confirm", rule))
                elif not has and state in ("granted", "manual") and settings["restore"]:
                    todo.append(("grant", rule))
                elif not has and state in ("granted", "manual"):
                    todo.append(("decline", rule))
                continue
            if state is None:
                continue
            since = self.leaving.setdefault(key, now)
            wait = max(MIN_GONE, settings["remove_after"] * 60) if patient else 0
            if now - since < wait:
                self._push(guild.id, member.id, wait - (now - since))
                continue
            shared = any(other["role_id"] == rule["role_id"] and other is not rule and store.matches(other["vanity"], text, other["match"])
                         for other in rules)
            takes = state in ("granted", "pending") and rule["role_id"] in roles and not shared and rule["role_id"] not in moving
            if takes:
                moving.add(rule["role_id"])
            todo.append(("take" if takes else "forget", rule))
        return todo

    async def process(self, guild, members: Iterable, *, patient: bool = True) -> dict[str, int]:
        """Bring these members in line. Safe to repeat at any time."""
        result = {"granted": 0, "removed": 0, "failed": 0}
        members, changes = list(members), []
        for start in range(0, len(members), BATCH):
            # Short turns, so saving in the dashboard never waits for a whole server.
            async with self.locks.setdefault(guild.id, asyncio.Lock()):
                batch = [(what, rule, member) for member in members[start:start + BATCH]
                         for what, rule in self.decide(member, patient=patient)]
                if batch:
                    changes += await self._run(guild, batch, result)
            if start % 1000 == 0:
                await asyncio.sleep(0)
        entry = self.guilds.get(guild.id)
        if changes and entry:
            await self._tell(guild, entry, changes)
        return result

    async def _run(self, guild, batch, result) -> list:
        entry = self.guilds.get(guild.id)
        if entry is None:
            return []
        held = entry["holders"]
        ready = []
        for what, rule, member in batch:
            problem = role_problem(guild, guild.get_role(rule["role_id"])) if what in ("grant", "take") else None
            if problem:
                if not self._resting(guild.id, rule["vanity"]):
                    self.broken[guild.id, rule["vanity"]] = (problem, self.clock() + BROKEN_FOR)
                    result["failed"] += 1
                    await asyncio.to_thread(store.commit, guild.id, events=[(rule["vanity"], None, "failed", problem)])
                continue
            ready.append((what, rule, member))
        # The intent is stored first. A crash in between then ends in "pending", not in an unknown role.
        pending = [(rule["vanity"], member.id, "pending") for what, rule, member in ready if what == "grant"]
        if pending:
            await asyncio.to_thread(store.commit, guild.id, states=pending)
            for vanity, user_id, state in pending:
                held[vanity][user_id] = state
        states, gone, events, changes = [], [], [], []
        for what, rule, member in ready:
            vanity, role = rule["vanity"], guild.get_role(rule["role_id"])
            if what in ("grant", "take"):
                kind = "granted" if what == "grant" else "removed"
                outcome = await self._edit(member, role, kind)
                if outcome == "gone":
                    gone.append((vanity, member.id))
                    continue
                if outcome == "forbidden":
                    self.broken[guild.id, vanity] = (outcome, self.clock() + BROKEN_FOR)
                if outcome:
                    result["failed"] += 1
                    self._retry(guild.id, member.id, vanity, outcome)
                    if outcome == "forbidden" or self.retries.get((guild.id, member.id, vanity), 0) >= MAX_RETRIES:
                        events.append((vanity, member.id, "failed", outcome))
                    if what == "grant":
                        gone.append((vanity, member.id))
                    continue
                self.retries.pop((guild.id, member.id, vanity), None)
                result[kind] += 1
                events.append((vanity, member.id, kind, None))
                changes.append((kind, rule, member, role))
            if what in ("grant", "confirm"):
                states.append((vanity, member.id, "granted"))
            elif what == "keep":
                states.append((vanity, member.id, "manual"))
            elif what == "decline":
                states.append((vanity, member.id, "declined"))
            else:
                gone.append((vanity, member.id))
                self.leaving.pop((guild.id, member.id, vanity), None)
        if states or gone or events:
            await asyncio.to_thread(store.commit, guild.id, states=states, gone=gone, events=events)
        for vanity, user_id, state in states:
            held[vanity][user_id] = state
        for vanity, user_id in gone:
            held[vanity].pop(user_id, None)
        return changes

    async def _edit(self, member, role, kind: str) -> str | None:
        """One role change. None means Discord confirmed it."""
        mark = (member.guild.id, member.id, role.id)
        self.own_edits.add(mark)
        try:
            await (member.add_roles if kind == "granted" else member.remove_roles)(role, reason=REASON[kind])
            return None
        except discord.NotFound:
            return "gone"
        except discord.Forbidden:
            return "forbidden"
        except (discord.HTTPException, OSError, asyncio.TimeoutError):
            return "discord"
        finally:
            # The matching member update arrives a moment later.
            asyncio.get_running_loop().call_later(15, self.own_edits.discard, mark)

    def _retry(self, guild_id: int, user_id: int, vanity: str, outcome: str) -> None:
        key = (guild_id, user_id, vanity)
        self.retries[key] = self.retries.get(key, 0) + 1
        if outcome != "forbidden" and self.retries[key] < MAX_RETRIES:
            self._push(guild_id, user_id, 30 * 2 ** self.retries[key])

    # ── log messages ────────────────────────────────────────────────

    async def _tell(self, guild, entry, changes) -> None:
        """Every change once. Many at the same time become one line."""
        groups: dict[tuple[str, str], list] = {}
        for kind, rule, member, role in changes:
            if rule["log_channel_id"] and entry["settings"][f"log_{kind}"]:
                groups.setdefault((kind, rule["vanity"]), []).append((rule, member, role))
        for (kind, vanity), rows in groups.items():
            rule, _, role = rows[0]
            if cards.channel_problem(guild, rule["log_channel_id"]):
                continue
            channel, count = guild.get_channel(rule["log_channel_id"]), len(entry["holders"].get(vanity, {}))
            try:
                if len(rows) > SINGLE_LOGS:
                    await self._summary(guild, channel, kind, rule, role, len(rows))
                    continue
                for _, member, _ in rows:
                    await cards.send(channel, entry["settings"][kind], defaults(guild.id)[kind], values(member, rule, role, count),
                                     member, {"mode": "none", "url": ""}, None)
            except Exception as failure:
                log.warning("Vanity log failed in server %s (%s)", guild.id, type(failure).__name__)

    async def _summary(self, guild, channel, kind, rule, role, number: int) -> None:
        en = guild_locale.language(guild.id) == "en"
        name, trigger = role.mention, discord.utils.escape_markdown(shown(rule))
        text = {("granted", False): f"{number} Mitglieder tragen **{trigger}** im Status und haben {name} bekommen.",
                ("granted", True): f"{number} members have **{trigger}** in their status and received {name}.",
                ("removed", False): f"{number} Mitglieder tragen **{trigger}** nicht mehr im Status. {name} ist weg.",
                ("removed", True): f"{number} members no longer have **{trigger}** in their status. {name} is gone."}[kind, en]
        from utils import dm_i18n, message_style
        view = discord.ui.LayoutView(timeout=None)
        box = discord.ui.Container(accent_color=message_colors.discord_colour(cards.GREY))
        box.add_item(discord.ui.TextDisplay(f"### {defaults(guild.id)[kind]['title']}\n{text}"))
        view.add_item(box)
        with message_style.own_design():
            await channel.send(view=dm_i18n.preserve(view), allowed_mentions=discord.AllowedMentions.none())

    # ── whole servers ───────────────────────────────────────────────

    async def reconcile(self, guild, *, patient: bool = True) -> dict[str, int]:
        """Compare every visible member with the store. Silent when nothing differs."""
        entry = self.guilds.get(guild.id)
        if not entry or guild.unavailable:
            return {"granted": 0, "removed": 0, "failed": 0}
        if any(rule["ending"] for rule in entry["rules"]):
            await self._collect_ended(guild, entry)
            await self.reload(guild.id)
            entry = self.guilds.get(guild.id)
            if not entry:
                return {"granted": 0, "removed": 0, "failed": 0}
        if getattr(guild, "chunked", True):
            gone = [(vanity, user_id) for vanity, people in entry["holders"].items() for user_id in people if guild.get_member(user_id) is None]
            if gone:
                await asyncio.to_thread(store.commit, guild.id, gone=gone)
                for vanity, user_id in gone:
                    entry["holders"][vanity].pop(user_id, None)
        return await self.process(guild, list(guild.members), patient=patient)

    async def _collect_ended(self, guild, entry) -> None:
        """Take back the roles of a deleted rule, then forget it. Continues after a restart."""
        for rule in [rule for rule in entry["rules"] if rule["ending"]]:
            vanity, role = rule["vanity"], guild.get_role(rule["role_id"])
            if role_problem(guild, role) is None:
                others = [other for other in entry["rules"] if other["role_id"] == rule["role_id"] and not other["ending"]]
                for user_id, state in list(entry["holders"].get(vanity, {}).items()):
                    member = guild.get_member(user_id)
                    kept = any(entry["holders"].get(other["vanity"], {}).get(user_id) == "granted" for other in others)
                    if member and state in ("granted", "pending") and role in member.roles and not kept \
                            and await self._edit(member, role, "removed") == "discord":
                        return  # Discord is having trouble. The next start or sync continues here.
            await asyncio.to_thread(store.finish_ending, guild.id, vanity)

    async def tick(self) -> None:
        """Work off everything that is due."""
        now = self.clock()
        due: dict[int, list[int]] = {}
        for (guild_id, user_id), when in list(self.queue.items()):
            if when <= now:
                del self.queue[guild_id, user_id]
                due.setdefault(guild_id, []).append(user_id)
        for guild_id, users in due.items():
            guild = self.bot.get_guild(guild_id)
            if guild is None or guild.unavailable:
                continue
            try:
                await self.process(guild, [member for member in map(guild.get_member, users) if member])
            except Exception:
                log.exception("Vanity roles failed in server %s", guild_id)

    async def run(self) -> None:
        while True:
            self.wake.clear()
            if self.queue:
                await self.tick()
            pause = max(1.0, min(self.queue.values(), default=self.clock() + 3600) - self.clock())
            try:
                await asyncio.wait_for(self.wake.wait(), pause)
                await asyncio.sleep(1)  # Several changes in a row become one.
            except asyncio.TimeoutError:
                pass


# ── For dashboard, commands and connected AIs ───────────────────────


def engine(bot) -> Engine | None:
    return getattr(bot.get_cog("VanityRoles"), "engine", None)


async def changed(bot, guild, *, check_members: bool = False) -> None:
    """Use new settings at once. The comparison runs in the background."""
    cog = bot.get_cog("VanityRoles")
    if getattr(cog, "engine", None) is None:
        return
    await cog.engine.reload(guild.id)
    if check_members:
        cog.compare_soon(guild.id)


async def overview(bot, guild) -> dict[str, Any]:
    """Everything the dashboard and connected AIs show. Only measured values."""
    rules, settings, counts, past = await asyncio.gather(
        asyncio.to_thread(store.list_rules, guild.id), asyncio.to_thread(store.load_settings, guild.id),
        asyncio.to_thread(store.holder_counts, guild.id), asyncio.to_thread(store.history, guild.id))
    worker = engine(bot)
    intents = getattr(bot, "intents", None)
    entries = []
    for rule in rules:
        role = guild.get_role(rule["role_id"])
        channel = guild.get_channel(rule["log_channel_id"]) if rule["log_channel_id"] else None
        broken = worker.broken.get((guild.id, rule["vanity"])) if worker else None
        problem = role_problem(guild, role) or (broken[0] if broken and worker.clock() < broken[1] else None)
        entries.append({
            "vanity": rule["vanity"], "display": shown(rule), "match": rule["match"], "enabled": rule["enabled"],
            "role_id": str(rule["role_id"]), "role_name": role.name if role else None, "role_colour": role.color.value if role else None,
            "log_channel_id": str(rule["log_channel_id"]) if rule["log_channel_id"] else None, "log_channel_name": channel.name if channel else None,
            "log_problem": cards.channel_problem(guild, rule["log_channel_id"]) if rule["log_channel_id"] else None,
            "holders": counts.get(rule["vanity"], 0), "granted_total": rule["granted_total"], "removed_total": rule["removed_total"],
            "problem": problem, "problem_text": PROBLEMS[problem][0] if problem in PROBLEMS else None,
        })

    def person(user_id):
        member = guild.get_member(int(user_id)) if user_id else None
        return {"id": str(user_id or ""), "name": member.display_name if member else None, "avatar": str(member.display_avatar.url) if member else None}

    return {
        "version": 2, "guild_id": str(guild.id), "server": guild.name, "member_count": guild.member_count or 0, "language": guild_locale.language(guild.id),
        "setups": entries, "settings": {key: settings[key] for key in store.DEFAULTS}, "cards": {kind: settings[kind] for kind in store.KINDS},
        "exempt_people": [person(user_id) for user_id in settings["exempt_users"]],
        "defaults": defaults(guild.id), "tokens": list(TOKENS),
        "suggestion": getattr(guild, "vanity_url_code", None) or None,
        "stats": {"setups": len(entries), "active": sum(rule["enabled"] for rule in rules), "holders": sum(counts.get(rule["vanity"], 0) for rule in rules),
                  "granted_total": sum(rule["granted_total"] for rule in rules), "granted": past["granted"], "removed": past["removed"],
                  "days": past["days"], "since": past["since"]},
        "events": [{**{key: event[key] for key in ("id", "kind", "error", "at")}, "person": person(event["user_id"]),
                    "display": next((shown(rule) for rule in rules if rule["vanity"] == event["vanity"]), event["vanity"])} for event in past["events"]],
        "presence_intent": bool(intents and intents.presences), "max_rules": store.MAX_RULES, "history_days": store.HISTORY_DAYS,
    }


async def send_test(guild, member, rule: dict | None, settings: dict, kind: str, channel_id) -> tuple[str, str | None, Any]:
    """The real message with the signed-in person as example. Notifies nobody."""
    problem = cards.channel_problem(guild, channel_id)
    if problem:
        return "failed", problem, None
    rule = rule or {"vanity": "dein-server", "match": "invite", "role_id": 0}
    try:
        sent = await cards.send(guild.get_channel(int(channel_id)), settings[kind], defaults(guild.id)[kind],
                                values(member, rule, guild.get_role(int(rule["role_id"])), 1), member, {"mode": "none", "url": ""}, None, notify=False)
        return "sent", None, sent
    except Exception as failure:
        log.warning("Vanity test failed in server %s (%s)", guild.id, type(failure).__name__)
        return "failed", cards.error_code(failure), None

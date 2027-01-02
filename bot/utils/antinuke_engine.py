"""Anti-Nuke at work: who did it, was it too much, stop it, put it back.

Discord reports every administrative change with its author as an audit log
entry. This is the only source, so nothing is guessed, nothing is asked for
again during an attack and no change is counted twice.

Order matters: the person is stopped first, then the damage is undone.
Everything one person does in a row is one incident with one message.
"""
from __future__ import annotations

import asyncio
from collections import Counter, OrderedDict, deque
from dataclasses import dataclass, field
from datetime import timedelta
import logging
import time
from typing import Any, Awaitable, Callable

import discord
from discord import AuditLogAction as Action
from discord.http import Route

from utils import antinuke_store as store, bot_duties, guild_modules, nuke_alert, nuke_guard, nuke_thresholds
from utils.moderation_notices import notice_context
from utils.protection_cards import tr

log = logging.getLogger(__name__)

# Roles that give somebody power over the server itself.
TEAM = discord.Permissions(
    administrator=True, ban_members=True, kick_members=True, manage_guild=True, manage_channels=True,
    manage_roles=True, manage_webhooks=True, mention_everyone=True)
QUIET, LONGEST = 4.0, 20.0        # one message after the burst, at the latest after 20 seconds
CLOSED_AFTER = 30.0               # whatever follows sooner still belongs to the same incident
SNAPSHOT_SECONDS, MAX_SNAPSHOTS = 120.0, 2000
MAX_JOURNAL = 200
# Staying just below every limit is an attack as well. Each change fills its own
# limit a little, and destructive ones add up.
DESTRUCTIVE = ("chdl", "rldl", "ban", "kick", "serverup")
COMBINED, COMBINED_SECONDS = 1.5, 60.0
MAX_ROLE_MEMBERS = 250
EVERYONE_TIMEOUT = timedelta(hours=1)

AREA_OF = {
    Action.channel_delete: ("chdl", "channel_delete"), Action.channel_create: ("chcr", "channel_create"),
    Action.channel_update: ("chup", "channel_update"), Action.overwrite_create: ("chup", "channel_update"),
    Action.overwrite_update: ("chup", "channel_update"), Action.overwrite_delete: ("chup", "channel_update"),
    Action.role_delete: ("rldl", "role_delete"), Action.role_create: ("rlcr", "role_create"), Action.role_update: ("rlup", "role_update"),
    Action.ban: ("ban", "ban"), Action.kick: ("kick", "kick"), Action.member_prune: ("prune", "prune"),
    Action.bot_add: ("botadd", "bot_add"), Action.guild_update: ("serverup", "guild_update"),
    Action.member_role_update: ("memup", "member_update"), Action.integration_create: ("mngweb", "integration"),
    Action.webhook_create: ("mngweb", "webhook_create"), Action.webhook_update: ("mngweb", "webhook_update"),
    Action.webhook_delete: ("mngweb", "webhook_delete"),
}
# Daily work such as topics, colours or slow mode is not an attack.
RELEVANT = {
    Action.channel_update: {"name", "nsfw", "type", "overwrites"},
    Action.role_update: {"name", "permissions", "mentionable"},
    Action.guild_update: {"name", "icon", "splash", "banner", "discovery_splash", "vanity_url_code", "verification_level",
                          "explicit_content_filter", "mfa_level", "default_notifications"},
    Action.webhook_update: {"name", "channel"},
}
OVERWRITES = (Action.overwrite_create, Action.overwrite_update, Action.overwrite_delete)
Undo = Callable[["Incident"], Awaitable[bool]]


def team_role(role) -> bool:
    return bool(role.permissions.value & TEAM.value)


def _attribute(diff, name, missing=None):
    return getattr(diff, name, missing)


@dataclass
class Change:
    area: str
    action: str
    at: float
    undo: Undo | None


@dataclass
class Incident:
    guild: Any
    person: Any
    response: str
    started: float
    last: float
    counts: Counter = field(default_factory=Counter)
    undone: int = 0
    failed: int = 0
    permanent: int = 0
    result: str = "observed"
    reason: str | None = None
    # Old ID to new one, so a restored channel finds its category and roles.
    replaced: dict[int, int] = field(default_factory=dict)
    # Places of restored channels and roles. Moved together, one call each.
    channel_places: dict[int, int] = field(default_factory=dict)
    role_places: dict[int, int] = field(default_factory=dict)
    lock: asyncio.Lock = field(default_factory=asyncio.Lock)
    message: Any = None
    record: int | None = None
    task: Any = None
    told: int = 0

    @property
    def total(self) -> int:
        return sum(self.counts.values())


class Snapshots:
    """What was deleted, for the moments until the audit log names who did it."""

    def __init__(self):
        self.items: OrderedDict[tuple[int, str, int], tuple[float, Any]] = OrderedDict()

    def keep(self, guild_id: int, kind: str, item_id: int, value: Any) -> None:
        now = time.monotonic()
        self.items[(guild_id, kind, item_id)] = (now, value)
        while self.items and (len(self.items) > MAX_SNAPSHOTS or next(iter(self.items.values()))[0] < now - SNAPSHOT_SECONDS):
            self.items.popitem(last=False)

    async def get(self, guild_id: int, kind: str, item_id: int, patience: float = 3.0) -> Any:
        """Both events travel separately. The audit entry can arrive first."""
        until = time.monotonic() + patience
        while True:
            entry = self.items.get((guild_id, kind, item_id))
            if entry or time.monotonic() >= until:
                return entry[1] if entry else None
            await asyncio.sleep(0.1)


class Engine:
    def __init__(self, bot):
        self.bot = bot
        self.snapshots = Snapshots()
        self.journal: OrderedDict[tuple[int, int], deque[Change]] = OrderedDict()
        self.incidents: dict[tuple[int, int], Incident] = {}
        self.quiet = QUIET

    # ── may it act at all? ──────────────────────────────────────────

    async def settings(self, guild) -> dict[str, Any] | None:
        """The settings, or None while the protection is off here."""
        if not guild_modules.is_enabled(guild.id, "antinuke") or not bot_duties.responsible(guild.id, getattr(self.bot.user, "id", None)):
            return None
        settings = store.cached(guild.id) or await asyncio.to_thread(store.load, guild.id)
        return settings if settings["enabled"] else None

    def exempt(self, guild, person_id: int, settings: dict[str, Any], area: str) -> bool:
        return (nuke_guard.is_exempt(guild, guild.get_member(person_id) or person_id, self.bot.user.id)
                or person_id in settings["trusted"] or area in settings["exceptions"].get(person_id, ()))

    async def covers(self, message) -> bool:
        """Whether Anti-Nuke looks after this @everyone. AutoMod asks before it acts."""
        if not message.mention_everyone or message.guild is None:
            return False
        settings = await self.settings(message.guild)
        return bool(settings and settings["areas"]["meneve"]["enabled"] and not self.exempt(message.guild, message.author.id, settings, "meneve")
                    and nuke_guard.can_act_on(message.guild, message.author))

    # ── remember what disappears ────────────────────────────────────

    async def deleted_channel(self, channel) -> None:
        if await self.settings(channel.guild):
            children = [item.id for item in channel.guild.channels if item.category_id == channel.id] if isinstance(channel, discord.CategoryChannel) else []
            self.snapshots.keep(channel.guild.id, "channel", channel.id, (channel, channel.position, children))

    async def deleted_role(self, role) -> None:
        # Discord removes the role from its members right after this event.
        holders = [member.id for member in role.guild.members if member._roles.has(role.id)][:MAX_ROLE_MEMBERS]
        if await self.settings(role.guild):
            self.snapshots.keep(role.guild.id, "role", role.id, (role, role.position, holders))

    # ── what Discord reports ────────────────────────────────────────

    async def entry(self, entry) -> None:
        found = AREA_OF.get(entry.action)
        guild, person_id = entry.guild, entry.user_id
        if not found or not person_id or person_id == self.bot.user.id:
            return
        area, action = found
        settings = await self.settings(guild)
        if not settings or not settings["areas"][area]["enabled"] or not self._matters(entry):
            return
        person = entry.user or guild.get_member(person_id) or discord.Object(person_id)
        if self.exempt(guild, person_id, settings, area):
            return
        # A bot this installation vouches for may always be invited.
        if area == "botadd" and nuke_guard.is_exempt(None, entry.target, self.bot.user.id):
            return
        if not nuke_guard.can_act_on(guild, person):
            # No message per event while the attack runs. The dashboard names the reason beforehand.
            return
        if area == "memup" and entry.target and entry.target.id == person_id:
            await self._self_promotion(guild, entry)
            return
        # Both are never daily work, whatever the limit says.
        limit = 0 if self._critical(entry) else self._limit(settings, area, entry)
        await self._count(guild, person, settings, area, action, entry.id, entry.created_at, limit, self._undo(entry))

    async def message(self, message) -> None:
        """@everyone by somebody who is allowed to, but should not do it in a row."""
        if message.guild is None or message.webhook_id or message.author.bot and message.author.id == self.bot.user.id or not await self.covers(message):
            return
        settings = await self.settings(message.guild)
        if settings:
            await self._count(message.guild, message.author, settings, "meneve", "everyone", message.id, message.created_at,
                              settings["areas"]["meneve"]["limit"], lambda incident: self._delete_message(message))

    def _matters(self, entry) -> bool:
        relevant = RELEVANT.get(entry.action)
        if relevant is not None:
            names = {name for name, _ in entry.before} | {name for name, _ in entry.after}
            return bool(names & relevant)
        if entry.action is Action.member_role_update:
            return any(isinstance(role, discord.Role) and team_role(role) for role in _attribute(entry.after, "roles") or ())
        if entry.action is Action.integration_create:
            # Inviting a bot also writes this entry. Adding bots is its own area.
            return _attribute(entry.after, "type") not in (None, "discord")
        return True

    @staticmethod
    def _critical(entry) -> bool:
        """Team permissions for everybody. Nobody needs a second try for that."""
        if entry.action is not Action.role_update or not entry.target or entry.target.id != entry.guild.id:
            return False
        before, after = _attribute(entry.before, "permissions"), _attribute(entry.after, "permissions")
        return bool(before is not None and after is not None and after.value & ~before.value & TEAM.value & ~discord.Permissions.mention_everyone.flag)

    @staticmethod
    def _limit(settings, area: str, entry) -> int | None:
        limit = settings["areas"][area]["limit"]
        # Access rights were not watched before. A single change there is never an attack.
        return max(limit or 0, 3) if entry.action in OVERWRITES else limit

    # ── counting ────────────────────────────────────────────────────

    async def _count(self, guild, person, settings, area, action, event_id, created_at, limit, undo) -> None:
        key, now, rule = (guild.id, person.id), time.monotonic(), settings["areas"][area]
        change = Change(area, action, now, undo)
        running = self.incidents.get(key)
        if running and now - running.last < CLOSED_AFTER:
            if nuke_thresholds.age(created_at) <= nuke_thresholds.MAX_AUDIT_AGE:
                await self._follow(running, change, settings)
            return
        journal = self.journal.setdefault(key, deque(maxlen=MAX_JOURNAL))
        self.journal.move_to_end(key)
        journal.append(change)
        while len(self.journal) > 1000:
            self.journal.popitem(last=False)
        # The limit is part of the key, so an immediate case never mixes with a counted one.
        counter = f"{area}:{'access' if limit != rule['limit'] else ''}"
        alone = nuke_thresholds.reached(guild.id, counter, person.id, limit=limit, window=rule["window"], revision=rule["revision"],
                                        event_id=event_id, created_at=created_at)
        if not alone and not (area in DESTRUCTIVE and self._combined(journal, settings, now)):
            return
        # Whatever else this person just did belongs to the same attack.
        changes = [item for item in journal if now - item.at <= (rule["window"] + 1 if item.area == area else COMBINED_SECONDS)]
        for item in changes:
            journal.remove(item)
        incident = Incident(guild, person, settings["response"] if area != "meneve" else "timeout" if settings["response"] != "observe" else "observe", now, now)
        self.incidents[key] = incident
        incident.task = asyncio.create_task(self._close(key, incident), name=f"antinuke-{guild.id}-{person.id}")
        async with incident.lock:
            incident.counts.update(item.action for item in changes)
            await self._stop(incident)
            await self._repair(incident, changes, settings)

    @staticmethod
    def _combined(journal, settings, now: float) -> bool:
        filled = {area: 0.0 for area in DESTRUCTIVE}
        for item in journal:
            limit = settings["areas"][item.area]["limit"]
            if item.area in filled and limit is not None and now - item.at <= COMBINED_SECONDS:
                filled[item.area] += 1 / (limit + 1)
        return sum(1 for share in filled.values() if share) > 1 and sum(filled.values()) >= COMBINED

    async def _follow(self, incident: Incident, change: Change, settings) -> None:
        """More of the same. The person is dealt with, only the damage is not."""
        incident.last = time.monotonic()
        async with incident.lock:
            incident.counts[change.action] += 1
            if incident.response == "timeout" and change.area != "meneve" and settings["response"] not in ("observe", incident.response):
                incident.response = settings["response"]
                await self._stop(incident)
            await self._repair(incident, [change], settings)
            incident.last = time.monotonic()

    async def _repair(self, incident: Incident, changes: list[Change], settings) -> None:
        if incident.response == "observe":
            return
        if not settings["restore"]:
            # Reported mentions are still removed, everything else stays as it is.
            changes = [item for item in changes if item.area == "meneve"]
        if not settings["clean_channels"]:
            changes = [item for item in changes if item.area != "chcr"]
        # Newest first, so several changes of one thing end at the original.
        # Categories and roles come before the channels that need them.
        for change in sorted(reversed(changes), key=lambda item: {"rldl": 0, "chdl": 1}.get(item.area, 2)):
            if change.undo is None:
                incident.permanent += 1
                continue
            try:
                done = await change.undo(incident)
            except (discord.HTTPException, asyncio.TimeoutError, OSError, ValueError, TypeError) as error:
                log.info("Anti-Nuke could not undo %s in %s: %s", change.action, incident.guild.id, type(error).__name__)
                done = False
            incident.undone += done
            incident.failed += not done
        await self._arrange(incident)

    async def _arrange(self, incident: Incident) -> None:
        """Order is cosmetic. Everything is back already, so a refusal changes nothing."""
        guild = incident.guild
        reason = tr(guild.id, "CloudTIX Anti-Nuke: Reihenfolge", "CloudTIX Anti-Nuke: Order")
        try:
            if incident.role_places:
                highest = guild.me.top_role.position - 1
                places = {role: max(1, min(place, highest)) for item, place in incident.role_places.items() if (role := guild.get_role(item))}
                incident.role_places.clear()
                if places:
                    await guild.edit_role_positions(places, reason=reason)
            if incident.channel_places:
                places = [{"id": item, "position": place} for item, place in incident.channel_places.items()]
                incident.channel_places.clear()
                await self.bot.http.bulk_channel_update(guild.id, places, reason=reason)
        except (discord.HTTPException, asyncio.TimeoutError, OSError, ValueError):
            pass

    # ── stopping the person ─────────────────────────────────────────

    async def _stop(self, incident: Incident) -> None:
        guild, person = incident.guild, incident.person
        if incident.response == "observe":
            return
        reason = nuke_alert.audit_reason(guild, incident.counts)
        member = guild.get_member(person.id)
        is_bot = bool(getattr(member or person, "bot", False))
        steps = {"ban": ("ban", "kick", "strip"), "kick": ("kick", "strip"), "strip": ("kick",) if is_bot else ("strip",),
                 "timeout": ("timeout", "strip")}[incident.response]
        # A receipt would cost seconds here, and it is not owed to an attacker.
        with notice_context(skip=True):
            for index, step in enumerate(steps):
                try:
                    if step == "ban":
                        await guild.ban(person, reason=reason, delete_message_seconds=0)
                    elif member is None:
                        continue
                    elif step == "kick":
                        await guild.kick(member, reason=reason)
                    elif step == "timeout":
                        await member.timeout(EVERYONE_TIMEOUT, reason=reason)
                    elif not await self._strip(member, reason):
                        continue
                    incident.result = {"ban": "banned", "kick": "kicked", "strip": "stripped", "timeout": "timed_out"}[step]
                    incident.reason = None if index == 0 else "fallback"
                    return
                except discord.NotFound:
                    incident.result, incident.reason = "gone", None
                    return
                except (discord.HTTPException, asyncio.TimeoutError, OSError) as error:
                    log.warning("Anti-Nuke: %s refused in %s (%s)", step, guild.id, type(error).__name__)
        incident.result, incident.reason = "failed", "refused"

    @staticmethod
    async def _strip(member, reason: str) -> bool:
        """Take every role with team permissions. Others and managed ones stay."""
        top = member.guild.me.top_role
        keep = [role for role in member.roles if not role.is_default() and (not team_role(role) or role.managed or role >= top)]
        if len(keep) == len(member.roles) - 1:
            return False
        await member.edit(roles=keep, reason=reason)
        return True

    async def _self_promotion(self, guild, entry) -> None:
        """Somebody made themselves an administrator. That is stopped, not punished as an attack."""
        member = guild.get_member(entry.user_id)
        given = [role for role in _attribute(entry.after, "roles") or () if isinstance(role, discord.Role)]
        gained = next((role for role in given if role.permissions.administrator), None)
        if member is None or gained is None or any(role.permissions.administrator for role in member.roles if role not in given):
            return
        settings = await self.settings(guild)
        removed = timed_out = False
        if settings and settings["response"] != "observe":
            reason = tr(guild.id, "CloudTIX Anti-Nuke: Selbst Administrator vergeben", "CloudTIX Anti-Nuke: Gave themselves Administrator")
            # The role first: a timeout does not stop an administrator.
            with notice_context(skip=True):
                try:
                    await member.remove_roles(gained, reason=reason)
                    removed = True
                    await member.timeout(timedelta(minutes=10), reason=reason)
                    timed_out = True
                except discord.HTTPException:
                    pass
        await nuke_alert.report_self_promotion(self.bot, guild, member, gained, removed=removed, timed_out=timed_out,
                                               observed=bool(settings and settings["response"] == "observe"))

    # ── putting things back ─────────────────────────────────────────

    def _undo(self, entry) -> Undo | None:
        guild, action = entry.guild, entry.action
        reason = tr(guild.id, "CloudTIX Anti-Nuke: Rückgängig gemacht", "CloudTIX Anti-Nuke: Undone")
        target_id = entry.target.id if entry.target else None
        before = {name: value for name, value in entry.before}

        if action is Action.channel_delete:
            return lambda incident: self._restore_channel(incident, target_id, reason)
        if action is Action.role_delete:
            return lambda incident: self._restore_role(incident, target_id, reason)
        if action in (Action.channel_create, Action.role_create):
            async def remove(incident):
                created = guild.get_channel(target_id) if action is Action.channel_create else guild.get_role(target_id)
                if created is not None:
                    await created.delete(reason=reason)
                return True
            return remove
        if action in (Action.channel_update, Action.role_update, Action.guild_update):
            async def revert(incident):
                thing = guild if action is Action.guild_update else guild.get_channel(target_id) if action is Action.channel_update else guild.get_role(target_id)
                if thing is None:
                    return True
                allowed = RELEVANT[action] - {"overwrites", "type"} | ({"colour", "hoist"} if action is Action.role_update else set())
                values = {name: value for name, value in before.items() if name in allowed}
                if action is Action.guild_update:
                    values.pop("mfa_level", None)
                    vanity = values.pop("vanity_url_code", None)
                    for picture in ("icon", "splash", "banner", "discovery_splash"):
                        if values.get(picture) is not None:
                            values[picture] = await values[picture].read()
                    if vanity:
                        values["vanity_code"] = vanity
                if values:
                    await thing.edit(**values, reason=reason)
                return bool(values)
            return revert
        if action in OVERWRITES:
            return lambda incident: self._restore_access(guild, entry, before, reason)
        if action is Action.ban:
            async def unban(incident):
                with notice_context(skip=True):
                    await guild.unban(discord.Object(target_id), reason=reason)
                return True
            return unban
        if action is Action.bot_add:
            async def kick(incident):
                member = guild.get_member(target_id)
                if member is not None:
                    await guild.kick(member, reason=reason)
                return True
            return kick
        if action is Action.member_role_update:
            async def take(incident):
                member = guild.get_member(target_id)
                given = [role for role in _attribute(entry.after, "roles") or () if isinstance(role, discord.Role) and team_role(role) and role < guild.me.top_role and not role.managed]
                if member is not None and given:
                    await member.remove_roles(*given, reason=reason)
                return bool(given) or member is None
            return take
        if action in (Action.webhook_create, Action.webhook_update):
            async def webhook(incident):
                if action is Action.webhook_create:
                    await self.bot.http.request(Route("DELETE", "/webhooks/{webhook_id}", webhook_id=target_id), reason=reason)
                    return True
                former = {"name": before.get("name"), "channel_id": getattr(before.get("channel"), "id", None)}
                await self.bot.http.request(Route("PATCH", "/webhooks/{webhook_id}", webhook_id=target_id), json={key: value for key, value in former.items() if value}, reason=reason)
                return True
            return webhook
        # Kicks, prunes, deleted webhooks and external integrations stay as they are.
        return None

    async def _restore_role(self, incident: Incident, role_id: int, reason: str) -> bool:
        saved = await self.snapshots.get(incident.guild.id, "role", role_id)
        if saved is None or saved[0].managed:
            return False
        role, position, holders = saved
        guild = incident.guild
        permissions = discord.Permissions(role.permissions.value & guild.me.guild_permissions.value) if not guild.me.guild_permissions.administrator else role.permissions
        new = await guild.create_role(name=role.name, permissions=permissions, colour=role.colour, hoist=role.hoist, mentionable=role.mentionable, reason=reason)
        incident.replaced[role_id] = new.id
        incident.role_places[new.id] = position
        for user_id in holders:
            member = guild.get_member(user_id)
            if member is None or user_id == incident.person.id:
                continue
            try:
                await member.add_roles(new, reason=reason)
            except discord.NotFound:
                continue
            except discord.HTTPException:
                break
        return True

    async def _restore_channel(self, incident: Incident, channel_id: int, reason: str) -> bool:
        saved = await self.snapshots.get(incident.guild.id, "channel", channel_id)
        if saved is None:
            return False
        channel, position, children = saved
        guild = incident.guild
        # Access for roles that are gone is refused by Discord. Restored ones have a new ID.
        for access in channel._overwrites:
            access.id = incident.replaced.get(access.id, access.id)
        channel._overwrites = [access for access in channel._overwrites if not access.is_role() or guild.get_role(access.id)]
        if channel.category_id and not isinstance(channel, discord.CategoryChannel):
            channel.category_id = incident.replaced.get(channel.category_id, channel.category_id)
            if guild.get_channel(channel.category_id) is None:
                channel.category_id = None
        new = await channel.clone(reason=reason)
        incident.replaced[channel_id] = new.id
        incident.channel_places[new.id] = position
        try:
            for child_id in children:
                child = guild.get_channel(incident.replaced.get(child_id, child_id))
                if child is not None and child.category_id != new.id:
                    await child.edit(category=new, reason=reason)
        except discord.HTTPException:
            pass
        return True

    @staticmethod
    async def _restore_access(guild, entry, before: dict, reason: str) -> bool:
        channel = guild.get_channel(entry.target.id) if entry.target else None
        who = entry.extra
        if channel is None or who is None:
            return channel is None
        if entry.action is Action.overwrite_create:
            await channel.set_permissions(who, overwrite=None, reason=reason)
            return True
        allow, deny = channel.overwrites_for(who).pair()
        await channel.set_permissions(who, overwrite=discord.PermissionOverwrite.from_pair(before.get("allow", allow), before.get("deny", deny)), reason=reason)
        return True

    @staticmethod
    async def _delete_message(message) -> bool:
        try:
            await message.delete()
        except discord.NotFound:
            pass
        return True

    # ── telling about it ────────────────────────────────────────────

    async def _close(self, key, incident: Incident) -> None:
        try:
            while True:
                await asyncio.sleep(self.quiet / 4)
                now = time.monotonic()
                calm = now - incident.last >= self.quiet or now - incident.started >= LONGEST
                if incident.total != incident.told and calm and not incident.lock.locked():
                    incident.told = incident.total
                    try:
                        await nuke_alert.report(self.bot, incident)
                    except Exception:
                        # Whatever follows is still undone and counted.
                        log.exception("Anti-Nuke report failed in %s", incident.guild.id)
                if now - incident.last >= CLOSED_AFTER and incident.told == incident.total and not incident.lock.locked():
                    return
        finally:
            if self.incidents.get(key) is incident:
                del self.incidents[key]

    def stop(self) -> None:
        for incident in self.incidents.values():
            if incident.task:
                incident.task.cancel()
        self.incidents.clear()


def engine(bot) -> Engine | None:
    return getattr(bot.get_cog("AntiNukeGuard"), "engine", None)

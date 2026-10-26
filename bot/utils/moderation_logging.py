"""Confirmed moderation actions, fresh audit attribution and bounded duplicate matching."""
from __future__ import annotations

import asyncio
from dataclasses import dataclass, field
from datetime import datetime, timezone
import logging
import time

import discord

from utils import emoji

LOG = logging.getLogger(__name__)
TITLES = {
    "kick": ("ZARROW", "Member Kicked"), "ban": ("ZBAN", "Member Banned"),
    "unban": ("UNLOCK", "Member Unbanned"), "timeout": ("MUTE", "Member Muted · Timeout applied"),
    "untimeout": ("ZUNMUTE", "Member Unmuted · Timeout removed"),
    "voice_mute": ("MUTE", "Voice Mute applied"), "voice_unmute": ("ZUNMUTE", "Voice Mute removed"),
    "deafen": ("ICONS_MUSIC", "Server Deafen applied"), "undeafen": ("ICONS_MUSIC", "Server Deafen removed"),
    "warn": ("WARNING", "Member Warned"), "warning_removed": ("TICK", "Warning Removed"),
    "warnings_cleared": ("TICK", "Warnings Cleared"),
}


@dataclass
class ModerationAction:
    guild: discord.Guild
    user_id: int
    action: str
    source: str = "http"
    moderator: object = None
    reason: str | None = None
    until: datetime | None = None
    count: int | None = None
    audit_id: int | None = None
    channel_id: int | None = None
    role_ids: tuple[int, ...] = ()
    stamp: float = field(default_factory=time.time)

    @property
    def token(self):
        return int(self.until.timestamp()) if self.action == "timeout" and self.until else ""


def dispatch_action(bot, guild, user_id, action, **metadata):
    """No network or database work in the moderation request's success path."""
    if guild is not None and action in TITLES:
        try:
            bot.dispatch("moderation_action", ModerationAction(guild, int(user_id), action, **metadata))
        except Exception:
            LOG.exception("Could not dispatch a confirmed moderation action")


async def publish_action(bot, guild, user_id, action, **metadata):
    """Allow API coroutines to dispatch on the owning Discord event loop."""
    dispatch_action(bot, guild, user_id, action, **metadata)


def timestamp(value):
    if isinstance(value, str):
        try:
            value = datetime.fromisoformat(value.replace("Z", "+00:00"))
        except ValueError:
            return None
    if isinstance(value, datetime):
        return value.replace(tzinfo=timezone.utc) if value.tzinfo is None else value
    return None


def http_changes(bot, name, values, context):
    """Snapshot before HTTP; return actions only when the caller confirms success."""
    guild = bot.get_guild(int(values["guild_id"]))
    if guild is None:
        return []
    uid = int(values["user_id"])
    member = guild.get_member(uid)
    base = {"moderator": context.get("moderator") or bot.user,
            "reason": context.get("reason") or values.get("reason"),
            "role_ids": tuple(r.id for r in getattr(member, "roles", []))}
    if name in ("ban", "kick", "unban"):
        return [ModerationAction(guild, uid, name, **base)]
    fields = values.get("fields", {})
    actions = []
    if "communication_disabled_until" in fields:
        until = timestamp(fields["communication_disabled_until"])
        before = getattr(member, "timed_out_until", None)
        if member is None or before != until:
            actions.append(ModerationAction(guild, uid, "timeout" if until else "untimeout", until=until, **base))
    voice = getattr(member, "voice", None)
    for key, on, off in (("mute", "voice_mute", "voice_unmute"), ("deaf", "deafen", "undeafen")):
        if key in fields and (voice is None or getattr(voice, key) != fields[key]):
            actions.append(ModerationAction(guild, uid, on if fields[key] else off,
                channel_id=getattr(getattr(voice, "channel", None), "id", None), **base))
    return actions


class ModerationLogs:
    def __init__(self, cog):
        self.cog, self.bot = cog, cog.bot
        self.records = {}
        self.audit_ids = {}
        self.locks = {}
        self.member_roles = {}
        self.removal_tasks = {}

    def remember_member(self, member):
        if isinstance(member, discord.Member):
            self.member_roles[member.guild.id, member.id] = (tuple(r.id for r in member.roles), time.time())
            if len(self.member_roles) > 10000:
                self.member_roles = {k: value for k, value in self.member_roles.items() if time.time() - value[1] < 60}
                self.member_roles = dict(list(self.member_roles.items())[-8000:])

    async def enabled(self, guild):
        # A configured but deleted destination must not trigger kick/ban audit
        # retries or timeout/voice renders on every event. Recheck the actual
        # channel/permissions each time so repair takes effect immediately.
        return await self.cog._log_destination(guild, "member_moderation") is not None

    async def audit(self, guild, action, user_id, matches=None):
        """Never attribute an old punishment or cache hit to a new action."""
        if not guild.me or not guild.me.guild_permissions.view_audit_log:
            return None
        try:
            async with asyncio.timeout(4):
                for delay in (0, .7, 1.1):
                    if delay:
                        await asyncio.sleep(delay)
                    async for entry in guild.audit_logs(limit=15, action=action):
                        age = time.time() - entry.created_at.timestamp()
                        if age > 20:
                            break
                        if (-3 <= age <= 20 and getattr(entry.target, "id", None) == user_id
                                and (matches is None or matches(entry))):
                            return entry
        except (discord.HTTPException, asyncio.TimeoutError):
            pass
        return None

    async def entry(self, entry):
        if entry.action not in (discord.AuditLogAction.kick, discord.AuditLogAction.ban,
                                discord.AuditLogAction.unban, discord.AuditLogAction.member_update):
            return
        self.remember_member(entry.target)
        if abs(time.time() - entry.created_at.timestamp()) > 60:
            return
        uid = getattr(entry.target, "id", None)
        if not uid:
            return
        base = dict(source="audit", moderator=entry.user, reason=entry.reason,
                    stamp=entry.created_at.timestamp(), audit_id=entry.id)
        action = {discord.AuditLogAction.kick: "kick", discord.AuditLogAction.ban: "ban",
                  discord.AuditLogAction.unban: "unban"}.get(entry.action)
        if action:
            await self.emit(ModerationAction(entry.guild, uid, action, **base))
        elif entry.action == discord.AuditLogAction.member_update:
            if hasattr(entry.after, "timed_out_until"):
                until = entry.after.timed_out_until
                await self.emit(ModerationAction(entry.guild, uid, "timeout" if until else "untimeout", until=until, **base))
            for key, on, off in (("mute", "voice_mute", "voice_unmute"), ("deaf", "deafen", "undeafen")):
                if hasattr(entry.after, key):
                    await self.emit(ModerationAction(entry.guild, uid, on if getattr(entry.after, key) else off, **base))

    def recent_removal(self, guild_id, user_id):
        for (gid, uid, action, _), records in self.records.items():
            if gid == guild_id and uid == user_id and action in ("kick", "ban"):
                if any(time.time() - row["stamp"] < 20 for row in records):
                    return action
        return None

    async def close(self):
        pending = list(self.removal_tasks.values())
        for task in pending:
            task.cancel()
        await asyncio.gather(*pending, return_exceptions=True)
        self.removal_tasks.clear()

    async def removed(self, guild, user_id):
        if not await self.enabled(guild):
            # Preserve departure classification when a separate join/leave
            # destination works. Otherwise a kick could be mislabeled as a
            # voluntary departure just because the moderation channel broke.
            config = await self.cog._get_log_config(guild.id)
            configured = bool(config and config.get("log_enabled", {}).get("member_moderation")
                              and config.get("log_channels", {}).get("member_moderation"))
            if not configured or await self.cog._log_destination(guild, "join_leave_events") is None:
                return None
        key = (guild.id, user_id)
        task = self.removal_tasks.get(key)
        if task is None or task.done():
            task = asyncio.create_task(self._classify_removal(guild, user_id))
            self.removal_tasks[key] = task
        try:
            return await asyncio.shield(task)
        finally:
            if task.done() and self.removal_tasks.get(key) is task:
                self.removal_tasks.pop(key, None)

    async def _classify_removal(self, guild, user_id):
        known = self.recent_removal(guild.id, user_id)
        if known:
            return known
        if not guild.me or not guild.me.guild_permissions.view_audit_log:
            await asyncio.sleep(.5)
            return self.recent_removal(guild.id, user_id)
        # Combine kick/ban lookup and share the request between raw and cached removal events.
        found = None
        try:
            async with asyncio.timeout(3):
                for delay in (.2, .7):
                    await asyncio.sleep(delay)
                    known = self.recent_removal(guild.id, user_id)
                    if known:
                        return known
                    async for entry in guild.audit_logs(limit=25):
                        age = time.time() - entry.created_at.timestamp()
                        if age > 20:
                            break
                        if (-3 <= age <= 20 and getattr(entry.target, "id", None) == user_id
                                and entry.action in (discord.AuditLogAction.kick, discord.AuditLogAction.ban)):
                            found = entry
                            break
                    if found:
                        break
        except (discord.HTTPException, asyncio.TimeoutError):
            pass
        if found:
            # The lookup deadline must not cancel an in-flight log send or archive write.
            await self.entry(found)
            return "kick" if found.action == discord.AuditLogAction.kick else "ban"
        return self.recent_removal(guild.id, user_id)

    async def changed(self, before, after):
        if before.timed_out_until == after.timed_out_until or not await self.enabled(after.guild):
            return
        self.remember_member(after)
        until = after.timed_out_until
        entry = await self.audit(after.guild, discord.AuditLogAction.member_update, after.id,
            lambda e: hasattr(e.after, "timed_out_until") and e.after.timed_out_until == until
            and getattr(e.before, "timed_out_until", None) == before.timed_out_until)
        if entry and hasattr(entry.after, "timed_out_until") and entry.after.timed_out_until == until:
            await self.entry(entry)
        else:
            await self.emit(ModerationAction(after.guild, after.id, "timeout" if until else "untimeout", source="member", until=until))

    async def voice(self, member, before, after):
        if not await self.enabled(member.guild):
            return
        for key, on, off in (("mute", "voice_mute", "voice_unmute"), ("deaf", "deafen", "undeafen")):
            if getattr(before, key) == getattr(after, key):
                continue
            entry = await self.audit(member.guild, discord.AuditLogAction.member_update, member.id,
                lambda e: hasattr(e.after, key) and getattr(e.after, key) == getattr(after, key)
                and getattr(e.before, key, None) == getattr(before, key))
            if entry and hasattr(entry.after, key) and getattr(entry.after, key) == getattr(after, key):
                await self.entry(entry)
            else:
                await self.emit(ModerationAction(member.guild, member.id, on if getattr(after, key) else off,
                    source="voice", channel_id=getattr(after.channel or before.channel, "id", None)))

    async def banned(self, guild, user_id, *, unban=False):
        if not await self.enabled(guild):
            return
        action = discord.AuditLogAction.unban if unban else discord.AuditLogAction.ban
        entry = await self.audit(guild, action, user_id)
        if entry:
            await self.entry(entry)
        else:
            await self.emit(ModerationAction(guild, user_id, "unban" if unban else "ban", source="member"))

    async def emit(self, event):
        if event.action in TITLES:
            from utils.operations_store import record_moderation
            try:
                await record_moderation(event)
            except Exception:
                LOG.exception("Could not persist moderation case for appeals")
        self.remember_member(event.guild.get_member(event.user_id))
        if event.role_ids:
            self.member_roles[event.guild.id, event.user_id] = (event.role_ids, time.time())
        if event.action not in TITLES or not await self.enabled(event.guild):
            return
        # Prefer the HTTP success event's command moderator over the audit executor (the bot).
        if event.source == "audit" and getattr(event.moderator, "id", None) == getattr(self.bot.user, "id", None):
            await asyncio.sleep(.6)
        key = (event.guild.id, event.user_id, event.action, event.token)
        lock = self.locks.setdefault(event.guild.id, asyncio.Lock())
        async with lock:
            now = time.time()
            self.audit_ids = {k: stamp for k, stamp in self.audit_ids.items() if now - stamp < 600}
            self.member_roles = {k: value for k, value in self.member_roles.items() if now - value[1] < 60}
            self.records = {k: [r for r in rows if now - r["stamp"] < 30] for k, rows in self.records.items()
                            if any(now - r["stamp"] < 30 for r in rows)}
            if event.audit_id and (event.audit_id, event.action) in self.audit_ids:
                return
            rows = self.records.setdefault(key, [])
            for record in rows:
                if event.source in record["sources"] or abs(record["stamp"] - event.stamp) > 10:
                    continue
                # A human action must never be swallowed by a nearby action made by our bot.
                if event.source == "audit" and "http" in record["sources"] and getattr(event.moderator, "id", None) != getattr(self.bot.user, "id", None):
                    continue
                if event.source == "http" and record.get("audit_actor") not in (None, getattr(self.bot.user, "id", None)):
                    continue
                record["sources"].add(event.source)
                if event.audit_id:
                    self.audit_ids[event.audit_id, event.action] = now
                    record["audit_actor"] = getattr(event.moderator, "id", None)
                return
            icon, title = TITLES[event.action]
            embed = self.cog._create_modern_embed(f"{getattr(emoji, icon)} {title}")
            embed.add_field(name="User", value=f"<@{event.user_id}>\n`{event.user_id}`")
            moderator_id = getattr(event.moderator, "id", None)
            if isinstance(event.moderator, (str, int)) and str(event.moderator).isdigit():
                moderator_id = int(event.moderator)
            embed.add_field(name="Moderator", value=f"<@{moderator_id}> · `{moderator_id}`" if moderator_id else "Unknown / not available")
            why = str(event.reason or "No reason available.")[:800]
            embed.add_field(name="Reason", value=discord.utils.escape_markdown(discord.utils.escape_mentions(why)))
            embed.add_field(name="Time", value=f"<t:{int(event.stamp)}:F>")
            if event.until:
                seconds = max(0, int(event.until.timestamp() - event.stamp))
                embed.add_field(name="Duration / ends", value=f"{seconds // 3600}h {(seconds % 3600) // 60}m · <t:{int(event.until.timestamp())}:F>")
            if event.channel_id:
                embed.add_field(name="Voice channel", value=f"<#{event.channel_id}>")
            if event.count is not None:
                embed.add_field(name="Active warnings", value=str(event.count))
            embed.set_footer(text=f"CloudTIX · {event.action} · {event.source}" + (f" · Audit {event.audit_id}" if event.audit_id else ""))
            # Reserve before the HTTP await; another guild can prune the shared cache concurrently.
            record = {"stamp": event.stamp, "sources": {event.source},
                      "audit_actor": moderator_id if event.source == "audit" else None}
            rows.append(record)
            config = self.cog.config_cache.get(event.guild.id, {})
            roles = self.member_roles.get((event.guild.id, event.user_id), ((), 0))[0]
            filtered = bool(set(roles) & set(config.get("ignore_roles", [])))
            sent = filtered or await self.cog._send_log(event.guild, "member_moderation", embed, event.channel_id, event.user_id)
            if sent:
                if event.audit_id:
                    self.audit_ids[event.audit_id, event.action] = now
            elif record in self.records.get(key, []):
                self.records[key].remove(record)
            # Bound memory even in very busy fleets. Log files remain the durable history.
            if len(self.audit_ids) > 10000:
                self.audit_ids = dict(list(self.audit_ids.items())[-8000:])
            if len(self.records) > 10000:
                self.records = dict(list(self.records.items())[-8000:])
            if len(self.member_roles) > 10000:
                self.member_roles = dict(list(self.member_roles.items())[-8000:])

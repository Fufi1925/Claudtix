"""A Discord server made of real discord.py objects.

Gateway packets go in, HTTP calls come out. Nothing here imitates the library,
so a test fails when the library would behave differently. Only Discord itself
is missing: ``World.http`` records every call and answers like the API does.
"""
import asyncio
import os
from pathlib import Path
import sys
import tempfile
import time
from unittest.mock import patch

os.environ["PYTHON_DOTENV_DISABLED"] = "1"
BOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(BOT))

import discord
from discord.ext import commands
from discord.gateway import DiscordWebSocket  # noqa: F401  (loads the event parsers)
from discord.http import Route

GUILD, OWNER, ME, ADMIN, MEMBER, HELPER = 10**17 + 1, 10**17 + 2, 10**17 + 3, 10**17 + 4, 10**17 + 5, 10**17 + 6
BOT_ROLE, ADMIN_ROLE, MEMBER_ROLE, HIGH_ROLE = 10**17 + 20, 10**17 + 21, 10**17 + 22, 10**17 + 23
CATEGORY, GENERAL, TEAM, LOG = 10**17 + 30, 10**17 + 31, 10**17 + 32, 10**17 + 33
P = discord.Permissions


def user(uid, name, bot=False):
    return {"id": str(uid), "username": name, "discriminator": "0", "global_name": name.title(), "avatar": None, "bot": bot}


def member(uid, name, roles=(), bot=False):
    return {"user": user(uid, name, bot), "roles": [str(role) for role in roles], "joined_at": "2026-01-01T00:00:00+00:00", "deaf": False, "mute": False, "flags": 0}


def role(rid, name, position, permissions=0, managed=False):
    return {"id": str(rid), "name": name, "position": position, "permissions": str(permissions), "color": 0, "colors": {"primary_color": 0, "secondary_color": None, "tertiary_color": None},
            "hoist": False, "managed": managed, "mentionable": False, "flags": 0}


def channel(cid, name, kind=0, parent=None, overwrites=(), position=0):
    return {"id": str(cid), "type": kind, "name": name, "position": position, "parent_id": str(parent) if parent else None, "nsfw": False, "topic": None,
            "permission_overwrites": [{"id": str(target), "type": of, "allow": str(allow), "deny": str(deny)} for target, of, allow, deny in overwrites]}


class World:
    """One bot on one server. ``feed`` takes gateway events, ``calls`` holds what the bot did."""

    def __init__(self, *, bot_permissions=P.all().value, language="de"):
        self.bot = commands.Bot(command_prefix=">", intents=discord.Intents.all())
        self.state = self.bot._connection
        self.calls, self.refuse, self.language = [], {}, language
        self.next = 9 * 10**17
        self.bot.http.request = self.http
        # Called by discord.py on its own connection object as well.
        self.state.http = self.bot.http
        self.bot_permissions = bot_permissions

    async def start(self, *cogs):
        await self.bot._async_setup_hook()
        self.state.user = discord.ClientUser(state=self.state, data=user(ME, "cloudtix", True))
        secret = [(GUILD, 0, 0, P.view_channel.flag)]
        self.feed("guild_create", self.data(secret))
        self.guild = self.bot.get_guild(GUILD)
        for cog in cogs:
            await self.bot.add_cog(cog(self.bot))
        return self

    def data(self, secret=()):
        return {
            "id": str(GUILD), "name": "Testserver", "owner_id": str(OWNER), "icon": None, "splash": None, "banner": None, "discovery_splash": None, "member_count": 5, "large": False,
            "verification_level": 1, "default_message_notifications": 1, "explicit_content_filter": 0, "mfa_level": 0, "premium_tier": 0, "nsfw_level": 0, "preferred_locale": "de",
            "features": [], "emojis": [], "stickers": [], "afk_timeout": 300, "afk_channel_id": None, "system_channel_id": None, "system_channel_flags": 0, "rules_channel_id": None, "public_updates_channel_id": None,
            "roles": [role(GUILD, "@everyone", 0, (P.view_channel.flag | P.send_messages.flag | P.read_message_history.flag)), role(MEMBER_ROLE, "Mitglied", 1),
                      role(ADMIN_ROLE, "Admin", 2, P(administrator=True).value), role(BOT_ROLE, "CloudTIX", 5, self.bot_permissions, True), role(HIGH_ROLE, "Leitung", 9, P(ban_members=True).value)],
            "channels": [channel(CATEGORY, "Allgemein", 4), channel(GENERAL, "chat", 0, CATEGORY), channel(TEAM, "team", 0, None, secret, 1), channel(LOG, "protokoll", 0, None, secret, 2)],
            "members": [member(OWNER, "owner"), member(ME, "cloudtix", [BOT_ROLE], True), member(ADMIN, "admin", [ADMIN_ROLE]), member(MEMBER, "member", [MEMBER_ROLE]), member(HELPER, "helper", [MEMBER_ROLE])],
            "presences": [], "voice_states": [], "threads": [], "stage_instances": [], "guild_scheduled_events": [], "soundboard_sounds": []}

    async def http(self, route: Route, *, files=None, form=None, **kwargs):
        body = kwargs.get("json")
        call = {"method": route.method, "path": route.path, "url": route.url.split("/v10", 1)[-1], "json": body, "reason": kwargs.get("reason"), "params": kwargs.get("params")}
        self.calls.append(call)
        await asyncio.sleep(0)
        for (method, part), status in self.refuse.items():
            if method == route.method and part in call["url"]:
                raise (discord.Forbidden if status == 403 else discord.NotFound if status == 404 else discord.HTTPException)(type("R", (), {"status": status, "reason": "refused"})(), {"code": 50013, "message": "refused"})
        self.next += 1
        new = str(self.next)
        if route.method == "POST" and route.path == "/users/@me/channels":
            return {"id": new, "type": 1, "recipients": [user(OWNER, "owner")], "last_message_id": None}
        if route.method == "POST" and route.path.endswith("/channels"):
            data = {**channel(new, body["name"], body.get("type", 0), body.get("parent_id")), "guild_id": str(GUILD), "permission_overwrites": body.get("permission_overwrites") or []}
            self.feed("channel_create", data)
            return data
        if route.method == "POST" and route.path.endswith("/roles"):
            data = {**role(new, body.get("name", "new role"), 1, body.get("permissions", 0))}
            self.feed("guild_role_create", {"guild_id": str(GUILD), "role": data})
            return data
        if route.method == "POST" and route.path.endswith("/messages"):
            return self.message(int(route.channel_id), ME, "", mid=new)
        if route.method == "PATCH" and "/messages/" in route.path:
            return self.message(int(route.channel_id), ME, "", mid=route.url.rsplit("/", 1)[-1])
        if route.method == "PATCH" and "/members/" in route.path:
            return {**member(int(call["url"].rsplit("/", 1)[-1]), "changed"), "communication_disabled_until": (body or {}).get("communication_disabled_until")}
        if route.method == "PATCH" and route.path == "/channels/{channel_id}":
            return {**channel(route.channel_id, (body or {}).get("name") or "changed"), "guild_id": str(GUILD)}
        if route.method == "PATCH" and "/roles" in route.path:
            return [] if route.path.endswith("/roles") else role(call["url"].rsplit("/", 1)[-1], "changed", 1)
        if route.method == "PATCH" and route.path == "/guilds/{guild_id}":
            return self.data()
        if route.method == "GET" and "/invites/" in route.path:
            return {"code": "x", "type": 0, "guild": {"id": "42", "name": "Other", "features": [], "verification_level": 0, "nsfw_level": 0}, "channel": None}
        if route.method == "GET" and "/webhooks/" in route.path:
            return {"id": call["url"].rsplit("/", 1)[-1], "type": 1, "name": "hook", "guild_id": str(GUILD), "channel_id": str(GENERAL), "avatar": None, "token": "t"}
        return {}

    def feed(self, event, data):
        self.state.parsers[event.upper()](data)

    def message(self, channel_id, author, content, mid=None, **extra):
        self.next += 1
        known = getattr(self, "guild", None) and self.guild.get_member(author)
        return {"id": str(mid or discord.utils.time_snowflake(discord.utils.utcnow()) + self.next % 4000), "channel_id": str(channel_id), "author": user(author, known.name if known else "user", author == ME), "content": content,
                "timestamp": discord.utils.utcnow().isoformat(), "edited_timestamp": None, "tts": False, "mention_everyone": False, "mentions": [], "mention_roles": [], "attachments": [], "embeds": [],
                "pinned": False, "type": 0, "components": [], **extra}

    def say(self, content, author=MEMBER, channel_id=GENERAL, **extra):
        data = self.message(channel_id, author, content, guild_id=str(GUILD), **extra)
        held = self.guild.get_member(author)
        data["member"] = {key: value for key, value in member(author, "x", [item.id for item in held.roles if not item.is_default()] if held else []).items() if key != "user"}
        self.feed("message_create", data)
        return data

    def audit(self, action, actor=ADMIN, target=None, changes=(), options=None, seconds_ago=0.0):
        """What Discord writes into the audit log for an administrative change."""
        self.next += 1
        moment = discord.utils.utcnow().timestamp() - seconds_ago
        self.feed("guild_audit_log_entry_create", {
            "id": str((int((moment * 1000) - discord.utils.DISCORD_EPOCH) << 22) + self.next % 4_000_000), "guild_id": str(GUILD), "user_id": str(actor), "target_id": str(target) if target else None,
            "action_type": action.value, "changes": [{"key": key, **({"old_value": old} if old is not None else {}), **({"new_value": new} if new is not None else {})} for key, old, new in changes],
            **({"options": options} if options else {})})

    def delete_channel(self, channel_id, actor=ADMIN):
        found = self.guild.get_channel(channel_id)
        self.feed("channel_delete", {**channel(channel_id, found.name, found.type.value), "guild_id": str(GUILD)})
        self.audit(discord.AuditLogAction.channel_delete, actor, channel_id, [("name", found.name, None), ("type", found.type.value, None)])

    def add_channel(self, name, actor=ADMIN, parent=None):
        self.next += 1
        self.feed("channel_create", {**channel(self.next, name, 0, parent), "guild_id": str(GUILD)})
        created = self.next
        self.audit(discord.AuditLogAction.channel_create, actor, created, [("name", None, name)])
        return created

    def did(self, method, part):
        return [call for call in self.calls if call["method"] == method and part in call["url"]]

    def texts(self, method="POST", part="/messages"):
        """Everything readable in the messages the bot sent."""
        found = []

        def collect(value):
            if isinstance(value, dict):
                if isinstance(value.get("content"), str):
                    found.append(value["content"])
                for item in value.values():
                    collect(item)
            elif isinstance(value, list):
                for item in value:
                    collect(item)
        for call in self.did(method, part):
            collect(call["json"])
        return "\n".join(found)

    async def until(self, condition, seconds=3.0):
        end = time.monotonic() + seconds
        while time.monotonic() < end:
            if condition():
                return True
            await asyncio.sleep(0.01)
        return False

    async def settle(self, seconds=0.15):
        await asyncio.sleep(seconds)


def isolated(case):
    """Every test works in its own empty folder, so no database is shared."""
    from utils import antinuke_store, automod_store, banner_policy, feature_audit, guild_locale, guild_modules, nuke_alert, nuke_thresholds
    folder = tempfile.TemporaryDirectory()
    before = os.getcwd()
    os.chdir(folder.name)
    os.makedirs("db")
    case.addCleanup(folder.cleanup)
    case.addCleanup(os.chdir, before)
    for store in (antinuke_store, automod_store):
        store.forget()
    banner_policy._cache.clear()
    nuke_thresholds._buckets.clear()
    nuke_alert._last_dm.clear()
    nuke_alert._recent_attack.clear()
    guild_modules._disabled.clear()
    guild_modules._loaded = False
    guild_locale._languages.clear()
    guild_locale._languages[GUILD] = "de"
    from unittest.mock import AsyncMock
    from utils import bot_duties
    # Which bot is responsible has its own tests, test_bot_duties.py.
    duty = patch.object(bot_duties, "responsible", return_value=True)
    duty.start()
    case.addCleanup(duty.stop)
    watcher = patch.object(feature_audit, "log_action", AsyncMock())
    case.audit = watcher.start()
    case.addCleanup(watcher.stop)

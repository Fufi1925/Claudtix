"""A small local Discord: REST API and gateway for several bot accounts.

Real bot processes connect to it, see ``redirect/sitecustomize.py``. It keeps
messages, roles and interaction answers, and records who did what.
"""
from __future__ import annotations

import asyncio
import base64
from datetime import datetime, timezone
import itertools
import json
import time

from aiohttp import WSMsgType, web

ADMIN = 1 << 3
ALL_INTENTS = 1 << 12 | 1 << 14 | 1 << 18
EVERYONE_PERMISSIONS = 1 << 10 | 1 << 11 | 1 << 16 | 1 << 20 | 1 << 21


def answer_json(data, status=200):
    # discord.py compares the header exactly, without a charset.
    return web.Response(body=json.dumps(data).encode(), status=status, headers={"Content-Type": "application/json"})


def token_for(bot_id, secret="a"):
    return base64.b64encode(str(bot_id).encode()).decode().rstrip("=") + "." + secret * 6 + "." + secret * 38


class FakeDiscord:
    def __init__(self):
        self.ids = itertools.count(1900000000000000000)
        self.users, self.tokens, self.flags, self.guilds = {}, {}, {}, {}
        self.messages, self.calls, self.commands, self.emojis = {}, [], {}, {}
        self.sockets = {}
        self.answers = []
        self.base = None

    # ── World ─────────────────────────────────────────────────────

    def user(self, user_id, name, bot=False):
        self.users[str(user_id)] = {"id": str(user_id), "username": name, "discriminator": "0", "global_name": None,
                                    "avatar": None, "bot": bot, "public_flags": 0, "flags": 0}
        return self.users[str(user_id)]

    def bot(self, bot_id, name, *, secret="a", flags=ALL_INTENTS):
        self.user(bot_id, name, True)
        self.tokens[token_for(bot_id, secret)] = str(bot_id)
        self.flags[str(bot_id)] = flags
        return token_for(bot_id, secret)

    def role(self, role_id, name, position, permissions=0, managed=False):
        return {"id": str(role_id), "name": name, "position": position, "permissions": str(permissions), "color": 0, "colors":
                {"primary_color": 0, "secondary_color": None, "tertiary_color": None}, "hoist": False, "managed": managed,
                "mentionable": False, "flags": 0, "tags": {}}

    def guild(self, guild_id, name, owner, roles, channels, members):
        self.guilds[str(guild_id)] = {
            "id": str(guild_id), "name": name, "icon": None, "splash": None, "discovery_splash": None, "owner_id": str(owner),
            "region": "", "afk_channel_id": None, "afk_timeout": 300, "verification_level": 0, "default_message_notifications": 0,
            "explicit_content_filter": 0, "roles": [self.role(guild_id, "@everyone", 0, EVERYONE_PERMISSIONS), *roles], "emojis": [],
            "features": [], "mfa_level": 0, "application_id": None, "system_channel_id": None, "system_channel_flags": 0,
            "rules_channel_id": None, "vanity_url_code": None, "description": None, "banner": None, "premium_tier": 0,
            "premium_subscription_count": 0, "preferred_locale": "de", "public_updates_channel_id": None, "nsfw_level": 0,
            "stickers": [], "premium_progress_bar_enabled": False, "joined_at": "2026-01-01T00:00:00+00:00", "large": False,
            "unavailable": False, "voice_states": [], "threads": [], "presences": [], "stage_instances": [],
            "guild_scheduled_events": [], "soundboard_sounds": [],
            "channels": [{"id": str(cid), "type": kind, "name": cname, "position": index, "permission_overwrites": [], "nsfw": False,
                          "parent_id": None, "topic": None, "last_message_id": None, "rate_limit_per_user": 0, "bitrate": 64000,
                          "user_limit": 0, "rtc_region": None, "flags": 0} for index, (cid, cname, kind) in enumerate(channels)],
            "members": [self.member(uid, role_ids) for uid, role_ids in members],
        }

    def member(self, user_id, roles):
        return {"user": self.users[str(user_id)], "nick": None, "avatar": None, "roles": [str(item) for item in roles],
                "joined_at": "2026-01-02T00:00:00+00:00", "premium_since": None, "deaf": False, "mute": False, "flags": 0, "pending": False,
                "communication_disabled_until": None}

    def find_member(self, guild_id, user_id):
        return next((m for m in self.guilds[str(guild_id)]["members"] if m["user"]["id"] == str(user_id)), None)

    def channel_guild(self, channel_id):
        return next((g for g in self.guilds.values() if any(c["id"] == str(channel_id) for c in g["channels"])), None)

    def visible(self, guild):
        return {**guild, "member_count": len(guild["members"])}

    async def join(self, guild_id, bot_id, roles):
        self.guilds[str(guild_id)]["members"].append(self.member(bot_id, roles))
        await self.emit(guild_id, "GUILD_MEMBER_ADD", {**self.find_member(guild_id, bot_id), "guild_id": str(guild_id)})
        for socket in self.sockets.get(str(bot_id), []):
            await self.send(socket, "GUILD_CREATE", self.visible(self.guilds[str(guild_id)]))

    async def enter_voice(self, user_id, guild_id, channel_id):
        guild = self.guilds[str(guild_id)]
        state = {"guild_id": guild["id"], "channel_id": str(channel_id), "user_id": str(user_id), "member": self.find_member(guild_id, user_id), "session_id": "v" + str(user_id),
                 "deaf": False, "mute": False, "self_deaf": False, "self_mute": False, "self_video": False, "suppress": False, "request_to_speak_timestamp": None}
        guild["voice_states"] = [s for s in guild["voice_states"] if s["user_id"] != str(user_id)] + [state]
        await self.emit(guild_id, "VOICE_STATE_UPDATE", state)

    # ── Events ────────────────────────────────────────────────────

    async def send(self, socket, event, data):
        socket.sequence = getattr(socket, "sequence", 0) + 1
        try:
            await socket.send_str(json.dumps({"op": 0, "t": event, "s": socket.sequence, "d": data}))
        except (ConnectionError, RuntimeError):
            pass

    async def emit(self, guild_id, event, data):
        """Everybody on the server with a gateway session hears it, like on Discord."""
        for member in self.guilds[str(guild_id)]["members"]:
            for socket in list(self.sockets.get(member["user"]["id"], [])):
                await self.send(socket, event, data)

    def message(self, author_id, channel_id, payload, interaction=None):
        guild = self.channel_guild(channel_id)
        mid = str(next(self.ids))
        message = {"id": mid, "channel_id": str(channel_id), "author": self.users[str(author_id)], "content": payload.get("content") or "",
                   "timestamp": datetime.now(timezone.utc).isoformat(), "edited_timestamp": None, "tts": False, "mention_everyone": False,
                   "mentions": [], "mention_roles": [], "attachments": [], "embeds": payload.get("embeds") or [], "pinned": False,
                   "type": 0, "components": payload.get("components") or [], "flags": payload.get("flags", 0), "nonce": payload.get("nonce")}
        self.messages[mid] = message
        if guild:
            message["guild_id"] = guild["id"]
        return message

    async def say(self, user_id, channel_id, content):
        guild = self.channel_guild(channel_id)
        message = self.message(user_id, channel_id, {"content": content})
        member = {k: v for k, v in self.find_member(guild["id"], user_id).items() if k != "user"}
        await self.emit(guild["id"], "MESSAGE_CREATE", {**message, "member": member})
        return message

    async def interact(self, app_id, user_id, guild_id, channel_id, kind, data, message=None):
        iid = str(next(self.ids))
        member = {**self.find_member(guild_id, user_id), "permissions": str(ADMIN)}
        payload = {"id": iid, "application_id": str(app_id), "type": kind, "token": "interaction-" + iid, "version": 1, "data": data,
                   "guild_id": str(guild_id), "channel_id": str(channel_id), "member": member, "app_permissions": str(ADMIN),
                   "locale": "de", "guild_locale": "de", "entitlements": [], "authorizing_integration_owners": {"0": str(guild_id)},
                   "context": 0, "attachment_size_limit": 10485760, "channel": {"id": str(channel_id), "type": 0, "name": "x", "permissions": str(ADMIN)}}
        if message:
            payload["message"] = message
        for socket in self.sockets.get(str(app_id), []):
            await self.send(socket, "INTERACTION_CREATE", payload)
        return iid

    async def slash(self, app_id, user_id, guild_id, channel_id, name, options=()):
        command = next(c for c in self.commands.get(str(app_id), {}).get(None, []) if c["name"] == name)
        return await self.interact(app_id, user_id, guild_id, channel_id, 2, {"id": command["id"], "name": name, "type": 1, "options": list(options)})

    async def click(self, user_id, message, custom_id):
        guild = self.channel_guild(message["channel_id"])
        return await self.interact(message["author"]["id"], user_id, guild["id"], message["channel_id"], 3,
                                   {"custom_id": custom_id, "component_type": 2}, message)

    # ── Evidence ──────────────────────────────────────────────────

    def sent(self, channel_id, since=0):
        return [c for c in self.calls[since:] if c["method"] == "POST" and c["path"] == f"/channels/{channel_id}/messages"]

    def made(self, method, part, since=0):
        return [c for c in self.calls[since:] if c["method"] == method and part in c["path"]]

    async def until(self, condition, timeout=15, what="condition"):
        deadline = time.monotonic() + timeout
        while time.monotonic() < deadline:
            value = condition()
            if value:
                return value
            await asyncio.sleep(.1)
        raise AssertionError(f"Timed out waiting for {what}")

    # ── Server ────────────────────────────────────────────────────

    async def start(self):
        app = web.Application(client_max_size=64 * 1024 * 1024)
        app.router.add_get("/gateway", self.gateway)
        app.router.add_get("/gateway/", self.gateway)
        app.router.add_route("*", "/api/v10/{path:.*}", self.rest)
        self.runner = web.AppRunner(app, access_log=None)
        await self.runner.setup()
        site = web.TCPSite(self.runner, "127.0.0.1", 0)
        await site.start()
        self.base = f"127.0.0.1:{site._server.sockets[0].getsockname()[1]}"
        return self.base

    async def stop(self):
        await self.runner.cleanup()

    async def gateway(self, request):
        socket = web.WebSocketResponse(max_msg_size=0)
        await socket.prepare(request)
        await socket.send_str(json.dumps({"op": 10, "d": {"heartbeat_interval": 30000}, "s": None, "t": None}))
        me = None
        try:
            async for frame in socket:
                if frame.type is not WSMsgType.TEXT:
                    continue
                packet = json.loads(frame.data)
                if packet["op"] == 1:
                    await socket.send_str(json.dumps({"op": 11, "d": None, "s": None, "t": None}))
                elif packet["op"] in (2, 6):
                    me = self.tokens.get(packet["d"]["token"])
                    if me is None:
                        await socket.close(code=4004)
                        break
                    if self.flags[me] & ALL_INTENTS != ALL_INTENTS:
                        await socket.close(code=4014)
                        break
                    self.sockets.setdefault(me, []).append(socket)
                    mine = [g for g in self.guilds.values() if self.find_member(g["id"], me)]
                    await self.send(socket, "READY", {"v": 10, "user": self.users[me], "guilds": [{"id": g["id"], "unavailable": True} for g in mine],
                        "session_id": "s" + me, "resume_gateway_url": f"ws://{self.base}/gateway", "shard": [0, 1],
                        "application": {"id": me, "flags": self.flags[me]}, "private_channels": [], "relationships": []})
                    for guild in mine:
                        await self.send(socket, "GUILD_CREATE", self.visible(guild))
                elif packet["op"] == 8:
                    for gid in ([packet["d"]["guild_id"]] if isinstance(packet["d"]["guild_id"], str) else packet["d"]["guild_id"]):
                        await self.send(socket, "GUILD_MEMBERS_CHUNK", {"guild_id": str(gid), "members": self.guilds[str(gid)]["members"],
                            "chunk_index": 0, "chunk_count": 1, "presences": [], "nonce": packet["d"].get("nonce")})
                elif packet["op"] == 4:
                    await self.voice(me, packet["d"])
        finally:
            if me and socket in self.sockets.get(me, []):
                self.sockets[me].remove(socket)
        return socket

    async def voice(self, me, data):
        self.calls.append({"bot": me, "method": "VOICE", "path": str(data["guild_id"]), "body": data})
        guild = self.guilds[str(data["guild_id"])]
        state = {"guild_id": guild["id"], "channel_id": str(data["channel_id"]) if data["channel_id"] else None, "user_id": me,
                 "member": self.find_member(guild["id"], me), "session_id": "voice" + me, "deaf": False, "mute": False,
                 "self_deaf": True, "self_mute": False, "self_video": False, "suppress": False, "request_to_speak_timestamp": None}
        guild["voice_states"] = [s for s in guild["voice_states"] if s["user_id"] != me] + ([state] if data["channel_id"] else [])
        await self.emit(guild["id"], "VOICE_STATE_UPDATE", state)
        if data["channel_id"]:
            for socket in self.sockets.get(me, []):
                await self.send(socket, "VOICE_SERVER_UPDATE", {"token": "voice", "guild_id": guild["id"], "endpoint": "voice.invalid:443"})

    async def rest(self, request):
        path, method = "/" + request.match_info["path"], request.method
        header = request.headers.get("Authorization", "")
        me = self.tokens.get(header.removeprefix("Bot "))
        body = None
        if request.content_type.startswith("multipart/"):
            async for part in await request.multipart():
                if part.name == "payload_json":
                    body = json.loads(await part.text())
                else:
                    await part.read()
        elif request.can_read_body:
            raw = await request.read()
            body = json.loads(raw) if raw else None
        if path.startswith(("/interactions/", "/webhooks/")):
            return await self.interaction(method, path, body)
        if me is None:
            return answer_json({"message": "401: Unauthorized", "code": 0}, status=401)
        self.calls.append({"bot": me, "method": method, "path": path, "body": body, "at": time.time()})
        status, answer = await self.answer(me, method, path, body, request.query)
        return web.Response(status=status) if answer is None and status == 204 else answer_json(answer, status=status)

    async def interaction(self, method, path, body):
        parts = path.strip("/").split("/")
        token = parts[2]
        app = "?"
        self.answers.append({"interaction": token.removeprefix("interaction-"), "method": method, "path": path, "body": body, "app": parts[1]})
        if parts[0] == "interactions":
            message = {"id": str(next(self.ids)), "channel_id": "1", "author": self.users[next(iter(self.users))], "content": "", "embeds": [],
                       "components": [], "flags": 64, "timestamp": "2026-12-31T00:00:00+00:00", "edited_timestamp": None, "attachments": [], "mentions": [],
                       "mention_roles": [], "mention_everyone": False, "pinned": False, "tts": False, "type": 20}
            return answer_json({"interaction": {"id": parts[1], "type": 2, "response_message_id": message["id"]}, "resource": {"type": 4, "message": message}})
        return answer_json({"id": str(next(self.ids)), "channel_id": "1", "author": self.users[parts[1]] if parts[1] in self.users else {"id": "1", "username": app},
                                  "content": "", "embeds": [], "components": (body or {}).get("components") or [], "flags": 64, "timestamp": "2026-12-31T00:00:00+00:00",
                                  "edited_timestamp": None, "attachments": [], "mentions": [], "mention_roles": [], "mention_everyone": False, "pinned": False, "tts": False, "type": 20})

    async def answer(self, me, method, path, body, query):
        missing = (404, {"message": "Unknown", "code": 10003})
        parts = path.strip("/").split("/")
        if path == "/users/@me":
            return 200, self.users[me]
        if path in ("/applications/@me", "/oauth2/applications/@me"):
            return 200, {"id": me, "name": self.users[me]["username"], "flags": self.flags[me], "description": "", "icon": None, "bot_public": True,
                         "bot_require_code_grant": False, "verify_key": "x", "owner": self.users[me], "summary": "", "team": None, "rpc_origins": []}
        if path == "/gateway/bot":
            return 200, {"url": f"ws://{self.base}/gateway", "shards": 1, "session_start_limit": {"total": 1000, "remaining": 1000, "reset_after": 1, "max_concurrency": 1}}
        if parts[0] == "applications" and "commands" in parts:
            scope = parts[3] if parts[2] == "guilds" else None
            saved = self.commands.setdefault(parts[1], {})
            if method == "PUT":
                saved[scope] = [{**c, "id": str(next(self.ids)), "application_id": parts[1], "version": "1", "type": c.get("type", 1),
                                 "description": c.get("description", ""), **({"guild_id": scope} if scope else {})} for c in body]
            return 200, saved.get(scope, [])
        if parts[0] == "applications" and "emojis" in parts:
            items = self.emojis.setdefault(parts[1], [])
            if method == "POST":
                items.append({"id": str(next(self.ids)), "name": body["name"], "animated": False, "roles": [], "require_colons": True, "managed": False, "available": True, "user": self.users[me]})
                return 201, items[-1]
            return 200, {"items": items}
        if parts[0] == "guilds" and parts[1] in self.guilds:
            guild = self.guilds[parts[1]]
            if not self.find_member(parts[1], me):
                return 404, {"message": "Unknown Guild", "code": 10004}
            if len(parts) == 2:
                return 200, guild
            if parts[2] == "members" and len(parts) >= 4:
                member = self.find_member(parts[1], parts[3].replace("@me", me))
                if member is None:
                    return 404, {"message": "Unknown Member", "code": 10007}
                if len(parts) == 6 and parts[4] == "roles":
                    if not self.may_manage(guild, me, parts[5]):
                        return 403, {"message": "Missing Permissions", "code": 50013}
                    member["roles"] = [r for r in member["roles"] if r != parts[5]] + ([parts[5]] if method == "PUT" else [])
                    await self.emit(parts[1], "GUILD_MEMBER_UPDATE", {**member, "guild_id": parts[1]})
                    return 204, None
                if method == "PATCH" and "roles" in (body or {}):
                    member["roles"] = [str(r) for r in body["roles"]]
                    await self.emit(parts[1], "GUILD_MEMBER_UPDATE", {**member, "guild_id": parts[1]})
                return 200, member
            if parts[2] == "roles":
                return 200, guild["roles"]
            if parts[2] == "channels" and method == "POST":
                channel = {"id": str(next(self.ids)), "type": body.get("type", 0), "name": body["name"], "position": 20, "nsfw": False, "topic": body.get("topic"),
                           "permission_overwrites": body.get("permission_overwrites") or [], "parent_id": body.get("parent_id"), "last_message_id": None,
                           "rate_limit_per_user": 0, "flags": 0, "guild_id": guild["id"]}
                guild["channels"].append(channel)
                await self.emit(guild["id"], "CHANNEL_CREATE", channel)
                return 201, channel
            if parts[2] == "channels":
                return 200, guild["channels"]
            return 200, []
        if parts[0] == "channels":
            guild = self.channel_guild(parts[1])
            if guild is None or not self.find_member(guild["id"], me):
                return missing
            if len(parts) == 2:
                return 200, {**next(c for c in guild["channels"] if c["id"] == parts[1]), "guild_id": guild["id"]}
            if parts[2] == "messages":
                if len(parts) == 3 and method == "POST":
                    message = self.message(me, parts[1], body or {})
                    await self.emit(guild["id"], "MESSAGE_CREATE", {**message, "member": {k: v for k, v in self.find_member(guild["id"], me).items() if k != "user"}})
                    return 200, message
                if len(parts) == 3:
                    found = [m for m in self.messages.values() if m["channel_id"] == parts[1]]
                    return 200, list(reversed(found))[:int(query.get("limit", 50))]
                message = self.messages.get(parts[3])
                if message is None:
                    return 404, {"message": "Unknown Message", "code": 10008}
                if len(parts) == 4 and method == "PATCH":
                    if message["author"]["id"] != me:
                        return 403, {"message": "Cannot edit a message authored by another user", "code": 50005}
                    message.update({k: v for k, v in body.items() if k in ("content", "embeds", "components", "flags")})
                elif len(parts) == 4 and method == "DELETE":
                    self.messages.pop(parts[3])
                    await self.emit(guild["id"], "MESSAGE_DELETE", {"id": parts[3], "channel_id": parts[1], "guild_id": guild["id"]})
                    return 204, None
                elif len(parts) > 4:
                    return 204, None
                return 200, message
            return (204, None) if method in ("POST", "PUT", "DELETE") else (200, [])
        if path == "/users/@me/channels":
            return 200, {"id": "77" + body["recipient_id"][2:], "type": 1, "recipients": [self.users[body["recipient_id"]]], "last_message_id": None}
        return (200, []) if method == "GET" else (204, None)

    def may_manage(self, guild, me, role_id):
        roles = {r["id"]: r for r in guild["roles"]}
        own = [roles[r] for r in self.find_member(guild["id"], me)["roles"] if r in roles]
        return role_id in roles and any(int(r["permissions"]) & (ADMIN | 1 << 28) for r in own) and max((r["position"] for r in own), default=0) > roles[role_id]["position"]


class FakeLavalink:
    """Just enough of Lavalink 4 to search, play and report progress."""

    def __init__(self):
        self.players, self.users, self.sockets = [], [], []

    async def start(self):
        app = web.Application()
        app.router.add_get("/v4/websocket", self.socket)
        app.router.add_route("*", "/v4/{path:.*}", self.rest)
        self.runner = web.AppRunner(app, access_log=None)
        await self.runner.setup()
        site = web.TCPSite(self.runner, "127.0.0.1", 0)
        await site.start()
        self.port = site._server.sockets[0].getsockname()[1]

    async def stop(self):
        await self.runner.cleanup()

    async def socket(self, request):
        socket = web.WebSocketResponse()
        await socket.prepare(request)
        user = request.headers["User-Id"]
        self.users.append(int(user))
        self.sockets.append(socket)
        await socket.send_json({"op": "ready", "resumed": False, "sessionId": "session-" + user})
        async for _ in socket:
            pass
        return socket

    def track(self):
        return {"encoded": "QAAA", "info": {"identifier": "demo", "isSeekable": True, "author": "Testband", "length": 180000, "isStream": False, "position": 0,
                "title": "Testlied", "uri": "https://soundcloud.com/testband/testlied", "artworkUrl": None, "isrc": None, "sourceName": "soundcloud"}, "pluginInfo": {}, "userData": {}}

    async def rest(self, request):
        parts = request.match_info["path"].split("/")
        if parts[0] == "loadtracks":
            return answer_json({"loadType": "search", "data": [self.track()]})
        if parts[0] == "info":
            return answer_json({"version": {"semver": "4.0.8", "major": 4, "minor": 0, "patch": 8, "preRelease": None, "build": None}, "buildTime": 0,
                                "git": {"branch": "x", "commit": "x", "commitTime": 0}, "jvm": "17", "lavaplayer": "2", "sourceManagers": ["soundcloud", "youtube"], "filters": [], "plugins": []})
        if parts[0] == "sessions" and len(parts) == 4:
            body = await request.json() if request.can_read_body else {}
            self.players.append({"bot": int(parts[1].removeprefix("session-")), "guild": int(parts[3]), "method": request.method, "body": body})
            if request.method == "DELETE":
                return web.Response(status=204)
            state = {"time": 0, "position": 0, "connected": True, "ping": 5}
            if (body.get("track") or {}).get("encoded"):
                asyncio.get_running_loop().create_task(self.playing(parts[3], state, body["track"].get("userData") or {}))
            return answer_json({"guildId": parts[3], "track": self.track(), "volume": 100, "paused": False, "state": state,
                                "voice": {"token": "voice", "endpoint": "voice.invalid", "sessionId": "voice"}, "filters": {}})
        if parts[0] == "sessions":
            return answer_json({"resuming": True, "timeout": 60} if request.method == "PATCH" else [])
        return answer_json({})

    async def playing(self, guild, state, extras):
        for socket in self.sockets:
            if not socket.closed:
                await socket.send_json({"op": "event", "type": "TrackStartEvent", "guildId": guild, "track": {**self.track(), "userData": extras}})
        for position in (500, 2500, 5000):
            await asyncio.sleep(.3)
            for socket in self.sockets:
                if not socket.closed:
                    await socket.send_json({"op": "playerUpdate", "guildId": guild, "state": {**state, "time": int(time.time() * 1000), "position": position}})

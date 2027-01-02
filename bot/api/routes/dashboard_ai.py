"""Owner-allowlisted, guild-scoped dashboard configuration assistant."""
from __future__ import annotations

import asyncio
import datetime
import unicodedata
import json
import re
import secrets
import time
from dataclasses import asdict, dataclass, field
from typing import TYPE_CHECKING

import aiosqlite
from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel, Field

from api.dependencies import get_bot, run_on_bot_loop
from api.routes import antinuke, automod, honeypot, leveling, verify
from utils import dashboard_ai, feature_audit, guild_modules, ticket_ai

if TYPE_CHECKING:
    from core.universitybot import universitybot

router = APIRouter()


class PlanRequest(BaseModel):
    message: str = Field(min_length=1, max_length=2000)
    history: list[dict[str, str]] = Field(default_factory=list, max_length=8)


class ApplyRequest(BaseModel):
    plan_id: str = Field(min_length=16, max_length=100)


def _actor(request: Request) -> str:
    actor = request.headers.get("x-firewall-actor", "").strip()
    if not actor.isdigit():
        raise HTTPException(status_code=401, detail="Nicht angemeldet.")
    return actor


async def _context(request: Request, guild_id: int, bot: "universitybot"):
    actor = _actor(request)
    if not await dashboard_ai.allowed(actor):
        # Do not reveal that an internal pilot exists to arbitrary users.
        raise HTTPException(status_code=404, detail="Not found.")
    guild = bot.get_guild(guild_id)
    if guild is None:
        raise HTTPException(status_code=404, detail="Server nicht gefunden.")
    return actor, guild


@router.get("/{guild_id}/access")
async def access(request: Request, guild_id: int, bot: "universitybot" = Depends(get_bot)):
    actor = _actor(request)
    guild = bot.get_guild(guild_id)
    return {
        "allowed": bool(guild is not None and await dashboard_ai.allowed(actor)),
        "key_configured": ticket_ai.api_key_configured(),
    }


@router.post("/{guild_id}/plan")
async def plan(
    request: Request, guild_id: int, data: PlanRequest,
    bot: "universitybot" = Depends(get_bot),
):
    actor, guild = await _context(request, guild_id, bot)
    try:
        return await dashboard_ai.create_plan(
            user_id=actor, guild=guild, message=data.message, history=data.history
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except RuntimeError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc


async def _configure_welcome(guild_id: int, operation: dict) -> None:
    async with aiosqlite.connect("db/welcome.db") as db:
        await db.execute("""CREATE TABLE IF NOT EXISTS welcome (
            guild_id INTEGER PRIMARY KEY,
            welcome_type TEXT,
            welcome_message TEXT,
            channel_id INTEGER,
            embed_data TEXT,
            auto_delete_duration INTEGER
        )""")
        await db.execute(
            """INSERT INTO welcome (guild_id, welcome_type, welcome_message, channel_id)
               VALUES (?, 'simple', ?, ?)
               ON CONFLICT(guild_id) DO UPDATE SET
                 welcome_type = 'simple', welcome_message = excluded.welcome_message,
                 channel_id = excluded.channel_id""",
            (guild_id, operation["message"], int(operation["channel_id"])),
        )
        await db.commit()
        async with db.execute(
            "SELECT welcome_message, channel_id FROM welcome WHERE guild_id = ?", (guild_id,)
        ) as cursor:
            saved = await cursor.fetchone()
    enabled = bool(operation.get("enabled", True))
    await guild_modules.set_enabled(guild_id, "welcome", enabled)
    if (
        not saved
        or str(saved[0] or "") != str(operation["message"])
        or str(saved[1] or "") != str(operation["channel_id"])
        or await guild_modules.get_enabled(guild_id, "welcome") != enabled
    ):
        raise HTTPException(status_code=500, detail="Die Welcome-Einstellungen wurden nicht vollständig gespeichert.")


@router.post("/{guild_id}/apply")
async def apply_plan(
    request: Request, guild_id: int, data: ApplyRequest,
    bot: "universitybot" = Depends(get_bot),
):
    actor, guild = await _context(request, guild_id, bot)
    try:
        operations = await dashboard_ai.take_plan(data.plan_id, actor, guild_id)
    except ValueError as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc

    return await _execute(actor, guild_id, bot, operations)


async def _execute(actor, guild_id, bot, operations):
    applied: list[dict] = []
    for operation in operations:
        kind = operation.get("type")
        if kind == "set_module":
            module = operation["module"]
            enabled = bool(operation["enabled"])
            if module == "honeypot":
                # Without channel and warning there is no honeypot to switch on.
                await honeypot.toggle(guild_id, {"enabled": enabled, "actor": f"dashboard-ai:{actor}"}, bot)
            else:
                await guild_modules.set_enabled(guild_id, module, enabled)
            # Keep both Anti-Nuke gates synchronized.
            if module == "antinuke":
                await antinuke.patch_antinuke(
                    guild_id, {"status": enabled, "actor": f"dashboard-ai:{actor}"}, bot
                )
            elif module == "automod":
                await automod.patch_automod(
                    guild_id, {"enabled": enabled, "actor": f"dashboard-ai:{actor}"}, bot
                )
            elif module == "verification":
                await verify.patch_verification(
                    guild_id, {"enabled": enabled, "actor": f"dashboard-ai:{actor}"}, bot
                )
            elif module == "leveling":
                await leveling.patch_leveling(
                    guild_id, {"enabled": enabled, "actor": f"dashboard-ai:{actor}"}, bot
                )
            # Verify the saved gate.
            if await guild_modules.get_enabled(guild_id, module) != enabled:
                raise HTTPException(status_code=500, detail=f"{module} wurde nicht gespeichert.")
            applied.append(operation)
        elif kind == "configure_welcome":
            await _configure_welcome(guild_id, operation)
            if "banner" in operation:
                from utils import greet_extras
                banner = operation["banner"]
                await greet_extras.save(guild_id, {
                    "welcome_image_enabled": banner != "none",
                    "welcome_image_url": "" if banner == "none" else
                        f"https://cloudtix.vercel.app/greetings/{banner}-cloudtix-v1.gif",
                })
            applied.append(operation)
        elif kind == "antinuke_whitelist":
            actions = {name: name in set(operation["actions"]) for name in antinuke.ACTIONS}
            await antinuke.put_whitelist(
                guild_id, int(operation["user_id"]),
                {"actions": actions, "actor": f"dashboard-ai:{actor}"}, bot,
            )
            async with aiosqlite.connect(antinuke.DB_PATH) as db:
                selected = ", ".join(operation["actions"])
                async with db.execute(
                    f"SELECT {selected} FROM whitelisted_users WHERE guild_id = ? AND user_id = ?",
                    (guild_id, int(operation["user_id"])),
                ) as cursor:
                    saved = await cursor.fetchone()
            if not saved or not all(bool(value) for value in saved):
                raise HTTPException(status_code=500, detail="Die Anti-Nuke-Whitelist wurde nicht gespeichert.")
            applied.append(operation)
        elif kind == "dashboard_api":
            # The authenticated BFF validates each approved action.
            applied.append(operation)

    await feature_audit.log_action(
        "dashboard_ai_plan_applied",
        actor=actor,
        guild_id=guild_id,
        detail=json.dumps(
            [{"type": op["type"], "module": op.get("module")} for op in applied]
        )[:1000],
    )
    return {"applied": applied, "count": len(applied)}


# Short-lived, single-worker pairing. A restart revokes all devices.
@dataclass
class Device:
    code: str
    expires: float
    owner: tuple[str, int] | None = None
    pending: list | None = None
    revision: str = ""
    result: str = "connected"
    tested: bool = False
    busy: bool = False
    mode: str = "ask"
    binding: str = ""
    output: dict | None = None
    last_write: float = 0
    history: list = field(default_factory=list)
    restores: dict = field(default_factory=dict)
    last_role: str | None = None


def _record(d, ops, result):
    for op in ops:
        saved=op.pop("restore",None)
        if saved:
            key=secrets.token_hex(12)
            d.restores[key]=(saved,op.pop("after"))
        if op.get("undo_id") and op.get("verified"):
            d.restores.pop(op["undo_id"],None)
            for item in d.history:
                if item.get("undo")==op["undo_id"]:item.pop("undo")
        d.history.insert(0, {"undo":key if saved else None,"module":op.get("module"),
            "fields":list(op.get("changes",{})),"verified":op.get("verified"),
            "beforeRole":op.get("before_role"),"afterRole":op.get("after_role"),
            "name":op.get("role_name") or op.get("panel") or op.get("name") or op.get("username"),
            "at":int(time.time()),"action":op.get("action",op["type"]),
            "target":str(op.get("member_id") or op.get("channel_id") or op.get("module") or op.get("rule") or ""),
            "result":op.get("outcome",result)})
    del d.history[50:]
    d.restores={k:v for k,v in d.restores.items() if any(i.get("undo")==k for i in d.history)}

    if d.owner:
        from utils.ai_dashboard import workspace
        workspace(d.owner,"history",dict(history=d.history,restores=d.restores))


AUTOMATIC = {"counting", "leveling", "music", "todo"}
_devices: dict[str, Device] = {}
# Connections that moved to a custom bot: digest -> (server, expiry).
_moved: dict[str, tuple[str, float]] = {}


def device_guild(digest):
    """The server of an AI connection, also after it moved to a custom bot."""
    device = _devices.get(digest)
    if device:
        return str(device.owner[1]) if device.owner else None
    moved = _moved.get(digest)
    return moved[0] if moved and moved[1] > time.monotonic() else None


def release_devices(parts, data, guild_id):
    """Give this server's connections to the custom bot, including a new pairing."""
    now = time.monotonic()
    for digest in [key for key, (_, until) in _moved.items() if until <= now]:
        _moved.pop(digest, None)
    pairing = str(data.get("code", "")).upper() if parts[-1] == "connection" and data.get("action") == "pair" else ""
    moving = []
    for digest, device in list(_devices.items()):
        if device.busy or device.expires <= now:
            continue
        if device.owner and str(device.owner[1]) == str(guild_id) or not device.owner and pairing and device.code == pairing:
            _devices.pop(digest, None)
            _moved[digest] = (str(guild_id), now + 7200)
            moving.append((digest, asdict(device)))
    return moving


def adopt(digest, device):
    """Both processes run on one host and share the monotonic clock."""
    device = dict(device)
    if device.get("owner"):
        device["owner"] = (str(device["owner"][0]), int(device["owner"][1]))
    device["restores"] = {key: tuple(value) for key, value in device.get("restores", {}).items()}
    _devices[digest] = Device(**device)


async def music_for_custom_bot(bot, guild_id, actor, args):
    """Playback requested through a custom bot. Checks the member again."""
    from utils import bot_bridge, bot_duties
    device = Device(code="", expires=time.monotonic() + 60, owner=(str(actor), int(guild_id)))
    with bot_duties.scope(bot_duties.MUSIC):
        try:
            return await _discord_action(bot, device, args)
        except HTTPException as error:
            raise bot_bridge.BridgeError(f"http:{error.status_code}:{error.detail}") from error
_ended = {}


def _end(key, d, reason):
    if d.owner:
        if len(_ended) >= 3000:
            _ended.pop(next(iter(_ended)))
        _ended[d.owner] = reason
    d.expires = 0
    _devices.pop(key, None)
CONNECT_MODULES = guild_modules.MODULE_KEYS - {"voice-stats", "rp-assistant"}


def _expire():
    for key, device in list(_devices.items()):
        if device.expires <= time.monotonic() and not device.busy:
            _end(key,device,"timeout")


def _draft(args):
    switches = args.get("modules", {})
    welcome = args.get("welcome")
    if (not isinstance(switches, dict) or set(args) - {"modules", "welcome"}
            or any(k not in CONNECT_MODULES or type(v) is not bool for k, v in switches.items())):
        raise HTTPException(400, "Invalid module settings")
    ops = [dict(type="set_module", module=k, enabled=v) for k, v in switches.items()]
    if welcome is not None:
        if (not isinstance(welcome, dict) or set(welcome) - {"banner"} != {"channel_id", "message"}
                or welcome.get("banner", "none") not in ("none", "welcome", "welcome-de")
                or not isinstance(welcome["channel_id"], str) or not welcome["channel_id"].isascii()
                or not welcome["channel_id"].isdigit() or not 17 <= len(welcome["channel_id"]) <= 20
                or not isinstance(welcome["message"], str) or not 1 <= len(welcome["message"].strip()) <= 2000
                or "@" in welcome["message"] or "welcome" in switches):
            raise HTTPException(400, "Invalid welcome settings")
        ops.append(dict(type="configure_welcome", enabled=True, **welcome))
    if not ops:
        raise HTTPException(400, "Empty proposal")
    return ops


class DeviceCall(BaseModel):
    digest: str = Field(pattern=r"^[a-f0-9]{64}$")
    action: str
    args: dict = Field(default_factory=dict)


async def _can_manage(bot, owner):
    actor, guild_id = owner
    guild = bot.get_guild(guild_id)
    if not guild:
        return False
    try:
        member = await guild.fetch_member(int(actor))
        return member.guild_permissions.manage_guild
    except Exception:
        return False


READS = {"channel_access", "server", "members", "roles", "find", "channels", "latest", "playlists", "ticket_categories", "settings"}
MODERATION = {"kick": "kick_members", "ban": "ban_members", "timeout": "moderate_members",
              "untimeout": "moderate_members", "voice_mute": "mute_members", "voice_unmute": "mute_members"}
SMALL = str.maketrans("ᴀʙᴄᴅᴇꜰɢʜɪᴊᴋʟᴍɴᴏᴘǫʀꜱᴛᴜᴠᴡʏᴢ", "abcdefghijklmnopqrstuvwyz")


def _normal(name):
    value = unicodedata.normalize("NFKC", str(name)).casefold().translate(SMALL)
    return "".join(c for c in value if c.isalnum())


def _names(item):
    return [str(v) for v in (item.name, getattr(item, "display_name", None),
                              getattr(item, "global_name", None)) if v]


def _unique(items, value):
    if not isinstance(value, str) or not _normal(value):
        raise HTTPException(400, "A name is required")
    matches = [i for i in items if _normal(value) in map(_normal, _names(i))]
    if len(matches) != 1:
        raise HTTPException(422, "Ambiguous or missing name")
    return str(matches[0].id)


def _page(items, args, render):
    offset = args.get("offset", 0)
    if type(offset) is not int or offset < 0:
        raise HTTPException(400)
    return {"total": len(items), "next_offset": offset+50 if offset+50 < len(items) else None,
            "items": [render(i) for i in items[offset:offset+50]]}


def _profile(m, presence):
    return {"id": str(m.id), "username": m.name, "display": m.display_name,
            "joined_at": m.joined_at.isoformat() if getattr(m,"joined_at",None) else None,
            "roles":[r.name for r in getattr(m,"roles",[]) if not r.is_default()],
            "bot": m.bot, "status": str(m.status) if presence else None}


async def _directory(bot, guild, member, args):
    kind = args["action"]
    query = args.get("query", "")
    if not isinstance(query, str) or len(query) > 100 or not isinstance(kind,str):
        raise HTTPException(400)
    visible = [c for c in guild.text_channels if all(c.permissions_for(m).view_channel
                                                     for m in (guild.me, member))]
    if kind in ("members","roles","server","find","resolve") and not guild.chunked and bot.intents.members:
        if kind != "resolve" or "member" in args:
            try:
                await asyncio.wait_for(guild.chunk(cache=True), timeout=5)
            except (TimeoutError, RuntimeError):
                pass
    voices = [c for c in getattr(guild,"voice_channels",[]) if all(c.permissions_for(m).view_channel
                                                    for m in (guild.me, member))]
    threads = [c for c in getattr(guild,"threads",[]) if not c.is_private() and not c.archived
               and all(c.permissions_for(m).view_channel for m in (guild.me,member))]
    if kind == "resolve":
        if args.get("all_channels"):
            visible = visible + voices
        if args.get("post"):
            visible = visible + voices + threads
        if args.get("voice"):
            visible = voices
        result = {}
        if "channel" in args:
            result["channel_id"] = _unique(visible, args["channel"])
        if "member" in args:
            if not guild.chunked:
                raise HTTPException(422, "Incomplete member cache")
            result["member_id"] = _unique(guild.members, args["member"])
        return result
    if kind == "channels":
        def render(c):
            row = {"id":str(c.id),"name":c.name,"category":getattr(c.category,"name",None),"type":"text"}
            if c in threads:
                row.update(type="thread")
            elif getattr(c,"is_news",lambda: False)():
                row.update(type="announcement")
            if c in voices:
                row.update(type="voice", count=len(c.members), occupants=[
                    {"id":str(m.id),"name":m.display_name} for m in c.members])
            return row
        return _page([c for c in visible+voices+threads if _normal(query) in _normal(c.name)], args,render)
    if kind == "latest":
        readable = [c for c in visible if all(c.permissions_for(m).read_message_history
                                               for m in (guild.me, member))]
        cid = args.get("channel_id")
        if "channel" in args:
            cid = _unique(readable, args["channel"])
        if cid is not None:
            readable = [c for c in readable if str(c.id) == cid]
            if not readable:
                raise HTTPException(403)
        readable.sort(key=lambda c:c.last_message_id or 0, reverse=True)
        page = _page(readable, args, lambda c:c)
        latest = None
        failed = 0
        import discord
        for c in page.pop("items"):
            if cid is None and latest and (not c.last_message_id or c.last_message_id <= latest.id):
                continue
            try:
                async for msg in c.history(limit=1):
                    if not latest or msg.id > latest.id:
                        latest = msg
            except discord.HTTPException:
                failed += 1
        return dict(page, unavailable=failed, latest=None if latest is None else {
            "author":latest.author.display_name, "username":latest.author.name,
            "channel":latest.channel.name,"timestamp":latest.created_at.isoformat(),"url":latest.jump_url})
    if kind == "settings":
        from api.routes import guilds
        states = await guild_modules.get_states(guild.id)
        level = await leveling.store.get_settings(await leveling._db(),guild.id)
        mod = await automod.store.get_settings(await automod.db_manager.get_connection(automod.store.DB_PATH),guild.id)
        return {"prefix": (await guilds.get_guild_prefix(guild.id)).prefix,
                "leveling":{k:level[k] for k in ("min_xp","max_xp","cooldown_seconds")},
                "automod_rules":{k:bool(v["enabled"]) for k,v in mod["rules"].items()},
                "modules": {k:v for k,v in states.items() if k in CONNECT_MODULES}}
    members = guild.members
    presence = bot.intents.presences and guild.chunked
    if kind == "server":
        online = sum(str(m.status) != "offline" for m in members) if presence else None
        return {"server":guild.name, "owner_id":str(guild.owner_id),
                "owner":_profile(guild.owner or await guild.fetch_member(guild.owner_id),presence),
                "member_count":guild.member_count, "cached":len(members), "online":online,
                "offline_or_invisible":len(members)-online if presence else None,
                "bots":sum(m.bot for m in members) if guild.chunked else None,
                "roles":len(guild.roles), "channels":len(visible)}
    if kind == "roles":
        available = guild.roles
        if "member" in args or "member_id" in args:
            mid = args.get("member_id") or _unique(members,args.get("member"))
            person = next((m for m in members if str(m.id)==mid),None)
            if not person:
                raise HTTPException(422)
            available = person.roles
        roles = [r for r in available if _normal(query) in _normal(r.name)]
        return dict(_page(roles,args,lambda r:{"name":r.name,"id":str(r.id),"count":len(r.members),
                                              "administrator":r.permissions.administrator}), complete=guild.chunked)
    if "role" in args or "role_id" in args:
        rid = args.get("role_id") or _unique(guild.roles,args.get("role"))
        role = next((r for r in guild.roles if str(r.id)==rid),None)
        if not role:
            raise HTTPException(422)
        members = role.members
    if query:
        members = [m for m in members if any(_normal(query) in _normal(n) for n in _names(m))]
    status = args.get("presence")
    if status:
        if not presence or status not in ("online","offline"):
            raise HTTPException(400)
        members = [m for m in members if (str(m.status)=="offline") == (status=="offline")]
    return dict(_page(members,args,lambda m:_profile(m,presence)), complete=guild.chunked)


def _access_role(guild, selector):
    selector=selector.strip()
    if selector.casefold() in ("@everyone","everyone",str(guild.id)):
        return str(guild.default_role.id)
    return _unique([r for r in guild.roles if r.id!=guild.id],selector)


async def _resolve(bot, d, args):
    values = {k:args[k] for k in ("member","channel") if k in args}
    if not values:
        return args
    if any(k+"_id" in args for k in values):
        raise HTTPException(400)
    ids = await run_on_bot_loop(_discord_action(bot,d,dict(values,action="resolve",all_channels=args.get("action") in ("delete_channel","set_access","rename"),post=args.get("action")=="post",voice=args.get("action") in ("join_voice","play_title"))))
    return {**{k:v for k,v in args.items() if k not in values}, **ids}


async def _ticket(bot, d, guild, member, args):
    from cogs.commands.ticket_workflow import claim, is_staff
    from types import SimpleNamespace
    cog = bot.get_cog("Ticket System")
    if not cog or not guild_modules.is_enabled(guild.id, "tickets"):
        raise HTTPException(409)
    if args["action"] == "claim_ticket":
        channel = guild.get_channel(int(args["channel_id"]))
        if not channel or not channel.permissions_for(member).view_channel:
            raise HTTPException(403)
        row = await asyncio.to_thread(cog.db.fetchone,
            "SELECT category_db_id FROM open_tickets WHERE guild_id=? AND channel_id=? AND closed_at IS NULL",
            (guild.id, channel.id))
        if not row or not await asyncio.to_thread(is_staff, cog, member, row["category_db_id"]):
            raise HTTPException(403)
        if time.monotonic() >= d.expires or not await claim(cog,channel,row["category_db_id"],member):
            raise HTTPException(409)
        return {"channel_id":str(channel.id)}
    rows = await asyncio.to_thread(cog.db.fetchall,
        "SELECT category_id,name FROM ticket_categories WHERE guild_id=? ORDER BY category_id",(guild.id,))
    if args["action"] == "ticket_categories":
        return {"categories":[{"name":r["name"],"id":str(r["category_id"])} for r in rows]}
    matches = [r for r in rows if str(r["category_id"]) == args["category"] or
               _normal(r["name"]) == _normal(args["category"])]
    if len(matches) != 1:
        raise HTTPException(422)
    # Ticket flow enforces limits. No interaction for modals.
    async def discard_notice(*a, **kw):
        return None
    ctx = SimpleNamespace(guild=guild,user=member,locale="en",extras={},
        response=SimpleNamespace(is_done=lambda:True,send_message=discard_notice),
        followup=SimpleNamespace(send=discard_notice))
    if time.monotonic() >= d.expires:
        raise HTTPException(403)
    result = await cog.create_ticket_flow(ctx,matches[0]["category_id"])
    if not result:
        raise HTTPException(409, "Use ticket panel for forms or check ticket limits")
    return {"channel_id":str(result.id)}


def _discord_op(args):
    kind = args.get("action")
    if kind == "post":
        args = {"banner":"none", **args}
        if "layout" in args:
            from utils import message_layouts
            layout = args["layout"]
            if (not isinstance(layout, dict) or set(layout) - {"kind", "color", "blocks"}
                    or layout.get("kind") != "v2" or not isinstance(layout.get("blocks"), list)
                    or not 1 <= len(layout["blocks"]) <= message_layouts.MAX_BLOCKS or args["banner"] != "none"
                    or "image_url" in args or "message" in args):
                raise HTTPException(400, "Invalid Components V2 layout")
            if not re.fullmatch(r"none|#?[0-9a-fA-F]{6}", str(layout.get("color","none"))):
                raise HTTPException(400, "Invalid accent color")
            try:
                args["layout"] = message_layouts.normalize(layout)
            except ValueError as error:
                raise HTTPException(400, "Invalid Components V2 layout: " + str(error)) from error
        if "image_url" in args:
            from pydantic import HttpUrl, TypeAdapter
            url = args["image_url"]
            try:
                parsed = TypeAdapter(HttpUrl).validate_python(url)
                if (parsed.scheme != "https" or parsed.username or parsed.password
                        or args["banner"] != "none" or any(c.isspace() for c in url)):
                    raise ValueError
            except (TypeError, ValueError):
                raise HTTPException(400, "Use one HTTPS image URL without a banner")
    if kind == "set_access":
        if args.get("permission") not in ("view_channel","send_messages","connect","speak","read_message_history") or args.get("access") not in ("allow","deny","inherit"):
            raise HTTPException(400,"Invalid access setting")
    if kind == "ping" and "message" not in args:
        args = dict(args, message="")
    fields = {
        "timeout":{"member_id","minutes"}, "untimeout":{"member_id"},
        "voice_mute":{"member_id"}, "voice_unmute":{"member_id"},
        "ping":{"channel_id","member_id","message"}, "prefix":{"prefix"},
        "automod_rule":{"rule","enabled"}, "leveling":{"min_xp","max_xp","cooldown_seconds"},
        "join_voice":{"channel_id"}, "play_title":{"channel_id","title"},
        "open_ticket":{"category"}, "claim_ticket":{"channel_id"},
        "ban": {"member_id"}, "kick": {"member_id"},
        "create_channel": {"name"}, "create_voice": {"name"},
        "post": {"channel_id", "banner"} | ({"layout"} if "layout" in args else {"message"}) | ({"image_url"} if "image_url" in args else set()),
        "rename": {"channel_id", "name"},
        "delete_channel": {"channel_id"},
        "set_access": {"channel_id","permission","access","role" if "role" in args else "member_id"},
        "create_category": {"name"},
        "create_private": {"name","role"},
        "playlist": {"playlist_id"}, "volume": {"value"},
        "pause": set(), "resume": set(), "skip": set(), "stop": set(),
    }
    if not isinstance(kind, str) or kind not in fields or set(args) - {"action"} != fields[kind]:
        raise HTTPException(400, "Invalid action fields")
    for field in fields[kind]:
        v = args[field]
        if field == "layout":
            continue
        if field in ("min_xp","max_xp","cooldown_seconds"):
            if type(v) is not int or not 1 <= v <= (86400 if field=="cooldown_seconds" else 1000):
                raise HTTPException(400)
        elif field == "enabled":
            if type(v) is not bool:
                raise HTTPException(400)
        elif field == "minutes":
            if type(v) is not int or not 1 <= v <= 40320:
                raise HTTPException(400)
        elif field in ("playlist_id", "value"):
            if type(v) is not int or not 1 <= v <= (100 if field == "value" else 2**31-1):
                raise HTTPException(400, "Invalid number")
        elif kind == "ping" and field == "message" and v == "":
            continue
        elif not isinstance(v, str) or not v.strip() or len(v) > 2000:
            raise HTTPException(400, "Invalid text")
        elif field == "title" and (len(v)>160 or ":" in v or "/" in v or not _normal(v)):
            raise HTTPException(400)
        elif field == "prefix" and (len(v)>10 or any(c.isspace() for c in v)):
            raise HTTPException(400)
        elif field.endswith("_id") and not (v.isascii() and v.isdigit() and 17 <= len(v) <= 20):
            raise HTTPException(400, "Invalid ID")
        elif field == "name" and (len(v)>100 or "/" in v or any(ord(c)<32 for c in v)):
            raise HTTPException(400, "Invalid name")
        elif field == "banner" and v not in ("none", "welcome", "welcome-de"):
            raise HTTPException(400, "Invalid banner")
    if kind == "leveling" and args["min_xp"] > args["max_xp"]:
        raise HTTPException(400)
    if kind == "automod_rule" and args["rule"] not in automod.store.RULES:
        raise HTTPException(400)
    return {"type": "discord", **args}


async def _discord_action(bot, d, args):
    import discord
    from api.routes import music
    actor, gid = d.owner
    guild = bot.get_guild(gid)
    if not guild or not guild.me:
        raise HTTPException(403)
    try:
        member = await guild.fetch_member(int(actor))
    except discord.NotFound:
        raise HTTPException(403,"Actor left the server")
    me = guild.me
    kind = args["action"]

    def require(ok):
        if not ok or d.expires <= time.monotonic() or not member.guild_permissions.manage_guild:
            if d.expires <= time.monotonic():
                raise HTTPException(403,"Session expired")
            if not member.guild_permissions.manage_guild:
                raise HTTPException(403,"Actor lacks Manage Server")
            raise HTTPException(403,"Channel access denied")

    require(True)
    reason = f"CloudTIX AI · {actor}"
    if kind in ("ticket_categories","open_ticket","claim_ticket"):
        return await _ticket(bot,d,guild,member,args)
    if kind == "automod_rule":
        require(member.guild_permissions.manage_messages)
        await automod.patch_automod(gid,{"actor":actor,"rules":{args["rule"]:{"enabled":args["enabled"]}}},bot)
        return {"rule":args["rule"],"enabled":args["enabled"]}
    if kind == "leveling":
        values = {k:args[k] for k in ("min_xp","max_xp","cooldown_seconds")}
        result = await leveling.patch_leveling(gid,dict(values,actor=actor),bot)
        return {k:result["settings"][k] for k in values}
    if kind == "prefix":
        from api.routes import guilds
        await guilds.update_guild_prefix(gid,guilds.PrefixUpdate(prefix=args["prefix"]))
        return {"prefix":args["prefix"]}
    if kind in ("channel_access","set_access","delete_channel"):
        channels = [c for c in guild.text_channels + guild.voice_channels
                    if all(c.permissions_for(m).view_channel for m in (member,me))]
        cid = args.get("channel_id") or _unique(channels,args.get("channel"))
        ch = next((c for c in channels if str(c.id)==cid),None)
        require(ch is not None)
        if args.get("name") and args["name"]!=ch.name:
            raise HTTPException(409,"Channel renamed")
        if kind=="channel_access":
            result = {"channel":ch.name,"id":cid,"category":getattr(ch.category,"name",None),
                      "overwrites":[{"name":t.name,"id":str(t.id),"type":"role" if isinstance(t,discord.Role) else "member",
                                     "settings":{k:v for k,v in ow if v is not None}}
                                    for t,ow in ch.overwrites.items()]}
            if "member" in args:
                if not guild.chunked: raise HTTPException(422,"Incomplete member cache")
                mid = _unique(guild.members,args["member"])
                target = await guild.fetch_member(int(mid))
                result["effective"] = {k:v for k,v in ch.permissions_for(target)}
            return result
        for principal in (member,me):
            perm = ch.permissions_for(principal)
            require(perm.manage_channels if kind=="delete_channel" else perm.manage_roles)
        if kind=="delete_channel":
            await ch.delete(reason=reason)
            return {"deleted":cid}
        if "role" in args:
            role = args["role"]
            target = guild.get_role(int(role if role.isdecimal() else _unique(guild.roles,role)))
            require(target and not target.managed and target.name==args.get("role_name",target.name))
            top = target
        else:
            target = await guild.fetch_member(int(args["member_id"]))
            require(target.id not in (member.id,me.id,guild.owner_id))
            top = target.top_role
        require((member.id==guild.owner_id or member.top_role>top) and me.top_role>top)
        key = args["permission"]
        require(all(getattr(ch.permissions_for(m),key) or
                    (args["access"]=="inherit" and getattr(m.guild_permissions,key,False))
                    for m in (member,me)))
        overwrite = ch.overwrites_for(target)
        setattr(overwrite,key,{"allow":True,"deny":False,"inherit":None}[args["access"]])
        await ch.set_permissions(target,overwrite=None if overwrite.is_empty() else overwrite,reason=reason)
        return {"channel_id":cid,"target":str(target.id),"permission":key,"access":args["access"]}
    if kind in (READS - {"playlists"}) or kind == "resolve":
        return await _directory(bot,guild,member,args)
    if kind == "playlists":
        rows = await music.store.list_playlists(await music._db(), gid)
        return {"playlists": [{"id": row["id"], "name": row["name"]} for row in rows[:100]]}
    if kind in MODERATION or kind == "identify":
        try:
            target = await guild.fetch_member(int(args["member_id"]))
        except discord.NotFound:
            raise HTTPException(404,"Member not found")
        perm = MODERATION[args.get("intent", kind)]
        if not getattr(member.guild_permissions, perm):
            raise HTTPException(403,"Actor lacks "+perm)
        if not getattr(me.guild_permissions, perm):
            raise HTTPException(403,"Bot lacks "+perm)
        if target.id in (guild.owner_id,member.id,me.id):
            raise HTTPException(403,"Protected target")
        if member.id != guild.owner_id and member.top_role <= target.top_role:
            raise HTTPException(403,"Actor role too low")
        if me.top_role <= target.top_role:
            raise HTTPException(403,"Bot role too low")
        require(True)
        if kind == "identify":
            return {"username": target.name}
        from utils import guild_settings
        await guild_settings.load(gid)
        if kind in ("ban", "kick", "timeout") and guild_settings.protected(guild, target, member.id):
            raise HTTPException(403,"Administrators are protected on this server")
        if kind in ("timeout","untimeout"):
            require(not target.guild_permissions.administrator and not target.bot)
            await target.timeout(datetime.timedelta(minutes=args["minutes"]) if kind=="timeout" else None,reason=reason)
        elif kind in ("voice_mute","voice_unmute"):
            require(target.voice and target.voice.channel)
            for principal in (member,me):
                permissions = target.voice.channel.permissions_for(principal)
                require(permissions.view_channel and permissions.mute_members)
            await target.edit(mute=kind=="voice_mute", reason=reason)
        elif kind == "ban":
            await guild.ban(target, delete_message_seconds=0, reason=reason)
        else:
            await guild.kick(target, reason=reason)
    elif kind=="create_private":
        role=guild.get_role(int(args["role"]))
        require(role and role.name==args["role_name"] and not role.is_default() and not role.managed)
        for principal in (member,me):
            perms=principal.guild_permissions
            require(perms.manage_channels and perms.manage_roles and perms.send_messages and
                    (principal.id==guild.owner_id or principal.top_role>role))
        grants={guild.default_role:discord.PermissionOverwrite(view_channel=False)}
        for principal in (role,member,me):
            grants[principal]=discord.PermissionOverwrite(view_channel=True,send_messages=True)
        ch=await guild.create_text_channel(args["name"],overwrites=grants,reason=reason)
        return {"channel_id":str(ch.id),"role":role.name}
    elif kind in ("create_channel", "create_voice", "create_category"):
        require(member.guild_permissions.manage_channels and me.guild_permissions.manage_channels)
        create = guild.create_text_channel if kind == "create_channel" else guild.create_voice_channel
        if kind=="create_category":
            create = guild.create_category
        channel = await create(args["name"], reason=reason)
        return {"channel_id": str(channel.id)}
    elif kind in ("post", "rename", "welcome", "ping"):
        cid = int(args["channel_id"])
        channel = guild.get_channel(cid)
        if kind == "post" and channel is None:
            channel = guild.get_thread(cid)
        thread = isinstance(channel, discord.Thread)
        require(isinstance(channel, discord.TextChannel) or kind=="rename" and isinstance(channel,discord.VoiceChannel) or kind == "post" and (
            isinstance(channel, discord.VoiceChannel) or thread and not channel.is_private() and not channel.archived))
        for principal in (member, me):
            p = channel.permissions_for(principal)
            require(p.view_channel and (p.manage_channels if kind == "rename" else p.send_messages_in_threads if thread else p.send_messages))
            if args.get("image_url") and not p.embed_links:
                raise HTTPException(403, ("Actor" if principal is member else "Bot")+" lacks embed_links")
            if args.get("banner", "none") != "none":
                require(p.attach_files)
        if kind == "rename":
            await channel.edit(name=args["name"], reason=reason)
        elif kind == "ping":
            target = await guild.fetch_member(int(args["member_id"]))
            require(channel.permissions_for(target).view_channel and len(args["message"]) <= 1970)
            sent = await channel.send(target.mention+" "+args["message"],
                allowed_mentions=discord.AllowedMentions(users=[target],roles=False,everyone=False))
            return {"message_id":str(sent.id)}
        elif kind == "post":
            files = []
            if args["banner"] != "none":
                files.append(discord.File(f"assets/greetings/{args['banner']}-cloudtix-v1.gif"))
            options = {}
            if args.get("image_url"):
                options["embed"] = discord.Embed().set_image(url=args["image_url"])
            if "layout" in args:
                from utils import message_layouts
                options["view"] = message_layouts.build(args["layout"])
                sent = await channel.send(allowed_mentions=discord.AllowedMentions.none(), **options)
            else:
                sent = await channel.send(args["message"], files=files, allowed_mentions=discord.AllowedMentions.none(), **options)
            return {"message_id": str(sent.id)}
    else:
        require(await guild_modules.get_enabled(gid, "music"))
        from utils import bot_bridge, custom_bots
        if custom_bots.WORKER:
            # Players live in the main bot, whoever asks for them.
            try:
                return await bot_bridge.ask_main("music", timeout=60, actor=actor, args=args)
            except bot_bridge.BridgeError as error:
                status, _, detail = error.code.removeprefix("http:").partition(":")
                raise HTTPException(int(status) if status.isdigit() else 503, detail or "Music unavailable") from None
        if kind in ("join_voice","play_title"):
            channel = guild.get_channel(int(args["channel_id"]))
            require(isinstance(channel, discord.VoiceChannel))
            for principal in (member,me):
                perm = channel.permissions_for(principal)
                require(perm.view_channel and perm.connect and perm.speak)
            cog = bot.get_cog("Music")
            if not cog:
                raise HTTPException(503,"Music unavailable")
            if kind == "join_voice":
                player, error = await cog._connect_to(channel,move=False)
                if not player:
                    raise HTTPException(409,"Voice connection failed")
            else:
                current = music._player_for(bot,gid)
                if current and current.channel != channel:
                    raise HTTPException(409,"Different voice channel")
                rows = await music.store.list_playlists(await music._db(),gid)
                title = _normal(args["title"])
                tracks = [t for row in rows for t in row["tracks"] if title in _normal(t.get("title",""))]
                exact = [t for t in tracks if title == _normal(t["title"])]
                if not tracks:
                    raise HTTPException(404,"Track not in library")
                hits = exact or tracks
                if len({(t.get("title"),t.get("author")) for t in hits})>1:
                    raise HTTPException(422,"Ambiguous title")
                require(True)
                ok,_ = await cog.start_playlist(guild,channel,[hits[0]])
                if not ok:
                    raise HTTPException(409,"Playback failed")
            return {"channel_id":str(channel.id)}
        if kind == "playlist":
            settings = await music.store.get_settings(await music._db(), gid)
            channel = guild.get_channel(int(settings.get("channel_id") or 0))
        else:
            channel = getattr(music._player_for(bot, gid), "channel", None)
        require(channel and channel.permissions_for(member).view_channel and channel.permissions_for(member).connect)
        if kind == "playlist":
            await music.play_playlist(gid, {"playlist_id": args["playlist_id"]}, bot)
        else:
            await music.control(gid, args, bot)
    return {}


async def _apply_connected(bot, d, ops):
    if ops[0]["type"] == "dashboard":
        from utils import ai_dashboard
        reports=[]
        d.output={"steps":reports}
        for step in ops:step["outcome"]="skipped"
        batch=(len(ops)>1 or bool(ops[0].get("resume"))) and not ops[0].get("undo_id")
        for index,step in enumerate(ops):
            if batch:
                ai_dashboard.workspace(d.owner,"job",{"remaining":ops[index:],"uncertain":True,"at":int(time.time())})
            step["outcome"]="failed"
            report={"module":step["module"],"status":"failed"}
            reports.append(report)
            try:
                if step["module"]=="server_plan":
                    from utils import ai_server_plan
                    result=await run_on_bot_loop(ai_server_plan.execute(bot,d,step))
                elif step["module"]=="roles":
                    result=await run_on_bot_loop(ai_dashboard.manage_role(bot,d,step["request"],step))
                elif step["module"]=="assistant":
                    args=dict(step["changes"],action=step["action"])
                    fresh=await run_on_bot_loop(ai_dashboard.workflow(bot,d,args))
                    if any(step.get(k)!=fresh.get(k) for k in ("panel_id","channel_id","role_id","source_version","message")):
                        raise HTTPException(409,"Workflow changed")
                    result=await run_on_bot_loop(ai_dashboard.workflow(bot,d,args,True))
                    await feature_audit.log_action("ai_workflow",actor=d.owner[0],guild_id=d.owner[1],detail=step["action"])
                else:
                    result=await run_on_bot_loop(ai_dashboard.checked_apply(bot,d,step))
            except HTTPException as error:
                report["reason"]=str(error.detail)[:160]
                raise
            step["outcome"]=report["status"]="applied"
            if step["module"]=="giveaways":
                report["output"]=result
            report["verified"]=step.get("verified")
            if batch:
                ai_dashboard.workspace(d.owner,"job",{"remaining":ops[index+1:],"uncertain":False,"at":int(time.time())})
        if len(ops)==1:d.output=result
    elif ops[0]["type"] == "discord":
        op = ops[0]
        d.output = await run_on_bot_loop(_discord_action(bot, d, op))
        await feature_audit.log_action("ai_discord", actor=d.owner[0], guild_id=d.owner[1],
                                       detail=op["action"] + ":" + str(op.get("member_id", op.get("channel_id", ""))))
    else:
        for op in ops:
            if op["type"] == "configure_welcome":
                await run_on_bot_loop(_discord_action(bot, d, dict(op, action="welcome")))
        await _execute(*d.owner, bot, ops)


async def _auto_apply(bot, digest, d, ops):
    if time.monotonic() - d.last_write < 1:
        raise HTTPException(429, "Wait before another change")
    d.busy, d.result, d.last_write = True, "applying", time.monotonic()
    try:
        allowed = await run_on_bot_loop(_can_manage(bot, d.owner))
        if not allowed or _devices.get(digest) is not d or time.monotonic() >= d.expires:
            raise HTTPException(403, "Actor lacks Manage Server" if not allowed else "Session expired")
        await _apply_connected(bot, d, ops)
        d.result = "applied"
    finally:
        d.busy = False
        if d.result == "applying":
            d.result = "failed"
        _record(d,ops,d.result)


SUPPORT_GUILD = 1530378233579704370


def _check_support_owner(actor: str, guild_id: int) -> None:
    if guild_id != SUPPORT_GUILD:
        return
    from utils import dashboard_roles

    if not dashboard_roles.is_owner(actor):
        raise HTTPException(403, "CloudTIX owner access required for the support server")

PUBLIC_FEEDS = {
    "news": {"news","announcements","ankündigungen","updates","cloudtixnews","announcement"},
    "changes": {"changelog","changelogs","channellog","channellogs","änderungen","patchnotes","cloudtixchangelog"},
    "giveaway": {"giveaways","giveaway","gewinnspiele","gewinnspiel"},
    "incident": {"status","botstatus","outages","incidents","wartungen","serverstatus"},
}


def _public_channel(guild, channel, topic):
    if _normal(channel.name) not in PUBLIC_FEEDS[topic] or channel.is_nsfw():
        return False
    for principal in (guild.default_role, guild.me):
        p = channel.permissions_for(principal)
        if not (p.view_channel and p.read_message_history):
            return False
    return True


def _public_text(msg):
    def blocks(items):
        for item in items:
            if isinstance(item,dict):
                if item.get("type")==10:
                    yield str(item.get("content",""))
                yield from blocks(item.get("components",[]))
    parts = [msg.content]
    for embed in msg.embeds:
        parts.extend((embed.title,embed.description))
        parts.extend(f"{f.name} · {f.value}" for f in embed.fields)
    parts.extend(blocks([c.to_dict() for c in msg.components]))
    return re.sub(r"<(?:@|#|a?:)[^>]+>|https?://\S+", "", "\n".join(filter(None,parts))).strip()[:1300]


async def _public_feed(bot, topic):
    import discord
    guild = bot.get_guild(SUPPORT_GUILD)
    result = {"online":bool(bot.is_ready() and not bot.is_closed()),"posts":[]}
    if not guild or topic not in PUBLIC_FEEDS or not guild.me:
        return result
    for channel in [c for c in guild.text_channels if _public_channel(guild,c,topic)][:3]:
        try:
            async for msg in channel.history(limit=15):
                if not _public_channel(guild,channel,topic):
                    break
                author = guild.get_member(msg.author.id)
                if not author or not (author.id == guild.me.id or author.guild_permissions.manage_guild
                                      or (author.bot and channel.permissions_for(author).manage_messages)):
                    continue
                text = _public_text(msg)
                if text:
                    result["posts"].append({"at":msg.created_at.isoformat(),"text":text,"url":msg.jump_url})
        except discord.HTTPException:
            continue
    result["posts"] = sorted(result["posts"],key=lambda p:p["at"],reverse=True)[:3]
    return result


def _wire_ids(value):
    # Discord component dictionaries contain nested integer snowflakes.
    if isinstance(value, dict):
        return {k:_wire_ids(v) for k,v in value.items()}
    if isinstance(value, (list,tuple)):
        return [_wire_ids(v) for v in value]
    return str(value) if type(value) is int and value > 2**53-1 else value


@router.post("/device")
async def device_call(request: Request, data: DeviceCall, bot=Depends(get_bot)):
    return _wire_ids(await _device_call(request,data,bot))


async def _device_call(request, data, bot):
    if (getattr(request.state, "trusted_actor", None) or {}).get("service") != "public":
        raise HTTPException(403)
    _expire()
    d = _devices.get(data.digest)
    if d and d.owner and data.action not in ("close", "public_info"):
        _check_support_owner(*d.owner)
    if data.action == "bot_emojis" and d:
        from utils.application_emojis import catalog
        return {e["key"]: e["discord_code"] for e in catalog(bot.application_id)["emojis"]
                if e["discord_code"] and not e.get("manual_only")}
    if data.action == "public_info":
        return await run_on_bot_loop(_public_feed(bot, data.args.get("topic")))
    if data.action == "initialize":
        if d:
            return {"ok":True,"paired":bool(d.owner)}
        if data.args.get("resume_only"):
            raise HTTPException(404,"Session expired")
        if len(_devices) >= 3000:
            raise HTTPException(429)
        _devices[data.digest] = Device(secrets.token_hex(8).upper(), time.monotonic() + 300)
        return {"ok": True}
    if not d:
        raise HTTPException(404, "Session expired")
    if data.action == "close":
        _end(data.digest,d,"client")
        return {"ok": True}
    if data.action=="dashboard" and data.args.get("action")=="catalog":
        from utils import ai_dashboard
        return ai_dashboard.catalog()
    if not d.owner:
        return {"notice":"Unpaired session. If already paired, reconnect using the original MCP session or private connector key. Never send the key in chat.", "code": d.code, "pair_at": "https://cloudtix.vercel.app/konto#ki-verbinden"}
    if data.action == "discord" and not isinstance(data.args.get("action"),str):
        raise HTTPException(400)
    if data.action == "discord" and data.args.get("action") in READS:
        d.tested = True
        return await run_on_bot_loop(_discord_action(bot, d, data.args))
    if data.action == "dashboard":
        from utils import ai_dashboard
        action=data.args.get("action")
        if action in ("overview","compare","diagnose","history"):
            return await run_on_bot_loop(ai_dashboard.inspect_server(bot,d,data.args))
        if action in ("preferences","example","checkpoint"):
            return await run_on_bot_loop(ai_dashboard.workflow(bot,d,data.args))
        if action in ("run_plan","repair_plan","preview_plan"):
            from utils import ai_server_plan
            args=data.args
            if action=="repair_plan":
                args=await run_on_bot_loop(ai_server_plan.repair(bot,d))
                if not args["steps"]:return {"steps":[],"status":"no_saved_drift"}
            plan=await run_on_bot_loop(ai_server_plan.prepare(bot,d,args))
            if action=="preview_plan":return {"steps":plan["steps"]}
            prepared=[plan]
        elif action=="manage_role":
            result=await run_on_bot_loop(ai_dashboard.manage_role(bot,d,data.args))
            from utils.ai_role_tools import READS as ROLE_READS
            if data.args.get("operation") in ROLE_READS | {"inspect","permissions"}:return result
            prepared=[result]
        elif action in ("save_style","setup_support","clone_tickets","repair_tickets","merge_tickets","event"):
            prepared=[await run_on_bot_loop(ai_dashboard.workflow(bot,d,data.args))]
        elif action=="resume":
            job=await run_on_bot_loop(ai_dashboard.workflow(bot,d,{"action":"checkpoint"}))
            prepared=job.get("remaining",[])
            if not prepared or time.time()-job["at"]>86400:
                raise HTTPException(409,"No recent steps")
            if job["uncertain"]:
                if data.args.get("resolution")=="completed":
                    prepared=prepared[1:]
                elif data.args.get("resolution")!="retry" or prepared[0]["action"]!="update":
                    raise HTTPException(409,"Verify interrupted step first")
            if not prepared: return {"status":"no further steps"}
            for step in prepared:
                step["resume"]=True
        elif action=="undo":
            ids=data.args.get("ids",[data.args.get("id")])
            if not isinstance(ids,list) or not 1<=len(ids)<=8 or not all(isinstance(i,str) for i in ids):
                raise HTTPException(400,"Choose one to eight undo IDs")
            prepared=[await _restore(bot,d,key) for key in ids]
            targets=[(x["module"],x.get("role_id") or x.get("panel_id")) for x in prepared]
            if len(set(targets))!=len(targets):
                raise HTTPException(409,"Restore the same target one step at a time")
        elif action=="steps":
            steps=data.args.get("steps")
            if not isinstance(steps,list) or not 1<=len(steps)<=8:
                raise HTTPException(400,"Invalid steps")
            for step in steps:
                if not isinstance(step,dict):
                    raise HTTPException(400,"Invalid steps")
                actions = (("create","update","end","reroll","cancel") if step.get("module")=="giveaways"
                           else ("update","send_panel","send_rules","copy_panel"))
                if step.get("action") not in actions:
                    raise HTTPException(400,"Invalid steps")
            prepared=[await run_on_bot_loop(ai_dashboard.prepare(bot,d,x)) for x in steps]
        else:
            prepared=[await run_on_bot_loop(ai_dashboard.prepare(bot,d,data.args))]
        op=prepared[0]
        d.tested = True
        if action in ("read","preview","list"):
            return op
    if data.action in ("propose", "discord", "dashboard"):
        if d.pending or d.busy:
            raise HTTPException(409, "Previous proposal still pending")
        args = data.args.copy()
        if data.action == "dashboard":
            ops = prepared
        elif data.action == "propose":
            if isinstance(args.get("welcome"),dict):
                args["welcome"] = await _resolve(bot,d,args["welcome"])
            ops = _draft(args)
        else:
            ops = [_discord_op(await _resolve(bot,d,args))]
            if ops[0]["action"]=="create_private":
                guild=bot.get_guild(d.owner[1])
                if not guild:raise HTTPException(404)
                rid=_unique(guild.roles,ops[0]["role"])
                ops[0].update(role=rid,role_name=guild.get_role(int(rid)).name)
            if ops[0]["action"] in ("set_access","delete_channel"):
                guild = bot.get_guild(d.owner[1])
                channel = guild.get_channel(int(ops[0]["channel_id"])) if guild else None
                if not channel:
                    raise HTTPException(404)
                ops[0]["name"] = channel.name
                if "role" in ops[0]:
                    rid = _access_role(guild,ops[0]["role"])
                    ops[0].update(role=rid,role_name=guild.get_role(int(rid)).name)
        if d.busy or d.pending or _devices.get(data.digest) is not d or d.expires <= time.monotonic():
            raise HTTPException(409)
        d.output = None
        routine = all(op.get("module") in AUTOMATIC or op.get("action") in
                      ("pause", "resume", "skip", "volume", "playlist") for op in ops)
        if data.action == "dashboard":
            routine = (len(ops)==1 and "undo_id" not in op and op["module"] in AUTOMATIC and op["action"]=="update" and
                       not {"current","ai_music","delete_command_message","stack_roles"}.intersection(op["changes"]))
        if ops[0].get("resume") and d.mode!="full":
            routine=False
        if d.mode == "full" or (d.mode == "auto" and routine):
            await _auto_apply(bot, data.digest, d, ops)
        else:
            if ops[0].get("action") in MODERATION:
                d.busy = True
                try:
                    info = await run_on_bot_loop(_discord_action(bot, d, dict(
                        ops[0], action="identify", intent=ops[0]["action"])))
                    ops[0].update(info)
                finally:
                    d.busy = False
            d.pending = ops
            d.revision = secrets.token_hex(16)
            d.result = "pending"
    elif data.action != "status":
        raise HTTPException(400)
    d.tested = True
    return {"status": d.result, "tools": ["discord","dashboard","propose","status","support_info"], "discord_reads": sorted(READS), "modules": sorted(CONNECT_MODULES),
            "mode": d.mode, "output": d.output, "automatic": sorted(AUTOMATIC) if d.mode != "ask" else []}


async def _restore(bot,d,key):
    from utils import ai_dashboard
    if key=="latest":
        key=next((x["undo"] for x in d.history if x.get("undo")),None)
    if not isinstance(key,str) or key not in d.restores:
        raise HTTPException(409,"Undo unavailable")
    args,expected=d.restores[key]
    if "operation" in args:
        op=await run_on_bot_loop(ai_dashboard.manage_role(bot,d,args))
        if op["original"]!=expected["role"] or op["changes"].get("previously_assigned")!=expected["assigned"]:
            raise HTTPException(409,"Role or membership changed since action")
        return dict(op,undo_id=key)
    op=await run_on_bot_loop(ai_dashboard.prepare(bot,d,args))
    return dict(op,expected=expected,undo_id=key)


@router.post("/{guild_id}/connection")
async def connection(request: Request, guild_id: int, data: dict, bot=Depends(get_bot)):
    actor = _actor(request)
    if request.headers.get("x-dashboard-guild-access") != str(guild_id):
        raise HTTPException(403)
    _expire()
    owner = (actor, guild_id)
    key = next((k for k, item in _devices.items() if item.owner == owner), None)
    d = _devices.get(key)
    action = data.get("action")
    if action == "disconnect":
        if d:
            _end(key,d,"account")
        return {"connected": False}
    _check_support_owner(actor, guild_id)
    if action == "pair":
        if d:
            raise HTTPException(409, "Already connected")
        code = str(data.get("code", "")).upper()
        d = next((item for item in _devices.values() if not item.owner and item.code == code), None)
        if not d or not bot.get_guild(guild_id):
            raise HTTPException(400, "Invalid code or server")
        from utils.ai_dashboard import workspace
        saved = workspace(owner,"history")
        d.history, d.restores = saved.get("history",[]), saved.get("restores",{})
        d.binding = secrets.token_hex(16)
        _ended.pop(owner,None)
        d.mode = "ask"
        d.owner, d.code, d.expires = owner, "", time.monotonic() + 3600
    elif action == "mode":
        if not d or d.busy or data.get("binding") != d.binding or data.get("mode") not in ("full", "auto", "ask"):
            raise HTTPException(409)
        d.mode = data["mode"]
        _record(d,[{"type":"mode"}],d.mode)
    elif action=="undo":
        if not d or d.busy or d.pending or data.get("binding")!=d.binding:
            raise HTTPException(409,"Undo unavailable")
        d.busy=True
        try:
            d.pending=[await _restore(bot,d,data.get("undo"))]
            d.revision=secrets.token_hex(16)
            d.result="pending"
        finally:
            d.busy=False
    elif action in ("approve", "reject"):
        if not d or not d.pending or d.busy or d.revision != data.get("revision"):
            raise HTTPException(409, "Proposal expired")
        ops, d.pending = d.pending, None
        d.result = "rejected"
        if action == "approve":
            d.busy, d.result = True, "applying"
            try:
                guild = bot.get_guild(guild_id)
                if not guild or any(op["type"] == "configure_welcome" and not any(
                        str(c.id) == op["channel_id"] for c in guild.text_channels) for op in ops):
                    raise HTTPException(400, "Unknown server or channel")
                await _apply_connected(bot, d, ops)
                d.result = "applied"
            finally:
                d.busy = False
                if d.result == "applying":
                    d.result = "failed"
                _record(d,ops,d.result)
        else:
            _record(d,ops,"rejected")
    elif action != "status":
        raise HTTPException(400)
    if not d:
        return {"connected": False,"ended":_ended.get(owner)}
    return {"connected": True, "history":d.history, "binding": d.binding, "mode": d.mode, "tested": d.tested, "pending": d.pending, "revision": d.revision,
            "result": d.result, "seconds": max(0, int(d.expires - time.monotonic()))}

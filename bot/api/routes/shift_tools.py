"""Personal shift access without granting access to server configuration."""
import asyncio
import re
import time
from datetime import date

import discord
from fastapi import APIRouter, Depends, HTTPException, Query, Request

from api.dependencies import get_bot
from utils import team_operations as store, shift_stats, guild_modules, guild_owner

router = APIRouter()
ID = re.compile(r"^[1-9][0-9]{16,19}$")


def actor(request):
    value = request.headers.get("x-firewall-actor", "")
    if not ID.fullmatch(value) or int(value) > 2**63-1:
        raise HTTPException(401,"Not signed in.")
    return int(value)


async def membership(bot,guild_id,request):
    user_id = actor(request)
    guild = bot.get_guild(guild_id)
    if guild is None:
        raise HTTPException(404,"The bot is not available in this server.")
    member = guild.get_member(user_id)
    if member is None:
        try:
            async with asyncio.timeout(15):
                member = await guild.fetch_member(user_id)
        except discord.NotFound:
            raise HTTPException(403,"You are not a member of this server.") from None
        except (discord.HTTPException,TimeoutError):
            raise HTTPException(503,"Discord could not check your server membership. Please try again.") from None
    return guild,member


def week_value(value):
    if value is None:
        return None
    try:
        if not re.fullmatch(r"\d{4}-\d{2}-\d{2}",value):
            raise ValueError
        parsed = date.fromisoformat(value)
        if parsed.weekday() or parsed > shift_stats.monday(time.time()):
            raise ValueError
    except ValueError:
        raise HTTPException(400,"Select an existing week beginning on Monday.") from None
    return value


@router.get("/servers")
async def servers(request:Request,bot=Depends(get_bot)):
    user_id = actor(request)
    from utils.dashboard_reads import shift_access
    from utils import team_update_store
    history, explicit, fallback, settings = await asyncio.to_thread(shift_access, user_id)
    result = []
    # Same membership, role fallback and manager rules as eligible()/manager(),
    # evaluated against one fresh database snapshot, without per-guild I/O.
    for guild in bot._connection.guilds:
        member = guild.get_member(user_id)
        if member is None:
            continue
        config = settings.get(guild.id, team_update_store.DEFAULTS)
        role_ids = explicit.get(guild.id) or fallback.get(guild.id, set())
        eligible = not member.bot and any(role.id in role_ids for role in member.roles)
        manages = (guild_owner.is_owner(guild,user_id) or member.guild_permissions.administrator or member.guild_permissions.manage_guild
                   or bool(config.get("enabled") and team_update_store.may_use(config, member)))
        if guild.id in history or eligible or manages:
            result.append({"id":str(guild.id),"name":guild.name})
    return {"servers":sorted(result,key=lambda row:row["name"].casefold())}


@router.get("/{guild_id}/stats")
async def statistics(guild_id:int,request:Request,user_id:str|None=None,page:int=Query(0,ge=0,le=100000),week:str|None=None,bot=Depends(get_bot)):
    guild,member = await membership(bot,guild_id,request)
    manages = await store.manager(member)
    target = member.id
    if user_id is not None:
        if not ID.fullmatch(user_id) or int(user_id)>2**63-1:
            raise HTTPException(400,"Invalid user ID.")
        target = int(user_id)
        if target != member.id and not manages:
            raise HTTPException(403,"You may only view your own shift statistics.")
    selected_week = week_value(week)
    await shift_stats.archive_due(guild_id)
    data = await shift_stats.statistics(guild_id,target,page=page,week_start=selected_week)
    target_member = guild.get_member(target)
    return {**data,"guild":{"id":str(guild.id),"name":guild.name},"name":target_member.display_name if target_member else str(target),
            "can_manage":manages,"can_start":await store.eligible(member),"module_enabled":guild_modules.is_enabled(guild.id,"shifts")}


@router.get("/{guild_id}/team")
async def team(guild_id:int,request:Request,week:str|None=None,bot=Depends(get_bot)):
    guild,member = await membership(bot,guild_id,request)
    if not await store.manager(member):
        raise HTTPException(403,"Team management permission is required to view other members' shifts.")
    selected_week = week_value(week)
    await shift_stats.archive_due(guild_id)
    data = await shift_stats.team_statistics(guild_id,selected_week)
    config = await store.settings(guild_id,"shifts")
    roles = {int(value) for value in config["role_ids"]} or await store.team_role_ids(guild_id)
    present = {row["user_id"] for row in data["members"]}
    for candidate in (guild.members if data["start"] == shift_stats.monday(time.time()).isoformat() else []):
        if not candidate.bot and str(candidate.id) not in present and any(role.id in roles for role in candidate.roles):
            data["members"].append({"user_id":str(candidate.id),"active_seconds":0.,"pause_seconds":0.,"completed_count":0,"session_count":0})
    for row in data["members"]:
        target = guild.get_member(int(row["user_id"]))
        row["name"] = target.display_name if target else row["user_id"]
    data["members"].sort(key=lambda row:(-row["active_seconds"],row["name"].casefold(),row["user_id"]))
    data["members_complete"] = guild.chunked
    return data


@router.post("/{guild_id}/actions/{action}")
async def change(guild_id:int,action:str,request:Request,bot=Depends(get_bot)):
    guild,member = await membership(bot,guild_id,request)
    if not guild_modules.is_enabled(guild_id,"shifts"):
        raise HTTPException(409,"The shift module is disabled.")
    if action not in {"on","off","pause","resume"}:
        raise HTTPException(404,"Unknown shift action.")
    try:
        if action in {"on","off"}:
            changed,_ = await store.set_shift(member,action=="on")
        else:
            changed = await store.set_pause(guild_id,member.id,action=="pause")
    except ValueError as error:
        raise HTTPException(400,str(error)) from None
    cog = bot.get_cog("TeamOperations")
    if cog:
        try:
            async with asyncio.timeout(5):
                await cog.refresh_panel(guild)
        except (discord.HTTPException,TimeoutError):
            pass  # A failed Discord repaint cannot undo a committed shift.
    return {"changed":changed}

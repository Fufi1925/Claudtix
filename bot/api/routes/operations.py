"""Authenticated member workspaces; every action rechecks Discord authority."""

import discord
from fastapi import APIRouter, Depends, HTTPException, Request

from api.dependencies import get_bot
from api.routes.shift_tools import membership, actor as request_actor
from utils import (
    operations as service,
    operations_store as store,
    configuration_review as review,
)
from utils import team_operations as shifts

router = APIRouter()


async def identity(bot, guild_id, request, *, appeals=False):
    try:
        return await membership(bot, guild_id, request)
    except HTTPException as error:
        if not appeals or error.status_code != 403:
            raise
        guild = bot.get_guild(guild_id)
        if guild is None:
            raise HTTPException(404, "Server unavailable.") from None
        uid = request_actor(request)
        user = bot.get_user(uid) or await bot.fetch_user(uid)
        return guild, user


@router.get("/{guild_id}/{area}")
async def state(guild_id: int, area: str, request: Request, bot=Depends(get_bot)):
    guild, member = await identity(bot, guild_id, request, appeals=area == "appeals")
    try:
        manages = isinstance(member, discord.Member) and await shifts.manager(member)
        if area == "review":
            if not manages:
                raise PermissionError("Team management permission is required.")
            async with store.connection() as db:
                packages = await store.items(db, guild_id, "package")
                for row in packages:
                    if row["status"] == "applying":
                        row["interrupted"] = True
                return {
                    "packages": packages,
                    "actor_id": str(member.id),
                    "can_manage": True,
                    "modules": ["shifts", "activity-check", "supportqueue"],
                    "configs": {
                        key: await review.current_config(guild, key)
                        for key in ("shifts", "activity-check", "supportqueue")
                    },
                    "roles": [
                        {"id": str(r.id), "name": r.name}
                        for r in sorted(
                            guild.roles, key=lambda r: r.position, reverse=True
                        )
                    ],
                    "channels": [
                        {"id": str(c.id), "name": c.name}
                        for c in sorted(
                            guild.channels, key=lambda c: (c.position, c.id)
                        )
                    ],
                }
        if area == "team" and not manages and not await shifts.eligible(member):
            raise PermissionError("A team role is required to view team planning.")
        return await service.state(guild, member, area)
    except PermissionError as error:
        raise HTTPException(403, str(error)) from None
    except ValueError as error:
        raise HTTPException(400, str(error)) from None


@router.post("/{guild_id}/actions/{action}")
async def action(
    guild_id: int, action: str, data: dict, request: Request, bot=Depends(get_bot)
):
    guild, member = await identity(
        bot, guild_id, request, appeals=action == "appeal_create"
    )
    if len(str(data)) > 80000:
        raise HTTPException(413, "This request is too large.")
    try:
        if action.startswith("package_"):
            return await review.package_change(guild, member, action, data, bot)
        if action in {"permissions", "impact"}:
            if not await shifts.manager(member):
                raise PermissionError("Team management permission is required.")
            if action == "impact":
                return {
                    "roles": await review.role_impact(guild, data.get("role_ids", []))
                }
            candidate = await service.member(guild, data.get("user_id"))
            channel = guild.get_channel_or_thread(int(data.get("channel_id", 0)))
            if channel is None:
                raise ValueError("Channel not found on this server.")
            return await review.permission_trace(guild, candidate, channel)
        if action == "end_handover":
            result = await service.change(guild, member, action, data)
            cog = bot.get_cog("TeamOperations")
            if cog:
                await cog.refresh_panel(guild)
            return result
        return await service.change(guild, member, action, data)
    except PermissionError as error:
        raise HTTPException(403, str(error)) from None
    except (ValueError, TypeError, OverflowError) as error:
        raise HTTPException(400, str(error)) from None

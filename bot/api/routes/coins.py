"""Authenticated coin operations; the BFF supplies the verified actor."""
import asyncio
import re
from typing import Literal
from uuid import UUID
from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel, Field
from api.dependencies import get_bot, limiter
from utils import login_coins

router = APIRouter()

def actor(request):
    value = request.headers.get("X-Firewall-Actor", "")
    if not re.fullmatch(r"\d{15,22}", value):
        raise HTTPException(401, "Melde dich zuerst mit Discord an.")
    return value

async def profile(bot, user_id):
    user = bot.get_user(int(user_id))
    if user is None:
        try: user = await bot.fetch_user(int(user_id))
        except Exception: raise HTTPException(503, "Dein Discord-Profil konnte gerade nicht geladen werden.")
    return user.display_name, str(user.display_avatar.url)

class Visibility(BaseModel):
    public: bool

class Redemption(BaseModel):
    guild_id: str = Field(pattern=r"^\d{15,22}$")
    offer_key: Literal["12h", "1d", "3d", "7d"]
    request_id: UUID

@router.get("/me")
async def get_wallet(request: Request):
    return await asyncio.to_thread(login_coins.status, actor(request))

@router.post("/claim")
@limiter.limit("12/minute", key_func=lambda request: request.headers.get("X-Firewall-Actor") or "unknown")
async def claim_daily(request: Request, bot=Depends(get_bot)):
    user_id = actor(request); name, avatar = await profile(bot,user_id)
    return await asyncio.to_thread(login_coins.claim,user_id,name,avatar)

@router.put("/visibility")
async def visibility(data: Visibility, request: Request, bot=Depends(get_bot)):
    user_id = actor(request); name, avatar = await profile(bot,user_id)
    return await asyncio.to_thread(login_coins.set_public,user_id,data.public,name,avatar)

@router.get("/leaderboard")
async def leaderboard(request: Request, metric: Literal["current", "longest", "earned"] = "current"):
    return await asyncio.to_thread(login_coins.leaderboard,actor(request),metric)

@router.get("/servers")
async def own_servers(request: Request, bot=Depends(get_bot)):
    user_id = actor(request)
    return [{"id": str(g.id), "name": g.name, "icon": str(g.icon.url) if g.icon else None} for g in bot.guilds if str(g.owner_id) == user_id]

@router.post("/redeem")
@limiter.limit("6/minute", key_func=lambda request: request.headers.get("X-Firewall-Actor") or "unknown")
async def redeem(data: Redemption, request: Request, bot=Depends(get_bot)):
    user_id = actor(request); guild = bot.get_guild(int(data.guild_id))
    if not guild or str(guild.owner_id) != user_id:
        raise HTTPException(403, "Du kannst Coins nur für eigene Server mit CloudTIX einlösen.")
    try:
        result = await asyncio.to_thread(login_coins.redeem,user_id,data.guild_id,data.offer_key,data.request_id)
    except ValueError as exc:
        raise HTTPException(400,str(exc))
    from utils import feature_gates, feature_audit
    await feature_gates.refresh_premium_guilds()
    if not result.get("replayed"):
        await feature_audit.log_action("coin_premium_redeemed", actor=user_id, guild_id=data.guild_id, detail=data.offer_key)
    return result

"""Authenticated coin operations; the BFF supplies the verified actor."""
import asyncio
import re
from typing import Literal
from uuid import UUID
from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel, Field
from api.dependencies import get_bot, limiter, run_on_bot_loop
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
        try: user = await run_on_bot_loop(bot.fetch_user(int(user_id)))
        except Exception: raise HTTPException(503, "Dein Discord-Profil konnte gerade nicht geladen werden.")
    return user.display_name, str(user.display_avatar.url)

class Visibility(BaseModel):
    public: bool

class Redemption(BaseModel):
    guild_id: str = Field(pattern=r"^\d{15,22}$")
    offer_key: Literal["1d", "3d", "7d", "30d"]
    request_id: UUID

class AdminGrant(BaseModel):
    user_id: str = Field(pattern=r"^\d{15,22}$")
    amount: int = Field(strict=True, ge=1, le=1_000_000)
    reason: str = Field(min_length=1, max_length=300)
    request_id: UUID

@router.post("/grant")
@limiter.limit("6/minute", key_func=lambda request: request.headers.get("X-Firewall-Actor") or "unknown")
async def grant_coins(data: AdminGrant, request: Request, bot=Depends(get_bot)):
    from utils import dashboard_roles, feature_audit
    import discord
    issuer = actor(request)
    if not dashboard_roles.is_owner(issuer):
        raise HTTPException(403, "Nur Bot-Owner dürfen Coins gutschreiben.")
    if not data.reason.strip():
        raise HTTPException(400, "Gib einen Grund für die Gutschrift an.")
    try:
        user = bot.get_user(int(data.user_id)) or await run_on_bot_loop(bot.fetch_user(int(data.user_id)))
    except discord.NotFound:
        raise HTTPException(400, "Unter dieser Discord-ID wurde kein Nutzer gefunden.")
    except discord.HTTPException:
        raise HTTPException(503, "Discord konnte das Profil gerade nicht laden.")
    try:
        result = await asyncio.to_thread(login_coins.grant, issuer, data.user_id, data.amount,
                                        data.reason, data.request_id, user.display_name, str(user.display_avatar.url))
    except ValueError as exc:
        raise HTTPException(400, str(exc))
    if not result["replayed"]:
        await feature_audit.log_action("coin_admin_grant", actor=issuer, detail=f"user={data.user_id}; coins={data.amount}; reason={data.reason.strip()}")
    return result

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

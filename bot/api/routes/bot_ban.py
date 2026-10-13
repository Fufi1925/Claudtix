import re

import discord
from fastapi import APIRouter, Depends, HTTPException

from api.dependencies import get_bot, run_on_bot_loop
from utils import bot_bans as store, feature_audit, dashboard_roles

router = APIRouter()


def admin(actor):
    # The authenticated Next.js proxy overwrites actor. Recheck bot-wide
    # authority here too; per-guild team roles cannot control the whole fleet.
    if not dashboard_roles.is_owner(str(actor)) and str(actor) not in {
        str(entry["user_id"]) for entry in dashboard_roles.list_owners()
    }:
        raise HTTPException(status_code=403, detail="Bot-Ban-Verwaltung benötigt Admin-Zugriff.")


def guard(bot):
    cog = bot.get_cog("BotBanGuard")
    if cog is None:
        raise HTTPException(status_code=503, detail="Bot-Ban-Schutz ist nicht geladen.")
    return cog


@router.get("")
async def listing(actor: str = "", bot=Depends(get_bot)):
    admin(actor)
    return {**await store.snapshot(), "active": bot.get_cog("BotBanGuard") is not None}


@router.post("")
async def add(data: dict, actor: str = "", bot=Depends(get_bot)):
    admin(actor)
    bot_id = str(data.get("bot_id") or "").strip()
    if not re.fullmatch(r"[0-9]{17,20}", bot_id):
        raise HTTPException(status_code=400, detail="Bitte eine gültige Discord-Bot-ID eingeben.")
    if bot.user and int(bot_id) == bot.user.id:
        raise HTTPException(status_code=400, detail="CloudTIX kann sich nicht selbst sperren.")
    try:
        user = await run_on_bot_loop(bot.fetch_user(int(bot_id)))
    except discord.NotFound:
        raise HTTPException(status_code=404, detail="Discord findet unter dieser ID keinen Bot.")
    except (discord.Forbidden, discord.HTTPException):
        raise HTTPException(status_code=503, detail="Discord konnte die Bot-ID nicht prüfen.")
    if not user.bot:
        raise HTTPException(status_code=400, detail="Diese ID gehört zu einem Nutzerkonto. Hier sind nur Bots erlaubt.")
    cog = guard(bot)
    await store.add(bot_id, user.name, str(data.get("reason") or ""), actor)
    await run_on_bot_loop(cog.reload())
    await run_on_bot_loop(_start(cog, bot_id))
    await feature_audit.log_action("bot_ban_added", actor=actor, detail=f"bot {bot_id}")
    return await store.snapshot()


async def _start(cog, bot_id):
    cog.start_cleanup(bot_id)


@router.post("/{bot_id}/cleanup")
async def cleanup(bot_id: str, actor: str = "", bot=Depends(get_bot)):
    admin(actor)
    cog = guard(bot)
    if bot_id not in cog.blocked:
        raise HTTPException(status_code=404, detail="Dieser Bot steht nicht auf der Sperrliste.")
    await run_on_bot_loop(_start(cog, bot_id))
    return await store.snapshot()


@router.delete("/{bot_id}")
async def remove(bot_id: str, actor: str = "", bot=Depends(get_bot)):
    admin(actor)
    cog = guard(bot)
    await store.remove(bot_id)
    await run_on_bot_loop(cog.reload())
    await run_on_bot_loop(cog.stop_cleanup(bot_id))
    await feature_audit.log_action("bot_ban_removed", actor=actor, detail=f"bot {bot_id}; existing Discord bans retained")
    return await store.snapshot()

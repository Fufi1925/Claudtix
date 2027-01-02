# ╔══════════════════════════════════════════════════════════════════╗
# ║   Anti-nuke alerts API                                           ║
# ╚══════════════════════════════════════════════════════════════════╝

"""
Former address of the anti-nuke report settings, and the way to the
template bot. Everything else moved to api/routes/antinuke.py.
"""

from __future__ import annotations

import os
from typing import TYPE_CHECKING

from fastapi import APIRouter, Depends, HTTPException

from api.dependencies import get_bot
from utils import antinuke_service
from utils import nuke_alert
from utils import partner_bot

if TYPE_CHECKING:
    from core.universitybot import universitybot

router = APIRouter()


def _guild_or_404(bot, guild_id: int):
    guild = bot.get_guild(guild_id)
    if guild is None:
        raise HTTPException(status_code=404, detail="Der Bot ist nicht auf diesem Server.")
    return guild


@router.get("/{guild_id}", summary="Alert settings, history and readiness")
async def get_alerts(guild_id: int, actor: str = "", bot: "universitybot" = Depends(get_bot)):
    """The part of the anti-nuke overview that dashboards before version 2 read here."""
    info = await antinuke_service.overview(bot, _guild_or_404(bot, guild_id), actor)
    alerts = info["alerts"]
    return {
        "guild_id": str(guild_id), **{key: value for key, value in alerts.items() if key != "target"}, "ping_owner": False,
        "channel_name": (alerts["target"] or {}).get("name"),
        "incidents": [{"id": row["id"], "action": row["events"][0]["action"], "action_label": row["events"][0]["de"], "outcome": row["outcome"],
                       "executor_id": row["person"]["id"], "executor_name": row["person"]["name"], "detail": "", "at": row["at"]} for row in info["incidents"]],
        "missing_permissions": nuke_alert.missing_permissions(bot.get_guild(guild_id)),
        "partner_configured": bool(os.getenv("PARTNER_BOT_CLIENT_ID") and partner_bot.is_configured()),
    }


@router.patch("/{guild_id}", summary="Change the alert settings")
async def patch_alerts(guild_id: int, data: dict, bot: "universitybot" = Depends(get_bot)):
    from api.routes.antinuke import patch_alerts as change
    return {"status": "success", **await change(guild_id, {key: value for key, value in data.items() if key != "ping_owner"}, bot)}


@router.post("/{guild_id}/test", summary="Send a test alert")
async def test_alert(guild_id: int, data: dict | None = None, bot: "universitybot" = Depends(get_bot)):
    from api.routes.antinuke import test_alert as send
    return {"status": "success", **await send(guild_id, bot)}


@router.get("/{guild_id}/partner-invite", summary="Invite link for the template bot")
async def partner_invite(
    guild_id: int, actor: str = "", bot: "universitybot" = Depends(get_bot)
):
    """
    A one-click link that adds the second bot and tells it we sent it.

    Deliberately a link and not an automatic action: Discord has no API
    for one bot to add another. The OAuth flow needs a signed-in human,
    on purpose — otherwise a compromised bot could pull in a dozen more.
    """
    guild = _guild_or_404(bot, guild_id)

    client_id = os.getenv("PARTNER_BOT_CLIENT_ID", "").strip()
    if not client_id:
        raise HTTPException(
            status_code=400,
            detail="PARTNER_BOT_CLIENT_ID ist nicht gesetzt — ohne die Client-ID "
                   "des zweiten Bots kann ich keinen Link bauen.",
        )

    if not partner_bot.is_configured():
        # Without the shared secret the other bot cannot tell our link
        # apart from anybody else's, so say so rather than pretending.
        return {
            "url": partner_bot.invite_url(
                client_id, guild_id=guild_id,
                user_id=int(actor) if actor.isdigit() else 0,
            ),
            "signed": False,
            "warning": (
                "PARTNER_HANDSHAKE_SECRET ist nicht gesetzt. Der Link "
                "funktioniert, aber der zweite Bot kann nicht überprüfen, dass "
                "er wirklich von hier kommt."
            ),
        }

    return {
        "url": partner_bot.invite_url(
            client_id, guild_id=guild_id,
            user_id=int(actor) if actor.isdigit() else 0,
            extra={"guild_name": guild.name[:80]},
        ),
        "signed": True,
        "expires_in": partner_bot.MAX_AGE,
        "warning": "",
    }

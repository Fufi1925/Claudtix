"""The banner of a server for connected AIs. The rule itself is in utils/banner_policy.py."""
from __future__ import annotations

import asyncio

from fastapi import HTTPException

from utils import banner_policy, community_cards as cards

FIELDS = {"mode": list(cards.MODES), "image_url": "url"}
HELP = {
    "about": "The banner below the messages of every module on this server",
    "mode": "cloudtix is the default, none hides it on every server, custom shows the server’s own picture and needs Premium of this server",
    "image_url": "https address of a picture for custom. Without it, the picture uploaded in the dashboard is used. Uploading a file only works in the dashboard",
}


async def snapshot(_bot, guild) -> dict:
    state = await asyncio.to_thread(banner_policy.state, guild.id)
    return {"mode": state["mode"], "image_url": state["url"], "shown": state["effective"], "uploaded": state["image"]["name"] if state["image"] else None, "own_banner_allowed": state["own_allowed"]}


async def apply(_bot, guild, _member, data: dict) -> None:
    before = await asyncio.to_thread(banner_policy.state, guild.id)
    mode = data.get("mode") or ("custom" if data.get("image_url") else before["mode"])
    try:
        await asyncio.to_thread(banner_policy.save, guild.id, {"mode": mode, "url": data.get("image_url", before["url"] if mode == "custom" else "")})
    except PermissionError:
        raise HTTPException(403, "Banner: An own banner needs Premium of this server. Every server may use cloudtix or none.") from None
    except cards.CardError as error:
        raise HTTPException(400, str(error)) from error


def verified(wanted: dict, saved: dict) -> bool:
    return all(saved[key] == value for key, value in wanted.items())

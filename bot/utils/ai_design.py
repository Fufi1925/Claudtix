"""The bot's profile on one server for connected AIs, in the vocabulary of utils/ai_dashboard.py.

Premium and the owner rule are checked by the design routes themselves, so a
connected AI can never do more than the person in the dashboard.
"""
from __future__ import annotations

from fastapi import HTTPException

from utils import guild_design as store, name_style

SPECS = ("design_text", "design_logo", "design_style")
FIELDS = {"nickname": "design_text", "bio": "design_text", "logo": "design_logo", "name_style": "design_style"}
HELP = {
    "about": "How the bot looks on this server only. Name and picture on all other servers never change. Needs server premium and the server owner",
    "nickname": f"Up to {store.MAX_NICK} characters, null for the normal bot name", "bio": f"Up to {store.MAX_BIO} characters, null removes it",
    "logo": "One of " + ", ".join(store.LOGOS) + ", null for the normal picture. Own pictures and the banner are uploaded in the dashboard",
    "name_style": {"about": "Discord's own display name style, null for the normal look", "font": {key: name for key, (_, name) in name_style.FONTS.items()},
                   "effect": {key: f"{count} colours" for key, (_, _, count) in name_style.EFFECTS.items()}, "colors": "List of #RRGGBB, as many as the effect needs"},
}


def valid(spec, value) -> bool:
    if value is None:
        return True
    if spec == "design_style":
        return isinstance(value, dict)
    if spec == "design_logo":
        return value in store.LOGOS
    return isinstance(value, str) and len(value) <= store.MAX_BIO and "\x00" not in value


def resolve(guild, member, spec, value):
    if spec == "design_text":
        return (value or "").strip() or None
    if spec == "design_style":
        try:
            return name_style.clean(value)
        except name_style.StyleError as error:
            raise HTTPException(400, "Design: " + error.en) from error
    return value


async def snapshot(bot, guild, member) -> dict:
    from api.routes import design
    info = await design.get_design(guild.id, str(member.id), bot)
    return {"nickname": info["editable_nickname"] or None, "bio": info["bio"] or None, "logo": info["logo_id"], "name_style": info["name_style"]["value"],
            "premium": info["premium"], "may_edit": info["may_edit"], "current": info["current"], "sync": info["sync"],
            "warnings": [f"{key} differs from Discord" for key, state in info["sync"]["fields"].items() if state == "differs"]}


async def apply(bot, guild, member, data: dict) -> None:
    from api.routes import design
    patch = {key: value or "" for key, value in data.items() if key in ("nickname", "bio")}
    if "logo" in data:
        patch.update({"logo_id": data["logo"]} if data["logo"] else {"avatar": None})
    if "name_style" in data:
        patch["name_style"] = data["name_style"]
    answer = await design.save_design(guild.id, {**patch, "actor": str(member.id)}, None, bot)
    if answer.get("warning"):
        raise HTTPException(400, "Design: " + answer["warning"]["en"])

"""Vanity roles for the dashboard. The rules live in utils/vanity_service.py."""
from __future__ import annotations

import asyncio
from typing import TYPE_CHECKING

from fastapi import APIRouter, Depends, HTTPException

from api.dependencies import get_bot
from api.routes.extras import _actor, _guild_or_404, _test_allowed, _test_result
from utils import boost_service, community_cards as cards, feature_audit, vanity_service as service, vanity_store as store

if TYPE_CHECKING:
    from core.universitybot import universitybot

router = APIRouter()


def _refuse(error: store.VanityError | cards.CardError) -> HTTPException:
    return HTTPException(404 if getattr(error, "code", "") == "rule_missing" else 400, str(error))


def _number(value) -> int | None:
    return int(value) if str(value or "").isdigit() else None


async def _done(bot, guild, text: str, **extra) -> dict:
    return {"status": "success", "result": text, "config": await service.overview(bot, guild), **extra}


@router.get("/{guild_id}", summary="Rules, people and history")
async def get_vanity(guild_id: int, bot: "universitybot" = Depends(get_bot)):
    return await service.overview(bot, _guild_or_404(bot, guild_id))


@router.post("/{guild_id}", summary="Add or change a rule")
async def save_vanity(guild_id: int, data: dict, bot: "universitybot" = Depends(get_bot)):
    guild = _guild_or_404(bot, guild_id)
    actor = _actor(guild, data)
    rules = {rule["vanity"]: rule for rule in await asyncio.to_thread(store.list_rules, guild_id)}
    before = rules.get(store.normalise_trigger(data.get("previous") or data.get("vanity", "")))
    patch = {}
    if "role_id" in data or before is None:
        role_id = _number(data.get("role_id"))
        if role_id is None:
            raise HTTPException(400, "Wähle eine Rolle.")
        role = guild.get_role(role_id)
        unchanged = before is not None and before["role_id"] == role_id
        problem = None if unchanged else service.role_problem(guild, role) or boost_service.grant_problem(guild, actor, role)
        if problem:
            raise HTTPException(400, service.PROBLEMS[problem][0])
        patch["role_id"] = role_id
    if "log_channel_id" in data:
        patch["log_channel_id"] = _number(data["log_channel_id"])
        if patch["log_channel_id"] and patch["log_channel_id"] != (before or {}).get("log_channel_id") \
                and cards.channel_problem(guild, patch["log_channel_id"]) in ("channel_missing", "channel_hidden"):
            raise HTTPException(400, "Den Kanal gibt es nicht oder der Bot sieht ihn nicht.")
    if "enabled" in data:
        patch["enabled"] = bool(data["enabled"])
    if "match" in data:
        patch["match"] = data["match"]
    try:
        rule, new = await asyncio.to_thread(store.save_rule, guild_id, data.get("vanity") or data.get("previous") or "", patch,
                                            previous=data.get("previous") or None)
    except store.VanityError as error:
        raise _refuse(error) from None
    await service.changed(bot, guild, check_members=rule["enabled"])
    await feature_audit.log_action("vanity_saved", actor=str(data.get("actor", "dashboard")), guild_id=guild_id, detail=service.shown(rule))
    return await _done(bot, guild, "Regel angelegt." if new else "Gespeichert.", vanity=rule["vanity"])


@router.patch("/{guild_id}/settings", summary="Messages, exceptions and behaviour")
async def patch_settings(guild_id: int, data: dict, bot: "universitybot" = Depends(get_bot)):
    guild = _guild_or_404(bot, guild_id)
    for kind in store.KINDS:
        role = str((data.get(kind) or {}).get("ping_role") or "") if isinstance(data.get(kind), dict) else ""
        if role.isdigit() and guild.get_role(int(role)) is None:
            raise HTTPException(400, "Die erwähnte Rolle gibt es nicht mehr.")
    channel = _number(data.get("log_channel_id"))
    if channel and cards.channel_problem(guild, channel) in ("channel_missing", "channel_hidden"):
        raise HTTPException(400, "Den Kanal gibt es nicht oder der Bot sieht ihn nicht.")
    try:
        await asyncio.to_thread(store.save_settings, guild_id, data)
    except (store.VanityError, cards.CardError) as error:
        raise _refuse(error) from None
    if "log_channel_id" in data:
        await asyncio.to_thread(store.set_log_channel, guild_id, channel)
    await service.changed(bot, guild, check_members=bool({"exempt_roles", "exempt_users", "restore"} & set(data)))
    await feature_audit.log_action("vanity_settings", actor=str(data.get("actor", "dashboard")), guild_id=guild_id,
                                   detail=", ".join(sorted(set(data) - {"actor"})))
    return await _done(bot, guild, "Gespeichert.")


@router.post("/{guild_id}/reset", summary="Restore default messages or every advanced setting")
async def reset_settings(guild_id: int, data: dict, bot: "universitybot" = Depends(get_bot)):
    guild = _guild_or_404(bot, guild_id)
    try:
        await asyncio.to_thread(store.reset_settings, guild_id, str(data.get("scope") or ""))
    except store.VanityError as error:
        raise _refuse(error) from None
    await service.changed(bot, guild)
    await feature_audit.log_action("vanity_reset", actor=str(data.get("actor", "dashboard")), guild_id=guild_id, detail=str(data.get("scope")))
    return await _done(bot, guild, "Zurückgesetzt.")


@router.post("/{guild_id}/test-log", summary="Send a log message as a test")
async def test_log(guild_id: int, data: dict, bot: "universitybot" = Depends(get_bot)):
    guild = _guild_or_404(bot, guild_id)
    kind = data.get("kind") if data.get("kind") in store.KINDS else "granted"
    draft = data.get("draft") if isinstance(data.get("draft"), dict) else {}
    try:
        settings = store.merge_settings(await asyncio.to_thread(store.load_settings, guild_id), draft)
    except (store.VanityError, cards.CardError) as error:
        raise _refuse(error) from None
    rules = await asyncio.to_thread(store.list_rules, guild_id)
    channel = _number(data.get("channel_id")) or next((rule["log_channel_id"] for rule in rules if rule["log_channel_id"]), None)
    if not channel:
        raise HTTPException(400, "Wähle zuerst einen Kanal.")
    _test_allowed("vanity", guild_id)
    return _test_result(*await service.send_test(guild, _actor(guild, data) or guild.me, rules[0] if rules else None, settings, kind, channel))


@router.get("/{guild_id}/{vanity}/holders", summary="Who has the role right now")
async def get_holders(guild_id: int, vanity: str, bot: "universitybot" = Depends(get_bot)):
    guild = _guild_or_404(bot, guild_id)
    people = []
    for entry in (await asyncio.to_thread(store.holders, guild_id, vanity))[:200]:
        member = guild.get_member(entry["user_id"])
        if member:
            people.append({"user_id": str(member.id), "name": member.display_name, "avatar": str(member.display_avatar.url), "left": False,
                           "since": entry["since"], "manual": entry["state"] == "manual"})
    return {"holders": people, "count": len(people)}


@router.delete("/{guild_id}/{vanity}", summary="Remove a rule")
async def delete_vanity(guild_id: int, vanity: str, actor: str = "", take_back: bool = False, bot: "universitybot" = Depends(get_bot)):
    guild = _guild_or_404(bot, guild_id)
    if not await asyncio.to_thread(store.end_rule, guild_id, vanity, take_back=take_back):
        raise HTTPException(404, "Diese Regel gibt es nicht mehr.")
    await service.changed(bot, guild, check_members=take_back)
    await feature_audit.log_action("vanity_removed", actor=actor or "dashboard", guild_id=guild_id, detail=vanity)
    return await _done(bot, guild, "Regel entfernt. Die Rollen werden zurückgenommen." if take_back else "Regel entfernt. Vergebene Rollen bleiben.")


@router.post("/{guild_id}/{vanity}/sync", summary="Check every visible member now")
async def sync_vanity(guild_id: int, vanity: str, data: dict | None = None, bot: "universitybot" = Depends(get_bot)):
    guild = _guild_or_404(bot, guild_id)
    _test_allowed("vanity-sync", guild_id)
    worker = service.engine(bot)
    if worker is None:
        raise HTTPException(503, "Der Bot startet gerade. Versuche es gleich noch einmal.")
    await service.changed(bot, guild, check_members=True)
    await feature_audit.log_action("vanity_sync", actor=str((data or {}).get("actor", "dashboard")), guild_id=guild_id, detail=vanity)
    return await _done(bot, guild, "Der Abgleich läuft. Neue Rollen erscheinen gleich in der Aktivität.")


@router.post("/{guild_id}/{vanity}/test", summary="Would this status count?")
async def test_vanity(guild_id: int, vanity: str, data: dict):
    trigger, text = store.normalise_trigger(vanity), str(data.get("status", ""))[:500]
    rule = next((rule for rule in await asyncio.to_thread(store.list_rules, guild_id) if rule["vanity"] == trigger), None)
    match = data.get("match") if data.get("match") in store.MATCHES else rule["match"] if rule else "invite"
    return {"trigger": trigger, "status": text, "matches": store.matches(trigger, text, match)}

"""Anti-Nuke for connected AIs, in the vocabulary of utils/ai_dashboard.py.

ai_dashboard checks session, server and Manage Server first. Every change passes
the same rules as in the dashboard, including who may weaken the protection.
"""
from __future__ import annotations

from fastapi import HTTPException

from utils import antinuke_service as service, antinuke_store as store

SPECS = ("nuke_areas", "nuke_exceptions", "nuke_people", "nuke_channel")
ALERTS = {"reports": "enabled", "report_channel": "channel_id", "owner_dm": "dm_owner", "report_everything": "post_incidents", "offer_rebuild": "offer_rebuild", "clean_channels": "clean_channels"}
FIELDS = {
    "enabled": "bool", "level": list(store.PRESETS), "response": list(store.RESPONSES), "restore": "bool", "areas": "nuke_areas",
    "exceptions": "nuke_exceptions", "trusted_people": "nuke_people", "reports": "bool", "report_channel": "nuke_channel", "owner_dm": "bool",
    "report_everything": "bool", "offer_rebuild": "bool", "clean_channels": "bool", "confirm_weaker": "bool",
}
HELP = {
    "about": "Stops people and bots that destroy the server and restores channels and roles. Read first: issues lists what is wrong, incidents what happened",
    "level": "strict acts on the first change, balanced is recommended, relaxed allows twice as much. Sets the limit of every area",
    "response": "ban, kick, strip removes team roles, observe only reports and is good for testing. @everyone always leads to a one hour timeout",
    "areas": {"items": list(store.AREAS), "format": "{area: {enabled, limit, window}}. limit actions are allowed within window seconds, the next one is stopped. limit null acts on the first. Only send areas that change"},
    "exceptions": "{name or ID: [areas]}. These people are not stopped there. [\"all\"] for everything, null removes the entry. Give as little as possible",
    "trusted_people": "Complete list of names or IDs. They may change Anti-Nuke and are never stopped. Only the server owner can change it",
    "report_channel": "Private text channel name or ID, null chooses one automatically", "owner_dm": "Direct message to the owner after a serious attack",
    "confirm_weaker": "Required whenever the change protects less than before: turning off, a looser limit or response, exceptions, trusted people, fewer reports. "
                      "First tell the user exactly what becomes weaker and wait for a clear yes. The dashboard asks the user again in every connection mode",
    "permissions": "Only the server owner and trusted people can weaken the protection. Everybody with Manage Server can strengthen it",
}


def check(condition, message, status=400):
    if not condition:
        raise HTTPException(status, "Anti-Nuke: " + message)


def _names(value) -> bool:
    return isinstance(value, str) and 0 < len(value.strip()) <= 100


def valid(spec, value) -> bool:
    if spec == "nuke_channel":
        return value is None or _names(value)
    if spec == "nuke_people":
        return isinstance(value, list) and len(value) <= store.MAX_TRUSTED and all(map(_names, value))
    if not isinstance(value, dict) or not 0 < len(value) <= 50:
        return False
    if spec == "nuke_areas":
        return all(key in store.AREAS and isinstance(change, dict) and change and not change.keys() - {"enabled", "limit", "window"} for key, change in value.items())
    return all(_names(name) and (areas is None or isinstance(areas, list) and areas and set(areas) <= {*store.AREAS, "all"}) for name, areas in value.items())


def _find(options, name):
    from api.routes.dashboard_ai import _unique
    if name.isdecimal() and len(name) >= 17:
        check(any(str(item.id) == name for item in options), "Unknown ID " + name, 422)
        return name
    return _unique(options, name)


def resolve(guild, member, spec, value):
    """Names become IDs, so the approval shows exactly who and what is meant."""
    if spec == "nuke_people":
        return list(dict.fromkeys(_find(guild.members, item) for item in value))
    if spec == "nuke_exceptions":
        return {(name if areas is None and name.isdecimal() else _find(guild.members, name)): None if areas is None else sorted(store.AREAS if "all" in areas else set(areas)) for name, areas in value.items()}
    if spec == "nuke_channel" and value is not None:
        from utils.ai_dashboard import channel_for
        channel_id = _find([channel for channel in guild.text_channels if channel.permissions_for(member).view_channel], value)
        channel_for(guild, member, channel_id, send=True)
        return channel_id
    return value


def _split(data: dict) -> tuple[dict, dict]:
    patch = {{"level": "preset", "trusted_people": "trusted"}.get(key, key): value for key, value in data.items() if key not in ALERTS and key != "confirm_weaker"}
    return patch, {ALERTS[key]: value for key, value in data.items() if key in ALERTS}


async def prepare(guild, member, op: dict) -> None:
    """Refuse early what this person may not do, and mark what needs a second look."""
    import asyncio
    confirmed = op["changes"].pop("confirm_weaker", False)
    check(op["changes"], "Check fields against catalog")
    patch, alerts = _split(op["changes"])
    before = await asyncio.to_thread(store.load, guild.id)
    try:
        after = store.merge(before, patch)
    except store.AntinukeError as error:
        raise HTTPException(400, "Anti-Nuke: " + error.en) from error
    weaker = store.weakens(before, after)
    if before["enabled"] and any(alerts.get(key) is False for key in ("enabled", "dm_owner")):
        weaker.append("reports")
    if not weaker:
        return
    check("trusted" not in weaker or service.is_owner(guild, member), service.OWNER_ONLY[1], 403)
    check(service.may_weaken(guild, member, before), service.NOT_ALLOWED[1], 403)
    check(confirmed is True, f"This protects less than before ({', '.join(weaker)}). Ask the user, then send confirm_weaker true.", 409)
    op.update(critical=True, weaker=weaker)


async def snapshot(bot, guild) -> dict:
    info = await service.overview(bot, guild)
    return {
        "enabled": info["enabled"], "module_enabled": info["enabled"], "level": info["preset"], "response": info["response"], "restore": info["restore"],
        "areas": {area["key"]: {"name": area["en"], "enabled": area["enabled"], "limit": area["limit"], "window": area["window"]} for area in info["areas"]},
        "exceptions": {person["id"]: person["areas"] for person in info["exceptions"]}, "exception_names": {person["id"]: person["name"] for person in info["exceptions"]},
        "trusted_people": [person["id"] for person in info["trusted"]], "trusted_names": [person["name"] for person in info["trusted"]],
        **{key: info["alerts"][stored] for key, stored in ALERTS.items()}, "report_goes_to": info["alerts"]["target"],
        "incidents": [{"at": row["at"], "person": row["person"], "events": {event["action"]: event["count"] for event in row["events"]}, "result": row["result"] or row["outcome"], "undone": row["undone"], "failed": row["failed"]} for row in info["incidents"][:15]],
        "accounts_with_team_permissions": info["powerful"], "issues": [f"{item['level']}: {item['en']}" for item in info["issues"]],
    }


async def apply(bot, guild, member, data: dict) -> None:
    patch, alerts = _split(data)
    try:
        if patch:
            await service.update(bot, guild, member, patch)
        if alerts:
            await service.update_alerts(guild, member, alerts)
    except store.AntinukeError as error:
        raise HTTPException(403 if error.code in ("not_allowed", "owner_only") else 400, "Anti-Nuke: " + error.en) from error


def verified(wanted: dict, saved: dict) -> bool:
    for key, value in wanted.items():
        if key == "areas":
            if any(saved["areas"][area][name] != part for area, change in value.items() for name, part in change.items()):
                return False
        elif key == "exceptions":
            if any(user in saved[key] if areas is None else sorted(saved[key].get(user, ())) != sorted(areas) for user, areas in value.items()):
                return False
        elif key == "trusted_people":
            if set(value) != set(saved[key]):
                return False
        elif key != "level" and saved[key] != value:
            return False
    return "level" not in wanted or "areas" in wanted or saved["level"] == wanted["level"]

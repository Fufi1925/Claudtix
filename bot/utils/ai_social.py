"""Social notifications for connected AIs, in the vocabulary of utils/ai_dashboard.py.

ai_dashboard checks session, server and Manage Server first. Every change
passes the same rules as in the dashboard.
"""
from __future__ import annotations

import asyncio

from fastapi import HTTPException

from utils import community_cards as cards, guild_modules, social_platforms as platforms, social_service as service, social_store as store

KINDS = tuple(dict.fromkeys(kind for platform in platforms.PLATFORMS for kind in platform.kinds))
LOOK = ("color", "footer", "image", "thumbnail", "embed", "autodel", "buttons")
CREATOR_FIELDS = {"platform", "creator", "channel", "ping_role", "events", "enabled", "remove", "reset", "include_words", "exclude_words", "minimum_interval", *LOOK}
SPECS = ("social_creators",)
FIELDS = {"enabled": "bool", "creators": "social_creators"}
HELP = {
    "about": "Announces new items of creators on YouTube, Twitch and TikTok. read lists creators, platforms with unavailable events, recent messages and problems",
    "creators": "List of patches, one per creator: {platform, creator, channel, ping_role, events, enabled, remove, reset, include_words, exclude_words, minimum_interval, "
                + ", ".join(LOOK) + "}. creator is a name, link or the id from read. A new creator needs platform youtube or twitch and channel. "
                "TikTok creators have to agree themselves through a link from the dashboard, existing ones can be changed here",
    "events": {"{event}": {"on": "bool", "channel": "own channel for this event or null", "title": "null default, empty hides it", "message": "null default"},
               "per platform": {platform.key: list(platform.kinds) for platform in platforms.PLATFORMS}},
    "buttons": f"Up to {store.MAX_BUTTONS} {{label, url}}. url is https or {{media.url}} or {{creator.url}}. null restores the default button, [] shows none",
    "image": "https link, {media.image}, {creator.avatar} or {server.icon}. Same for thumbnail",
    "words": "include_words sends only items whose title or category contains one of them, exclude_words skips them. Complete lists, [] clears",
    "minimum_interval": "Minutes between two messages of the same event, 0 to 1440",
    "reset": "true restores all texts, looks, filters and channels of the creator, chosen events stay", "placeholders": list(service.TOKENS),
}


def check(condition, message, status=400):
    if not condition:
        raise HTTPException(status, "Notifications: " + message)


def valid(spec, value) -> bool:
    name = lambda item: isinstance(item, str) and 0 < len(item.strip()) <= 300
    if not isinstance(value, list) or not 1 <= len(value) <= store.MAX_PER_GUILD or "@everyone" in str(value) or "@here" in str(value):
        return False
    for row in value:
        if not isinstance(row, dict) or row.keys() - CREATOR_FIELDS or not name(row.get("creator")):
            return False
        if row.get("platform", "youtube") not in platforms.BY_KEY or any(key in row and type(row[key]) is not bool for key in ("enabled", "remove", "reset")):
            return False
        if "channel" in row and not name(row["channel"]) or row.get("ping_role") is not None and not name(row["ping_role"]):
            return False
        events = row.get("events", {})
        if not isinstance(events, dict) or any(kind not in KINDS or not isinstance(event, dict) or not event or event.keys() - {"on", "channel", "title", "message"}
                                               or event.get("channel") is not None and not name(event["channel"]) for kind, event in events.items()):
            return False
        try:
            patch(row, {}, KINDS)
        except ValueError:
            return False
    return True


def patch(row: dict, events: dict, kinds) -> dict:
    """The fields of one creator as utils/social_store.py stores them."""
    result: dict = {"card": {key: row[key] for key in LOOK if key in row}}
    plain = {kind: {key: value for key, value in event.items() if key != "channel"} for kind, event in (row.get("events") or {}).items()}
    result["events"] = {kind: {**event, **({"channel": events[kind]} if kind in events else {})} for kind, event in plain.items()}
    for key, name in (("include_words", "include"), ("exclude_words", "exclude"), ("minimum_interval", "cooldown")):
        if key in row:
            result[name] = row[key]
    store.clean_config(result, kinds)
    return result


def _match(subs: list[dict], row: dict) -> list[dict]:
    wanted = row["creator"].strip().lower().rstrip("/")
    names = lambda sub: {str(sub["id"]), sub["source"]["title"].lower(), sub["source"]["handle"].lower(), sub["source"]["handle"].lstrip("@").lower(),
                         sub["source"]["url"].lower(), sub["source"]["external_id"].lower()}
    return [sub for sub in subs if row.get("platform", sub["source"]["platform"]) == sub["source"]["platform"] and ({wanted, wanted.lstrip("@")} & names(sub))]


async def resolve(guild, member, value: list[dict]) -> list[dict]:
    """Names become IDs, so the approval shows exactly what will be saved."""
    from api.routes.dashboard_ai import _unique
    from utils.ai_dashboard import channel_for
    subs = await asyncio.to_thread(store.subs, guild.id, platforms.kinds_of)
    visible = [channel for channel in guild.text_channels if channel.permissions_for(member).view_channel]

    def channel(name):
        found = name if name.isdecimal() and len(name) >= 17 else _unique(visible, name)
        channel_for(guild, member, found, send=True)
        return found
    result = []
    for row in value:
        row, hits = dict(row), _match(subs, row)
        check(len(hits) <= 1, "Name the platform, several creators match " + row["creator"], 422)
        if hits:
            row["id"], row["platform"] = hits[0]["id"], hits[0]["source"]["platform"]
        else:
            check(not row.get("remove") and not row.get("reset"), "Unknown creator " + row["creator"], 404)
            check(row.get("platform") in ("youtube", "twitch"), "New creators need platform youtube or twitch. TikTok is connected in the dashboard", 422)
            check("channel" in row, "New creators need a channel", 422)
        check(not set(row.get("events") or ()) - set(platforms.kinds_of(row["platform"])), "Event not available on " + row["platform"], 422)
        if "channel" in row:
            row["channel"] = channel(row["channel"])
        if row.get("events"):
            row["events"] = {kind: {**event, "channel": channel(event["channel"])} if event.get("channel") else event for kind, event in row["events"].items()}
        if row.get("ping_role"):
            roles = [role for role in guild.roles if not role.is_default()]
            row["ping_role"] = row["ping_role"] if row["ping_role"].isdecimal() and len(row["ping_role"]) >= 17 else _unique(roles, row["ping_role"])
            role = guild.get_role(int(row["ping_role"]))
            check(role is not None, "Unknown role", 404)
            check(role.mentionable or member.guild_permissions.mention_everyone, "Mention permission required", 403)
        result.append(row)
    return result


async def snapshot(bot, guild, member) -> dict:
    info = await service.overview(bot, guild)

    def visible(channel_id):
        channel = guild.get_channel(int(channel_id)) if channel_id else None
        return channel is None or channel.permissions_for(member).view_channel
    creators = []
    for entry in info["creators"]:
        warnings = [service.explain(entry["error"])[1]] if entry["error"] else []
        warnings += [channel["problem"] for channel in entry["channels"] if channel["problem"]] + ([entry["ping_problem"]] if entry["ping_problem"] else [])
        creators.append({
            "id": entry["id"], "platform": entry["platform"], "creator": entry["name"], "url": entry["url"], "enabled": entry["enabled"],
            "channel_id": entry["channel_id"] if visible(entry["channel_id"]) else None,
            "channel": next((channel["name"] for channel in entry["channels"] if channel["id"] == entry["channel_id"] and visible(channel["id"])), None),
            "ping_role": entry["card"]["ping_role"], "events": {kind: {**event, "channel": event["channel"] if visible(event["channel"]) else None} for kind, event in entry["events"].items()},
            **{key: entry["card"][key] for key in LOOK}, "include_words": entry["include"], "exclude_words": entry["exclude"], "minimum_interval": entry["cooldown"],
            "warnings": warnings, "events_without_access": entry["unavailable"]})
    enabled = await guild_modules.get_enabled(guild.id, "notify")
    return {"enabled": enabled, "module_enabled": enabled, "creators": creators, "maximum": info["max"], "stats": info["stats"], "default_texts": info["defaults"],
            "platforms": [{"platform": platform["key"], "available": platform["ready"], "events": {event["key"]: event["missing"] or "available" for event in platform["events"]}}
                          for platform in info["platforms"]],
            "recent": [{key: event[key] for key in ("platform", "creator", "kind", "title", "url", "status", "error", "at")} for event in info["events"][:10]]}


async def apply(bot, guild, member, data: dict) -> None:
    for row in data.get("creators") or ():
        kinds = platforms.kinds_of(row["platform"])
        events = {kind: event["channel"] for kind, event in (row.get("events") or {}).items() if "channel" in event}
        try:
            if row.get("remove"):
                check(await service.remove(bot, guild.id, row["id"]), "Creator was already removed", 409)
                continue
            change = patch(row, events, kinds)
            if "ping_role" in row:
                change["card"]["ping_role"] = row["ping_role"]
            if "id" not in row:
                await service.add(bot, guild, row["platform"], row["creator"], int(row["channel"]), change)
                continue
            change |= {key: row[key] for key in ("enabled", "reset") if key in row}
            if "channel" in row:
                change["channel_id"] = row["channel"]
            after = await asyncio.to_thread(store.change, guild.id, row["id"], change, platforms.kinds_of)
            if worker := service.engine(bot):
                worker.soon([after["source_id"]])
        except (store.SocialError, cards.CardError) as error:
            raise HTTPException(400, "Notifications: " + getattr(error, "en", "Invalid message settings")) from error


def verified(changes: dict, saved: dict) -> bool:
    """Whether the stored state really contains every requested change."""
    if "enabled" in changes and saved["enabled"] != changes["enabled"]:
        return False
    for row in changes.get("creators") or ():
        found = [entry for entry in saved["creators"] if str(row["id"]) == entry["id"]] if "id" in row else \
            [entry for entry in saved["creators"] if entry["platform"] == row["platform"] and entry["channel_id"] == row["channel"]]
        if row.get("remove"):
            if found:
                return False
            continue
        wanted = patch(row, {kind: event["channel"] for kind, event in (row.get("events") or {}).items() if "channel" in event}, platforms.kinds_of(row["platform"]))
        clean = store.clean_config(wanted, platforms.kinds_of(row["platform"]))
        flat = {**clean.get("card", {}), **{name: clean[key] for key, name in (("include", "include_words"), ("exclude", "exclude_words"), ("cooldown", "minimum_interval")) if key in clean},
                **({"ping_role": row["ping_role"] or None} if "ping_role" in row else {}), **({"channel_id": row["channel"]} if "channel" in row else {}),
                **({"enabled": row["enabled"]} if "enabled" in row else {})}
        if not any(all(entry[key] == value for key, value in flat.items())
                   and all(entry["events"][kind].get(key) == value for kind, event in clean.get("events", {}).items() for key, value in event.items()) for entry in found):
            return False
    return True

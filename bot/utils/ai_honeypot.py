"""The honeypot for connected AIs, in the vocabulary of utils/ai_dashboard.py.

ai_dashboard checks session, server and Manage Server before anything here runs.
Every change passes the same rules as in the dashboard.
"""
from fastapi import HTTPException

from api.db_manager import db_manager
from utils import honeypot as store, honeypot_service as service

#: AI field -> stored field
STORED = {"channel_id": "custom_channel_id", "action": "action", "timeout_minutes": "timeout_minutes",
          "delete_days": "delete_days", "message_title": "notice_title", "message_text": "notice_text",
          "exempt_roles": "whitelist_roles", "exempt_members": "whitelist_users", "protect_staff": "protect_staff",
          "notify_member": "notify_member", "log_channel_id": "log_channel_id", "notify_role_id": "ping_role_id"}
SPECS = ("role_list", "member_list", "honeypot_title", "honeypot_text")
FIELDS = {
    "enabled": "bool", "channel_id": "text_channel_or_null", "action": list(store.ACTIONS),
    "timeout_minutes": [1, store.MAX_TIMEOUT_MINUTES], "delete_days": [0, store.MAX_DELETE_DAYS],
    "message_title": "honeypot_title", "message_text": "honeypot_text",
    "exempt_roles": "role_list", "exempt_members": "member_list", "protect_staff": "bool", "notify_member": "bool",
    "log_channel_id": "text_channel_or_null", "notify_role_id": "role_or_null", "confirm_active_channel": "bool",
}
HELP = {
    "about": "One bait channel. Whoever writes there gets the action. Read first: issues lists what is wrong, stats and recent show what happened",
    "channel_id": "Existing channel as bait. null lets CloudTIX create and keep its own channel at the top. Never pick a channel members use",
    "confirm_active_channel": "Only after the user explicitly accepted that members who keep writing in this channel get the action",
    "action": "softban bans and unbans at once to clear messages. observe punishes nobody and is good for testing",
    "message_title": f"Up to {store.MAX_TITLE} characters. null uses the default in the server language",
    "message_text": f"Up to {store.MAX_TEXT} characters. null uses the default, which always names the current action",
    "exempt_roles": "Complete list of names or IDs, [] clears it. Same for exempt_members. Owner and bots are always exempt",
    "protect_staff": "true exempts everyone with a moderation permission",
    "actions": "update, send_panel sends the warning again, reset with changes.scope message or all restores defaults. Channel, switch and numbers stay",
}


def check(condition, message, status=400):
    if not condition:
        raise HTTPException(status, "Honeypot: " + message)


def valid(spec, value) -> bool:
    if spec in ("role_list", "member_list"):
        return (isinstance(value, list) and len(value) <= store.MAX_ROLES
                and all(isinstance(item, str) and 0 < len(item.strip()) <= 100 for item in value))
    limit = store.MAX_TITLE if spec == "honeypot_title" else store.MAX_TEXT
    return value is None or isinstance(value, str) and 0 < len(value.strip()) <= limit and "\x00" not in value


def resolve(guild, spec, values) -> list[str]:
    from api.routes.dashboard_ai import _unique
    options = [role for role in guild.roles if role.id != guild.id] if spec == "role_list" else guild.members
    result = []
    for value in values:
        if value.isdecimal() and len(value) >= 17:
            check(any(item.id == int(value) for item in options), "Unknown role or member " + value, 404)
            result.append(value)
        else:
            result.append(_unique(options, value))
    return list(dict.fromkeys(result))


async def _db():
    connection = await db_manager.get_connection(store.DB_PATH)
    await store.ensure_schema(connection)
    return connection


async def snapshot(guild, member) -> dict:
    """Settings in the words an AI uses to change them, plus checks and numbers."""
    db = await _db()
    settings = await store.get(db, guild.id)
    text = lambda value: str(value) if value else None  # noqa: E731
    channel = guild.get_channel(settings["channel_id"]) if settings["channel_id"] else None
    stats = await store.guild_statistics(db, guild.id)
    stats.pop("history")
    language = service.language(guild)
    return {
        "enabled": settings["enabled"], **{key: settings[stored] for key, stored in STORED.items()},
        "channel_id": text(settings["custom_channel_id"]), "log_channel_id": text(settings["log_channel_id"]),
        "notify_role_id": text(settings["ping_role_id"]),
        "exempt_roles": [str(role) for role in settings["whitelist_roles"]],
        "exempt_members": [str(user) for user in settings["whitelist_users"]],
        "active_channel": {"id": str(channel.id), "name": channel.name} if channel else None,
        "shown_message": service.notice(settings, language), "language": language, "stats": stats,
        "recent": [{"at": event["at"], "member_id": str(event["user_id"]), "name": event["name"],
                    "action": event["action"], "result": event["result"], "messages": event["messages"]}
                   for event in await store.events(db, guild.id, 10)],
        "issues": [f"{item['level']}: {item['en']}" for item in service.issues(guild, settings)],
    }


def prepare_action(args) -> dict:
    """Send the warning again, or restore defaults."""
    action, changes = args["action"], args.get("changes") or {}
    check(not args.keys() - {"module", "action", "changes"}, "Unexpected field")
    if action == "reset":
        check(isinstance(changes, dict) and set(changes) == {"scope"} and changes["scope"] in ("message", "all"),
              "Choose changes.scope message or all")
    else:
        check(changes == {}, "Save changes separately before sending")
    return dict(type="dashboard", module="honeypot", action=action, changes=dict(changes))


async def apply(bot, guild, member, op) -> dict:
    try:
        if op["action"] == "send_panel":
            settings = await service.renew(bot, guild)
            return {"url": f"https://discord.com/channels/{guild.id}/{settings['channel_id']}/{settings['message_id']}"}
        if op["action"] == "reset":
            await service.reset(bot, guild, op["changes"]["scope"])
            return {}
        changes = {STORED[key]: value for key, value in op["changes"].items() if key != "enabled"}
        confirmed = op.get("confirmed") is True
        enabled = op["changes"].get("enabled")
        # Off first, so a new setting never acts for a moment; on last, with everything in place.
        if enabled is False:
            await service.switch(bot, guild, False)
        if changes:
            await service.update(bot, guild, changes, confirmed=confirmed)
        if enabled is True:
            await service.switch(bot, guild, True, confirmed=confirmed)
        return {}
    except service.HoneypotError as problem:
        hint = " Ask the user, then send confirm_active_channel true." if problem.code in service.CONFIRMABLE else ""
        raise HTTPException(409 if hint else 400, "Honeypot: " + problem.en + hint) from problem

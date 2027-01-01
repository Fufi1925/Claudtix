"""What Discord says about a custom bot, before this server is switched to it."""
from __future__ import annotations

import httpx

API = "https://discord.com/api/v10"
ADMINISTRATOR = 1 << 3
INVITE_PERMISSIONS = ADMINISTRATOR

# Used by the modules. Administrator covers all of them.
PERMISSIONS = {
    "view_channel": 1 << 10, "send_messages": 1 << 11, "manage_messages": 1 << 13, "embed_links": 1 << 14,
    "attach_files": 1 << 15, "read_message_history": 1 << 16, "use_external_emojis": 1 << 18, "add_reactions": 1 << 6,
    "manage_channels": 1 << 4, "manage_roles": 1 << 28, "manage_nicknames": 1 << 27, "manage_webhooks": 1 << 29,
    "manage_guild": 1 << 5, "view_audit_log": 1 << 7, "create_instant_invite": 1 << 0,
    "kick_members": 1 << 1, "ban_members": 1 << 2, "moderate_members": 1 << 40,
    "connect": 1 << 20, "speak": 1 << 21, "mute_members": 1 << 22, "move_members": 1 << 24,
    "manage_threads": 1 << 34, "send_messages_in_threads": 1 << 38,
}
INTENTS = {"presence": 1 << 12 | 1 << 13, "server_members": 1 << 14 | 1 << 15, "message_content": 1 << 18 | 1 << 19}


class CheckError(Exception):
    """A predefined code for the dashboard. Never carries a response or token."""

    def __init__(self, code, status=400):
        super().__init__(code)
        self.code, self.status = code, status


def plausible(token):
    return isinstance(token, str) and 30 <= len(token) <= 256 and token.isascii() and not any(c.isspace() for c in token)


def invite_url(application_id, guild_id):
    return (f"https://discord.com/oauth2/authorize?client_id={application_id}&scope=bot%20applications.commands"
            f"&permissions={INVITE_PERMISSIONS}&guild_id={guild_id}&disable_guild_select=true")


async def _get(client, path, *, missing=None):
    response = await client.get(API + path)
    if response.status_code == 401:
        raise CheckError("invalid_token")
    if response.status_code == 429:
        raise CheckError("rate_limited", 429)
    if response.status_code in (403, 404) and missing:
        raise CheckError(missing)
    if response.status_code != 200:
        raise CheckError("discord_unavailable", 502)
    return response.json()


def _client(token):
    return httpx.AsyncClient(timeout=8, headers={"Authorization": "Bot " + token})


async def identify(token, main_id):
    """Whose token is this? Works before the bot is on any server."""
    if not plausible(token):
        raise CheckError("token_format")
    try:
        async with _client(token) as client:
            user = await _get(client, "/users/@me")
            if not user.get("bot"):
                raise CheckError("token_format")
            if str(user["id"]) == str(main_id):
                raise CheckError("main_bot_token")
            application = await _get(client, "/applications/@me")
    except (httpx.HTTPError, ValueError, KeyError):
        raise CheckError("discord_unavailable", 502) from None
    avatar = user.get("avatar")
    return {"id": str(user["id"]), "name": str(user.get("global_name") or user["username"])[:80],
            "avatar": f"https://cdn.discordapp.com/avatars/{user['id']}/{avatar}.png?size=128" if avatar else "",
            "flags": int(application.get("flags") or 0)}


def missing_intents(flags):
    return [name for name, bits in INTENTS.items() if not flags & bits]


def _verification_roles(settings, guild):
    ids = list(settings.get("verified_role_ids") or [])
    if settings.get("remove_unverified_role") and settings.get("unverified_role_id"):
        ids.append(settings["unverified_role_id"])
    return [guild.get_role(int(item)) for item in ids]


def check_main_bot(guild, settings):
    """Music and verification roles stay with the main bot."""
    if guild is None or guild.me is None:
        return [{"key": "main_bot", "state": "blocked"}]
    results = [{"key": "main_bot", "state": "ok"}]
    if not settings.get("enabled") or not settings.get("verified_role_ids"):
        return results + [{"key": "verify_roles", "state": "unused"}]
    roles = [role for role in _verification_roles(settings, guild) if role is not None]
    above = [role.name for role in roles if role >= guild.me.top_role]
    if not guild.me.guild_permissions.manage_roles:
        results.append({"key": "verify_roles", "state": "blocked", "reason": "permission"})
    elif above or not roles:
        results.append({"key": "verify_roles", "state": "blocked", "reason": "position" if above else "missing", "names": above[:5]})
    else:
        results.append({"key": "verify_roles", "state": "ok"})
    return results


async def check_custom_bot(token, guild_id, main_id, managed=()):
    """Fresh answers from Discord, each with the concrete thing that is missing."""
    user = await identify(token, main_id)
    results = [{"key": "token", "state": "ok"}]
    intents = missing_intents(user["flags"])
    results.append({"key": "intents", "state": "blocked" if intents else "ok", "names": intents})
    try:
        async with _client(token) as client:
            guild = await _get(client, f"/guilds/{guild_id}", missing="not_on_server")
            member = await _get(client, f"/guilds/{guild_id}/members/{user['id']}", missing="not_on_server")
    except CheckError as error:
        if error.code != "not_on_server":
            raise
        return user, results + [{"key": "membership", "state": "blocked"},
                                {"key": "permissions", "state": "waiting"}, {"key": "role_position", "state": "waiting"}]
    except (httpx.HTTPError, ValueError):
        raise CheckError("discord_unavailable", 502) from None
    results.append({"key": "membership", "state": "ok"})
    own = set(member.get("roles", [])) | {str(guild_id)}
    roles = {str(role["id"]): role for role in guild.get("roles", [])}
    permissions = 0
    for role_id in own:
        permissions |= int(roles.get(role_id, {}).get("permissions", 0))
    missing = [] if permissions & ADMINISTRATOR or str(guild.get("owner_id")) == user["id"] else [
        name for name, bit in PERMISSIONS.items() if not permissions & bit]
    results.append({"key": "permissions", "state": "blocked" if missing else "ok", "names": missing})
    # Roles the main bot handles today and the custom bot could not touch.
    top = max((roles[item]["position"] for item in own if item in roles), default=0)
    above = [role["name"] for role in sorted(roles.values(), key=lambda role: -role["position"])
             if str(role["id"]) in managed and role["position"] >= top and str(role["id"]) not in own]
    results.append({"key": "role_position", "state": "warning" if above else "ok", "names": above[:6], "count": len(above)})
    return user, results


def managed_roles(guild, custom_id):
    """Role IDs below the main bot's highest role, without bot and booster roles."""
    if guild is None or guild.me is None:
        return frozenset()
    return frozenset(str(role.id) for role in guild.roles if not role.managed and not role.is_default() and role < guild.me.top_role)


def passed(results):
    return all(item["state"] not in ("blocked", "waiting") for item in results)

"""The server settings tab for connected AIs, in the vocabulary of utils/ai_dashboard.py.

ai_dashboard checks session, server and Manage Server first. Every change
passes the same rules as in the dashboard.
"""
from __future__ import annotations

from fastapi import HTTPException

from utils import guild_settings as settings

SPECS = ("setting_color", "setting_commands", "setting_channel", "setting_role")
_BY_KIND = {"bool": "bool", "color": "setting_color", "channel": "setting_channel", "role": "setting_role", "text": "setting_commands"}
FIELDS = {s.key: list(s.choices) if s.kind == "choice" else [s.minimum, s.maximum] if s.kind == "number" else _BY_KIND[s.kind] for s in settings.SETTINGS}
HELP = {
    "about": "How CloudTIX behaves on this server. The command prefix and the language are in module setup",
    **{s.key: s.description for s in settings.SETTINGS},
    "defaults": settings.DEFAULTS,
    "disabled_commands": "Complete list of command names, separated by commas. Empty allows all commands again. A group name covers its subcommands",
    "embed_color": "Six hex digits such as 5865F2, empty for the CloudTIX grey. Cards designed by the server keep their own colour",
    "mod_log_channel": "Text channel name or ID, null for none. The module logging can record much more",
    "dj_role": "Role name or ID, null for everyone",
}


def valid(spec, value) -> bool:
    if spec in ("setting_channel", "setting_role"):
        return value is None or isinstance(value, str) and 0 < len(value.strip()) <= 100
    return isinstance(value, str) and len(value) <= (7 if spec == "setting_color" else 1000) and "@" not in value and "\x00" not in value


def resolve(guild, member, spec, value):
    """Names become IDs, so the approval shows exactly what will be saved."""
    from api.routes.dashboard_ai import _unique
    if spec == "setting_color" or spec == "setting_commands":
        try:
            key = "embed_color" if spec == "setting_color" else "disabled_commands"
            return settings.clean({key: value})[key]
        except settings.SettingError as error:
            raise HTTPException(400, "Settings: " + error.en) from error
    if value is None:
        return None
    if spec == "setting_role":
        roles = [role for role in guild.roles if not role.is_default() and not role.managed]
        return value if any(str(role.id) == value for role in roles) else _unique(roles, value)
    from utils.ai_dashboard import channel_for
    visible = [channel for channel in guild.text_channels if channel.permissions_for(member).view_channel]
    channel_id = value if any(str(channel.id) == value for channel in visible) else _unique(visible, value)
    channel_for(guild, member, channel_id, send=True)
    return channel_id


async def snapshot(bot, guild) -> dict:
    values = await settings.load(guild.id, force=True)
    problems = [settings.reference_problem(guild, key, values[key]) for key in ("mod_log_channel", "dj_role")]
    return {**values, "mod_log_channel": values["mod_log_channel"] or None, "dj_role": values["dj_role"] or None,
            "warnings": [found[1] for found in problems if found]}


async def apply(bot, guild, member, data: dict) -> None:
    from api.routes import guilds
    await guilds.patch_guild_behaviour(guild.id, dict(data, actor=str(member.id)), bot)

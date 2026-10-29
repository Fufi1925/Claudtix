"""Bot capability checks: Discord Administrator always satisfies every permission.

This does not authorize dashboard users and does not bypass role hierarchy,
server ownership or Discord API errors.
"""


def administrator(guild) -> bool:
    member = getattr(guild, "me", None)
    return bool(getattr(getattr(member, "guild_permissions", None), "administrator", False))


def allows(guild, *names: str, channel=None) -> bool:
    if administrator(guild):
        return True
    member = getattr(guild, "me", None)
    if member is None:
        return False
    permissions = channel.permissions_for(member) if channel is not None else member.guild_permissions
    return bool(getattr(permissions, "administrator", False) or all(getattr(permissions, name, False) for name in names))


def required(guild) -> list[str]:
    """The dashboard's invitation policy requests Administrator, not a checklist."""
    return [] if administrator(guild) else ["Administrator"]

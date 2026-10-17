"""Discord's sidebar and role hierarchy order for dashboard choices."""

from __future__ import annotations


def ordered_roles(guild):
    # Discord breaks equal role positions by ID: the older role is higher.
    return sorted(
        getattr(guild, "roles", ()) or (),
        key=lambda role: (
            bool(getattr(role, "is_default", lambda: False)()),
            -int(getattr(role, "position", 0)),
            int(role.id),
        ),
    )


def ordered_channels(guild, kind=None):
    """Uncategorized first, then each category with its text/voice channels."""
    if callable(getattr(guild, "by_category", None)):
        result = []
        for category, channels in guild.by_category():
            if category is not None:
                result.append(category)
            result.extend(channels)
    else:

        def key(channel):
            category = getattr(channel, "category", None)
            typ = int(getattr(getattr(channel, "type", None), "value", -1))
            return (
                int(getattr(category, "position", -1)) if category else -1,
                int(getattr(category, "id", 0)) if category else 0,
                2 if typ in {2, 13} else 0,
                int(getattr(channel, "position", 0)),
                int(channel.id),
            )

        result = sorted(getattr(guild, "channels", ()) or (), key=key)
    if kind:
        allowed = {int(item.id) for item in getattr(guild, kind, ()) or ()}
        result = [item for item in result if int(item.id) in allowed]
    return result


def channel_options(guild, kind=None):
    result = []
    for order, channel in enumerate(ordered_channels(guild)):
        category = getattr(channel, "category", None)
        if kind and channel not in (getattr(guild, kind, ()) or ()):
            continue
        result.append(
            {
                "id": str(channel.id),
                "name": channel.name,
                "type": str(getattr(channel.type, "value", channel.type)),
                "position": int(getattr(channel, "position", 0)),
                "discord_order": order,
                "category_id": str(category.id) if category else None,
                "category_name": category.name if category else None,
                "category_position": int(category.position) if category else -1,
            }
        )
    return result

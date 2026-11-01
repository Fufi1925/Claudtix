"""Caller authority for configured bot owners, without changing Discord members.

Only OWNER_IDS confer this authority. Bot permission checks and Discord's own
role hierarchy remain in force; ADMIN_IDS and application teams do not qualify.
"""
from functools import wraps

import discord
from discord.ext import commands


def is_owner_actor(actor):
    from utils.config import OWNER_IDS
    return getattr(actor, "id", None) in OWNER_IDS


def actor_permissions(actor):
    return discord.Permissions.all() if is_owner_actor(actor) else actor.guild_permissions


def install():
    """Wrap user-authority factories before loading cogs, leaving bot checks alone."""
    for namespace, check in ((commands, commands.check),
                             (discord.app_commands.checks, discord.app_commands.check)):
        for name in ("has_permissions", "has_guild_permissions", "has_role", "has_any_role"):
            original = getattr(namespace, name, None)
            if original is None:
                continue
            if getattr(original, "_cloudtix_owner_authority", False):
                continue

            def factory(*args, _original=original, _check=check, **kwargs):
                decorated = _original(*args, **kwargs)
                predicate = getattr(decorated, "predicate", None)
                if predicate is None:
                    async def probe(interaction):
                        pass
                    predicate = decorated(probe).__discord_app_commands_checks__[-1]

                async def permitted(ctx):
                    actor = getattr(ctx, "author", None) or getattr(ctx, "user", None)
                    if is_owner_actor(actor):
                        return True
                    return await discord.utils.maybe_coroutine(predicate, ctx)

                return _check(permitted)

            wrapped = wraps(original)(factory)
            wrapped._cloudtix_owner_authority = True
            setattr(namespace, name, wrapped)

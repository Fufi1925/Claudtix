"""One guild, one actor, including background jobs and persistent UI dispatch."""
from __future__ import annotations

from contextlib import contextmanager
from contextvars import ContextVar

import discord
from utils import custom_bots as store

_migration = ContextVar("custom_bot_migration", default=False)
_oauth_control = ContextVar("custom_bot_oauth_control", default=False)


def central_oauth():
    return _oauth_control.get()


@contextmanager
def oauth_control_access():
    """Discord guilds.join grants belong to the central OAuth application's bot."""
    token = _oauth_control.set(True)
    try:
        yield
    finally:
        _oauth_control.reset(token)


@contextmanager
def migration_access():
    token = _migration.set(True)
    try:
        yield
    finally:
        _migration.reset(token)


class InactiveGuild(discord.ClientException):
    """A different hosted bot is responsible for this server."""


def event_guild(args):
    for arg in args:
        gid = getattr(arg, "guild_id", None) or getattr(getattr(arg, "guild", None), "id", None)
        if gid:
            return int(gid)
        if isinstance(arg, discord.Guild):
            return arg.id
    return None


def sees_every_server():
    """Central OAuth work and central pages read servers of any bot."""
    from utils import bot_duties
    return not store.WORKER and (central_oauth() or bot_duties.fleet_view())


def install_http_guard(bot):
    """Stop old jobs that retained Guild/Channel objects during a switch."""
    original = bot.http.request

    async def request(route, **kwargs):
        # Route identifiers are supplied by discord.py, never by a URL parser.
        gid = getattr(route, "guild_id", None)
        cid = getattr(route, "channel_id", None)
        if cid and not gid:
            channel = bot._connection.get_channel(int(cid))
            gid = getattr(getattr(channel, "guild", None), "id", None)
            gid = gid or getattr(bot, "custom_channel_guilds", {}).get(int(cid))
        if gid and not _migration.get() and not central_oauth() and not await store.owns_async(gid, getattr(bot.user, "id", None)):
            registration = route.path.startswith("/applications/") and "/commands" in route.path
            if store.WORKER and str(gid) == str(store.WORKER_GUILD) and registration:
                return await original(route, **kwargs)
            # Reads are allowed for primary fleet metadata and panel handover.
            # Custom workers cannot read another server either.
            if store.WORKER or route.method not in ("GET", "HEAD"):
                raise InactiveGuild("This server is handled by another bot.")
        return await original(route, **kwargs)

    bot.http.request = request

"""One server language for gateway events, interactions and Discord transports."""
from contextvars import ContextVar
import asyncio
import functools
import json
import time

import discord

from utils import guild_i18n, guild_locale
from utils.custom_bot_scope import event_guild
from utils.task_lifecycle import retain_current_task

_protected = ContextVar("cloudtix_protected_copy", default=frozenset())
_installed = False
_adapter_installed = False
_followups = {}
_channels = {}
_refreshing = {}
_refresh_requested = {}


def refresh_existing(bot, guild_id):
    """Queue existing bot panels; saving setup never waits for Discord edits."""
    _refresh_requested[guild_id] = _refresh_requested.get(guild_id, 0) + 1
    if guild_id in _refreshing and not _refreshing[guild_id].done(): return
    async def refresh():
        import aiosqlite
        import logging
        from utils import panel_emojis
        try:
            while True:
                revision = _refresh_requested[guild_id]
                async with aiosqlite.connect(panel_emojis.DB, timeout=10) as db:
                    await panel_emojis.schema(db)
                    await db.execute("UPDATE panel_refs SET revision='',retry_at=0 WHERE guild_id=?", (str(guild_id),))
                    await db.commit()
                for _ in range(10):
                    if await panel_emojis.refresh_panels(bot, guild_id=guild_id) < 100: break
                if revision == _refresh_requested[guild_id]: break
        except Exception as error:
            logging.getLogger(__name__).warning("Server-language panel refresh will retry (%s)", type(error).__name__)
    task = asyncio.create_task(refresh(), name=f"guild-language-panels-{guild_id}")
    _refreshing[guild_id] = task
    task.add_done_callback(lambda finished: _refreshing.pop(guild_id, None) if _refreshing.get(guild_id) is finished else None)


def _guild(destination):
    gid = getattr(destination, "guild_id", None) or getattr(destination, "extras", {}).get("cloudtix_support_guild") or getattr(getattr(destination, "guild", None), "id", None)
    if gid:
        cid = getattr(destination, "channel_id", None) or getattr(destination, "id", None)
        if cid: _channels[int(cid)] = int(gid)
    return int(gid) if gid else guild_locale.current_guild()


def _register(interaction):
    gid = _guild(interaction)
    if gid:
        now = time.monotonic()
        for token in [key for key, entry in _followups.items() if entry[1] < now]: _followups.pop(token, None)
        _followups[interaction.token] = (gid, now + 900)
    return gid


def _followup_guild(token):
    entry = _followups.get(token)
    if entry and entry[1] > time.monotonic():
        return entry[0]
    _followups.pop(token, None)
    return None


def _webhook_guild(webhook):
    # A deferred reply belongs to its interaction, even inside another job's
    # context. Incoming webhook objects often have no cached guild object.
    return getattr(webhook, "guild_id", None) or _followup_guild(webhook.token) or _guild(webhook)


def _copy(kwargs):
    protected = set(_protected.get())
    protected.update(guild_i18n.protect(kwargs.get("view")))
    if kwargs.get("_university_dm_custom_copy"):
        def collect(value):
            if isinstance(value, str): protected.add(value)
            elif isinstance(value, dict):
                for part in value.values(): collect(part)
            elif isinstance(value, (tuple, list)):
                for part in value: collect(part)
            elif isinstance(value, discord.Embed): collect(value.to_dict())
        for key in ("content", "embed", "embeds"): collect(kwargs.get(key))
    return frozenset(protected)


def transform(route, kwargs, *, bot=None):
    """All JSON and multipart message sends/edits, including webhook callbacks."""
    if route.method not in ("POST", "PATCH") or not (any(part in route.path for part in ("/messages", "/callback")) or route.path.startswith("/webhooks/")):
        return kwargs
    gid = getattr(route, "guild_id", None) or _followup_guild(getattr(route, "webhook_token", None)) or guild_locale.current_guild()
    cid = getattr(route, "channel_id", None)
    if cid:
        channel = bot._connection.get_channel(int(cid)) if bot is not None else None
        gid = getattr(getattr(channel, "guild", None), "id", None) or _channels.get(int(cid)) or gid
    if not gid:
        return kwargs
    language = guild_locale.language(gid)
    kwargs = dict(kwargs)
    for key in ("json", "payload"):
        if isinstance(kwargs.get(key), dict): kwargs[key] = guild_i18n.payload(kwargs[key], language, _protected.get())
    for key in ("form", "multipart"):
        if kwargs.get(key):
            kwargs[key] = [dict(part, value=json.dumps(guild_i18n.payload(json.loads(part["value"]), language, _protected.get())))
                           if part.get("name") == "payload_json" else part for part in kwargs[key]]
    return kwargs


def install(bot):
    global _installed, _adapter_installed
    if not getattr(bot, "_cloudtix_guild_language", False):
        bot._cloudtix_guild_language = True
        original_event = bot._run_event
        async def run_event(coro, event_name, *args, **kwargs):
            with retain_current_task(), guild_locale.scope(event_guild(args)):
                return await original_event(coro, event_name, *args, **kwargs)
        bot._run_event = run_event
        original_request = bot.http.request
        async def request(route, **kwargs):
            from utils import advertising_banner, discord_updates
            kwargs = transform(route, kwargs, bot=bot)
            channel_id = getattr(route, "channel_id", None)
            channel = bot._connection.get_channel(int(channel_id)) if channel_id and hasattr(bot, "_connection") else None
            gid = getattr(route, "guild_id", None) or getattr(getattr(channel, "guild", None), "id", None) or guild_locale.current_guild()
            async def send():
                return await advertising_banner.request(original_request, route, guild_id=gid, **kwargs)
            with retain_current_task():
                if route.method == "PATCH" and route.path == "/channels/{channel_id}/messages/{message_id}" and channel_id:
                    async with discord_updates.message_update(channel_id):
                        return await send()
                return await send()
        bot.http.request = request

    if not _adapter_installed:
        from discord.webhook.async_ import async_context
        adapter = async_context.get()
        original_adapter = adapter.request
        async def adapter_request(route, *args, **kwargs):
            from utils import advertising_banner
            async def send(target, **packet):
                return await original_adapter(target, *args, **packet)
            with retain_current_task():
                return await advertising_banner.request(send, route, guild_id=guild_locale.current_guild(), **transform(route, kwargs))
        adapter.request = adapter_request
        _adapter_installed = True

    if _installed: return
    _installed = True

    def patch(cls, name, resolve):
        original = getattr(cls, name)
        @functools.wraps(original)
        async def wrapped(self, *args, **kwargs):
            gid = getattr(kwargs.get("view"), "_cloudtix_guild_id", None) or resolve(self, args)
            with retain_current_task(), guild_locale.scope(gid):
                marker = _protected.set(_copy(kwargs))
                closing = False
                try:
                    return await original(self, *args, **kwargs)
                except GeneratorExit:
                    closing = True
                    raise
                finally:
                    try:
                        _protected.reset(marker)
                    except ValueError:
                        if not closing:
                            raise
        setattr(cls, name, wrapped)

    patch(discord.abc.Messageable, "send", lambda self, _: _guild(self))
    patch(discord.Message, "edit", lambda self, _: _guild(self.channel))
    for name in ("send_message", "edit_message", "defer", "send_modal"):
        patch(discord.InteractionResponse, name, lambda self, _: _register(self._parent))
    patch(discord.Interaction, "edit_original_response", lambda self, _: _register(self))
    for name in ("send", "edit_message"):
        patch(discord.Webhook, name, lambda self, _: _webhook_guild(self))
    # Discord schedules slash/context-menu commands separately from gateway
    # events. Keep preparation, deferred followups and error handlers in the
    # server's scope, including tasks created by the command itself.
    from discord.app_commands import CommandTree
    from discord.ext.commands.bot import BotBase
    for name in ("_call", "_dispatch_error"):
        patch(CommandTree, name, lambda self, args: _register(args[0]))
    patch(BotBase, "invoke", lambda self, args: _guild(args[0]))
    # Persistent component callbacks run before on_interaction dispatch.
    patch(discord.ui.View, "_scheduled_task", lambda self, args: _register(args[1]))
    patch(discord.ui.LayoutView, "_scheduled_task", lambda self, args: _register(args[1]))
    patch(discord.ui.Modal, "_scheduled_task", lambda self, args: _register(args[0]))

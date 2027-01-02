"""One server language for gateway events, interactions and Discord transports."""
from contextlib import nullcontext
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
_interaction_tokens = {}
_interaction_messages = {}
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
    now = time.monotonic()
    for token in [key for key, expires in _interaction_tokens.items() if expires < now]:
        _interaction_tokens.pop(token, None)
        _interaction_messages.pop(token, None)
    _interaction_tokens[interaction.token] = now + 900
    message = getattr(interaction, "message", None)
    if isinstance(message, discord.Message) and interaction.token not in _interaction_messages:
        _interaction_messages[interaction.token] = (message.id, {
            "flags": message.flags.value, "content": message.content,
            "embeds": [embed.to_dict() for embed in message.embeds],
            "components": [component.to_dict() for component in message.components]})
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


def _message_copy(value, language):
    import copy
    return guild_i18n.payload(value, language, _protected.get()) if language else copy.deepcopy(value)


def _is_message(route):
    return route.method in ("POST", "PATCH") and (any(part in route.path for part in ("/messages", "/callback")) or route.path.startswith("/webhooks/"))


async def _style(route, kwargs, *, dm, fetch=None, guild_id=None):
    """Turn classic messages into Components V2. Returns the packet and a finisher."""
    from utils import message_style as style
    nothing = lambda result: None
    if not _is_message(route) or route.path.endswith("/crosspost") or style.mode() == "raw":
        return kwargs, nothing
    token = getattr(route, "webhook_token", None)
    callback = "/callback" in route.path
    if route.path.startswith("/webhooks/") and _followup_guild(token) is None and token not in _interaction_tokens:
        return kwargs, nothing  # Real webhooks speak with their own name.
    slot, body = None, None
    for key in ("json", "payload"):
        if isinstance(kwargs.get(key), dict):
            slot, body = key, kwargs[key]
    for key in ("form", "multipart"):
        for part in kwargs.get(key) or []:
            if part.get("name") == "payload_json":
                slot, body = key, json.loads(part["value"])
    if body is None:
        return kwargs, nothing
    message = body
    edit = route.method == "PATCH"
    if callback:
        if body.get("type") not in (4, 7) or not isinstance(body.get("data"), dict):
            return kwargs, nothing
        edit, message = body["type"] == 7, body["data"]
    mid = str(getattr(route, "message_id", None) or "") or None
    if mid is None and edit and not callback:
        found = route.url.rsplit("/", 1)[-1].split("?")[0]
        mid = found if found.isdigit() else None
    original = "@" + token if token else None
    source = _interaction_messages.get(token)
    if callback:
        # Editing through a button changes the message below that button.
        original = "@" + str(getattr(route, "webhook_token", None) or route.url.rsplit("/", 2)[-2])
        source = _interaction_messages.get(original[1:])
        mid = str(source[0]) if edit and source else None
    state = style.recall(mid) if mid else style.recall(original) if edit else None
    if style.missing_parts(message, edit=edit) and state is None:
        live = source[1] if source and (callback or mid is None or mid == str(source[0])) else None
        if live is None and mid and fetch is not None:
            try:
                live = await fetch(mid)
            except discord.HTTPException:
                live = None
        if live:
            state = style.merge_live(message, style.live_state(live))
    from utils import guild_settings
    converted, classic = style.convert(message, edit=edit, state=state, dm=dm, look=guild_settings.message_look(guild_id))
    packet = dict(kwargs)
    wire = dict(body, data=converted) if callback else converted
    if slot in ("json", "payload"):
        packet[slot] = wire
    else:
        packet[slot] = [dict(part, value=json.dumps(wire)) if part.get("name") == "payload_json" else part for part in kwargs[slot]]

    def finish(result):
        answer = result
        if isinstance(result, dict) and isinstance(result.get("resource"), dict):
            answer = result["resource"].get("message") or {}
        known = str(answer.get("id") or "") if isinstance(answer, dict) and "channel_id" in answer else ""
        keys = {known or mid} | ({original} if original and (callback and not edit or mid is None) else set())
        for key in keys - {None, ""}:
            if classic is None:
                if edit:
                    style.forget(key)
            else:
                style.remember(key, classic)
        if classic is not None and known:
            # Code that extends its own answer still reads the classic parts.
            answer["content"] = answer.get("content") or str(classic.get("content") or "")
            answer["embeds"] = answer.get("embeds") or classic.get("embeds") or []
    return packet, finish


def transform(route, kwargs, *, bot=None):
    """All JSON and multipart message sends/edits, including webhook callbacks."""
    if not _is_message(route):
        return kwargs
    gid = getattr(route, "guild_id", None) or _followup_guild(getattr(route, "webhook_token", None)) or guild_locale.current_guild()
    cid = getattr(route, "channel_id", None)
    if cid:
        channel = bot._connection.get_channel(int(cid)) if bot is not None else None
        gid = getattr(getattr(channel, "guild", None), "id", None) or _channels.get(int(cid)) or gid
    language = guild_locale.language(gid) if gid else None
    kwargs = dict(kwargs)
    for key in ("json", "payload"):
        if isinstance(kwargs.get(key), dict): kwargs[key] = _message_copy(kwargs[key], language)
    for key in ("form", "multipart"):
        if kwargs.get(key):
            kwargs[key] = [dict(part, value=json.dumps(_message_copy(json.loads(part["value"]), language)))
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
            async def fetch(message_id):
                from discord.http import Route
                return await original_request(Route("GET", "/channels/{channel_id}/messages/{message_id}",
                                                    channel_id=channel_id, message_id=message_id))
            private = isinstance(channel, discord.abc.PrivateChannel) or not gid
            kwargs, finish = await _style(route, kwargs, dm=private, fetch=fetch if channel_id else None, guild_id=gid)
            async def send():
                result = await advertising_banner.request(original_request, route, guild_id=gid, **kwargs)
                finish(result)
                return result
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
                gid = _followup_guild(getattr(route, "webhook_token", None)) or guild_locale.current_guild()
                packet, finish = await _style(route, transform(route, kwargs), dm=not gid, guild_id=gid)
                result = await advertising_banner.request(send, route, guild_id=guild_locale.current_guild(), **packet)
                finish(result)
                return result
        adapter.request = adapter_request
        _adapter_installed = True

    if _installed: return
    _installed = True

    def patch(cls, name, resolve):
        original = getattr(cls, name)
        @functools.wraps(original)
        async def wrapped(self, *args, **kwargs):
            gid = getattr(kwargs.get("view"), "_cloudtix_guild_id", None) or resolve(self, args)
            from utils import message_style
            own = kwargs.get("_university_dm_custom_copy") or getattr(kwargs.get("view"), "_cloudtix_own_design", False)
            with retain_current_task(), guild_locale.scope(gid), message_style.own_design() if own else nullcontext():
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

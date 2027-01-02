"""Private Components V2 responses for expired panels and disabled modules.

Wrap this bot's ViewStore, rather than discord.py globally. Registered views,
dynamic items and restart-safe listener panels keep their original dispatch.
"""
from __future__ import annotations

import asyncio
import re

import discord

from utils import guild_modules
from utils.panels import StatusCard
from utils.support_case_views import CASE_BUTTON_PATTERN


def disabled_card(module: str, user=None) -> StatusCard:
    label = module.replace("-", " ").title()
    permissions = getattr(user, "guild_permissions", None)
    administrator = bool(permissions and (permissions.administrator or permissions.manage_guild))
    guidance = ("Please enable this module in the **dashboard**, then try again." if administrator else
                "Ask a server administrator to enable this module in the **dashboard**, then try again. "
                "It may have been disabled intentionally by your server's staff.")
    return StatusCard("Module disabled", f"Hey! **{label}** is disabled on this server.\n" + guidance,
                      tone="warning")


async def notify(interaction, module: str | None = None, *, delay: float = 0) -> None:
    if delay:
        await asyncio.sleep(delay)
    if interaction.response.is_done():
        return
    view = disabled_card(module, getattr(interaction, "user", None)) if module else StatusCard(
        "Panel expired", "Hey! This panel has expired. Please refresh it or send the panel again, then try again.",
        tone="warning",
    )
    try:
        await interaction.response.send_message(view=view, ephemeral=True,
                                                allowed_mentions=discord.AllowedMentions.none())
    except (discord.HTTPException, discord.InteractionResponded):
        # A parallel handler may have acknowledged it, or Discord's token may
        # already have expired. Neither case should produce another error.
        return


def listener_module(custom_id: str) -> str | None:
    """Known persistent listener and dynamic IDs, including reload fallbacks."""
    if custom_id == "selfroles_pick" or custom_id.startswith(("rolepick:", "rolemine:")):
        return "reactionroles"
    if re.fullmatch(CASE_BUTTON_PATTERN, custom_id):
        return "supportqueue"
    if custom_id.startswith("giveaway_join_"):
        return "giveaways"
    if custom_id.startswith(("app_accept_", "app_deny_")):
        return "applications"
    if custom_id.startswith(("create_ticket_", "ticket_rating_", "ticket_tool_")) or custom_id in {
        "t_lock", "t_unlock", "t_claim", "t_close", "t_unclaim", "t_request", "t_confirm", "t_cancel", "t_tools", "c_reopen", "c_delete",
    }:
        return "tickets"
    return None


async def other_bot(interaction, bot):
    """Answer privately when this server's custom bot runs the command or panel."""
    from utils import custom_bots, guild_locale
    partner = custom_bots.active_bot(interaction.guild_id)
    german = guild_locale.language(interaction.guild_id) == "de"
    name = f"<@{partner}>" if partner else ("dem eigenen Bot" if german else "the custom bot")
    if interaction.type is discord.InteractionType.autocomplete:
        return
    if interaction.type is discord.InteractionType.application_command:
        title = "Anderer Bot zuständig" if german else "Another bot handles this"
        text = (f"Auf diesem Server laufen Befehle über {name}. Wähle denselben Befehl im Menü unter diesem Bot."
                if german else f"Commands on this server run through {name}. Pick the same command under that bot in the menu.")
    else:
        title = "Panel nicht mehr aktiv" if german else "This panel is no longer active"
        text = (f"Diesen Server betreut jetzt {name}. Nutze das aktuelle Panel dieses Bots."
                if german else f"This server is now handled by {name}. Use that bot's current panel.")
    if interaction.response.is_done():
        return
    try:
        await interaction.response.send_message(view=StatusCard(title, text, tone="info"), ephemeral=True,
                                                allowed_mentions=discord.AllowedMentions.none())
    except (discord.HTTPException, discord.InteractionResponded):
        pass


def install(bot) -> None:
    store = bot._connection._view_store
    if getattr(store, "_university_notices_installed", False):
        return
    original_view = store.dispatch_view
    original_modal = store.dispatch_modal

    def schedule(interaction, module=None, *, delay=0):
        store.add_task(asyncio.create_task(notify(interaction, module, delay=delay)))

    def blocked(interaction, module):
        if module and not guild_modules.is_enabled(interaction.guild_id, module):
            interaction.extras["university_module_blocked"] = True
            schedule(interaction, module)
            return True
        return False

    async def support_reload(interaction):
        cog = bot.get_cog("SupportQueue")
        if cog:
            await cog.handle_case_interaction(interaction)
        elif not interaction.response.is_done():
            try:
                await interaction.response.send_message(view=StatusCard(
                    "Support is starting", "Please try again in a moment.", tone="info"), ephemeral=True)
            except (discord.HTTPException, discord.InteractionResponded):
                pass

    def dispatch_view(component_type, custom_id, interaction):
        message_id = getattr(interaction.message, "id", None)
        key = (component_type, custom_id)
        item = store._views.get(message_id, {}).get(key) or store._views.get(None, {}).get(key)
        dynamic = [cls for pattern, cls in store._dynamic_items.items() if pattern.fullmatch(custom_id)]
        module = listener_module(custom_id)
        if item is not None:
            module = (getattr(item, "_university_module", None)
                      or getattr(item.view, "_university_module", None)
                      or guild_modules.module_for_callable(item.callback)
                      or guild_modules.module_for_callable(type(item.view)) or module)
        if dynamic:
            module = guild_modules.module_for_callable(dynamic[0]) or module
        if blocked(interaction, module):
            return
        if item is not None and not dynamic and (item.view is None or item.view.is_finished()):
            schedule(interaction)
            return
        if item is not None or dynamic:
            return original_view(component_type, custom_id, interaction)
        if re.fullmatch(CASE_BUTTON_PATTERN, custom_id):
            # Dynamic registrations can briefly disappear during a cog reload.
            # These database-backed IDs remain valid, including old message IDs.
            from utils import custom_bots
            if interaction.guild_id and not custom_bots.owns(interaction.guild_id, bot.user.id):
                return
            message = getattr(interaction, "message", None)
            if message is not None and message.author.id == bot.user.id:
                store.add_task(asyncio.create_task(support_reload(interaction)))
                return
        durable = re.fullmatch(r"cloudtix:custom:([a-f0-9]{24}):([bs]):([a-f0-9]{16})", custom_id)
        if durable:
            # During a cog reload the DynamicItem classes may briefly be
            # absent. Keep durable controls recoverable instead of calling
            # them expired; the resolver also handles the loading state.
            from utils.custom_command_panels import dispatch_dynamic
            store.add_task(asyncio.create_task(dispatch_dynamic(interaction, durable[1],
                "buttons" if durable[2] == "b" else "selects", durable[3])))
            return
        # Old custom-command components used random IDs and were not persisted.
        # A working view/dynamic handler above always wins. For unregistered
        # own messages, let the custom service try a verified in-place recovery.
        custom = getattr(bot, "get_cog", lambda _: None)("CustomCommandsService")
        message = getattr(interaction, "message", None)
        if (custom is not None and interaction.guild_id in custom._commands
                and re.fullmatch(r"[a-f0-9]{32}", custom_id)
                and message is not None and message.author.id == bot.user.id):
            store.add_task(asyncio.create_task(custom.panels.recover_on_click(interaction)))
            return
        listeners = bot.extra_events.get("on_interaction", [])
        if module and any(guild_modules.module_for_callable(callback) == module for callback in listeners):
            # Let the existing listener recover its persistent panel first.
            schedule(interaction, delay=2)
        else:
            schedule(interaction)

    def dispatch_modal(custom_id, interaction, *args, **kwargs):
        modal = store._modals.get(custom_id)
        if modal is None:
            schedule(interaction)
            return
        module = guild_modules.module_for_callable(type(modal))
        if not blocked(interaction, module):
            original_modal(custom_id, interaction, *args, **kwargs)

    store.dispatch_view = dispatch_view
    store.dispatch_modal = dispatch_modal
    store._university_notices_installed = True

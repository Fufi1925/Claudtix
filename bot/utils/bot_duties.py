"""Which bot acts for a server. Every module, command and API route asks here.

A server without an active custom bot is handled by the main bot alone. With an
active custom bot, that bot does the regular work. The main bot stays and keeps
two duties: music, and the roles members receive after verification.

New modules are regular work and need no entry. Only a module that belongs to
the main bot is listed in ``MODULE_DUTIES``. New API areas with a server ID go
into exactly one of the three route sets, ``test_bot_duties.py`` checks that.
"""
from __future__ import annotations

from contextlib import contextmanager
from contextvars import ContextVar

REGULAR = "regular"
MUSIC = "music"
VERIFY_ROLE = "verify-role"
MAIN_DUTIES = frozenset({MUSIC, VERIFY_ROLE})

MODULE_DUTIES = {"music": MUSIC}

# /<area>/<guild_id>/... is answered by the bot that handles the server.
API_SERVER = frozenset((
    "guilds", "actions", "guild-access", "servertools", "server-stats", "tickets", "applications",
    "teamupdate", "teamlist", "commands", "leveling", "vanity", "anonchat", "compose", "nukealert",
    "perks", "extras", "voice", "voice-stats", "verify", "automod", "logging", "antinuke", "giveaways", "todo",
    "supportqueue", "honeypot", "design", "backup", "team-tools", "shift-tools", "operations", "absences",
    "rp-assistant", "case-menu", "nicknames", "discord-control", "moderation", "claudex", "templates", "speedrun",
    "support-ai", "dashboard-ai",
))
# The main bot answers, also while a custom bot is active.
API_MAIN = {"music": MUSIC, "personal-voice": MUSIC}
# Accounts, billing, support and fleet administration. Never custom bot work.
API_CENTRAL = frozenset((
    "admin", "premium", "support", "support-operations", "servers", "custom-bot", "partnerships", "social",
))

_duty: ContextVar[str] = ContextVar("cloudtix_bot_duty", default=REGULAR)
_fleet_view: ContextVar[bool] = ContextVar("cloudtix_fleet_view", default=False)


def current() -> str:
    return _duty.get()


def enter(duty: str) -> None:
    """Set the duty for the rest of the running task."""
    _duty.set(duty)


@contextmanager
def scope(duty: str):
    marker = _duty.set(duty)
    try:
        yield
    finally:
        try:
            _duty.reset(marker)
        except ValueError:
            pass  # A cancelled generator can be closed from another context.


def fleet_view() -> bool:
    return _fleet_view.get()


@contextmanager
def all_servers():
    """Let central pages read every server. The HTTP guard still blocks writes."""
    marker = _fleet_view.set(True)
    try:
        yield
    finally:
        _fleet_view.reset(marker)


def for_module(module: str | None) -> str:
    return MODULE_DUTIES.get(str(module or ""), REGULAR)


def for_callable(callback) -> str:
    from utils import guild_modules
    return for_module(guild_modules.module_for_callable(callback))


def for_command(command) -> str:
    """Prefix, hybrid, slash and context-menu commands."""
    from utils import guild_modules
    return for_module(guild_modules.command_module(command)) if command is not None else REGULAR


def for_event(callback, args) -> str:
    """A command's own events follow the command, other events their listener."""
    for value in args:
        command = getattr(value, "command", None)
        if command is not None and getattr(value, "message", None) is not None:
            return for_command(command)
    return for_callable(callback)


def for_component(store, component_type, custom_id, interaction) -> str:
    """Buttons and menus belong to the module that built their view."""
    message_id = getattr(getattr(interaction, "message", None), "id", None)
    key = (component_type, custom_id)
    item = store._views.get(message_id, {}).get(key) or store._views.get(None, {}).get(key)
    view = getattr(item, "view", None)
    return for_callable(type(view)) if view is not None else REGULAR


def responsible(guild_id, bot_id=None, duty: str | None = None) -> bool:
    """Whether this process acts for the server. ``duty`` defaults to the running one."""
    from utils import custom_bots
    with scope(duty) if duty is not None else _unchanged():
        return custom_bots.owns(guild_id, bot_id)


@contextmanager
def _unchanged():
    yield


def handled_elsewhere(guild_id, bot=None) -> bool:
    """True while another bot of this installation handles the server.

    Background jobs use it before they treat an unknown server as left.
    """
    return not responsible(guild_id, getattr(getattr(bot, "user", None), "id", None))


def api_duty(area: str) -> str:
    return API_MAIN.get(area, REGULAR)

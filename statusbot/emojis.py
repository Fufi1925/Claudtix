"""Only use IDs verified as owned by the status application; otherwise use Unicode."""
from __future__ import annotations
from emoji_sync import collection

_ENTRIES = collection()
_NAMES = {entry['key']: entry['name'] for entry in _ENTRIES}
for _entry in _ENTRIES:
    for _alias in [*_entry.get('replaces_keys', []), *([_entry['replaces']] if _entry.get('replaces') else [])]:
        _NAMES[_alias] = _entry['name']
ROLES = {
    'online': ('neutral_check', '🟢'), 'down': ('neutral_cross', '🔴'),
    'starting': ('neutral_timer', '🟡'), 'unknown': ('neutral_info', '⚪'),
    'uptime': ('neutral_timer', '⏱️'), 'website': ('neutral_external_link', '🔗'),
    'bot': ('neutral_info', '☁️'), 'invite': ('neutral_plus', '➕'),
    'search': ('neutral_search', '🔎'), 'server': ('neutral_servers', '🌐'),
    'users': ('members', '👥'), 'stats': ('neutral_info', '📊'),
    'performance': ('neutral_connection_good', '⚡'), 'cpu': ('settings', '⚙️'),
    'memory': ('neutral_info', '💾'), 'info': ('neutral_info', 'ℹ️'),
    'actions': ('neutral_info', '📋'), 'ticket': ('ticket', '🎫'),
}
_usable = {}
CUSTOM = {entry['name']: (0, False) for entry in _ENTRIES}


def adopt(owned):
    _usable.clear()
    for entry in _ENTRIES:
        value = owned.get(entry['name'])
        if value:
            _usable[entry['name']] = (int(value[0]), bool(value[1]))
    return sorted(_usable)


def missing():
    return sorted(set(CUSTOM) - set(_usable))


def _value(role):
    key, fallback = ROLES.get(role, ('', '•'))
    name = _NAMES.get(key, '')
    return name, _usable.get(name), fallback


def markup(role):
    name, value, fallback = _value(role)
    if value:
        return f"<{'a' if value[1] else ''}:{name}:{value[0]}>"
    return fallback


def button(role):
    import discord
    name, value, fallback = _value(role)
    return discord.PartialEmoji(name=name, id=value[0], animated=value[1]) if value else fallback


def state_mark(ok):
    return markup({True: 'online', False: 'down', None: 'unknown'}[ok])

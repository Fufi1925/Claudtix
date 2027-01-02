"""Live command classification shared by Discord help and the public API."""
from __future__ import annotations

KATEGORIEN: dict[str, tuple[str, int]] = {
    "Moderation": ("Moderation", 0),
    "Ban": ("Moderation", 0),
    "Unban": ("Moderation", 0),
    "Kick": ("Moderation", 0),
    "Mute": ("Moderation", 0),
    "Unmute": ("Moderation", 0),
    "Warn": ("Moderation", 0),
    "Lock": ("Moderation", 0),
    "Unlock": ("Moderation", 0),
    "Hide": ("Moderation", 0),
    "Unhide": ("Moderation", 0),
    "Role": ("Moderation", 0),
    "Message": ("Moderation", 0),
    "Jail": ("Moderation", 0),
    "Snipe": ("Moderation", 1),
    "TicketCog": ("Tickets", 1),
    "Applications": ("Bewerbungen", 1),
    "TeamUpdate": ("Team", 1),
    "TeamList": ("Team", 1),
    "Antinuke": ("Schutz", 2),
    "Automod": ("Schutz", 2),
    "Whitelist": ("Schutz", 2),
    "Unwhitelist": ("Schutz", 2),
    "Verification": ("Schutz", 2),
    "Music": ("Musik", 3),
    "Leveling": ("Level", 3),
    "Welcomer": ("Willkommen", 4),
    "greet": ("Willkommen", 4),
    "Giveaway": ("Aktivität", 4),
    "Counting": ("Aktivität", 4),
    "AutoResponder": ("Automatisch", 5),
    "AutoReaction": ("Automatisch", 5),
    "AutoRole": ("Automatisch", 5),
    "Logging": ("Logs", 5),
    "Voice": ("Sprache", 5),
    "Customrole": ("Rollen", 6),
    "General": ("Allgemein", 6),
    "Extra": ("Allgemein", 6),
    "Help": ("Allgemein", 6),
    "Utility": ("Werkzeuge", 7),
    "Embed": ("Werkzeuge", 7),
    "Media": ("Werkzeuge", 7),
    "Steal": ("Werkzeuge", 7),
    "Tracking": ("Werkzeuge", 7),
    "AI": ("KI", 7),
    "Fun": ("Spaß", 8),
    "Games": ("Spiele", 9),
    "Slots": ("Spiele", 9),
    "Blackjack": ("Spiele", 9),
    "Owner": ("Besitzer", 99),
    "Badges": ("Besitzer", 99),
    "Extraowner": ("Besitzer", 99),
    "Blacklist": ("Schutz", 2),
    "Block": ("Besitzer", 99),
    "Premium": ("Besitzer", 99),

    # Nachgetragen, nachdem ein Durchlauf gegen den echten Bot 164
    # Befehle unter "Sonstiges" zeigte. Die Namen sind aus
    # ``bot.walk_commands()`` abgelesen, nicht geraten -- mehrere
    # Cogs heissen anders, als der Dateiname vermuten laesst
    # (z. B. "Ticket System" mit Leerzeichen, "_leveling" mit
    # Unterstrich).
    "Booster": ("Aktivität", 4),
    "__boost": ("Aktivität", 4),
    "_Counting": ("Aktivität", 4),
    "Ignore": ("Werkzeuge", 7),
    "encryption": ("Werkzeuge", 7),
    "ImageCommands": ("Werkzeuge", 7),
    "Timer": ("Werkzeuge", 7),
    "Stats": ("Werkzeuge", 7),
    "TeamStats": ("Werkzeuge", 7),
    "TopCheck": ("Werkzeuge", 7),
    "NoPrefix": ("Rollen", 6),
    "VanityRoles": ("Rollen", 6),
    "ReactionRoles": ("Rollen", 6),
    "Global": ("Allgemein", 6),
    "Ticket System": ("Tickets", 1),
    "TicketNotify": ("Tickets", 1),
    "StaffDMCog": ("Tickets", 1),
    "AnonChat": ("Aktivität", 4),
    "StickyMessage": ("Werkzeuge", 7),
    "_sticky": ("Werkzeuge", 7),
    "JoinDM": ("Willkommen", 4),
    "FastGreet": ("Willkommen", 4),
    "NotifCommands": ("Benachrichtigungen", 5),
    "FilterCog": ("Schutz", 2),
    "_verify": ("Schutz", 2),
    "JoinToCreate": ("Sprache", 5),
    "_J2C": ("Sprache", 5),
    "inviteTracker": ("Werkzeuge", 7),
    "_ai": ("KI", 7),
    "_leveling": ("Level", 3),
}

# Cogs, deren Befehle niemanden ausserhalb des Teams betreffen.
VERSTECKT = {"Owner", "Extraowner", "Block", "Global", "SupportOwnerConsole", "SystemSelfTest",
             "Errors", "Guild", "Mention"}


def public_command(command):
    """Disabled, internal and synthetic help entries are not user commands."""
    current = command
    while current is not None:
        if getattr(current, 'hidden', False) or not getattr(current, 'enabled', True):
            return False
        current = getattr(current, 'parent', None)
    return (getattr(command, 'cog_name', '') not in VERSTECKT
            and not getattr(command, 'name', '').startswith('__'))


def prefix_commands(bot):
    return sorted({command.qualified_name: command for command in bot.walk_commands()
                   if public_command(command)}.values(), key=lambda command: command.qualified_name)


def command_names(bot):
    """Every name that can be switched off on a server: single commands and whole groups."""
    names = {command.qualified_name.lower() for command in prefix_commands(bot)} | {name.lower() for name in public_slash_commands(bot)}
    return sorted(names | {name.split()[0] for name in names})


def command_counts(bot):
    return {'prefix': len(prefix_commands(bot)), 'slash': len(public_slash_commands(bot)),
            'slash_roots': len(bot.tree.get_commands())}


def public_slash_commands(bot):
    from discord import app_commands
    result = {}
    def walk(items, parent=''):
        for command in items:
            name = f'{parent} {command.name}'.strip()
            if isinstance(command, app_commands.Group):
                walk(command.commands, name)
                continue
            prefix = bot.get_command(name)
            binding = getattr(command, 'binding', None)
            if prefix is not None and not public_command(prefix): continue
            if getattr(binding, 'qualified_name', '') in VERSTECKT or command.extras.get('owner_only'): continue
            result[name] = command
    walk(bot.tree.get_commands())
    return result


def slash_signature(command):
    return " ".join(f"<{p.name}>" if p.required else f"[{p.name}]" for p in getattr(command, "parameters", ()))


def registered_paths(commands):
    """Compare root names and all subcommands, including nested groups."""
    result = set()
    def visit(items, prefix):
        for command in items:
            row = command if isinstance(command, dict) else command.to_dict()
            kind = row.get("type", 1)
            path = prefix + ((kind, row["name"]),)
            result.add(path)
            visit([x for x in row.get("options", ()) if x["type"] in (1, 2)], path)
    visit(commands, ())
    return result


async def guard_sync(tree, guild=None):
    local = registered_paths([c.to_dict(tree) for c in tree.get_commands(guild=guild)])
    if not local:
        raise RuntimeError("Empty command tree; keeping Discord registrations")
    remote = registered_paths(await tree.fetch_commands(guild=guild))
    if remote - local:
        raise RuntimeError(f"Keeping {len(remote-local)} Discord command paths absent from local tree")

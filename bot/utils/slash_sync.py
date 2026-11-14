"""Owner-only, non-empty-first reconciliation of Discord command scopes."""
import asyncio
import logging
import time

import discord

from utils.owner_commands import is_owner_actor

TRIGGER = '>synall'
PAUSE = 0.35
COOLDOWN = 60
log = logging.getLogger('slash_sync')


def is_command(content):
    return (content or '').strip().casefold() == TRIGGER


def key(command):
    kind = getattr(command, 'type', discord.AppCommandType.chat_input)
    return command.name, kind.value


async def reconcile(bot, progress=None):
    from utils.feature_services import runtime
    tree = bot.tree
    if not bot.is_ready() or runtime.failed_extensions:
        raise ValueError('Bot noch nicht vollständig geladen; kein Abgleich ausgeführt.')
    custom = bot.get_cog('CustomCommandsService')
    if custom is None:
        raise ValueError('Dienst für eigene Serverbefehle fehlt; kein Abgleich ausgeführt.')
    # Rebuild actual guild registrations from saved custom commands first.
    await custom.refresh(sync_slash=False)
    globals_by_key = {key(command): command for command in tree.get_commands()}
    if not globals_by_key:
        raise ValueError('Globaler Befehlsbaum ist leer; vorhandene Befehle bleiben erhalten.')
    previous = await tree.fetch_commands()
    # Discord bulk upsert updates matching IDs and removes obsolete names in
    # the same operation. Never publish an empty global tree as a first step.
    current = await tree.sync()
    if {key(c) for c in current} != set(globals_by_key):
        raise ValueError('Discord meldet einen unvollständigen globalen Abgleich; Serverbereinigung gestoppt.')
    result = dict(global_count=len(current), removed_global=len({key(c) for c in previous} - set(globals_by_key)),
                  guilds=0, updated_guilds=0, removed_guild=0, errors=[])
    from utils.server_stats_store import MAIN_SUPPORT_GUILD_ID
    for guild in list(bot.guilds):
        try:
            if guild.id == MAIN_SUPPORT_GUILD_ID and bot.get_cog('SupportOwnerConsole') is None:
                raise ValueError('Support-Owner-Konsole nicht geladen; Serverbefehle bleiben erhalten.')
            scope = discord.Object(id=guild.id)
            remote = await tree.fetch_commands(guild=scope)
            for command in list(tree.get_commands(guild=scope)):
                # copy_global_to() uses the exact same command objects.
                # Distinct, deliberately registered guild overrides are kept.
                if globals_by_key.get(key(command)) is command:
                    tree.remove_command(command.name, guild=scope, type=getattr(command, 'type', discord.AppCommandType.chat_input))
            desired = tree.get_commands(guild=scope)
            wanted = {key(command) for command in desired}
            if remote or desired:
                await asyncio.sleep(PAUSE)
                synced = await tree.sync(guild=scope)
                if {key(c) for c in synced} != wanted:
                    raise ValueError('Discord meldet einen unvollständigen Server-Abgleich.')
                result['updated_guilds'] += 1
                result['removed_guild'] += len({key(c) for c in remote} - wanted)
        except (discord.HTTPException, ValueError) as exc:
            result['errors'].append(f'{guild.id}: {type(exc).__name__}'+(f' (HTTP {exc.status})' if isinstance(exc,discord.HTTPException) else f' – {exc}'))
        result['guilds'] += 1
        if progress and result['guilds'] % 10 == 0:
            await progress(result)
        await asyncio.sleep(PAUSE)
    return result


async def _status(message, text):
    try:
        await message.edit(content=text, allowed_mentions=discord.AllowedMentions.none())
    except discord.HTTPException:
        log.warning('Could not edit synall progress message')


async def handle_message(message, bot):
    if not is_command(message.content):
        return False
    # Server owners, administrators and ADMIN_IDS do not confer this authority.
    if message.author.bot or not is_owner_actor(message.author):
        return True
    lock = getattr(bot, '_synall_lock', None)
    if lock is None:
        lock = bot._synall_lock = asyncio.Lock()
    if lock.locked():
        await message.reply('Der Befehlsabgleich läuft bereits.', mention_author=False)
        return True
    remaining = COOLDOWN - (time.monotonic() - getattr(bot, '_synall_last', -COOLDOWN))
    if remaining > 0:
        await message.reply(f'Bitte noch {int(remaining)+1} Sekunden bis zum nächsten Abgleich warten.', mention_author=False)
        return True
    async with lock:
        bot._synall_last = time.monotonic()
        note = await message.reply('Slash-Befehle werden erneut abgeglichen. Veraltete Einträge und alte Server-Kopien werden bereinigt …', mention_author=False)
        async def progress(result):
            await _status(note, f"Befehlsabgleich läuft: {result['guilds']} / {len(bot.guilds)} Server geprüft.")
        try:
            result = await reconcile(bot, progress)
            text = (f"**Befehlsabgleich abgeschlossen:** {result['global_count']} globale Befehle.\n"
                    f"Entfernt: {result['removed_global']} veraltete globale Einträge und {result['removed_guild']} veraltete/doppelte Server-Einträge.\n"
                    f"{result['guilds']} Server geprüft. Eigene Server- und Support-Befehle bleiben registriert.\n"
                    'Discord kann die aktualisierte Auswahl verzögert anzeigen.')
            if result['errors']:
                text += '\n**Nicht vollständig abgeglichen:** '+str(len(result['errors']))+' Server.\n'+'\n'.join(result['errors'][:5])
            await _status(note, text)
        except Exception as exc:
            log.exception('Owner slash reconciliation failed')
            await _status(note, f'Befehlsabgleich gestoppt: {type(exc).__name__}: {exc}')
    return True

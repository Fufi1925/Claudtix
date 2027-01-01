"""Descriptions for live commands whose original handlers had no help text.

Entries never register commands. Deleted/disabled handlers cannot reappear here.
"""
DESCRIPTIONS = {
    'slist': 'List servers connected to the bot; bot owners only.',
    'mutuals': 'Inspect mutual servers; bot owners only.',
    'getinvite': 'Request a server invite; bot owners only.',
    'owners': 'Show configured bot owners.', 'change': 'Manage bot profile settings; bot owners only.',
    'ownerban': 'Manage a bot-wide user restriction; bot owners only.',
    'ownerunban': 'Remove a bot-wide user restriction; bot owners only.',
    'globalunban': 'Remove the selected global restriction; bot owners only.',
    'guildban': 'Restrict bot access for a server; bot owners only.',
    'guildunban': 'Remove a server bot-access restriction; bot owners only.',
    'leaveguild': 'Make the bot leave a server; bot owners only.',
    'guildinfo': 'Inspect a connected server; bot owners only.',
    'servertour': 'Inspect server information; bot owners only.',
    'bdg': 'Manage bot profile badges; bot owners only.',
    'bdg add': 'Grant a bot profile badge; bot owners only.',
    'bdg remove': 'Remove a bot profile badge; bot owners only.',
    'blacklist': 'Manage bot access restrictions; bot owners only.',
    'profile': 'Show a member bot profile and badges.',
    'global': 'Manage global bot settings; bot owners only.',
    'test-all': 'Run the authorised system self-test.',
    'partnerschaft-main': 'Configure the main partnership workflow.',
    'partnerschaft': 'Open the partnership workflow for this server.',
    'poll': 'Create a poll in this channel.',
    'token': 'Generate a fictional token as a joke; never reveals Discord credentials.',
    'wizz': 'Play a simulated raid joke; no server settings are changed.',
    'automod': 'Configure automatic moderation and inspect its current settings.',
    'shipp': 'Generate a playful compatibility score for two members.',
    'hug': 'Send a hug reaction to a member.', 'kiss': 'Send a kiss reaction to a member.',
    'pat': 'Send a pat reaction to a member.', 'slap': 'Send a slap reaction to a member.',
    'tickle': 'Send a tickle reaction to a member.', 'coinflip': 'Flip a coin.',
    'dice': 'Roll a die.', '8ball': 'Ask the magic eight ball a question.',
    'roast': 'Generate a playful roast.',
    'iq': 'Generate a fictional IQ score for fun.', 'dumb': 'Generate a fictional fun rating.',
    'simprate': 'Generate a fictional simp rating.', 'toxic': 'Generate a fictional toxicity rating.',
    'intelligence': 'Generate a fictional intelligence rating.', 'genius': 'Generate a fictional genius rating.',
    'brainrate': 'Generate a fictional brain rating.', 'howhot': 'Generate a fictional attractiveness rating.',
    'banner': 'View a user or server banner.', 'banner server': 'View this server banner.',
    'banner user': 'View a Discord user banner.', 'serverinfo': 'Show information about this server.',
    'userinfo': 'Show information about a Discord user.', 'list': 'List server members, roles or emojis by category.',
    'github': 'Search GitHub repositories by a search query.', 'voice': 'Manage voice channels using the available subcommands.',
    'embed': 'Build and send a formatted message.', 'autorole': 'Configure automatic roles for joining members or bots.',
    'blacklistword': 'Manage the server word filter.', 'blacklistword add': 'Add a blocked word to this server filter.',
    'blacklistword remove': 'Remove a blocked word.', 'blacklistword reset': 'Clear the blocked-word list.',
    'blacklistword config': 'Show the blocked-word configuration.',
    'blacklistword bypass': 'Manage word-filter exceptions.',
    'blacklistword bypass add': 'Add a word-filter exception.',
    'blacklistword bypass remove': 'Remove a word-filter exception.',
    'blacklistword bypass list': 'List word-filter exceptions.',
    'invites': 'Show tracked invite statistics.', 'addinvites': 'Add bonus invites to a member.',
    'setinvites': 'Set a member invite total.', 'resetinvites': 'Reset tracked invite counts.',
    'invitesleaderboard': 'Show the invite leaderboard.', 'invitelogging': 'Configure the invite log channel.',
    'jail': 'Restrict a member using the configured jail system.', 'unjail': 'Release a member from jail.',
    'jailhistory': 'Show a member jail history.', 'slots': 'Play the virtual slot game.',
    'emergency': 'Configure the server emergency system.',
    'emergency enable': 'Enable the configured emergency system.',
    'emergency disable': 'Disable the emergency system.',
    'emergency authorise': 'Manage members authorised to trigger emergency actions.',
    'emergency authorise add': 'Authorise a member for emergency actions.',
    'emergency authorise remove': 'Remove a member emergency authorisation.',
    'emergency authorise list': 'List authorised emergency members.',
    'emergency role': 'Manage emergency access roles.', 'emergency role add': 'Add an emergency access role.',
    'emergency role remove': 'Remove an emergency access role.', 'emergency role list': 'List emergency access roles.',
    'emergencysituation': 'Activate the configured emergency restrictions.',
    'emergencyrestore': 'Restore settings saved before the emergency restrictions.',
    'setnotif': 'Manage YouTube upload and livestream notifications.', 'setnotif add': 'Subscribe to notifications from a YouTube channel.',
    'setnotif list': 'List subscribed YouTube channels.', 'setnotif remove': 'Remove a YouTube notification subscription.',
    'filter': 'Configure content filtering for this server.', 'messages': 'Show tracked message counts for a member.',
    'fastgreet_add': 'Add a fast-greeting channel.', 'fastgreet_remove': 'Remove a fast-greeting channel.',
    'fastgreet_list': 'List fast-greeting channels.',
    'counting': 'Configure and inspect the counting game.', 'counting enable': 'Enable the counting game.',
    'counting disable': 'Disable the counting game.', 'counting channel': 'Set the counting channel.',
    'counting config': 'Show current counting settings.', 'counting alternate': 'Configure alternating players.',
    'counting reset': 'Reset the counting game.', 'counting stats': 'Show counting records and statistics.',
    'j2csetup': 'Configure the join-to-create voice channel.', 'j2creset': 'Reset join-to-create settings.',
    'dmstaff': 'Send the configured staff message through the bot.',
    'stickymessage': 'Manage sticky messages for this server.',
    'stickymessage setup': 'Create a sticky message.', 'stickymessage remove': 'Remove a sticky message.',
    'stickymessage list': 'List configured sticky messages.', 'stickymessage edit': 'Edit a sticky message.',
    'nitro': 'Show a fictional Nitro joke; does not grant a Nitro subscription.',
    'boy': 'Search for a stock portrait; requires a configured Pexels API key.',
    'couple': 'Search for a stock couple photo; requires a configured Pexels API key.',
    'anime': 'Fetch a safe-for-work anime image.', 'role': 'Manage member roles using the available subcommands.',
    'enlarge': 'Show a larger version of an emoji.',
}

# Beschreibungen für Parameter, die im Befehl selbst keine haben. Schlüssel ist
# der Parametername, bei Bedarf mit dem Befehl davor.
PARAMETERS = {
    'member': 'The server member',
    'user': 'The user',
    'role': 'The role',
    'channel': 'The channel',
    'reason': 'Reason',
    'player': 'The member you want to play against',
    'time': 'Duration, for example 10m, 2h or 1d',
    'poll message': 'The poll question',
    'bug': 'Describe the error',
    'gstart winners': 'Number of winners',
    'gstart prize': 'The prize',
    'message_id': 'ID of the giveaway message',
    'times': 'Duration, for example 10m, 2h or 1d',
    'timer title': 'Title of the timer',
    'timer_id': 'ID of the timer',
    'antinuke option': 'Choose an action',
    'category_id': 'The ticket category',
    'ticket create member': 'Open the ticket for this member',
    'page': 'Page number',
    'check_id': 'ID of the activity check',
    'booking_id': 'ID of the booking',
    'exchange_id': 'ID of the exchange request',
    'session_id': 'ID of the shift',
    'note': 'Note for the next shift',
    'cases': 'Open cases to hand over',
    'handover_id': 'ID of the handover',
    'server_id': 'ID of the server',
    'case_id': 'ID of the case',
    'appeal reason': 'Why should the decision be reviewed?',
    'text': 'Your message',
    'enabled': 'Turn on or off',
    'confirm_deletion': 'Confirm the deletion',
    'prefix prefix': 'The new prefix',
    'nick name': 'The new nickname',
    'seconds': 'Delay in seconds, 0 turns it off',
    'limit': 'Number of entries',
}
EMPTY = ('', '…', '...')


def command_description(command):
    for text in (command.help, command.description, DESCRIPTIONS.get(command.qualified_name)):
        if (text or '').strip() not in EMPTY:
            return text.strip()
    return ''


def _localise_descriptions(tree):
    """Basistexte sind Englisch. Deutsch liefert ``CommandTranslator`` beim Abgleich."""
    from discord import app_commands
    from utils.guild_i18n import translate

    def prepare(owner):
        source = owner._locale_description.message if owner._locale_description else ""
        if source.strip() in EMPTY:
            source = str(owner.description or "")
        if source.strip() not in EMPTY:
            owner.description = translate(source, "en")[:100]
            owner._locale_description = app_commands.locale_str(source)

    for command in tree.walk_commands():
        if isinstance(command, app_commands.ContextMenu):
            continue
        prepare(command)
        for parameter in getattr(command, "_params", {}).values():
            source = str(parameter.description or "")
            if source.strip() in EMPTY:
                name = command.qualified_name
                source = PARAMETERS.get(f"{name} {parameter.name}") or PARAMETERS.get(parameter.name, "")
            if source:
                parameter.description = app_commands.locale_str(translate(source, "en")[:100], source=source)
            for choice in parameter.choices or ():
                source = choice._locale_name.message if choice._locale_name else choice.name
                choice.name = translate(source, "en")[:100]
                choice._locale_name = app_commands.locale_str(source)


def command_translator():
    """Discord zeigt Beschreibungen in der Sprache des jeweiligen Nutzers an."""
    from discord import Locale, app_commands
    from utils.guild_i18n import translate
    described = {
        app_commands.TranslationContextLocation.command_description,
        app_commands.TranslationContextLocation.group_description,
        app_commands.TranslationContextLocation.parameter_description,
        app_commands.TranslationContextLocation.choice_name,
    }

    class CommandTranslator(app_commands.Translator):
        async def translate(self, string, locale, context):
            if locale is not Locale.german or context.location not in described:
                return None
            source = string.extras.get("source") or string.message
            german = translate(source, "de")[:100]
            return german if german.strip() and german != translate(source, "en")[:100] else None

    return CommandTranslator()


async def refresh_command_metadata(bot):
    """Populate Discord help and missing slash descriptions before tree sync."""
    from discord import app_commands
    for command in bot.walk_commands():
        description = command_description(command)
        if not command.help and description:
            command.help = description
        application = getattr(command, 'app_command', None)
        if isinstance(application, (app_commands.Command, app_commands.Group)) and application.description in EMPTY and description:
            application.description = description.splitlines()[0][:100]
    _localise_descriptions(bot.tree)
    if bot.tree.translator is None:
        await bot.tree.set_translator(command_translator())

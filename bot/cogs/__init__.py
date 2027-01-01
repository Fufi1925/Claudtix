# ╔══════════════════════════════════════════════════════════════════╗
# ║                                                                  ║
# ║   ░█▀▀░█▀█░█▀▄░█▀▀░█░█   ░█▀▄░█▀▀░█░█░█▀▀                     ║
# ║   ░█░░░█░█░█░█░█▀▀░▄▀▄   ░█░█░█▀▀░▀▄▀░▀▀█                     ║
# ║   ░▀▀▀░▀▀▀░▀▀░░▀▀▀░▀░▀   ░▀▀░░▀▀▀░░▀░░▀▀▀                     ║
# ║                                                                  ║
# ║            © 2026 CloudTIX Devs — All Rights Reserved              ║
# ║                                                                  ║
# ║   discord  ──  https://discord.gg/F3TedBAVZT                      ║
# ║   website  ──  https://cloudtix.vercel.app                              ║
# ║   github   ──  https://github.com/Fufi1925/Claudtix                    ║
# ║                                                                  ║
# ╚══════════════════════════════════════════════════════════════════╝

from __future__ import annotations
from core import universitybot
from colorama import Fore, Style, init


#____________ Events _____________

#from .events.topgg import TopGG

########-------HELP-------########
#from .universitybot.inviteTracker import _inviteTracker
#from .axon.vanityroles import Vanityroles69999

#########ANTINUKE#########


#Extra Optional Events 


############ AUTOMOD ############


# Import individual features without importing every cog and allocating every
# module's database/cache. Full startup still loads the same complete registry.
from importlib import import_module

_COG_IMPORTS = {'Help': ('.commands.help', 'Help'),
 'General': ('.commands.general', 'General'),
 'Music': ('.commands.music', 'Music'),
 'Automod': ('.commands.automod', 'Automod'),
 'Welcomer': ('.commands.welcome', 'Welcomer'),
 'Fun': ('.commands.fun', 'Fun'),
 'Games': ('.commands.Games', 'Games'),
 'Extra': ('.commands.extra', 'Extra'),
 'Owner': ('.commands.owner', 'Owner'),
 'Voice': ('.commands.voice', 'Voice'),
 'afk': ('.commands.afk', 'afk'),
 'Ignore': ('.commands.ignore', 'Ignore'),
 'Media': ('.commands.Media', 'Media'),
 'Invcrole': ('.commands.Invc', 'Invcrole'),
 'AnonymousChatService': ('.events.anonchat_service', 'AnonymousChatService'),
 'CustomCommandsService': ('.events.custom_commands_service', 'CustomCommandsService'),
 'Giveaway': ('.commands.giveaway', 'Giveaway'),
 'Honeypot': ('.commands.honeypot', 'Honeypot'),
 'BackupAuto': ('.commands.backup_auto', 'BackupAuto'),
 'SupportQueue': ('.commands.supportqueue', 'SupportQueue'),
 'Embed': ('.commands.Embed', 'Embed'),
 'Steal': ('.commands.steal', 'Steal'),
 'Timer': ('.commands.timer', 'Timer'),
 'Blacklist': ('.commands.blacklist', 'Blacklist'),
 'Block': ('.commands.block', 'Block'),
 'Nightmode': ('.commands.nightmode', 'Nightmode'),
 'Tracking': ('.commands.tracking', 'Tracking'),
 'Badges': ('.commands.owner', 'Badges'),
 'AutoResponder': ('.commands.autoresponder', 'AutoResponder'),
 'Customrole': ('.commands.customrole', 'Customrole'),
 'AutoRole': ('.commands.autorole', 'AutoRole'),
 'TicketCog': ('.commands.ticket', 'TicketCog'),
 'Logging': ('.commands.logging', 'Logging'),
 'TranslateCog': ('.commands.translate', 'TranslateCog'),
 'Jail': ('.commands.jail', 'Jail'),
 'Antinuke': ('.commands.antinuke', 'Antinuke'),
 'Extraowner': ('.commands.extraown', 'Extraowner'),
 'Whitelist': ('.commands.anti_wl', 'Whitelist'),
 'Unwhitelist': ('.commands.anti_unwl', 'Unwhitelist'),
 'Slots': ('.commands.slots', 'Slots'),
 'Blackjack': ('.commands.blackjack', 'Blackjack'),
 'AutoReaction': ('.commands.autoreact', 'AutoReaction'),
 'Stats': ('.commands.stats', 'Stats'),
 'Emergency': ('.commands.emergency', 'Emergency'),
 'NotifCommands': ('.commands.notify', 'NotifCommands'),
 'Status': ('.commands.status', 'Status'),
 'NoPrefix': ('.commands.np', 'NoPrefix'),
 'FilterCog': ('.commands.filters', 'FilterCog'),
 'Global': ('.commands.owner2', 'Global'),
 'QR': ('.commands.qr', 'QR'),
 'VanityRoles': ('.commands.vanityroles', 'VanityRoles'),
 'ReactionRoles': ('.commands.reactionroles', 'ReactionRoles'),
 'Messages': ('.commands.messages', 'Messages'),
 'FastGreet': ('.commands.fastgreet', 'FastGreet'),
 'Counting': ('.commands.counting', 'Counting'),
 'Premium': ('.commands.premium', 'Premium'),
 'JoinToCreate': ('.commands.j2c', 'JoinToCreate'),
 'AI': ('.commands.ai', 'AI'),
 'StaffDMCog': ('.commands.dms', 'StaffDMCog'),
 'Booster': ('.commands.booster', 'Booster'),
 'Leveling': ('.commands.leveling', 'Leveling'),
 'StickyMessage': ('.commands.stickymessage', 'StickyMessage'),
 'Verification': ('.commands.verification', 'Verification'),
 'Minecraft': ('.commands.minecraft', 'Minecraft'),
 'encryption': ('.commands.encryption', 'encryption'),
 'calculator': ('.commands.calc', 'calculator'),
 'JoinDM': ('.commands.joindm', 'JoinDM'),
 'Nitro': ('.commands.nitro', 'Nitro'),
 'ImageCommands': ('.commands.image', 'ImageCommands'),
 'Youtube': ('.commands.youtube', 'Youtube'),
 'NightmodeSchedule': ('.events.nightmode_schedule', 'NightmodeSchedule'),
 'PartnerHandoff': ('.events.partner_handoff', 'PartnerHandoff'),
 'TeamList': ('.events.teamlist', 'TeamList'),
 'NicknameRules': ('.events.nickname', 'NicknameRules'),
 'TicketNotify': ('.events.ticket_notify', 'TicketNotify'),
 'Applications': ('.commands.applications', 'Applications'),
 'TeamUpdate': ('.commands.team_update', 'TeamUpdate'),
 'TeamOperations': ('.commands.team_operations', 'TeamOperations'),
 'Planning': ('.commands.planning', 'Planning'),
 'AIChat': ('.commands.ai_chat', 'AIChat'),
 'SupportOwnerConsole': ('.commands.support_owner_console', 'SupportOwnerConsole'),
 'Errors': ('.events.Errors', 'Errors'),
 'Guild': ('.events.on_guild', 'Guild'),
 'Autorole2': ('.events.autorole', 'Autorole2'),
 'Autorole': ('.events.auto', 'Autorole'),
 'greet': ('.events.greet2', 'greet'),
 'SelfRoles': ('.events.selfroles', 'SelfRoles'),
 'Mention': ('.events.mention', 'Mention'),
 'React': ('.events.react', 'React'),
 'AutoReactListener': ('.events.autoreact', 'AutoReactListener'),
 'AIResponses': ('.events.ai', 'AIResponses'),
 'StickyMessageListener': ('.events.stickymessage', 'StickyMessageListener'),
 'FeatureEnforcement': ('.events.feature_enforcement', 'FeatureEnforcement'),
 'GuildSettingsEnforcement': ('.events.guild_settings_enforcement', 'GuildSettingsEnforcement'),
 'GuildHistory': ('.events.guild_history', 'GuildHistory'),
 'PremiumBoosts': ('.events.premium_boosts', 'PremiumBoosts'),
 'ServerStats': ('.events.server_stats', 'ServerStats'),
 'VoiceStats': ('.events.voice_stats', 'VoiceStats'),
 'TeamStats': ('.commands.team_stats', 'TeamStats'),
 '_antinuke': ('.universitybot.antinuke', '_antinuke'),
 '_extra': ('.universitybot.extra', '_extra'),
 '_general': ('.universitybot.general', '_general'),
 '_automod': ('.universitybot.automod', '_automod'),
 '_moderation': ('.universitybot.moderation', '_moderation'),
 '_music': ('.universitybot.music', '_music'),
 '_fun': ('.universitybot.fun', '_fun'),
 '_games': ('.universitybot.games', '_games'),
 '_ignore': ('.universitybot.ignore', '_ignore'),
 '_server': ('.universitybot.server', '_server'),
 '_voice': ('.universitybot.voice', '_voice'),
 '_welcome': ('.universitybot.welcome', '_welcome'),
 '_anonchat': ('.universitybot.anonchat', '_anonchat'),
 '_giveaway': ('.universitybot.giveaway', '_giveaway'),
 '_logging': ('.universitybot.logging', '_logging'),
 '_vanity': ('.universitybot.vanity', '_vanity'),
 'inviteTracker': ('.universitybot.inviteTracker', 'inviteTracker'),
 '_Counting': ('.universitybot.counting', '_Counting'),
 '_J2C': ('.universitybot.j2c', '_J2C'),
 '_ai': ('.universitybot.ai', '_ai'),
 '__boost': ('.universitybot.booster', '__boost'),
 '_leveling': ('.universitybot.leveling', '_leveling'),
 '_sticky': ('.universitybot.sticky', '_sticky'),
 '_verify': ('.universitybot.verify', '_verify'),
 'BotBanGuard': ('.events.bot_ban_guard', 'BotBanGuard'),
 'VerificationMembershipGuard': ('.events.verification_membership_guard', 'VerificationMembershipGuard'),
 '_ticket': ('.universitybot.ticket', '_ticket'),
 '_encrypt': ('.universitybot.encryption', '_encrypt'),
 '_mc': ('.universitybot.mc', '_mc'),
 '_joindm': ('.universitybot.joindm', '_joindm'),
 'AntiMemberUpdate': ('.antinuke.anti_member_update', 'AntiMemberUpdate'),
 'AntiBan': ('.antinuke.antiban', 'AntiBan'),
 'AntiBotAdd': ('.antinuke.antibotadd', 'AntiBotAdd'),
 'AntiChannelCreate': ('.antinuke.antichcr', 'AntiChannelCreate'),
 'AntiChannelDelete': ('.antinuke.antichdl', 'AntiChannelDelete'),
 'AntiChannelUpdate': ('.antinuke.antichup', 'AntiChannelUpdate'),
 'AntiEveryone': ('.antinuke.antieveryone', 'AntiEveryone'),
 'AntiGuildUpdate': ('.antinuke.antiguild', 'AntiGuildUpdate'),
 'AntiIntegration': ('.antinuke.antiIntegration', 'AntiIntegration'),
 'AntiKick': ('.antinuke.antikick', 'AntiKick'),
 'AntiPrune': ('.antinuke.antiprune', 'AntiPrune'),
 'AntiRoleCreate': ('.antinuke.antirlcr', 'AntiRoleCreate'),
 'AntiRoleDelete': ('.antinuke.antirldl', 'AntiRoleDelete'),
 'AntiRoleUpdate': ('.antinuke.antirlup', 'AntiRoleUpdate'),
 'AntiWebhookUpdate': ('.antinuke.antiwebhook', 'AntiWebhookUpdate'),
 'AntiWebhookCreate': ('.antinuke.antiwebhookcr', 'AntiWebhookCreate'),
 'AntiWebhookDelete': ('.antinuke.antiwebhookdl', 'AntiWebhookDelete'),
 'AntiSpam': ('.automod.antispam', 'AntiSpam'),
 'AntiCaps': ('.automod.anticaps', 'AntiCaps'),
 'AntiLink': ('.automod.antilink', 'AntiLink'),
 'AntiInvite': ('.automod.anti_invites', 'AntiInvite'),
 'AntiMassMention': ('.automod.anti_mass_mention', 'AntiMassMention'),
 'AntiEmojiSpam': ('.automod.anti_emoji_spam', 'AntiEmojiSpam'),
 'Ban': ('.moderation.ban', 'Ban'),
 'Unban': ('.moderation.unban', 'Unban'),
 'Mute': ('.moderation.timeout', 'Mute'),
 'Unmute': ('.moderation.unmute', 'Unmute'),
 'Lock': ('.moderation.lock', 'Lock'),
 'Unlock': ('.moderation.unlock', 'Unlock'),
 'Hide': ('.moderation.hide', 'Hide'),
 'Unhide': ('.moderation.unhide', 'Unhide'),
 'Kick': ('.moderation.kick', 'Kick'),
 'Warn': ('.moderation.warn', 'Warn'),
 'Role': ('.moderation.role', 'Role'),
 'Message': ('.moderation.message', 'Message'),
 'Moderation': ('.moderation.moderation', 'Moderation'),
 'TopCheck': ('.moderation.topcheck', 'TopCheck'),
 'Snipe': ('.moderation.snipe', 'Snipe'),
 'Todo': ('.events.todo', 'Todo'),
 'Growth': ('.events.growth', 'Growth')}


def __getattr__(name):
    target = _COG_IMPORTS.get(name)
    if target is None:
        raise AttributeError(name)
    module,attribute = target
    value = getattr(import_module(module,__name__),attribute)
    globals()[name] = value
    return value


def _load_registry():
    for name in _COG_IMPORTS:
        if name not in globals():
            __getattr__(name)


from utils.config import BotName


async def setup(bot: universitybot):
  _load_registry()
  from .commands.system_self_test import SystemSelfTest
  await bot.add_cog(SystemSelfTest(bot))
  from .commands.partnership import Partnership
  await bot.add_cog(Partnership(bot))
  from .commands.absences import Absences
  await bot.add_cog(Absences(bot))
  from .commands.rp_assistant import RPAssistant
  await bot.add_cog(RPAssistant(bot))
  from .commands.nicknames import Nicknames
  await bot.add_cog(Nicknames(bot))
  from .commands.discord_control import DiscordControl
  await bot.add_cog(DiscordControl(bot))
  from .commands.support_ai import SupportAI
  await bot.add_cog(SupportAI(bot))
  await bot.add_cog(Todo(bot))
  await bot.add_cog(Growth(bot))
  cogs_to_load = [
        NicknameRules,
        Help, General, Moderation, Automod, Welcomer, Fun, Games, Extra,
        Voice, Owner, Customrole, afk, Embed, Media, Ignore, TicketCog, Logging,
        Invcrole, Steal, Timer,
        Blacklist, Block, Nightmode, Badges, Antinuke, Whitelist, 
        Unwhitelist, Extraowner, Blackjack, Slots, Guild, Errors, Autorole2, Autorole, greet, SelfRoles, AutoResponder,
        Mention, AutoRole, React, AntiMemberUpdate, AntiBan, AntiBotAdd,
        AntiChannelCreate, AntiChannelDelete, AntiChannelUpdate, AntiEveryone, AntiGuildUpdate,
        AntiIntegration, AntiKick, AntiPrune, AntiRoleCreate, AntiRoleDelete,
        AntiRoleUpdate, AntiWebhookUpdate, AntiWebhookCreate, 
        AntiWebhookDelete, AntiSpam, AntiCaps, AntiLink, AntiInvite, AntiMassMention, Stats, Status, NoPrefix, FilterCog, AutoReaction, AutoReactListener, Ban, Unban, Mute, Unmute, Lock, Unlock, Hide, Unhide, Kick, Warn, Role, Message, Moderation, TopCheck, Snipe, Global, QR, VanityRoles, ReactionRoles, Messages, TranslateCog, FastGreet, Jail, inviteTracker,Counting,Premium,AI
    ]


  await bot.add_cog(Help(bot))
  await bot.add_cog(General(bot))
  await bot.add_cog(Music(bot))
  await bot.add_cog(Automod(bot))
  await bot.add_cog(Welcomer(bot))
  await bot.add_cog(Fun(bot))
  await bot.add_cog(Tracking(bot))
  await bot.add_cog(Games(bot))
  await bot.add_cog(Extra(bot))
  await bot.add_cog(Voice(bot))
  await bot.add_cog(Owner(bot))
  await bot.add_cog(Customrole(bot))
  await bot.add_cog(afk(bot))
  await bot.add_cog(Embed(bot))
  await bot.add_cog(Media(bot))
  await bot.add_cog(Ignore(bot))
  await bot.add_cog(Invcrole(bot))
  await bot.add_cog(AnonymousChatService(bot))
  await bot.add_cog(CustomCommandsService(bot))
  await bot.add_cog(Giveaway(bot))
  await bot.add_cog(Honeypot(bot))
  await bot.add_cog(BackupAuto(bot))
  await bot.add_cog(SupportQueue(bot))
  await bot.add_cog(Steal(bot))
  await bot.add_cog(Booster(bot))
  await bot.add_cog(Timer(bot))
  await bot.add_cog(Blacklist(bot))
  await bot.add_cog(Block(bot))
  await bot.add_cog(Nightmode(bot))
  await bot.add_cog(Badges(bot))
  await bot.add_cog(Antinuke(bot))
  await bot.add_cog(Whitelist(bot))
  await bot.add_cog(Unwhitelist(bot))
  await bot.add_cog(Extraowner(bot))
  await bot.add_cog(Slots(bot))
  await bot.add_cog(Blackjack(bot))
  await bot.add_cog(Stats(bot))
  await bot.add_cog(Emergency(bot))
  await bot.add_cog(Status(bot))
  await bot.add_cog(NoPrefix(bot))
  await bot.add_cog(FilterCog(bot))
  await bot.add_cog(Global(bot))
 # await bot.add_cog(Map(bot))
  await bot.add_cog(TicketCog(bot))
  await bot.add_cog(Logging(bot))
  await bot.add_cog(QR(bot))
  await bot.add_cog(VanityRoles(bot))
  await bot.add_cog(ReactionRoles(bot))
  await bot.add_cog(Messages(bot))
  await bot.add_cog(TranslateCog(bot))
  await bot.add_cog(FastGreet(bot))
  await bot.add_cog(Jail(bot))
  await bot.add_cog(JoinToCreate(bot))
  await bot.add_cog(AI(bot))
  await bot.add_cog(StaffDMCog(bot))
  await bot.add_cog(Leveling(bot))
  await bot.add_cog(StickyMessage(bot))
  await bot.add_cog(Verification(bot))
  await bot.add_cog(VerificationMembershipGuard(bot))
  await bot.add_cog(BotBanGuard(bot))
  await bot.add_cog(Minecraft(bot))
  await bot.add_cog(encryption(bot))
  await bot.add_cog(calculator(bot))
  await bot.add_cog(JoinDM(bot))
  await bot.add_cog(Nitro(bot))
  await bot.add_cog(ImageCommands(bot))
  await bot.add_cog(Youtube(bot))

  await bot.add_cog(_antinuke(bot))
  await bot.add_cog(_extra(bot))
  await bot.add_cog(_general(bot))
  await bot.add_cog(_automod(bot))  
  await bot.add_cog(_moderation(bot))
  await bot.add_cog(_music(bot))
  await bot.add_cog(_fun(bot))
  await bot.add_cog(_games(bot))
  await bot.add_cog(_ignore(bot))
  await bot.add_cog(_server(bot))
  await bot.add_cog(_voice(bot))   
  await bot.add_cog(_welcome(bot))
  await bot.add_cog(_anonchat(bot))
  await bot.add_cog(_giveaway(bot))
  await bot.add_cog(_logging(bot))
  await bot.add_cog(_vanity(bot))
  await bot.add_cog(inviteTracker(bot))
  await bot.add_cog(Counting(bot))
  await bot.add_cog(Premium(bot))
  await bot.add_cog(_Counting(bot))
  await bot.add_cog(_J2C(bot))
  await bot.add_cog(_ai(bot))
  await bot.add_cog(__boost(bot))
  await bot.add_cog(_leveling(bot))
  await bot.add_cog(_sticky(bot))
  await bot.add_cog(_verify(bot))
  await bot.add_cog(_ticket(bot))
  await bot.add_cog(_encrypt(bot))
  await bot.add_cog(_mc(bot))
  await bot.add_cog(_joindm(bot))


  
  #await bot.add_cog(AutoBlacklist(bot))
  await bot.add_cog(Guild(bot))
  await bot.add_cog(Errors(bot))
  await bot.add_cog(Autorole2(bot))
  await bot.add_cog(Autorole(bot))
  await bot.add_cog(NightmodeSchedule(bot))
  await bot.add_cog(PartnerHandoff(bot))
  await bot.add_cog(TeamList(bot))
  await bot.add_cog(NicknameRules(bot))
  await bot.add_cog(TicketNotify(bot))
  await bot.add_cog(Applications(bot))
  await bot.add_cog(TeamUpdate(bot))
  await bot.add_cog(TeamOperations(bot))
  await bot.add_cog(Planning(bot))
  await bot.add_cog(AIChat(bot))
  await bot.add_cog(SupportOwnerConsole(bot))
  await bot.add_cog(greet(bot))
  await bot.add_cog(SelfRoles(bot))
  await bot.add_cog(AutoResponder(bot))
  await bot.add_cog(Mention(bot))
  await bot.add_cog(AutoRole(bot))
  await bot.add_cog(React(bot))
  await bot.add_cog(AutoReaction(bot))
  await bot.add_cog(AutoReactListener(bot))
  await bot.add_cog(NotifCommands(bot))
  await bot.add_cog(StickyMessageListener(bot))
  await bot.add_cog(AIResponses(bot))
  await bot.add_cog(FeatureEnforcement(bot))
  await bot.add_cog(GuildSettingsEnforcement(bot))
  await bot.add_cog(GuildHistory(bot))
  await bot.add_cog(ServerStats(bot))
  await bot.add_cog(VoiceStats(bot))
  await bot.add_cog(TeamStats(bot))
  await bot.add_cog(PremiumBoosts(bot))


  await bot.add_cog(AntiMemberUpdate(bot))
  await bot.add_cog(AntiBan(bot))
  await bot.add_cog(AntiBotAdd(bot))
  await bot.add_cog(AntiChannelCreate(bot))
  await bot.add_cog(AntiChannelDelete(bot))
  await bot.add_cog(AntiChannelUpdate(bot))
  await bot.add_cog(AntiEveryone(bot))
  await bot.add_cog(AntiGuildUpdate(bot))
  await bot.add_cog(AntiIntegration(bot))
  await bot.add_cog(AntiKick(bot))
  await bot.add_cog(AntiPrune(bot))
  await bot.add_cog(AntiRoleCreate(bot))
  await bot.add_cog(AntiRoleDelete(bot))
  await bot.add_cog(AntiRoleUpdate(bot))
  await bot.add_cog(AntiWebhookUpdate(bot))
  await bot.add_cog(AntiWebhookCreate(bot))
  await bot.add_cog(AntiWebhookDelete(bot))


#Extra Optional Events 

  #await bot.add_cog(AntiEmojiCreate(bot))
  #await bot.add_cog(AntiEmojiDelete(bot))
  #await bot.add_cog(AntiEmojiUpdate(bot))
  #await bot.add_cog(AntiSticker(bot))
  #await bot.add_cog(AntiUnban(bot))


  await bot.add_cog(AntiSpam(bot))
  await bot.add_cog(AntiCaps(bot))
  await bot.add_cog(AntiInvite(bot))
  await bot.add_cog(AntiLink(bot))
  await bot.add_cog(AntiMassMention(bot))
  await bot.add_cog(AntiEmojiSpam(bot))


  await bot.add_cog(Ban(bot))
  await bot.add_cog(Unban(bot))
  await bot.add_cog(Mute(bot))
  await bot.add_cog(Unmute(bot))
  await bot.add_cog(Lock(bot))
  await bot.add_cog(Unlock(bot))
  await bot.add_cog(Hide(bot))
  await bot.add_cog(Unhide(bot))
  await bot.add_cog(Kick(bot))
  await bot.add_cog(Warn(bot))
  await bot.add_cog(Role(bot))
  await bot.add_cog(Message(bot))
  await bot.add_cog(Moderation(bot))
  await bot.add_cog(TopCheck(bot))
  await bot.add_cog(Snipe(bot))
  


  for cog in cogs_to_load:
    print(Fore.RED + Style.BRIGHT + f"Loaded cog: {cog.__name__}")
  from utils.command_metadata import refresh_command_metadata
  await refresh_command_metadata(bot)
  print(Fore.RED + Style.BRIGHT + f"All {BotName} Cogs loaded successfully.")

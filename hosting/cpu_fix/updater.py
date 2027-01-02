"""Small allowlisted source update; retain original sources and all user data."""
import hashlib
import io
import json
import os
from pathlib import Path, PurePosixPath
import shutil
import tempfile
import urllib.request
import zipfile

CPU_PATCH_URL = '__CPU_PATCH_URL__'
CPU_PATCH_SHA256 = '__CPU_PATCH_SHA256__'
CPU_PATCH_INLINE = ''
CPU_FILES = {
'bot/api/routes/custom_bots.py',
'bot/api/routes/design.py',
'bot/api/routes/music_bots.py',
'bot/utils/music_bots.py',
'bot/utils/music_bot_runtime.py',
'bot/cogs/commands/anti_unwl.py',
 'bot/cogs/commands/anti_wl.py',
 'bot/cogs/commands/antinuke.py',
 'bot/cogs/commands/automod.py',
 'bot/cogs/commands/booster.py',
 'bot/cogs/commands/partnership.py',
 'bot/cogs/commands/team_update.py',
 'bot/cogs/events/guild_settings_enforcement.py',
 'bot/cogs/moderation/ban.py',
 'bot/cogs/moderation/kick.py',
 'bot/cogs/moderation/moderation.py',
 'bot/cogs/moderation/role.py',
 'bot/cogs/moderation/timeout.py',
 'bot/cogs/moderation/topcheck.py',
 'bot/cogs/moderation/warn.py',
 'bot/utils/Tools.py',
 'bot/utils/team_operations.py',
 'bot/utils/team_update_store.py',
 'bot/utils/owner_commands.py',
 'bot/utils/owner_voice.py',
 'bot/utils/account_preferences.py',
 'bot/api/routes/bot.py',
 'bot/utils/advertising_banner.py',
 'bot/utils/spotify_public.py',
 'bot/api/routes/music.py',
 'bot/utils/feature_services.py',
 'hosting/wispbyte/local_lavalink.py',
 'hosting/wispbyte/lavalink-pins.json',
 'bot/utils/application_emojis.py',
 'bot/utils/support_case_views.py',
 'bot/assets/emojis/cloudtix/playback/emojis.json',
 'bot/assets/emojis/cloudtix/playback/channel.png',
 'bot/assets/support-footer.gif',
 'bot/assets/emojis/cloudtix/playback/play.png',
 'bot/assets/emojis/cloudtix/playback/pause.png',
 'bot/assets/emojis/cloudtix/playback/skip.png',
 'bot/assets/emojis/cloudtix/playback/stop.png',
 'bot/assets/emojis/cloudtix/playback/repeat.png',
 'bot/assets/emojis/cloudtix/playback/autoplay.png',
 'bot/assets/emojis/cloudtix/playback/previous.png',
 'bot/assets/emojis/cloudtix/playback/shuffle.png',
 'bot/assets/emojis/cloudtix/playback/rewind.png',
 'bot/assets/emojis/cloudtix/playback/forward.png',
 'bot/assets/emojis/cloudtix/playback/replay.png',
 'bot/assets/emojis/cloudtix/playback/track.png',
 'bot/assets/emojis/cloudtix/playback/artist.png',
 'bot/assets/emojis/cloudtix/playback/duration.png',
 'bot/assets/emojis/cloudtix/playback/user.png',
 'bot/api/routes/absences.py',
 'bot/api/routes/actions.py',
 'bot/utils/bot_permissions.py',
 'bot/api/routes/automod.py',
 'bot/api/routes/server_stats.py',
 'bot/api/routes/servers.py',
 'bot/api/routes/servertools.py',
 'bot/api/routes/support_operations.py',
 'bot/utils/nuke_alert.py',
 'bot/api/archive_jobs.py',
 'bot/api/archive_security.py',
 'bot/utils/voice_traffic.py',
 'bot/utils/task_lifecycle.py',
 'bot/utils/resource_guard.py',
 'bot/utils/guild_locale.py',
 'bot/utils/guild_delivery.py',
 'bot/utils/gemini_api.py',
 'bot/utils/dm_delivery.py',
 'bot/utils/custom_command_panels.py',
 'bot/cogs/commands/supportqueue.py',
 'bot/cogs/commands/ai.py',
 'bot/api/config_transfer.py',
 'bot/api/custom_bot_routing.py',
 'bot/api/dependencies.py',
 'bot/api/proxy_transport.py',
 'bot/api/request_logging.py',
 'bot/api/rate_limits.py',
 'bot/api/routes/admin.py',
 'bot/api/routes/guilds.py',
 'bot/api/routes/owner_louckup.py',
 'bot/api/routes/shift_tools.py',
 'bot/api/routes/supportqueue.py',
 'bot/api/routes/verify.py',
 'bot/api/server.py',
 'bot/api/storage_errors.py',
 'bot/api/trusted_actor.py',
 'bot/api/umzug.py',
 'bot/cogs/commands/autorole.py',
 'bot/cogs/commands/general.py',
 'bot/cogs/commands/music.py',
 'bot/cogs/commands/messages.py',
 'bot/cogs/commands/system_self_test.py',
 'bot/cogs/commands/team_operations.py',
 'bot/cogs/events/server_stats.py',
 'bot/cogs/events/teamlist.py',
 'bot/core/universitybot.py',
 'bot/utils/bootstrap.py',
 'bot/utils/storage.py',
 'bot/cpu_sample.py',
 'bot/database/async_workers.py',
 'bot/database/resilience.py',
 'bot/database/runtime.py',
 'bot/database/store.py',
 'bot/hosted_lifecycle.py',
 'bot/requirements.txt',
 'bot/university_bot.py',
 'bot/utils/account_security.py',
 'bot/utils/config.py',
 'bot/utils/custom_bot_runtime.py',
 'bot/utils/custom_bots.py',
 'bot/utils/dashboard_reads.py',
 'bot/utils/dashboard_settings.py',
 'bot/utils/discord_updates.py',
 'bot/utils/message_counts.py',
 'bot/utils/guild_modules.py',
 'bot/utils/lavalink_config.py',
 'bot/utils/maintenance_security.py',
 'bot/utils/owner_louckup.py',
 'bot/utils/owner_oauth.py',
 'bot/utils/panel_emojis.py',
 'bot/utils/privacy_erasure.py',
 'bot/utils/privacy_tombstones.py',
 'bot/utils/private_shift_reset.py',
 'bot/utils/role_id_lists.py',
 'bot/utils/runtime_faults.py',
 'bot/utils/schema_once.py',
 'bot/utils/security_keys.py',
 'bot/utils/server_stats_store.py',
 'bot/utils/signed_claims.py',
 'bot/utils/support_case_service.py',
 'bot/utils/support_cases.py',
 'bot/utils/system_self_test.py',
 'bot/utils/teamlist_render.py',
 'bot/utils/teamlist_store.py',
 'bot/utils/timer_store.py',
 'bot/utils/todo_store.py',
 'bot/utils/verification_tokens.py',
 'bot/utils/webhook_admin.py',
 'hosting/cpu_fix/boot/sitecustomize.py',
 'hosting/wispbyte/bootstrap.py',
 'louckup/louckup_app/config.py',
 'louckup/louckup_app/krypto.py',
 'requirements-release.lock'}


# Match the complete source allowlist in prepare_release.py.
CPU_FILES.update(['bot/api/routes/commands.py',
 'bot/assets/emojis/cloudtix/emojis.json',
 'bot/cogs/__init__.py',
 'bot/cogs/commands/extra.py',
 'bot/cogs/commands/help.py',
 'bot/cogs/commands/image.py',
 'bot/cogs/commands/owner.py',
 'bot/cogs/commands/stats.py',
 'bot/cogs/commands/status.py',
 'bot/cogs/commands/verification.py',
 'bot/cogs/commands/youtube.py',
 'bot/cogs/universitybot/ai.py',
 'bot/cogs/universitybot/anonchat.py',
 'bot/cogs/universitybot/antinuke.py',
 'bot/cogs/universitybot/automod.py',
 'bot/cogs/universitybot/booster.py',
 'bot/cogs/universitybot/counting.py',
 'bot/cogs/universitybot/extra.py',
 'bot/cogs/universitybot/fun.py',
 'bot/cogs/universitybot/games.py',
 'bot/cogs/universitybot/general.py',
 'bot/cogs/universitybot/giveaway.py',
 'bot/cogs/universitybot/ignore.py',
 'bot/cogs/universitybot/inviteTracker.py',
 'bot/cogs/universitybot/j2c.py',
 'bot/cogs/universitybot/joindm.py',
 'bot/cogs/universitybot/leveling.py',
 'bot/cogs/universitybot/logging.py',
 'bot/cogs/universitybot/mc.py',
 'bot/cogs/universitybot/moderation.py',
 'bot/cogs/universitybot/music.py',
 'bot/cogs/universitybot/server.py',
 'bot/cogs/universitybot/sticky.py',
 'bot/cogs/universitybot/ticket.py',
 'bot/cogs/universitybot/vanity.py',
 'bot/cogs/universitybot/verify.py',
 'bot/cogs/universitybot/voice.py',
 'bot/cogs/universitybot/welcome.py',
 'bot/utils/command_catalog.py',
 'bot/utils/command_metadata.py',
 'bot/utils/help.py',
 'bot/utils/links.py',
 'bot/utils/verify_store.py'])

CPU_FILES.update(['bot/utils/claudex_store.py', 'bot/utils/claudex_safety.py', 'bot/utils/claudex_knowledge.py', 'bot/cogs/commands/claudex_chat.py', 'bot/api/routes/claudex.py', 'bot/api/routes/team_tools.py', 'bot/cogs/commands/ai_chat.py', 'bot/utils/ai_chat.py'])

CPU_FILES.update(['bot/utils/ticket_ai.py'])

CPU_FILES.update(['bot/utils/claudex_diagnostics.py', 'bot/utils/http_clients.py'])
CPU_FILES.update(['bot/utils/server_beta.py', 'bot/utils/case_menu.py', 'bot/utils/case_menu_store.py',
                  'bot/api/routes/case_menu.py', 'bot/utils/rp_store.py', 'bot/utils/rp_assistant.py',
                  'bot/utils/rp_parser.py', 'bot/utils/rp_scan.py', 'bot/utils/rp_views.py',
                  'bot/cogs/commands/rp_assistant.py', 'bot/api/routes/rp_assistant.py', 'bot/utils/feature_gates.py'])
CPU_FILES.update(['bot/api/guild_language.py','bot/utils/rp_identities.py'])
CPU_FILES.update(['bot/utils/panels.py', 'bot/games/utils.py', 'bot/games/button_games/rps_buttons.py', 'bot/games/button_games/memory_game.py', 'bot/games/button_games/tictactoe_buttons.py', 'bot/games/button_games/wordle_buttons.py', 'bot/games/button_games/reaction_test_buttons.py', 'bot/games/button_games/battleship_buttons.py', 'bot/games/button_games/chess_buttons.py', 'bot/games/button_games/country_guess_buttons.py', 'bot/games/button_games/__init__.py', 'bot/games/button_games/lights_out.py', 'bot/games/button_games/twenty_48_buttons.py', 'bot/games/button_games/connect_four_buttons.py', 'bot/games/button_games/number_slider.py', 'bot/games/wordle.py', 'bot/cogs/commands/Games.py'])
CPU_FILES.update(['bot/utils/team_update.py', 'bot/utils/team_update_cards.py', 'bot/api/routes/premium.py', 'bot/utils/premium_membership.py', 'bot/utils/banner_policy.py', 'bot/utils/team_stats.py', 'bot/cogs/commands/team_stats.py'])
CPU_FILES.update(['bot/utils/nickname_store.py','bot/utils/nickname_service.py','bot/cogs/commands/nicknames.py','bot/api/routes/nicknames.py'])
CPU_FILES.update(['bot/utils/discord_control_store.py', 'bot/cogs/commands/discord_control.py', 'bot/api/routes/discord_control.py'])

CPU_FILES.update(['bot/utils/absence_shifts.py', 'bot/cogs/commands/absences.py', 'bot/utils/absence_store.py', 'bot/utils/shift_logs.py', 'bot/utils/shift_panel.py', 'bot/utils/shift_stats.py', 'bot/utils/shift_views.py'])
CPU_FILES.update(['bot/utils/lavalink_runtime.py', 'bot/utils/spotify_catalogue.py', 'bot/utils/music_search.py', 'tools/lavalink_check.py', 'docs/INFYNIX_LAVALINK_SETUP.md'])

CPU_FILES.update(['bot/utils/claudex_conversation.py'])

# Complete ticket presentation and durable absence-role integration.
CPU_FILES.update(['bot/utils/absence_roles.py', 'bot/utils/absence_views.py', 'bot/utils/ticket_cards.py', 'bot/utils/ticket_interactions.py', 'bot/utils/ticket_settings.py', 'bot/utils/ticket_notify.py', 'bot/cogs/commands/ticket.py', 'bot/cogs/commands/ticket_workflow.py', 'bot/cogs/commands/ticket_feedback.py'])

# Approval-gated special absences.
CPU_FILES.update(['bot/utils/absence_special_store.py', 'bot/utils/absence_special_views.py', 'bot/utils/absence_special_delivery.py'])

CPU_FILES.add('bot/utils/verification_security.py')
CPU_FILES.update(['bot/api/routes/backup.py', 'bot/utils/backup_runner.py',
                  'bot/utils/backup_fill.py', 'bot/utils/guild_backup.py', 'bot/utils/template_scan.py'])
CPU_FILES.add('bot/utils/team_update_copy.py')
CPU_FILES.add('bot/utils/slash_sync.py')
CPU_FILES.update(['bot/api/routes/ideas.py', 'bot/api/routes/guild_access.py', 'bot/api/routes/partnerships.py', 'bot/api/routes/tickets.py', 'bot/cogs/automod/anti_emoji_spam.py', 'bot/cogs/automod/anti_invites.py', 'bot/cogs/automod/anti_mass_mention.py', 'bot/cogs/automod/anticaps.py', 'bot/cogs/automod/antilink.py', 'bot/cogs/automod/antispam.py', 'bot/utils/broadcast_store.py', 'bot/utils/dashboard_authority.py', 'bot/utils/guild_owner.py', 'bot/utils/nuke_guard.py', 'bot/utils/partnership_delivery.py', 'bot/utils/user_actions.py'])

CPU_FILES.update(['bot/api/routes/antinuke.py', 'bot/api/schema_guard.py', 'bot/cogs/antinuke/antiIntegration.py', 'bot/cogs/antinuke/anti_member_update.py', 'bot/cogs/antinuke/antiban.py', 'bot/cogs/antinuke/antibotadd.py', 'bot/cogs/antinuke/antichcr.py', 'bot/cogs/antinuke/antichdl.py', 'bot/cogs/antinuke/antichup.py', 'bot/cogs/antinuke/antieveryone.py', 'bot/cogs/antinuke/antiguild.py', 'bot/cogs/antinuke/antikick.py', 'bot/cogs/antinuke/antiprune.py', 'bot/cogs/antinuke/antirlcr.py', 'bot/cogs/antinuke/antirldl.py', 'bot/cogs/antinuke/antirlup.py', 'bot/cogs/antinuke/antiwebhook.py', 'bot/cogs/antinuke/antiwebhookcr.py', 'bot/cogs/antinuke/antiwebhookdl.py', 'bot/utils/nuke_thresholds.py'])

CPU_FILES.add('bot/utils/config_exports.py')
CPU_FILES.add('bot/api/routes/personal_voice.py')
CPU_FILES.add('bot/cogs/events/custom_commands_service.py')
CPU_FILES.add('bot/cogs/events/mention.py')
CPU_FILES.update(['bot/api/routes/speedrun.py', 'bot/utils/speedrun_access.py', 'bot/utils/trusted_bots.py', 'bot/utils/feature_flags.py', 'bot/utils/self_test_sources.py'])

CPU_FILES.update(['bot/utils/firewall.py', 'bot/api/routes/dashboard_ai.py', 'bot/utils/ai_dashboard.py', 'bot/utils/ai_role_tools.py', 'bot/utils/ai_server_plan.py'])

# Emoji-Pack „mono“ (300 Motive). Neue Dateien, daher ohne Vorgaenger.
MONO_EMOJIS = '''
member members member_group member_add member_remove member_verified member_denied member_search member_edit
member_settings member_info member_favorite member_level_up member_swap member_profile ban unban kick timeout
warn_member mute_member jail gavel blocked warning report appeal purge suspicious watch shield protected
threat unprotected anti_raid anti_nuke anti_spam anti_link anti_bot automod captcha locked unlocked password
alarm ticket ticket_open ticket_close ticket_solved ticket_locked ticket_waiting ticket_priority ticket_claim
ticket_transfer ticket_reopen ticket_rename ticket_remove ticket_urgent ticket_search ticket_settings support
help faq call_staff conversation transcript transcript_save archive attachment inbox waiting done category
rating feedback message message_new message_delete message_edit message_pin typing reply forward mention quote
sticker gif link image send channel channel_add channel_remove channel_lock channel_unlock channel_settings
channel_hidden channel_rename slowmode voice_channel announcement forum thread stage rules role role_add
role_remove role_check role_denied role_lock role_settings role_edit role_special role_temp permissions
permission_add permission_remove permission_ok permission_denied owner admin moderator supporter developer
designer trainee vip booster creator partner team tester shift friend application form application_accept
application_reject application_wait application_new application_edit application_review checklist signature
interview certificate exam member_list application_closed yes no info question important add remove dot
selected partial loading online offline idle verified mic mic_off headphones deafened volume_low volume_off
camera camera_off stream call hang_up join_to_create voice_lock voice_owner record music play pause stop next
previous forward_seek rewind shuffle repeat repeat_one playlist track radio equalizer home server
server_settings server_backup server_error website discover invite join leave boost structure folder
folder_add folder_lock trophy medal leaderboard progress xp star goal coins wallet shop cart payment receipt
product discount giveaway giveaway_winner giveaway_ended event event_add event_cancel event_join clock
reminder timer countdown birthday party poll vote welcome love like dislike applause thanks news idea bell
bell_ring bell_off gaming new hot smile edit delete search filter copy save download upload refresh undo share
pin unpin hide settings left right up down first last open_external menu more bullet one two three four five
bot bot_add bot_settings bot_error command code database system restart connected cloud bug maintenance
performance statistics
'''.split()
CPU_FILES.update(['bot/assets/emojis/cloudtix/mono/emojis.json',
                  *('bot/assets/emojis/cloudtix/mono/' + key + '.png' for key in MONO_EMOJIS)])

# Widerruf von Boost-Premium mit Eingangsbestaetigung.
CPU_FILES.update(['bot/utils/premium_boosts.py', 'bot/cogs/events/premium_boosts.py'])
CPU_FILES.update(['bot/utils/io_threads.py', 'bot/utils/public_growth.py', 'bot/api/routes/firewall.py'])
CPU_FILES.update(['bot/api/ticket_panels.py', 'bot/cogs/commands/welcome.py', 'bot/cogs/events/greet2.py', 'bot/utils/greet_extras.py', 'bot/utils/greet_render.py', 'bot/utils/message_layouts.py'])
CPU_FILES.update(['bot/utils/template_features.py'])

# Alle Bot-Nachrichten in Components V2 mit dem Paket mono.
MONO_EXTRA = '''
wink laughing happy dizzy shocked unimpressed melting sad skull brain dice eight_ball six seven
eight nine gold silver bronze disc_red disc_blue disc_empty mark_x mark_o rock paper scissors
card_hit card_stand cherries orange avocado pepper carrot cookie ice_cream coffee pizza burger fish
flower panda premium books anonymous car mouse thunder palette fingerprint id_card mobile moon money
bank package trend_down sword autoplay language slow_connection medium_connection
rocket shield_check globe link_blue
'''.split()
CPU_FILES.update(['bot/assets/emojis/cloudtix/mono/map.json',
    'bot/api/panel_restore.py',
    'bot/api/routes/applications.py',
    'bot/api/routes/compose.py',
    'bot/api/routes/giveaways.py',
    'bot/cogs/commands/applications.py',
    'bot/cogs/commands/autoresponder.py',
    'bot/cogs/commands/blackjack.py',
    'bot/cogs/commands/leveling.py',
    'bot/cogs/events/anonchat_service.py',
    'bot/cogs/events/partner_handoff.py',
    'bot/cogs/events/stickymessage.py',
    'bot/cogs/events/todo.py',
    'bot/games/chess_game.py',
    'bot/games/connect_four.py',
    'bot/games/country_guess.py',
    'bot/games/reaction_test.py',
    'bot/games/rps.py',
    'bot/games/tictactoe.py',
    'bot/games/twenty_48.py',
    'bot/games/typeracer.py',
    'bot/utils/cv2.py',
    'bot/utils/joindm_store.py',
    'bot/utils/message_builder.py',
    'bot/utils/message_colors.py',
    'bot/utils/message_style.py',
    *('bot/assets/emojis/cloudtix/mono/' + key + '.png' for key in MONO_EXTRA)])

# Beta Ticket-KI des Support-Servers samt Wissen und Bildanleitungen.
SUPPORT_GUIDES = {'desktop': 'antinuke applications automod autorole backup dashboard-access j2c joindm leveling logging reactionroles server-stats setup sticky supportqueue tickets verification welcome'.split(),
                  'mobile': 'antinuke automod autorole backup j2c joindm leveling logging reactionroles server-stats setup sticky supportqueue verification welcome'.split()}
CPU_FILES.update(['bot/api/routes/support_ai.py',
    'bot/cogs/commands/support_ai.py',
    'bot/utils/official_server.py',
    'bot/utils/support_ai_context.py',
    'bot/utils/support_ai_engine.py',
    'bot/utils/support_ai_guides.py',
    'bot/utils/support_ai_knowledge.py',
    'bot/utils/support_ai_language.py',
    'bot/utils/support_ai_media.py',
    'bot/utils/support_ai_store.py',
    'bot/utils/support_ai_views.py',
    'bot/utils/ticket_ai_inputs.py',
    'bot/assets/support_ai/knowledge.json.gz',
    'bot/assets/support_ai/knowledge-1.json.gz',
    'bot/assets/support_ai/knowledge-2.json.gz',
    'bot/assets/support_ai/guides/guides.json',
    *('bot/assets/support_ai/guides/' + key + '-' + view + '.webp' for view, keys in SUPPORT_GUIDES.items() for key in keys)])

CPU_FILES.update(['bot/utils/cloudy_chat.py', 'bot/utils/cloudy_navigation.py', 'bot/utils/cloudy_knowledge.py',
    'bot/utils/cloudy_intents.py', 'bot/utils/cloudy_dialogue.py', 'bot/utils/cloudy_audit.py', 'bot/utils/ticket_ai_matching.py', 'dashboard/public/cloudy-knowledge.json'])

CPU_FILES.update(['bot/utils/moderation_notices.py'])
CPU_FILES.update(['bot/utils/jail_store.py', 'bot/utils/jail_service.py', 'bot/cogs/commands/jail.py',
                  'bot/api/routes/extras.py', 'bot/utils/extras_store.py'])
CPU_FILES.update(['bot/utils/guild_i18n.py', 'bot/utils/guild_translations.json', 'bot/utils/dm_translations.json',
                  'bot/utils/self_test_process.py'])

# Booster und Einladungs-Log neu: gemeinsame Nachricht, Banner, Verlauf.
CPU_FILES.update(['bot/utils/community_cards.py',
          'bot/utils/boost_service.py',
          'bot/utils/invite_service.py',
          'bot/utils/teamlist_media.py',
          'bot/utils/speedrun_handover.py',
          'bot/cogs/commands/tracking.py'])

# Bio des Hauptbots.
CPU_FILES.update(['bot/utils/app_bio.py'])

# Honeypot neu, Nachtmodus entfernt.
CPU_FILES.update(['bot/utils/bot_duties.py', 'bot/utils/bot_bridge.py', 'bot/utils/custom_bot_checks.py', 'bot/utils/custom_bot_panels.py', 'bot/utils/custom_bot_scope.py',
          'bot/utils/verification_roles.py', 'bot/utils/verification_delivery.py', 'bot/utils/verification_guard.py', 'bot/utils/interaction_notices.py',
          'bot/database/hosting.py'])
CPU_FILES.update(['bot/utils/honeypot.py', 'bot/utils/honeypot_service.py', 'bot/utils/ai_honeypot.py', 'bot/cogs/commands/honeypot.py',
                  'bot/api/routes/honeypot.py', 'bot/utils/retired_nightmode.py', 'bot/utils/command_surface.py'])

# Vanity-Rollen und Benachrichtigungen neu, Sprachrollen entfernt.
CPU_FILES.update([
    'bot/api/routes/diagnose.py',
    'bot/api/routes/social.py',
    'bot/api/routes/vanity.py',
    'bot/api/routes/voice.py',
    'bot/api/schemas.py',
    'bot/cogs/commands/notify.py',
    'bot/cogs/commands/vanityroles.py',
    'bot/utils/ai_social.py',
    'bot/utils/ai_vanity.py',
    'bot/utils/dashboard_roles.py',
    'bot/utils/emoji.py',
    'bot/utils/retired_voice_roles.py',
    'bot/utils/social_platforms.py',
    'bot/utils/social_service.py',
    'bot/utils/social_store.py',
    'bot/utils/vanity_service.py',
    'bot/utils/vanity_store.py',
    'bot/utils/voice_store.py',
])

# Server-Statistiken neu: gemeinsame Regeln und KI-Anbindung.
CPU_FILES.update(['bot/utils/ai_server_stats.py', 'bot/utils/server_stats_service.py'])

# Einstellungen und Bot-Design neu: jede Einstellung wirkt, Namensstile von Discord, KI-Anbindung.
CPU_FILES.update([
    'bot/api/routes/moderation.py',
    'bot/cogs/events/feature_enforcement.py',
    'bot/utils/ai_behaviour.py',
    'bot/utils/ai_design.py',
    'bot/utils/guild_design.py',
    'bot/utils/guild_settings.py',
    'bot/utils/name_style.py',
])

# Auto-Rollen und Reaktions-Rollen neu, Rollenmenues zusammengefuehrt.
CPU_FILES.update([
    'bot/api/routes/memberperks.py',
    'bot/api/routes/reactionroles.py',
    'bot/cogs/commands/reactionroles.py',
    'bot/cogs/events/autorole.py',
    'bot/utils/ai_autorole.py',
    'bot/utils/ai_reactionroles.py',
    'bot/utils/autorole_service.py',
    'bot/utils/autorole_store.py',
    'bot/utils/reaction_role_service.py',
    'bot/utils/reaction_role_store.py',
])

# Entfernte Module: bekannte Staende werden gesichert und vom Server geloescht.
CPU_REMOVED = {'bot/cogs/commands/emergency.py', 'bot/cogs/commands/nightmode.py', 'bot/cogs/events/nightmode_schedule.py',
               'bot/cogs/commands/Invc.py', 'bot/utils/youtube_watch.py', 'bot/cogs/events/selfroles.py'}

# Anti-Nuke und AutoMod neu, ein Banner-Standard fuer alle Module.
CPU_FILES.update([
    'bot/api/routes/nukealert.py',
    'bot/cogs/commands/extraown.py',
    'bot/utils/automod_store.py',
    'bot/utils/support_queue.py',
    'bot/cogs/antinuke/guard.py',
    'bot/cogs/automod/guard.py',
    'bot/utils/ai_antinuke.py',
    'bot/utils/ai_automod.py',
    'bot/utils/ai_banner.py',
    'bot/utils/antinuke_engine.py',
    'bot/utils/antinuke_service.py',
    'bot/utils/antinuke_store.py',
    'bot/utils/automod_engine.py',
    'bot/utils/automod_service.py',
    'bot/utils/protection_cards.py',
    'bot/utils/protection_commands.py',
])
CPU_REMOVED.update([
    'bot/cogs/antinuke/antiIntegration.py',
    'bot/cogs/antinuke/anti_member_update.py',
    'bot/cogs/antinuke/antiban.py',
    'bot/cogs/antinuke/antibotadd.py',
    'bot/cogs/antinuke/antichcr.py',
    'bot/cogs/antinuke/antichdl.py',
    'bot/cogs/antinuke/antichup.py',
    'bot/cogs/antinuke/antieveryone.py',
    'bot/cogs/antinuke/antiguild.py',
    'bot/cogs/antinuke/antikick.py',
    'bot/cogs/antinuke/antiprune.py',
    'bot/cogs/antinuke/antirlcr.py',
    'bot/cogs/antinuke/antirldl.py',
    'bot/cogs/antinuke/antirlup.py',
    'bot/cogs/antinuke/antiwebhook.py',
    'bot/cogs/antinuke/antiwebhookcr.py',
    'bot/cogs/antinuke/antiwebhookdl.py',
    'bot/cogs/automod/anti_emoji_spam.py',
    'bot/cogs/automod/anti_invites.py',
    'bot/cogs/automod/anti_mass_mention.py',
    'bot/cogs/automod/anticaps.py',
    'bot/cogs/automod/antilink.py',
    'bot/cogs/automod/antispam.py',
    'bot/utils/nuke_policy.py',
])
CPU_FILES -= CPU_REMOVED

# Obergrenze des gepackten Pakets samt Emoji-Bildern.
CPU_PATCH_LIMIT = 6 * 1024 * 1024

def cpu_apply_bytes(project, payload, expected):
    if hashlib.sha256(payload).hexdigest()!=expected:raise ValueError('CPU-Update-Pruefsumme falsch.')
    files={}
    with zipfile.ZipFile(io.BytesIO(payload)) as archive:
        total=0
        for item in archive.infolist():
            name=item.filename;path=PurePosixPath(name)
            if (path.is_absolute() or '..' in path.parts or str(path)!=name or name in files
                    or name not in CPU_FILES|{'manifest.json'} or item.is_dir()
                    or (item.external_attr>>16)&0o170000==0o120000):
                raise ValueError('Unzulaessiger CPU-Update-Eintrag.')
            total+=item.file_size
            if total>12*1024*1024 or len(files)>len(CPU_FILES):raise ValueError('CPU-Update zu gross.')
            files[name]=archive.read(item)
    manifest=json.loads(files.pop('manifest.json'))
    if set(files)!=CPU_FILES or set(manifest['files'])!=CPU_FILES or not set(manifest.get('removed',{}))<=CPU_REMOVED:raise ValueError('CPU-Update unvollstaendig.')
    for name,data in files.items():
        if hashlib.sha256(data).hexdigest()!=manifest['files'][name]['after']:raise ValueError('CPU-Quelldatei nicht verifiziert.')
    import re
    if not re.fullmatch(r'[a-f0-9]{40}',manifest['commit']):raise ValueError('Ungueltige CPU-Update-Version.')
    changed=[];unknown=[]
    for name in sorted(CPU_FILES):
        target=project/name
        for parent in [target,*target.parents]:
            if parent==project.parent:break
            if parent.is_symlink():raise ValueError('Verknuepfter CPU-Update-Pfad.')
        current=target.read_bytes() if target.exists() else None
        digest=hashlib.sha256(current).hexdigest() if current is not None else None
        if digest==manifest['files'][name]['after']:continue
        meta=manifest['files'][name]
        if digest in meta.get('keep',[]):
            print('[CloudTIX CPU] Bekannte eigene Fassung bleibt erhalten: '+name,flush=True)
            continue
        allowed=meta['accepted_before'] if 'accepted_before' in meta else [meta['before']]
        if digest not in allowed:
            unknown.append(name+' ('+(digest[:12] if digest else 'fehlt')+')');continue
        changed.append((name,current))
    removed=[]
    for name,known in sorted(manifest.get('removed',{}).items()):
        target=project/name
        for parent in [target,*target.parents]:
            if parent==project.parent:break
            if parent.is_symlink():raise ValueError('Verknuepfter CPU-Update-Pfad.')
        if not target.exists():continue
        current=target.read_bytes()
        if hashlib.sha256(current).hexdigest() in known:removed.append((name,current))
        else:print('[CloudTIX CPU] Entferntes Modul mit eigener Aenderung bleibt ungenutzt liegen: '+name,flush=True)
    if unknown:
        raise ValueError('Quelldatei weicht vom vorgesehenen Stand ab: '+', '.join(unknown)+'; keine Dateien geaendert. Aktuelle gepruefte start.py verwenden; eigene Quellaenderungen vorher sichern.')
    if not changed and not removed:return manifest
    backup=project/'.cpu-source-backups'/manifest['commit']
    if backup.is_symlink() or backup.parent.is_symlink():raise ValueError('Verknuepfter Sicherungsordner.')
    backup.mkdir(parents=True,exist_ok=True)
    for name,old in changed+removed:
        if old is not None:
            target=backup/name
            for parent in [target,*target.parents]:
                if parent==project.parent:break
                if parent.is_symlink():raise ValueError('Verknuepfter Quellsicherungspfad.')
            target.parent.mkdir(parents=True,exist_ok=True)
            if target.exists() and target.read_bytes()!=old:raise ValueError('Abweichende Quellsicherung vorhanden.')
            if not target.exists():target.write_bytes(old)
    applied=[]
    with tempfile.TemporaryDirectory(prefix='.cpu-source-stage-',dir=project) as directory:
        for name,_ in changed:
            staged=Path(directory)/name;staged.parent.mkdir(parents=True,exist_ok=True);staged.write_bytes(files[name])
        try:
            for name,old in changed:
                target=project/name;target.parent.mkdir(parents=True,exist_ok=True)
                os.replace(Path(directory)/name,target);applied.append((name,old))
            for name,old in removed:
                (project/name).unlink();applied.append((name,old))
        except BaseException:
            for name,old in reversed(applied):
                target=project/name
                if old is None:target.unlink()
                else:
                    restored=Path(directory)/'rollback';restored.write_bytes(old);os.replace(restored,target)
            raise
    print('[CloudTIX CPU] Optimierte Quellen eingerichtet; bisherige Quellen gesichert unter '+str(backup),flush=True)
    return manifest


def cpu_apply_update(project):
    import re
    if not re.fullmatch(r'https://github.com/Fufi1925/Claudtix/releases/download/[A-Za-z0-9._-]+/cpu-update[.]zip',CPU_PATCH_URL):
        raise ValueError('CPU-Update wurde noch nicht veroeffentlicht.')
    if not re.fullmatch(r'[a-f0-9]{64}',CPU_PATCH_SHA256):raise ValueError('Ungueltige CPU-Update-Pruefsumme.')
    cache=project/'.cpu-source-updates'
    if cache.is_symlink():raise ValueError('Verknuepfter CPU-Update-Cache.')
    cache.mkdir(exist_ok=True)
    saved=cache/(CPU_PATCH_SHA256+'.zip')
    if saved.is_symlink():raise ValueError('Verknuepftes CPU-Update-Archiv.')
    payload=saved.read_bytes() if saved.is_file() and saved.stat().st_size<=CPU_PATCH_LIMIT else b''
    if hashlib.sha256(payload).hexdigest()!=CPU_PATCH_SHA256:
        if CPU_PATCH_INLINE:
            import base64
            payload=base64.b64decode(CPU_PATCH_INLINE,validate=True)
        else:
            with urllib.request.urlopen(CPU_PATCH_URL,timeout=60) as response:
                if not response.geturl().startswith('https://'):raise ValueError('Unsichere CPU-Update-Weiterleitung.')
                payload=response.read(CPU_PATCH_LIMIT+1)
        if len(payload)>CPU_PATCH_LIMIT or hashlib.sha256(payload).hexdigest()!=CPU_PATCH_SHA256:raise ValueError('CPU-Update-Groesse oder Pruefsumme falsch.')
        saved.write_bytes(payload)
    manifest=cpu_apply_bytes(project,payload,CPU_PATCH_SHA256)
    # Hosting filters remove host metadata before backup. Carry neutral
    # names until the bot-only hook restores the existing changelog interface.
    os.environ['CLOUDTIX_CPU_SOURCE_COMMIT']=manifest['commit']
    os.environ['CLOUDTIX_CPU_SOURCE_MESSAGE']=manifest.get('message','Infynix CPU-Update')
    os.environ['PYTHONPATH']=str(project/'hosting/cpu_fix/boot')+os.pathsep+os.environ.get('PYTHONPATH','')

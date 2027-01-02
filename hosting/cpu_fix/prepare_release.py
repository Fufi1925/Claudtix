"""Create a small source-only CPU update and preserve the existing native pin."""
import hashlib
import io
import base64
import importlib.util
import json
from pathlib import Path
import subprocess
import zipfile

ROOT=Path(__file__).resolve().parents[2]
FILES=['bot/cogs/commands/anti_unwl.py',
 'bot/api/routes/design.py',
 'bot/api/routes/custom_bots.py',
 'bot/api/routes/music_bots.py',
 'bot/utils/music_bots.py',
 'bot/utils/music_bot_runtime.py',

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
 'requirements-release.lock']

# Runtime changes delivered after the previously uploaded 1bbbb74f starter.
FILES += ['bot/api/routes/commands.py',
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
 'bot/utils/verify_store.py']
FILES += ['bot/utils/claudex_store.py', 'bot/utils/claudex_safety.py', 'bot/utils/claudex_knowledge.py', 'bot/cogs/commands/claudex_chat.py', 'bot/api/routes/claudex.py', 'bot/api/routes/team_tools.py', 'bot/cogs/commands/ai_chat.py', 'bot/utils/ai_chat.py']

FILES += ['bot/utils/ticket_ai.py']

FILES += ['bot/utils/claudex_diagnostics.py', 'bot/utils/http_clients.py']
FILES += ['bot/utils/server_beta.py', 'bot/utils/case_menu.py', 'bot/utils/case_menu_store.py',
          'bot/api/routes/case_menu.py', 'bot/utils/rp_store.py', 'bot/utils/rp_assistant.py',
          'bot/utils/rp_parser.py', 'bot/utils/rp_scan.py', 'bot/utils/rp_views.py',
          'bot/cogs/commands/rp_assistant.py', 'bot/api/routes/rp_assistant.py', 'bot/utils/feature_gates.py']
FILES += ['bot/api/guild_language.py','bot/utils/rp_identities.py']
FILES += ['bot/utils/panels.py', 'bot/games/utils.py', 'bot/games/button_games/rps_buttons.py', 'bot/games/button_games/memory_game.py', 'bot/games/button_games/tictactoe_buttons.py', 'bot/games/button_games/wordle_buttons.py', 'bot/games/button_games/reaction_test_buttons.py', 'bot/games/button_games/battleship_buttons.py', 'bot/games/button_games/chess_buttons.py', 'bot/games/button_games/country_guess_buttons.py', 'bot/games/button_games/__init__.py', 'bot/games/button_games/lights_out.py', 'bot/games/button_games/twenty_48_buttons.py', 'bot/games/button_games/connect_four_buttons.py', 'bot/games/button_games/number_slider.py', 'bot/games/wordle.py', 'bot/cogs/commands/Games.py']
FILES += ['bot/utils/team_update.py', 'bot/utils/team_update_cards.py', 'bot/api/routes/premium.py', 'bot/utils/premium_membership.py', 'bot/utils/banner_policy.py', 'bot/utils/team_stats.py', 'bot/cogs/commands/team_stats.py']
FILES += ['bot/utils/nickname_store.py','bot/utils/nickname_service.py','bot/cogs/commands/nicknames.py','bot/api/routes/nicknames.py']
FILES += ['bot/utils/discord_control_store.py', 'bot/cogs/commands/discord_control.py', 'bot/api/routes/discord_control.py']

FILES += ['bot/utils/claudex_conversation.py']

# Complete ticket presentation and durable absence-role integration.
FILES += ['bot/utils/absence_roles.py', 'bot/utils/absence_views.py', 'bot/utils/ticket_cards.py', 'bot/utils/ticket_interactions.py', 'bot/utils/ticket_settings.py', 'bot/utils/ticket_notify.py', 'bot/cogs/commands/ticket.py', 'bot/cogs/commands/ticket_workflow.py', 'bot/cogs/commands/ticket_feedback.py']

# Approval-gated special absences.
FILES += ['bot/utils/absence_special_store.py', 'bot/utils/absence_special_views.py', 'bot/utils/absence_special_delivery.py']

BASE='4e30506dec60aaf7ac704f8e4603966426713439'
FILES += ['bot/utils/absence_shifts.py', 'bot/cogs/commands/absences.py', 'bot/utils/absence_store.py', 'bot/utils/shift_logs.py', 'bot/utils/shift_panel.py', 'bot/utils/shift_stats.py', 'bot/utils/shift_views.py']
FILES += ['bot/utils/lavalink_runtime.py', 'bot/utils/spotify_catalogue.py', 'bot/utils/music_search.py', 'tools/lavalink_check.py', 'docs/INFYNIX_LAVALINK_SETUP.md']

BASES=[BASE,'99425e144c9ef9f2bd837e4db074f7bf2a4588d6','e96e1d102e106958e4fdf651c2fe9d3dc8dcf8c3','a184d82dc9e49e1fdcb1d32efbf8ee013820bac6','533cb5e7f9baac63e6663d74e06bdc554d8ef05e','8ca8b1cf602a51552c465f6866ade52f9c40217d','a025cb4c963ce3325209cde2ff3b5eab2b5377e7','f35703054ce0696204963aa137e5f52a1fcede9c','7514b9af135a0f392654ac393bb374ee7772466c','d2e7bdebfe4837bc3f2986db7f7c20d16e8d8cad','98db27c0611b72807e6a032aa7eea2b869cfab3a','32b9df6e7c386ae5302e90504e40c07878d373ce','4f44149385cc3b75dbbddd80b5bed92a7b7337e1','c36a8c0054957a8e06d52d5a323d749a5c859a13','14ed214b8bb5b17ab6183c487abc7dc981171d9f','f2ca652c941a4627684875f2552143be30bb4c82','4732b3b083aef33a90cde0929368e1e59a837450','935ac9d03e8a0ef76749e9a906497d39d299fdd7','87fcaca8edddd737be409e697884502b82bd2289','64b4096e7ae23caafa2a64d4412d6d84a150ee28','16eef1b4344c9c7174c8ea69334e4b6695d42e51','6d469afbbf457de5d1606e5d5014067bf5d03205','7ddd0bdd88f74726fbb7fb3d4c0e4cd72a655946','faa47945bfc4bc797ccb56b242a9d83f14d88bda','8f2786cf02851e540d75193d4a298440bedb1f14','37c0610fda2ff510c66e5e918efc36f1cb6ef6e9','b98f3b2fe400bbe7a1db213d2992e9d940243578','fe73f788b24646b68a15d8785e2868fff43b9ddc']
# Accept the exact prior embedded release and the current source checkout.
BASES += ['7ee0ef710e3ce0881a3ba0e1500e4dd9480f6e7c']
BASES += ['3dc79ed79fbbcb08ba83103e7b0841880da82402']
BASES += ['a9e51a99d9250942310e7c1c0f7c106537ffa25c','c832510ad261fe396882cf0ff6c2403fda2354be','f7bee8539a80345ec320e2f3b52a09125f540a12','a00eec320c9aa10ad0e24b264caba30795b777db','e54b8eaf9e266d272b20b573a9bdcae80f657ecc','bc1e4e4645e40a2ccc22d7100601090e2ea97f9d']
BASES += ['4361a29e34c6c37b8903ea0834055444f6a78327', 'bc342d036447e9ac5ff32b074d0da6b98a146edf']
BASES += ['cb44e8bc5eda4788882dd636d72371b0029beda5', 'f3cf1e6b9260134c52e245639a87e7c41a7dabc9']
BASES += ['395fe67f78364db12c244c695e6aa885b8eaf0b7']
BASES += ['f9f4d96e175cbf59ddd2e43c9b82300917572a01','b935537faed6dc577ede3c85825f681363f114c6']
BASES += ['5c62309f3dca74365b2288fad12546003bec728f', 'c71e6608a6c64f2725cbcdf7dbef221b00ad70df', 'a5be172a36a2142a6006ee093522ea95179d70c4', '2e25a4db59131bd3a13c747e239045ae74e78f2a', '70260e2e7f831c6330610b5abf1214d2c450057c', '1bbbb74fa15db24ecfca6022ac7e1847c0d49b07', '7798539fe130c58834d03768bc829fa8168dcb67', 'dce20ee8d3621778456c4f037957362adeba63bf']
BASES += ['c69df52dd050cfe0026590be25e70a04ed49cec4', 'e5c10f4d9c2f89f0679a4d695c0ee929dfb4cb9a']
BASES += ['26a11c800b9ab8a08ae0f76c58383bc92a77918b']
BASES += ['0f85ccd72db28f2e044b78a7646076a6ca969810']
NATIVE_URL='https://github.com/Fufi1925/Claudtix/releases/download/infynix-native-4e30506d/native-musl-x86_64.tar.gz'
NATIVE_SHA='a5285ffe43328605642bb7d18a93812accb6fdb0a06165dc29913cddde9b1f1a'



def historical_hashes(bases, files):
    """Only absent tree entries mean a missing source; unreadable blobs abort.

    Read committed sources in one batch. A partial clone can otherwise turn a
    failed lazy download into an accepted missing-file hash and repeat the same
    download thousands of times while building the recovery starter.
    """
    selected = set(files)
    trees = {}
    objects = set()
    for base in bases:
        listing = subprocess.check_output(['git', 'ls-tree', '-rz', '--full-tree', base, '--', *files], cwd=ROOT)
        entries = {}
        for record in listing.split(b'\0'):
            if not record:
                continue
            metadata, _, path = record.partition(b'\t')
            mode, kind, oid = metadata.split()
            name = path.decode('utf-8')
            if name not in selected or kind != b'blob' or mode not in {b'100644', b'100755'}:
                raise ValueError('Historischer Quellpfad ist keine regulaere erlaubte Datei.')
            entries[name] = oid
            objects.add(oid)
        trees[base] = entries
    ordered = sorted(objects)
    result = subprocess.run(['git', 'cat-file', '--batch'], cwd=ROOT,
        input=b''.join(oid + b'\n' for oid in ordered), capture_output=True)
    if result.returncode:
        raise ValueError('Historische Projektquellen konnten nicht vollstaendig geladen werden; kein Starter erstellt.')
    stream = io.BytesIO(result.stdout)
    digests = {}
    for oid in ordered:
        header = stream.readline().split()
        if len(header) != 3 or header[:2] != [oid, b'blob'] or not header[2].isdigit():
            raise ValueError('Historische Quelldatei fehlt oder ist nicht lesbar; kein Starter erstellt.')
        size = int(header[2])
        data = stream.read(size)
        if len(data) != size or stream.read(1) != b'\n':
            raise ValueError('Historische Quelldatei wurde unvollstaendig gelesen; kein Starter erstellt.')
        digests[oid] = hashlib.sha256(data).hexdigest()
    return {base: {name: digests[oid] for name, oid in entries.items()} for base, entries in trees.items()}


FILES += ['bot/utils/verification_security.py']
FILES += ['bot/api/routes/backup.py', 'bot/utils/backup_runner.py',
          'bot/utils/backup_fill.py', 'bot/utils/guild_backup.py', 'bot/utils/template_scan.py']
FILES += ['bot/utils/team_update_copy.py']
FILES += ['bot/utils/slash_sync.py']
BASES += ['9376f20a4471718e9674c4cb9403eefae26cd418',
          '9507d96a945cf346d39fef8a00ad31f070f9fd5a']
BASES += ['307f40a0b29bbfe7cd547669455a0e7087f8fcf9']
BASES += ['2a22769ca30d089dd4c1d3504245c2cade8f8263']

FILES += ['bot/api/routes/ideas.py', 'bot/api/routes/guild_access.py', 'bot/api/routes/partnerships.py', 'bot/api/routes/tickets.py', 'bot/cogs/automod/anti_emoji_spam.py', 'bot/cogs/automod/anti_invites.py', 'bot/cogs/automod/anti_mass_mention.py', 'bot/cogs/automod/anticaps.py', 'bot/cogs/automod/antilink.py', 'bot/cogs/automod/antispam.py', 'bot/utils/broadcast_store.py', 'bot/utils/dashboard_authority.py', 'bot/utils/guild_owner.py', 'bot/utils/nuke_guard.py', 'bot/utils/partnership_delivery.py', 'bot/utils/user_actions.py']
BASES += ['0c004949df00b7b8c4f42b5b6734460e714e1626']

FILES += ['bot/api/routes/antinuke.py', 'bot/api/schema_guard.py', 'bot/cogs/antinuke/antiIntegration.py', 'bot/cogs/antinuke/anti_member_update.py', 'bot/cogs/antinuke/antiban.py', 'bot/cogs/antinuke/antibotadd.py', 'bot/cogs/antinuke/antichcr.py', 'bot/cogs/antinuke/antichdl.py', 'bot/cogs/antinuke/antichup.py', 'bot/cogs/antinuke/antieveryone.py', 'bot/cogs/antinuke/antiguild.py', 'bot/cogs/antinuke/antikick.py', 'bot/cogs/antinuke/antiprune.py', 'bot/cogs/antinuke/antirlcr.py', 'bot/cogs/antinuke/antirldl.py', 'bot/cogs/antinuke/antirlup.py', 'bot/cogs/antinuke/antiwebhook.py', 'bot/cogs/antinuke/antiwebhookcr.py', 'bot/cogs/antinuke/antiwebhookdl.py', 'bot/utils/nuke_thresholds.py']
BASES += ['0de67d056cf9eec97825ad6e5b2ca81681aba6e5']

FILES += ['bot/utils/config_exports.py']
FILES += ['bot/api/routes/personal_voice.py']
BASES += ['182f6e06f442c9365e491311d0d513e997e56081']
# Die letzten veroeffentlichten Voice-Releases sind vertrauenswuerdige
# Vorgangerversionen. Ohne sie wird eine unveraenderte lokale Voice-Route
# vom naechsten Starter faelschlich als unbekannte Quelldatei abgelehnt.
# Weiterhin nur exakt historisch verifizierte SHA256-Quellstaende zulassen.
BASES += ['6d1c530389e7a2d172240347f85a41f57b6c6839',
          '3416eb57a7ff67c83d68044e37e06db8758a5861']
# Official previously published voice-stats builds can already be installed
# on Infynix. Accept only their exact SHA256 source states, never arbitrary edits.
BASES += ['c5cb4b608a05047ba6e78b034fe874648f2dbb12',
          'd74f4a86ad93fc66cac5a1686ba59ae194127f36',
          '72afc31ee28184df8c7e28372cf0911a6299b2b1',
          'afde2626bb7861bfb4a3e1b868fd3c3af0320a2f',
          '988e6f20ea8d79d2c9fd81fbb341fb2d2b5e93d1',
          '032961ca9dccf8fbc10302875390b742ed994a67',
          '58779d0d3199628b9f05082d9d06909ba61dde8e',
          '2d689b3e7b76d63072c5ed0bb50a66fe650681cd',
          '464ee38218b4b4d0b9c07976f4e81af303d863a7']

# Rechteprüfung und Custom Commands: Der Fix muss auch bestehende Infynix-
# Installationen erreichen. Vorgänger ist der letzte Stand von main davor.
FILES += ['bot/cogs/events/custom_commands_service.py']
BASES += ['28e90903db2e166e3679b78458ffe46f6f8c60ca']

# Umbenennung auf CloudTIX/Infynix: sichtbare Texte und Übersetzungen.
# Vorgänger ist das zuletzt veröffentlichte Startpaket.
FILES += ['bot/api/routes/speedrun.py', 'bot/utils/speedrun_access.py', 'bot/utils/trusted_bots.py', 'bot/utils/feature_flags.py', 'bot/utils/self_test_sources.py']
BASES += ['0ac7a8bc4d77ea1b12011922c7a4a404e034a9a8']

FILES += ['bot/utils/firewall.py', 'bot/api/routes/dashboard_ai.py', 'bot/utils/ai_dashboard.py', 'bot/utils/ai_role_tools.py', 'bot/utils/ai_server_plan.py']
BASES += ['987c4be652c9a60bffe5315a9a8b4d900524c356', '7dac00ff457893494695bc52c74d23f372ae70da',
          '63f7d12c43b388847a8d5ef7307e89fd02bdc8da']
# Die KI-Dateien kamen bisher nicht ueber dieses Paket auf den Server. Jeder auf
# main veroeffentlichte Stand kann dort liegen; nur diese exakten Quellen annehmen.
BASES += ['30ed8937d2b6f01b7dc66bbdbe8fc0eaff0456e6',
          'a68a6f3e6234b9265fdd096963a1a3300cb4251d',
          '95fa86e864d967175e1393d9a8778f3a83489982',
          'd7de6e677389b900a4cd073b74276110a2585af8',
          '3081ff1c5df49ce128b091d7140f778dd93aa0b1',
          'e53e284d81e7ef9cf6c698519ac2c66b3db4b388',
          '346623e7a3e78e256deb00da17178ca03dbf3c3a',
          '9b4ddfc907fc67f24d63e7ec097b83e90ad47f96',
          'c5a14bf1ddb2942313be9e0908fe6d43bb09f97a',
          'cc02c0ec78ba6d4d11a940fd6fd3c1d1aa502094',
          '96083109281c6c1847137e1fb9c8de8384ef32d5',
          '4f43c54bd2d65c259a882c4a3141c7752c272d99',
          '84354f6c26203620d0c5a3635da05b0fdfc94602',
          '6ccf448bc1caebd4f4c6b0c6e899521d51b88b97',
          'c678c87bdbeae709ca566cfa8b2f642bbf3e03f6']

# Alle seit dem ersten Infynix-Paket auf main veroeffentlichten Quellstaende.
BASES += ['1583db4be90a62d4848ae0f6f8820e6693954b11',
          '3e7b297decc3729bcc0ab6c97b1feb7741f308ee',
          '821ccda845ffd26da7535ed706235694e6d0eb04',
          '24ff86a7e90d767b1baffaf80b26e9a1eb2a3a38',
          '53d9d45291a2b109412fb07f0ea0ac528eb6137a',
          'a868c018e2296e7d0b924cc3489f04286b26fc05',
          '09768fb65127a773650413b730af984ff3a6ed76',
          '78df5cc95ffc974c6270d109afd33b9ebed52dff',
          '9f0958524ef14fa04073faca9ffdb6f7de13b560',
          'b0f4c4ee3cec3711a1dfd6f8f7e726216bc5af03',
          '62aebbc757f2e55e03b147d52b6e2444f00901b5',
          'abf49d6738db32d48b99986ba59536f25e3cffec',
          'e035dfe4f2df77a6715f2e3d268bb489deb74136',
          'bb3517b4e4263caa14b6b779977edace3c1c3a74',
          'cfaf5da241410110973787958cecdf2bb86b98e6',
          'b87832a2ed90150d0e4512bd2fc74d34cc6246be',
          '3d2a344f966e37e1b3a53bb31c63a582c44976c8',
          '233202fc39184a6f0596f1e9f11c57f9ed9e18f4',
          '67168e69fa49eb98753cbbd5ea87b06f56c614f6',
          'e67f6ae827a7880aac6b1460d07f04465efdbc7f',
          '5002a4fe751dedd13515dc4cffeb6cc623f52d6d']

# Ticket-Erinnerungen und Kategorien per KI-Verbindung: letzter Stand davor.
BASES += ['4843af1a0f02feecd7976084b0b2c9c3178474a8']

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
FILES.extend(['bot/assets/emojis/cloudtix/mono/emojis.json',
              *('bot/assets/emojis/cloudtix/mono/' + key + '.png' for key in MONO_EMOJIS)])
BASES += ['4dfa07fa79e1fab487aa6aa911f091a7e13779c4']

# Widerruf von Boost-Premium mit Eingangsbestaetigung: letzter Stand davor.
FILES += ['bot/utils/premium_boosts.py', 'bot/cogs/events/premium_boosts.py']
BASES += ['6c6e8b9bf51d63428d25073d8ed21684defc2d79']

# Voice-Anmeldung aus feature/voice-oauth-storage (46dbcce8). Diese Datei
# enthaelt den Stand von main plus eigene Logins und Freigaben. Exakt dieser
# gepruefte Stand bleibt auf dem Server liegen und wird nicht ersetzt.
KEEP = {'bot/api/routes/personal_voice.py': ['ee159560de9bcf9f9cd27ab3721669dfeccc7cd2e5f51230b82744ecbc1f090d']}

BASES += ['f21a617c30731882823cc39c6aa23646a2181a7c']
BASES += ['682e1d266ece56e4a74941ae55a9a7075b9abf57']

# Schnellere Zulassung von Anfragen: letzter veroeffentlichter Stand davor.
FILES += ['bot/utils/io_threads.py', 'bot/utils/public_growth.py', 'bot/api/routes/firewall.py']
BASES += ['d5598e7b1d25ee77e1c6d8f8464a5dc4241c5994']

# Components V2 und gemeinsame Ticket-Panels fuer verbundene KIs.
FILES += ['bot/api/ticket_panels.py', 'bot/cogs/commands/welcome.py', 'bot/cogs/events/greet2.py', 'bot/utils/greet_extras.py', 'bot/utils/greet_render.py', 'bot/utils/message_layouts.py']
BASES += ['fc2d25db4c54682dfc7392700b4d196297174a9b']

# Server-Stats in einer vorhandenen Discord-Kategorie.
FILES += ['bot/utils/template_features.py']
BASES += ['796dc167f31e00e8d44544bf994887b02fc8e26b']

# Alle Bot-Nachrichten in Components V2 mit dem Paket mono.
MONO_EXTRA = '''
wink laughing happy dizzy shocked unimpressed melting sad skull brain dice eight_ball six seven
eight nine gold silver bronze disc_red disc_blue disc_empty mark_x mark_o rock paper scissors
card_hit card_stand cherries orange avocado pepper carrot cookie ice_cream coffee pizza burger fish
flower panda premium books anonymous car mouse thunder palette fingerprint id_card mobile moon money
bank package trend_down sword autoplay language slow_connection medium_connection
rocket shield_check globe link_blue
'''.split()
FILES.extend(['bot/assets/emojis/cloudtix/mono/map.json',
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
BASES += ['edf126e40af79cfa5a274d35f69cdba029c4e141']

# Beta Ticket-KI des Support-Servers samt Wissen und Bildanleitungen.
SUPPORT_GUIDES = {'desktop': 'antinuke applications automod autorole backup dashboard-access j2c joindm leveling logging reactionroles server-stats setup sticky supportqueue tickets verification welcome'.split(),
                  'mobile': 'antinuke automod autorole backup j2c joindm leveling logging reactionroles server-stats setup sticky supportqueue verification welcome'.split()}
FILES.extend(['bot/api/routes/support_ai.py',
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
BASES += ['a8acf2d5c5a832fd53f9dd24fd037d5af39f3ae3']
BASES += ['81c1bb4d1330b56844c7bfe862582c736eab4f88']
FILES.extend(['bot/utils/cloudy_chat.py', 'bot/utils/cloudy_navigation.py', 'bot/utils/cloudy_knowledge.py',
    'bot/utils/cloudy_intents.py', 'bot/utils/cloudy_dialogue.py', 'bot/utils/cloudy_audit.py', 'bot/utils/ticket_ai_matching.py', 'dashboard/public/cloudy-knowledge.json'])
FILES += ['bot/cogs/events/mention.py']
BASES += ['dda31c3261fe10cdc6305a7e9fad1ce56ccc7852']
FILES += ['bot/utils/moderation_notices.py']
BASES += ['f59bebd6a00007e1a32c727b35e715ae03c0533a']
BASES += ['6c0343ebdab608ff553c140fdcc34a6eda2f6aad']
BASES += ['f54248beac9c43e2782e9af047187ae292e7d099']
BASES += ['b51fe7190946b57f9a64f88e0db582ce158e1e85']
BASES += ['8c74b62ec4ea9842102ccf478c7d3cdd95e7ce16', '2bf21e8c5be526d3ef9a7647279e4551cfa20b5e']
BASES += ['20777ab02bce6f2028462e9310e055fc3255e30b']
BASES += ['76a0fc9953f2774c3ae43f7cd8a06e85c4d9f192']
BASES += ['5504646f8710bbce835ac8a920a9e01cef16a802']
BASES += ['b9babd06a00441aae848dc3003854c8ffc793a9d']
BASES += ['303c468e55bbe62ff0f3eb556b431afc3d73ae73']
# Last deployed starter, its original account router and the website's pre-gallery revision.
BASES += ['5ff9acf3ea4f6a66e88f211922d9760a876edf24', '02e4dd4402f044df7d526eda214a7435d942fa1d',
          'b3f8e88c1c3b065210a4308fc6ae425ad062cb59']

# Überarbeiteter Übersetzungskatalog und deutsche Slash-Beschreibungen.
FILES += ['bot/utils/guild_i18n.py', 'bot/utils/guild_translations.json', 'bot/utils/dm_translations.json',
          'bot/utils/self_test_process.py']
BASES += ['67b45566c703fcea82440fc66b71fe27e4c5006b', '7ec328eba3ddf0f3c7f55e1c1575201f23dd6ce8',
          'a148eb040f02bd837531739edd5271a5a468168a', 'ece5b36ff965473ce8bc3faca8f4678a4b27aeca',
         '605d577278c45e86dc80fab362dcccdacd3cb709']

# Vier farbige Motive fuer die Bio.
BASES += ['84c4c4b2b1cca7c867ae77fd8cbf0fcb037116f0', '0d9e57f81a81f95c60c6bfdaf96b243f82a036e4']

# Bio des Hauptbots.
FILES += ['bot/utils/app_bio.py']
BASES += ['677344871ba2ce4379da7dc80860a602b879ea4e']

# Entfernte Module: Der Starter sichert und loescht nur die hier bekannten Staende.
REMOVED = ['bot/cogs/commands/emergency.py', 'bot/cogs/commands/nightmode.py', 'bot/cogs/events/nightmode_schedule.py',
           'bot/cogs/commands/Invc.py', 'bot/utils/youtube_watch.py', 'bot/cogs/events/selfroles.py']

# Jail neu: eigener Speicher, eigene Regeln, Dashboard-Aktionen.
FILES += ['bot/utils/jail_store.py', 'bot/utils/jail_service.py', 'bot/cogs/commands/jail.py',
          'bot/api/routes/extras.py', 'bot/utils/extras_store.py']
BASES += ['81bce8c4e646aa97b6f82f0819e4ddea00289f6d', '6a0dd0bbe2346f68c850c4cd31bc61a6732fd906',
          '0d9e57f81a81f95c60c6bfdaf96b243f82a036e4', '84c4c4b2b1cca7c867ae77fd8cbf0fcb037116f0',
          '7b5ebac09c1ba9e1aaeb0ef072babfe7c25e91c9']
BASES += ['9ea6f050108d67a5588f023fb4cc514aee4ac51a']

# Booster und Einladungs-Log neu: gemeinsame Nachricht, Banner, Verlauf.
FILES += ['bot/utils/community_cards.py',
          'bot/utils/boost_service.py',
          'bot/utils/invite_service.py',
          'bot/utils/teamlist_media.py',
          'bot/utils/speedrun_handover.py',
          'bot/cogs/commands/tracking.py']
# Honeypot neu, Nachtmodus entfernt.
FILES += ['bot/utils/honeypot.py', 'bot/utils/honeypot_service.py', 'bot/utils/ai_honeypot.py', 'bot/cogs/commands/honeypot.py',
          'bot/api/routes/honeypot.py', 'bot/utils/retired_nightmode.py', 'bot/utils/command_surface.py']
BASES += ['3dbba47d775478cd4ed7db3f6529fa354b40a0c5', '5ce9c33c8414475b21b5ff81dea3610997b3a52e', 'fafe404b6ddf3b60affba673df98c31388a22d5e']

# Eigene Bots neu: Zuständigkeit, Prüfung, Umschalten, Rollen nach der Verifizierung.
FILES += ['bot/utils/bot_duties.py', 'bot/utils/bot_bridge.py', 'bot/utils/custom_bot_checks.py', 'bot/utils/custom_bot_panels.py', 'bot/utils/custom_bot_scope.py',
          'bot/utils/verification_roles.py', 'bot/utils/verification_delivery.py', 'bot/utils/verification_guard.py', 'bot/utils/interaction_notices.py',
          'bot/database/hosting.py']
BASES += ['bb883ee996a8221f3985941c607e20d6dc3dba1a']
BASES += ['8e7261eefd7e7c14f5c43cc6c5eaa2867f2164f3']

# Vanity-Rollen und Benachrichtigungen neu, Sprachrollen entfernt.
FILES += [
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
]
BASES += ['699fb971ea1736bc9bd1afd47225612c944e9926']

# Server-Statistiken neu: gemeinsame Regeln und KI-Anbindung.
FILES += ['bot/utils/ai_server_stats.py', 'bot/utils/server_stats_service.py']
BASES += ['c5f847fd18254545914a071d91608d79ec87b44a']

# Auto-Rollen und Reaktions-Rollen neu, Rollenmenues zusammengefuehrt.
FILES += [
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
]
BASES += ['ca36ea45c3fc2d00ca13011444069c2925a70486']

# Sprachauswahl und Einrichtung neu: Serversprache, Stand der Einrichtung, Modul „setup“ der KI-Verbindung.
BASES += ['872ce7e158dd4e054a88c0470480d335240c904c']

# Einstellungen und Bot-Design neu: jede Einstellung wirkt, Namensstile von Discord, KI-Anbindung.
FILES += [
    'bot/api/routes/moderation.py',
    'bot/cogs/events/feature_enforcement.py',
    'bot/utils/ai_behaviour.py',
    'bot/utils/ai_design.py',
    'bot/utils/guild_design.py',
    'bot/utils/guild_settings.py',
    'bot/utils/name_style.py',
]
BASES += ['b9c0c8f7ee224a9f5090bcde99ac62e7b1254948']

# Anti-Nuke und AutoMod neu: je eine Erkennung statt 23 einzelner Module, ein Banner-Standard fuer alle Module.
FILES += [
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
]
REMOVED += [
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
]
FILES = [name for name in FILES if name not in REMOVED]
BASES += ['268380f606cb636895e4e0fbe2b08826ab069c00']

# Actions erzeugt das Wissen nach dem Auschecken neu. Die Git-Staende allein
# kennen diese Dateien deshalb nicht. Hier stehen die exakt ausgelieferten
# Pruefsummen aus cpu-update.zip. Nach jedem Release den neuen Stand ergaenzen.
PUBLISHED = {
    '268380f6': {
        'bot/assets/support_ai/knowledge.json.gz': '35c4f9b74499533f3144f2bfc82e54f9fcbe73baeeb31e495cb49bef31696c5e',
        'bot/assets/support_ai/knowledge-1.json.gz': 'c3932072cfdc07c591aa9e9120b77cc1fb3d7caa5d5f6e0f15479b607b018178',
        'bot/assets/support_ai/knowledge-2.json.gz': '89d57d1d44b079558b9097034aaed299a831b51286ed81e94d78bd86751ee582',
        'dashboard/public/cloudy-knowledge.json': '1c834ee632a6af6f930a3b53c2a14046eeeaa0a9d486624e8ccce1a7b0e16744',
    },
    'b9c0c8f7': {
        'bot/assets/support_ai/knowledge.json.gz': '0d361a058b2ab8c98f62949222553ffc2fe2fed8b9630a8f400c799a269bab77',
        'bot/assets/support_ai/knowledge-1.json.gz': '6fd7d8889a35b39dec795545c70a7f0b3f9de177e97d32d52a61ee16973747fd',
        'bot/assets/support_ai/knowledge-2.json.gz': '76a4bcc19a103d67f6def7deaadca2a25124ed313783ee92beef0aca6801baf5',
        'dashboard/public/cloudy-knowledge.json': '1c834ee632a6af6f930a3b53c2a14046eeeaa0a9d486624e8ccce1a7b0e16744',
    },
    '872ce7e1': {
        'bot/assets/support_ai/knowledge.json.gz': '6fd7d8889a35b39dec795545c70a7f0b3f9de177e97d32d52a61ee16973747fd',
        'bot/assets/support_ai/knowledge-1.json.gz': '76a4bcc19a103d67f6def7deaadca2a25124ed313783ee92beef0aca6801baf5',
        'bot/assets/support_ai/knowledge-2.json.gz': '4488b38f030dbc8ee3b4a20e73413a6c92c7887b99ba8e08fe74f78533e389e7',
        'dashboard/public/cloudy-knowledge.json': '1c834ee632a6af6f930a3b53c2a14046eeeaa0a9d486624e8ccce1a7b0e16744',
    },
    'ca36ea45': {
        'bot/assets/support_ai/knowledge.json.gz': '76a4bcc19a103d67f6def7deaadca2a25124ed313783ee92beef0aca6801baf5',
        'bot/assets/support_ai/knowledge-1.json.gz': '4488b38f030dbc8ee3b4a20e73413a6c92c7887b99ba8e08fe74f78533e389e7',
        'bot/assets/support_ai/knowledge-2.json.gz': '9dd917b66ac7896e9e6d4c60a89773da4d5290a7ebc5bc47ed0a1dcf098f4d93',
        'dashboard/public/cloudy-knowledge.json': '7429a3d689a98e7b57fa74ee09520cfe7714b8ed4bd820f8f8163b0e351adb20',
    },
    'c5f847fd': {
        'bot/assets/support_ai/knowledge.json.gz': '4488b38f030dbc8ee3b4a20e73413a6c92c7887b99ba8e08fe74f78533e389e7',
        'bot/assets/support_ai/knowledge-1.json.gz': '9dd917b66ac7896e9e6d4c60a89773da4d5290a7ebc5bc47ed0a1dcf098f4d93',
        'bot/assets/support_ai/knowledge-2.json.gz': 'f042b01f48a97f965e348db372ea7a6f943d1bb32a9f6b076eeee0b432055018',
        'dashboard/public/cloudy-knowledge.json': '9e6dc1d6f0018d4c728065bf0cb15df415245323dd6af6d85372416068c9223e',
    },
    '699fb971': {
        'bot/assets/support_ai/knowledge.json.gz': 'f042b01f48a97f965e348db372ea7a6f943d1bb32a9f6b076eeee0b432055018',
        'bot/assets/support_ai/knowledge-1.json.gz': '873fde5d8a0ae777ac5bd739e35e56763cb29aa9e7b883a606321a13415f4ecc',
        'bot/assets/support_ai/knowledge-2.json.gz': '657f481427fc58fa227c1d218dc4810d5323c54cf16c8d3072142ee8c4e33ad4',
        'dashboard/public/cloudy-knowledge.json': 'cf4cd503a1f348ed59af2f59e84997d092d20da3e20f73cf8e333282265bd663',
    },
    '8e7261ee': {
        'bot/assets/support_ai/knowledge.json.gz': '873fde5d8a0ae777ac5bd739e35e56763cb29aa9e7b883a606321a13415f4ecc',
        'bot/assets/support_ai/knowledge-1.json.gz': '657f481427fc58fa227c1d218dc4810d5323c54cf16c8d3072142ee8c4e33ad4',
        'bot/assets/support_ai/knowledge-2.json.gz': '393dbb1828274931b7a10d10f4e3ae8bdcbbd1290dca8e496de16721a4bbdfde',
        'dashboard/public/cloudy-knowledge.json': 'cf4cd503a1f348ed59af2f59e84997d092d20da3e20f73cf8e333282265bd663',
    },
    'bb883ee9': {
        'bot/assets/support_ai/knowledge.json.gz': '657f481427fc58fa227c1d218dc4810d5323c54cf16c8d3072142ee8c4e33ad4',
        'bot/assets/support_ai/knowledge-1.json.gz': '393dbb1828274931b7a10d10f4e3ae8bdcbbd1290dca8e496de16721a4bbdfde',
        'bot/assets/support_ai/knowledge-2.json.gz': 'f3960886af3da73fd9184b944be144850601a35a32d6d606dd5bac391a0a1377',
        'dashboard/public/cloudy-knowledge.json': 'cf4cd503a1f348ed59af2f59e84997d092d20da3e20f73cf8e333282265bd663',
    },
    'fafe404b': {
        'bot/assets/support_ai/knowledge.json.gz': '393dbb1828274931b7a10d10f4e3ae8bdcbbd1290dca8e496de16721a4bbdfde',
        'bot/assets/support_ai/knowledge-1.json.gz': 'f3960886af3da73fd9184b944be144850601a35a32d6d606dd5bac391a0a1377',
        'bot/assets/support_ai/knowledge-2.json.gz': 'ab335ed60db9135a89784ffe31707b21b3ceb7cd41f5679bc365f9a32d784dbd',
        'dashboard/public/cloudy-knowledge.json': 'cf4cd503a1f348ed59af2f59e84997d092d20da3e20f73cf8e333282265bd663',
    },
    '84c4c4b2': {
        'bot/assets/support_ai/knowledge.json.gz': '938983259a47274a379eb4fce896fcbb06ab20ba36d56418738e4b7f5640363c',
        'bot/assets/support_ai/knowledge-1.json.gz': '3c28e7d411d5892a32a0ebd395fb612ea80b5e4a3c4adce41bc1f845b3ff6abe',
        'bot/assets/support_ai/knowledge-2.json.gz': '278922145aa24e541fdfb832ef3e1190b6202d1d293448f42a333efceb6c9ed4',
        'dashboard/public/cloudy-knowledge.json': 'f81b3be19ea445fb0ff348a8a650ea4d0124742643f7fefdb8f72b4197b3f860',
    },
    '5ce9c33c': {
        'bot/assets/support_ai/knowledge.json.gz': 'ab335ed60db9135a89784ffe31707b21b3ceb7cd41f5679bc365f9a32d784dbd',
        'bot/assets/support_ai/knowledge-1.json.gz': '938983259a47274a379eb4fce896fcbb06ab20ba36d56418738e4b7f5640363c',
        'bot/assets/support_ai/knowledge-2.json.gz': '3c28e7d411d5892a32a0ebd395fb612ea80b5e4a3c4adce41bc1f845b3ff6abe',
        'dashboard/public/cloudy-knowledge.json': 'f81b3be19ea445fb0ff348a8a650ea4d0124742643f7fefdb8f72b4197b3f860',
    },
    '3dbba47d': {
        'bot/assets/support_ai/knowledge.json.gz': 'ab335ed60db9135a89784ffe31707b21b3ceb7cd41f5679bc365f9a32d784dbd',
        'bot/assets/support_ai/knowledge-1.json.gz': '938983259a47274a379eb4fce896fcbb06ab20ba36d56418738e4b7f5640363c',
        'bot/assets/support_ai/knowledge-2.json.gz': '3c28e7d411d5892a32a0ebd395fb612ea80b5e4a3c4adce41bc1f845b3ff6abe',
        'dashboard/public/cloudy-knowledge.json': 'f81b3be19ea445fb0ff348a8a650ea4d0124742643f7fefdb8f72b4197b3f860',
    },
    '9ea6f050': {
        'bot/assets/support_ai/knowledge.json.gz': 'ab335ed60db9135a89784ffe31707b21b3ceb7cd41f5679bc365f9a32d784dbd',
        'bot/assets/support_ai/knowledge-1.json.gz': '938983259a47274a379eb4fce896fcbb06ab20ba36d56418738e4b7f5640363c',
        'bot/assets/support_ai/knowledge-2.json.gz': '3c28e7d411d5892a32a0ebd395fb612ea80b5e4a3c4adce41bc1f845b3ff6abe',
        'dashboard/public/cloudy-knowledge.json': 'f81b3be19ea445fb0ff348a8a650ea4d0124742643f7fefdb8f72b4197b3f860',
    },
    '5ff9acf3': {
        'bot/assets/support_ai/knowledge.json.gz': '02bbade2d8de21eb1eeae0d2d62751ded2d25ef00a569d8ff84b67238f2c2417',
        'bot/assets/support_ai/knowledge-1.json.gz': 'e6c42b91d136a00daf3cbfb80537a171724770f5a8b5d8f88ae572f3fd76ce54',
        'bot/assets/support_ai/knowledge-2.json.gz': 'e1e054741d7986c87ba567a18713b83d4dd46034c0a3d1addd14daca82fc78e5',
        'dashboard/public/cloudy-knowledge.json': '7bedf2365934118d51e42bdf1c9cf876c834a15137ef238570fa958930ece974',
    },
    '67b45566': {
        'bot/assets/support_ai/knowledge.json.gz': '868b1287a29ae28e2d57503e26cc4560df741bb20f85df09f4ad62c72413f5f6',
        'bot/assets/support_ai/knowledge-1.json.gz': 'e6c42b91d136a00daf3cbfb80537a171724770f5a8b5d8f88ae572f3fd76ce54',
        'bot/assets/support_ai/knowledge-2.json.gz': 'e1e054741d7986c87ba567a18713b83d4dd46034c0a3d1addd14daca82fc78e5',
        'dashboard/public/cloudy-knowledge.json': '09e5f985528a975c854a12689cd44294eb63660567977f99d78c252e2715f3e1',
    },
    'a148eb04': {
        'bot/assets/support_ai/knowledge.json.gz': 'f136aaf2a1e596537feba24c9aa206657af2085957f84e0e0e9921af7917a13a',
        'bot/assets/support_ai/knowledge-1.json.gz': '6f9cfa14565ad5b54c7ae0ac26fccf1078992fe175ce1e78d7b204ab19347d8a',
        'bot/assets/support_ai/knowledge-2.json.gz': '9d57149161e3889ef2c0bb5c1e59dbda4f344780031eece7b0c960d105cf07b0',
        'dashboard/public/cloudy-knowledge.json': '09e5f985528a975c854a12689cd44294eb63660567977f99d78c252e2715f3e1',
    },
    'ece5b36f': {
        'bot/assets/support_ai/knowledge.json.gz': 'd734dcee5f25eace0fbab496fbdff0e392670f9d9ca37096db74cd75a48632ad',
        'bot/assets/support_ai/knowledge-1.json.gz': 'f136aaf2a1e596537feba24c9aa206657af2085957f84e0e0e9921af7917a13a',
        'bot/assets/support_ai/knowledge-2.json.gz': '6f9cfa14565ad5b54c7ae0ac26fccf1078992fe175ce1e78d7b204ab19347d8a',
        'dashboard/public/cloudy-knowledge.json': '6c2453190dec03f16129b91bd6f6c52444f5ce8d53c6a25f43165a7f812fb8bc',
    },
    '605d5772': {
        'bot/assets/support_ai/knowledge.json.gz': 'd734dcee5f25eace0fbab496fbdff0e392670f9d9ca37096db74cd75a48632ad',
        'bot/assets/support_ai/knowledge-1.json.gz': 'f136aaf2a1e596537feba24c9aa206657af2085957f84e0e0e9921af7917a13a',
        'bot/assets/support_ai/knowledge-2.json.gz': '6f9cfa14565ad5b54c7ae0ac26fccf1078992fe175ce1e78d7b204ab19347d8a',
        'dashboard/public/cloudy-knowledge.json': '6c2453190dec03f16129b91bd6f6c52444f5ce8d53c6a25f43165a7f812fb8bc',
    },
    # Gilt ebenso fuer 6a0dd0bb, dessen Paket dieselben Pruefsummen traegt.
    '81bce8c4': {
        'bot/assets/support_ai/knowledge.json.gz': '278922145aa24e541fdfb832ef3e1190b6202d1d293448f42a333efceb6c9ed4',
        'bot/assets/support_ai/knowledge-1.json.gz': 'f32e4d15adba9f244abda44768a31be4fb47564e6b20a48cdd070eaaee2c81dd',
        'bot/assets/support_ai/knowledge-2.json.gz': 'd734dcee5f25eace0fbab496fbdff0e392670f9d9ca37096db74cd75a48632ad',
        'dashboard/public/cloudy-knowledge.json': 'be1d53e99738db583ed9522f83c623e5a38d481062b5d5731065559922230189',
    },
    '67734487': {
        'bot/assets/support_ai/knowledge.json.gz': '3c28e7d411d5892a32a0ebd395fb612ea80b5e4a3c4adce41bc1f845b3ff6abe',
        'bot/assets/support_ai/knowledge-1.json.gz': '278922145aa24e541fdfb832ef3e1190b6202d1d293448f42a333efceb6c9ed4',
        'bot/assets/support_ai/knowledge-2.json.gz': 'f32e4d15adba9f244abda44768a31be4fb47564e6b20a48cdd070eaaee2c81dd',
        'dashboard/public/cloudy-knowledge.json': 'f81b3be19ea445fb0ff348a8a650ea4d0124742643f7fefdb8f72b4197b3f860',
    },
}


def prepare(output):
    for base in BASES:subprocess.run(['git','cat-file','-e',base+'^{commit}'],cwd=ROOT,check=True)
    history = historical_hashes(BASES, FILES + REMOVED)
    output=Path(output);output.mkdir(parents=True,exist_ok=True)
    commit=subprocess.check_output(['git','rev-parse','HEAD'],cwd=ROOT,text=True).strip()
    message=subprocess.check_output(['git','log','-1','--format=%B'],cwd=ROOT,text=True).strip()
    tag='infynix-cpu-'+commit[:8];manifest={'commit':commit,'base':BASE,'message':message,'files':{},
        'removed':{name:sorted({history[base][name] for base in BASES if name in history[base]}) for name in REMOVED}}
    archive=output/'cpu-update.zip'
    with zipfile.ZipFile(archive,'w',zipfile.ZIP_DEFLATED) as zipped:
        for name in FILES:
            data=(ROOT/name).read_bytes()
            after=hashlib.sha256(data).hexdigest()
            accepted=[]
            for base in BASES:
                digest=history[base].get(name)
                if digest != after and digest not in accepted:accepted.append(digest)
            for release in PUBLISHED.values():
                digest = release.get(name)
                if digest and digest != after and digest not in accepted:
                    accepted.append(digest)
            manifest['files'][name]={'accepted_before':accepted,'after':after}
            if name in KEEP:manifest['files'][name]['keep']=KEEP[name]
            zipped.writestr(name,data)
        zipped.writestr('manifest.json',json.dumps(manifest,ensure_ascii=False,separators=(',',':')))
    sha=hashlib.sha256(archive.read_bytes()).hexdigest()
    updater=(ROOT/'hosting/cpu_fix/updater.py').read_text().replace('__CPU_PATCH_URL__',f'https://github.com/Fufi1925/Claudtix/releases/download/{tag}/cpu-update.zip').replace('__CPU_PATCH_SHA256__',sha)
    updater=updater.replace("CPU_PATCH_INLINE = ''",'CPU_PATCH_INLINE = '+repr(base64.b64encode(archive.read_bytes()).decode('ascii')))
    native=(ROOT/'hosting/infynix/start.py').read_text().replace('from __future__ import annotations\n','').replace('__NATIVE_URL__',NATIVE_URL).replace('__NATIVE_SHA256__',NATIVE_SHA)
    needle="    starter = project/'hosting/wispbyte/bootstrap.py'"
    if native.count(needle)!=1:raise ValueError('Native starter shape changed; review security update hook')
    # Complete source update BEFORE dependency fingerprinting/installation.
    # Never start the security code on the old vulnerable dependency set.
    native=native.replace(needle,'    pending_security = prepare_security_environment(project)\n    cpu_apply_update(project)\n'+needle)
    install="    subprocess.run([sys.executable,str(starter),'--install'], check=True)\n"
    if native.count(install)!=1:raise ValueError('Native install hook changed; review security activation')
    native=native.replace(install,install+'    activate_security_environment(project, pending_security)\n')
    security=(ROOT/'hosting/cpu_fix/security_bootstrap.py').read_text()
    tls=(ROOT/'hosting/cpu_fix/tls_bootstrap.py').read_text()
    needle="    print(f'[CloudTIX] Projektordner: {project}', flush=True)"
    if native.count(needle)!=1:raise ValueError('Native project hook changed; review TLS activation')
    native=native.replace(needle,needle+'\n    configure_api_tls(project)')
    entry=security+'\n\n'+updater+'\n\n'+tls+'\n\n'+native
    compile(entry,'start.py','exec');(output/'start.py').write_text(entry)
    (output/'SHA256SUMS.txt').write_text(''.join(hashlib.sha256(p.read_bytes()).hexdigest()+'  '+p.name+'\n' for p in [archive,output/'start.py']))
    metadata={'tag':tag,'commit':commit,'base':BASE,'bases':BASES,'patch_sha256':sha,'files':FILES,'native_reused':NATIVE_URL}
    (output/'release.json').write_text(json.dumps(metadata,indent=2)+'\n')
    (output/'Release-notes.md').write_text(
        'Infynix: geprueftes Quellupdate.\n\n'
        'Bei bestehenden Installationen die bisherigen Sicherheitsvariablen und das TLS-Zertifikat behalten. Fuer bisher unvollstaendige Sicherheitskonfigurationen gilt docs/betrieb/schluessel.md. Die persoenliche start.py gehoert direkt nach /home/container/start.py. MAIN FILE bleibt start.py; '
        'Python 3.11 und die vorhandene native Laufzeit behalten. Das eingebettete, gepruefte Quellupdate '
        'sichert bekannte Originalquellen unter .cpu-source-backups; ENV und Datenbanken bleiben erhalten. '
        'Bereits eingeschriebene Schluessel aus .security-start/active.json werden ohne Rotation geladen; '
        'der allgemeine Starter enthaelt keine persoenlichen Secrets und erzeugt keine Ersatzschluessel. '
        'Fuer Vercel-HTTPS wird daraus ausserhalb von Git eine private Startdatei mit '
        'hosting/cpu_fix/prepare_tls_entry.py erstellt. Diese private Datei niemals veroeffentlichen. '
        'Vercel erhaelt nur API_BASE_URL und das oeffentliche BACKEND_TLS_CA_CERT. '
        'Anleitung und Testgrenzen: docs/betrieb/bot-infynix.md.\n\n'
        + message + '\n')
    return metadata


if __name__=='__main__':
    import argparse
    p=argparse.ArgumentParser();p.add_argument('--output',type=Path,required=True)
    print(json.dumps(prepare(p.parse_args().output)))

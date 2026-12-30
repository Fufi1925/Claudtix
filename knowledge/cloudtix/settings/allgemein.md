<!-- Erzeugt von tools/knowledge/build.py. Nicht von Hand ändern. -->

# Allgemeine Einstellungen

## Allgemeine Einstellungen: Commands

### Einstellungen

- **Delete command messages**: Remove the message a member sent to run a command. The invoking message is deleted right after the command finishes. Standard: False.
- **Reply to mentions**: Answer with the current prefix when somebody just pings the bot. A plain @mention gets 'My prefix here is …' as a reply. Standard: True.
- **Delete after**: Seconds to wait before deleting the command message. 0 deletes immediately. Only applies when deletion is on. Standard: 0. Bereich 0 bis 60.
- **Disabled commands**: Command names that cannot be used on this server, comma separated. Listed commands are rejected with a short notice. Standard: .
- **Command cooldown**: Minimum seconds between two commands from the same member. 0 disables the extra cooldown. Staff with Manage Messages bypass it. Standard: 0. Bereich 0 bis 60.

## Allgemeine Einstellungen: Moderation

### Einstellungen

- **Notify on punishment**: Send the member a DM when they are warned, muted, kicked or banned. The member receives the action, the server name and the reason. Standard: True.
- **Require a reason**: Moderation commands refuse to run without a reason. Ban, kick, mute and warn abort when no reason is given. Standard: False.
- **Protect staff**: Members with administrator permission cannot be punished through the bot. Moderation commands and dashboard actions refuse to target admins. Standard: True.
- **Moderation log**: Channel that receives a message for every moderation action. Leave empty to disable. Enter a channel ID. Standard: .
- **Warnings before action**: How many warnings trigger the automatic punishment below. 0 disables escalation. Standard: 0. Bereich 0 bis 20.
- **Escalation**: What happens when a member reaches the warning threshold. Applied automatically once the threshold is hit. Standard: none. Auswahl: none, mute, kick, ban.

## Allgemeine Einstellungen: Appearance

### Einstellungen

- **Embed colour**: Accent colour for the bot's embeds on this server. Hex value such as 5865F2. Empty keeps the default. Standard: .
- **Compact embeds**: Use shorter embeds without thumbnails and footers. Saves vertical space in busy channels. Standard: False.
- **Show command footer**: Add 'requested by …' underneath command responses. Turn off for a cleaner look. Standard: True.

## Allgemeine Einstellungen: Music

### Einstellungen

- **Same channel only**: Only members in the bot's voice channel may control playback. Skip, pause and stop are rejected from elsewhere. Standard: True.
- **DJ role**: Role required for playback control. Empty means everyone. Enter a role ID. Standard: .
- **Queue limit**: How many tracks the queue may hold. Additional tracks are rejected once the limit is reached. Standard: 100. Bereich 10 bis 500.

## Allgemeine Einstellungen: Privacy & Safety

### Einstellungen

- **Log dashboard changes**: Record configuration changes made through the dashboard. Entries appear under Admin → Audit. Standard: True.
- **Clean up bot invites**: Delete invite links the bot itself posts after they are used. Applies to invites created through dashboard actions. Standard: False.
- **Ignore other bots**: Skip messages from other bots in automod and leveling. Prevents bot loops and inflated XP. Standard: True.

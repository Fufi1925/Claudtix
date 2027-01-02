<!-- Erzeugt von tools/knowledge/build.py. Nicht von Hand ändern. -->

# Allgemeine Einstellungen

## Allgemeine Einstellungen: Commands

### Einstellungen

- **Reply to mentions**: Answer with the current prefix when somebody just pings the bot. Standard: True.
- **Delete command messages**: Remove the message a member sent to run a command. Standard: False.
- **Delete after**: Seconds to wait before deleting the command message. 0 deletes immediately. Standard: 0. Bereich 0 bis 60.
- **Command cooldown**: Minimum seconds between two commands from the same member. 0 disables it. Staff with Manage Messages are exempt. Standard: 0. Bereich 0 bis 60.
- **Disabled commands**: Command names that cannot be used on this server, comma separated. Standard: .

## Allgemeine Einstellungen: Moderation

### Einstellungen

- **Notify on punishment**: Send the member a DM when they are warned, muted, kicked or banned. Standard: True.
- **Require a reason**: Ban, kick, mute and warn refuse to run without a reason. Standard: False.
- **Protect staff**: Administrators cannot be punished through the bot. Only the server owner can. Standard: True.
- **Moderation log**: Text channel that receives a message for every moderation action. Standard: .
- **Warnings before action**: How many active warnings trigger warn_action. 0 disables it. Standard: 0. Bereich 0 bis 20.
- **Escalation**: What happens when a member reaches the warning threshold. Standard: none. Auswahl: none, mute, kick, ban.
- **Timeout length**: Minutes of the timeout when warn_action is mute. Standard: 60. Bereich 1 bis 40320.

## Allgemeine Einstellungen: Messages

### Einstellungen

- **Message colour**: Accent colour of the bot's messages on this server, six hex digits. Empty keeps the CloudTIX grey. Standard: .
- **Compact messages**: Shorter messages without thumbnails and footers. Standard: False.
- **Show command footer**: Keep 'Requested by …' underneath command responses. Standard: True.

## Allgemeine Einstellungen: Music

### Einstellungen

- **Same channel only**: Only members in the bot's voice channel may control playback. Standard: True.
- **DJ role**: Role required for playback control. Empty means everyone. Managers are exempt. Standard: .
- **Queue limit**: How many tracks the queue may hold on this server. 0 uses the CloudTIX limit. Standard: 0. Bereich 0 bis 500.

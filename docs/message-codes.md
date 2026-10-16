# Reusable message codes

The **Eigene Nachricht / Custom message** editor saves message designs as eight-digit
codes. Codes have no expiration or usage limit, including previously consumed
legacy codes. Importing loads a snapshot into the editor and does not send a message.

Anyone with a code and the required dashboard access can import it into another
server. Cross-server imports clear the source channel and select the main bot;
choose a destination channel before sending. Same-server imports retain delivery
settings. Importing never changes the saved design.

The server's code library lists designs created by every user on that server,
with copy, preview, and editor actions. It is paginated and supports refresh.
Viewing previews preserves the current draft. Lists, previews and loading designs require access
to that server; creating codes and sending messages retain the
existing write permissions. A server cannot enumerate another server's library.

Designs stay in the existing `bot/db/compose_codes.db`. The legacy usage fields now
record only the latest import; they do not invalidate a code. Preserve the database
volume when deploying. The shared Discord-style renderer displays the editor and
stored-code previews, including static/animated custom emojis and formatting.

Validation: run `python -m pytest -q bot/tests/test_compose_codes_and_guild_emojis.py`
and `python bot/tests/test_compose.py` from the repository root. The announcement and
dashboard emoji scripts also cover the shared renderer. Check TypeScript and run
the dashboard production build from `dashboard/`.


## Durable Custom Command panels

Interactive workflows live under **Custom Commands**. The normal Custom Message
editor's link buttons open their URLs directly and already have no callback
session. Custom Command buttons and dropdowns now use permanent component IDs,
`timeout=None` and global discord.py DynamicItem handlers. This applies to classic
messages, Components v2, DMs, nested replies and language-selection menus.

Every published interactive message has a record in `db/custom_commands.db`:
server, channel/message identity, command/action identity, original arguments,
parameter values and minimal invoking-user context. The database volume must
survive deployment. Every click resolves the current command and action again;
removed or disabled definitions and current permission restrictions cannot be
bypassed by an older message. Callback errors return a private status card.
Changing a dropdown label or language does not change its routing identity.

Saving a command queues its published messages for in-place reconciliation.
The queue runs on the bot loop, retries transient/API/permission errors, and uses
revision counters so a concurrent save cannot be lost. A bot restart registers
the generic handlers before waiting for Discord readiness, then reconciles saved
messages in bounded batches. Message content, embedded layouts and controls are
updated without re-running command actions or giving/removing roles. Discord's
one-way upgrade to Components v2 is retained when a formerly V2 panel is edited.

Deployment also starts resumable legacy discovery. Existing bot-owned message
references are processed first; text-channel and active-thread history is scanned
backwards in batches with persistent cursors. Only this bot's component messages
are considered; ordinary user conversations are never stored. Legacy controls
must have their old random IDs, match the configured control structure and
message body, and identify exactly one existing action. Named controls from other
modules, foreign-bot messages and ambiguous matches are left untouched. Known
references may also recover older messages outside the active-channel list.
The first click on an unregistered old control also attempts verified recovery,
so it does not need to wait for the background scan. Working controls from other
modules always retain their original dispatch.
If Discord accepted a new panel immediately before a process interruption, its
saved nonce lets a later click or discovery bind the missing message reference.

The old implementation never saved invocation context for older messages.
Recovery therefore preserves their original visible content initially and reuses
only argument/parameter values recoverable from that content. It cannot invent
lost command definitions, identify ambiguous legacy messages or fetch expired
private interaction responses from channel history. If an old private response
is still visible and clicked, the bot can attempt recovery from that interaction
instead. Newly created private panels retain their durable
callbacks and current action resolution. Their old visual response cannot be
updated in the background after its webhook token expires, but the next click
supplies a fresh token and refreshes the parent panel in place. Discord controls
the client-side visibility of private responses. Deleted messages cannot be recreated, and editing/reading old public
panels still requires the corresponding Discord channel permissions. Missing
permissions are logged and retried instead of silently dropping the panel.
External links may expire at the destination independently of the bot.

Panel routing/context rows are included in whole-database backups and the owner's
personal data export/erasure flow. They are excluded from portable server-config
exports, so cloning a command never copies another server's message identities or
private invocation context.

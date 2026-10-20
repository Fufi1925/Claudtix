# Verification dashboard and Discord defaults

The verification tab has a single header with setup, member and published-panel
status, five clearly separated sections, a responsive Discord preview and the
existing sticky save bar. Channel selection, three verified roles, unverified
role removal, Premium User Pull, server blacklist, custom messages, security
rules, channel cleanup, logs and per-member history actions remain available.
The Security section now configures post-OAuth math, image CAPTCHA, Turnstile
browser checks and ProxyCheck VPN screening; account-age limits remain available.
See [verification-security.md](verification-security.md) for the flow, required
service configuration, session protection and provider behavior.
A failed initial load shows a retry action. User Pull cannot discard pending
configuration changes by being toggled during an unsaved edit.

Discord's standard panel now uses German, following the previous English layout:
German verification heading, one sentence, a dedicated animated banner reading
"Bitte verifiziere dich, um Zugang zu erhalten" with mint shield,
separator, a single OAuth button and a small footer below another separator.
The extra disabled member-counter button is omitted (the dashboard retains its
verification statistics). The container accent is near-black; Discord controls
the actual card surface and link button rendering according to client theme.
The optional membership
blacklist notice is German and explains recurring checks, encrypted revocable
authorization and how to regain verification after leaving a restricted server.
The dashboard preview uses the same banner URL and blacklist notice as Discord.
The banner has fixed legible lettering over our existing moving CloudTIX clouds.
Rebuild the German GIF and still with `bash tools/build_verify_banner.sh de` using
ffmpeg. The generated source art, GIF and still are included in public assets;
deployment does not require ffmpeg. The original homepage/status banner remains
unchanged. The previous English banner assets remain available. Use `en` to
rebuild them or `all` to rebuild both languages.
Previous stock English title, body, footer and button migrate independently
to the German copy; custom texts
remain intact. Existing posted panels receive this design during the startup
refresh, or through the dashboard's publish/update action.
Panels and responses are Components V2 with custom emoji markers. The dashboard
can load the German panel template as an unsaved draft, which must be saved and
published explicitly. Existing server-written texts remain editable and intact;
stock fields migrate independently instead of replacing the entire message.
Success messages only claim access to channels permitted by the member's roles.

After startup, the bot refreshes existing enabled, configured panel messages
once. It updates the stored message without posting additional panels. Missing
or inaccessible messages are skipped, and a missing configuration cannot grant
roles. This refresh uses the same renderer as preview, publishing and restore.

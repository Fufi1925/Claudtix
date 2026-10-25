# CloudTIX – Variablen für getrenntes Hosting

Keine realen Werte wurden gelesen, kopiert oder veröffentlicht. Bestehende
Schlüssel erhalten; neue Namen wurden nur für explizite Hosting-/Freigabesteuerung
eingeführt. Vollständiges maschinenlesbares Quellinventar mit Fundstellen:
[hosting/variables.json](hosting/variables.json). Dynamisch gebildete Namen können
zusätzlich existieren; Feature-/Runtimevariablen nicht blind als Pflicht importieren.

## Pflichtkonfiguration

| Name | Zweck / Herkunft | Plattform | Geheim? | Gleicher Wert? |
|---|---|---|---|---|
| TOKEN | Bestehender Bot-Token aus Developer Portal / altem Host | Wispbyte | ja | nie Vercel |
| OWNER_IDS / optionale ADMIN_IDS | Bestehende Discord-Owner/Admin-IDs, keine neue Rechtevergabe | beide | intern, kein Passwort | ja |
| AIVEN_DATABASE_URL / AIVEN_CA_CERT | Aktuelle Service-URI und CA desselben bestehenden Aiven-Dienstes | Wispbyte | ja / CA vertraulich behandeln | nicht Vercel |
| CLOUDTIX_STORAGE_SCOPE | Bestehender Scope oder SHA256 der ursprünglichen Railway-Environment-/Hauptservice-ID | Wispbyte | interne Zuordnung | exakt erhalten |
| DATA_DIR | Beschreibbarer lokaler Cache-/Datenpfad; Launcherstandard /home/container/data | Wispbyte | nein | nein |
| DASHBOARD_API_KEY | Bestehender serverseitiger Bearer-Key, mindestens 32 Zeichen | beide | ja | zwingend identisch |
| CUSTOM_BOT_ENCRYPTION_KEY | Bestehender Verschlüsselungswert; falls bisher Fallback OAUTH_TOKEN_SECRET bzw. DASHBOARD_API_KEY galt: genau diesen erhalten | Wispbyte | ja | nie neu raten/rotieren |
| NEXTAUTH_SECRET | Bestehender stabiler NextAuth-Schlüssel; gegebenenfalls auf Python genutzte Kryptoidentität erhalten | Vercel, Python bei bestehender Nutzung | ja | bestehende Identität erhalten |
| NEXTAUTH_URL | Tatsächliche feste neue Vercel-Origin, HTTPS ohne Pfad | beide | nein | identisch |
| API_BASE_URL | Tatsächlicher bestätigter HTTPS-API-Endpunkt mit /api/v1 | Vercel | interne URL, kein Token | nicht öffentlich NEXT_PUBLIC |
| UNIVERSITY_DISCORD_CLIENT_ID / UNIVERSITY_DISCORD_CLIENT_SECRET | Bestehende Hauptapplication. Alternativen MAIN_BOT_CLIENT_* / DISCORD_CLIENT_* bleiben unterstützt | Vercel | ID nein, Secret ja | dieselbe Application; Template setzt auch DISCORD_CLIENT_* |
| PORT | Tatsächlich zugewiesener öffentlicher Wispbyte-Port aus dem Panel | Wispbyte | nein | nie pauschal Railway-Port übernehmen |
| CLOUDTIX_CUTOVER_APPROVED | Neuer expliziter Startschutz: 0 bleibt Vorbereitung, 1 erst nach gesonderter Umschaltfreigabe | Wispbyte | nein | nein |
| CLOUDTIX_VERCEL_ACTIVATED | Neuer expliziter Buildschutz, zunächst 0 | Vercel | nein | nein |

Alle Änderungen in Vercel benötigen ein neues Deployment. Pythonwerte erfordern
einen kontrollierten Neustart, der hier nicht produktiv durchgeführt wird. Ein
Paket-/Branch-Push aktiviert keinen dieser Schalter.

## Bisherige Railway-Zuordnung

| Bisher | Neue Verwendung |
|---|---|
| TOKEN, AIVEN_*, OWNER_IDS, ADMIN_IDS, bestehende Provider-/Crypto-/Lavalink-Schlüssel | Gleiche existierende Werte bei Python; keine Secrets im Code oder ZIP |
| DASHBOARD_API_KEY, NEXTAUTH_SECRET, OAuth-Clientwerte | Servervariablen wie oben; niemals NEXT_PUBLIC_Secrets |
| RAILWAY_ENVIRONMENT_ID + RAILWAY_SERVICE_ID | Nur offline zum ursprünglichen CLOUDTIX_STORAGE_SCOPE hashen; Launcher entfernt Railway-Prozesssteuerung |
| RAILWAY_PUBLIC_DOMAIN / alte NEXTAUTH_URL / DASHBOARD_URL | Neue feste tatsächlich ermittelte Vercel-Origin; alte Railway-Konfiguration bleibt unberührt |
| Internes API_BASE_URL / BOT_API_PORT | Vercel bekommt öffentliches HTTPS-/api/v1, Python PORT vom Wispbyte-Panel |
| NEXTAUTH_URL_INTERNAL | Nicht zu Vercel kopieren; keine lokale :3000-Nextinstanz auf Wispbyte |
| STATUS_BOT_URL mit .railway.internal | Separater bestätigter öffentlicher HTTPS-Statusdienst nötig |
| NEXT_PUBLIC_DASHBOARD_API_KEY | Verboten; nicht übernehmen, Vercel-Preflight blockiert den Build |

## Optionale Funktionen und automatisch gesetzte Werte

GROQ_TICKET_AI_KEY/MODEL/VISION_MODEL versorgen bestehende Ticket-/RP-KI.
GROQ_API_KEY, GOOGLE_API_KEY, GIPHY_API_KEY, LAVALINK_* und private Webhooks nur
übernehmen, wenn die entsprechende bestehende Funktion eingerichtet ist. Keine
externen Anbieter werden als garantiert kostenlos angenommen. Unbenutzte Werte
in der Vorlage bleiben auskommentiert; leere Werte können Defaults überschreiben.

VERIFICATION_OAUTH_SECRET, OAUTH_TOKEN_SECRET, OWNER_LOUCKUP_TOTP_SECRET und
LOUCKUP_SECRET_KEY sind gegebenenfalls bestehende Signatur-/Kryptoidentitäten.
Nicht rotieren, sonst können Sitzungen, Tokens oder verschlüsselte Daten unlesbar
werden. Louckup hat eigene OAuth-Clientwerte, nicht mit dem Hauptclient vermischen.

Der Launcher setzt API_ENABLED=true, API_HOST=0.0.0.0, ALLOW_KEYLESS_API=false,
CLOUDTIX_HOSTING_PROFILE=wispbyte und öffentliche Website-/CORS-URLs. Er startet
keinen Custom-Worker und keine Website. VERCEL*, NODE_ENV werden vom Host gesetzt.
Kein realer ENV-Block wird im Repository gespeichert.

## Vollständiges statisches Namensinventar

Automatisch mit `python hosting/variable_inventory.py` erzeugt. Zweck und
Herkunft jeder zusätzlichen Variable ergeben sich aus ihrer bestehenden Komponente;
Fundstellen, Klassifikation, Geheimhaltung, Gleichheit und Neustartregel sind
zusätzlich im JSON erfasst. Optionale Werte weglassen, wenn das Feature unbenutzt ist.

| Variable | Plattform / Zweck-Komponente | Art | Geheim? | Beispiel |
|---|---|---|---|---|
| `ADMIN_IDS` | Wispbyte, Vercel: `bot/api/routes/admin.py` | optional/Featurekonfiguration | kein Secret; IDs intern halten | `EXISTING_CONFIGURATION` |
| `AIVEN_CA_CERT` | Wispbyte: `bot/database/postgres.py` | Pflicht/abhängig vom genutzten Feature | ja | `EXISTING_PRIVATE_VALUE` |
| `AIVEN_DATABASE_URL` | Wispbyte: `bot/database/postgres.py` | Pflicht/abhängig vom genutzten Feature | ja | `EXISTING_PRIVATE_VALUE` |
| `AI_CHAT_GEMINI_MODEL` | Wispbyte: `bot/utils/ai_chat.py` | optional/Featurekonfiguration | kein Secret; IDs intern halten | `EXISTING_CONFIGURATION` |
| `AI_CHAT_MODEL` | Wispbyte: `bot/utils/ai_chat.py` | optional/Featurekonfiguration | kein Secret; IDs intern halten | `EXISTING_CONFIGURATION` |
| `ALLOW_KEYLESS_API` | Wispbyte: `bot/api/dependencies.py` | automatisch/Hoststeuerung | kein Secret; IDs intern halten | `EXISTING_CONFIGURATION` |
| `API_BASE_URL` | Vercel: `dashboard/app/Tickets/Transkript/[ticketId]/page.tsx` | Pflicht/abhängig vom genutzten Feature | kein Secret; IDs intern halten | `EXISTING_CONFIGURATION` |
| `API_ENABLED` | Wispbyte: `bot/university_bot.py` | automatisch/Hoststeuerung | kein Secret; IDs intern halten | `EXISTING_CONFIGURATION` |
| `API_HOST` | Wispbyte: `bot/university_bot.py` | automatisch/Hoststeuerung | kein Secret; IDs intern halten | `EXISTING_CONFIGURATION` |
| `API_PORT` | Wispbyte: `bot/university_bot.py` | optional/Featurekonfiguration | kein Secret; IDs intern halten | `EXISTING_CONFIGURATION` |
| `BACKUP_INTERVAL_SECONDS` | Wispbyte: `bot/utils/feature_services.py` | optional/Featurekonfiguration | kein Secret; IDs intern halten | `EXISTING_CONFIGURATION` |
| `BACKUP_KEEP` | Wispbyte: `bot/utils/feature_services.py` | optional/Featurekonfiguration | kein Secret; IDs intern halten | `EXISTING_CONFIGURATION` |
| `BOT_INSTANCE` | Wispbyte: `bot/utils/support_operations.py` | optional/Featurekonfiguration | kein Secret; IDs intern halten | `EXISTING_CONFIGURATION` |
| `BOT_OWNER_IDS` | Wispbyte: `bot/utils/firewall.py` | optional/Featurekonfiguration | kein Secret; IDs intern halten | `EXISTING_CONFIGURATION` |
| `BRAND_NAME` | Wispbyte, separater Statushost: `bot/utils/config.py` | optional/Featurekonfiguration | kein Secret; IDs intern halten | `EXISTING_CONFIGURATION` |
| `CHANGELOG_DB_PATH` | Wispbyte: `bot/utils/changelog.py` | optional/Featurekonfiguration | kein Secret; IDs intern halten | `EXISTING_CONFIGURATION` |
| `CLOUDTIX_CUTOVER_APPROVED` | Wispbyte: `hosting/wispbyte/bootstrap.py` | optional/Featurekonfiguration | kein Secret; IDs intern halten | `EXISTING_CONFIGURATION` |
| `CLOUDTIX_EMOJI_CACHE_DIR` | Wispbyte: `bot/utils/application_emojis.py` | automatisch/Hoststeuerung | kein Secret; IDs intern halten | `EXISTING_CONFIGURATION` |
| `CLOUDTIX_EMOJI_SYNC` | Wispbyte, separater Statushost: `bot/utils/application_emojis.py` | optional/Featurekonfiguration | kein Secret; IDs intern halten | `EXISTING_CONFIGURATION` |
| `CLOUDTIX_HOSTING_PROFILE` | Wispbyte: `bot/api/dependencies.py` | automatisch/Hoststeuerung | kein Secret; IDs intern halten | `EXISTING_CONFIGURATION` |
| `CLOUDTIX_STORAGE_SCOPE` | Wispbyte: `bot/database/hosting.py` | Pflicht/abhängig vom genutzten Feature | kein Secret; IDs intern halten | `EXISTING_CONFIGURATION` |
| `CLOUDTIX_VERCEL_ACTIVATED` | Vercel: `dashboard/scripts/vercel-preflight.cjs` | optional/Featurekonfiguration | kein Secret; IDs intern halten | `EXISTING_CONFIGURATION` |
| `CLOUDTIX_VERIFIED_EMOJI_APPLICATION_ID` | Wispbyte: `bot/utils/application_emojis.py` | optional/Featurekonfiguration | kein Secret; IDs intern halten | `EXISTING_CONFIGURATION` |
| `CMD_WEBHOOK_URL` | Wispbyte: `bot/utils/config.py` | optional/Featurekonfiguration | ja | `EXISTING_PRIVATE_VALUE` |
| `CORS_ORIGINS` | Wispbyte: `bot/api/server.py` | automatisch/Hoststeuerung | kein Secret; IDs intern halten | `EXISTING_CONFIGURATION` |
| `CUSTOM_BOT_DB_PATH` | Wispbyte: `bot/custom_bot_worker.py` | optional/Featurekonfiguration | kein Secret; IDs intern halten | `EXISTING_CONFIGURATION` |
| `CUSTOM_BOT_ENCRYPTION_KEY` | Wispbyte: `bot/utils/custom_bots.py` | Pflicht/abhängig vom genutzten Feature | ja | `EXISTING_PRIVATE_VALUE` |
| `CUSTOM_BOT_GUILD_ID` | Wispbyte: `bot/cogs/commands/partnership.py` | automatisch/Hoststeuerung | kein Secret; IDs intern halten | `EXISTING_CONFIGURATION` |
| `CUSTOM_BOT_MAIN_ID` | Wispbyte: `bot/utils/custom_bot_runtime.py` | automatisch/Hoststeuerung | kein Secret; IDs intern halten | `EXISTING_CONFIGURATION` |
| `CUSTOM_BOT_REVISION` | Wispbyte: `bot/custom_bot_worker.py` | automatisch/Hoststeuerung | kein Secret; IDs intern halten | `EXISTING_CONFIGURATION` |
| `CUSTOM_BOT_RUNTIME_ID` | Wispbyte: `bot/custom_bot_worker.py` | automatisch/Hoststeuerung | kein Secret; IDs intern halten | `EXISTING_CONFIGURATION` |
| `CUSTOM_BOT_SOCKET` | Wispbyte: `bot/university_bot.py` | automatisch/Hoststeuerung | kein Secret; IDs intern halten | `EXISTING_CONFIGURATION` |
| `CUSTOM_BOT_WORKER` | Wispbyte: `bot/university_bot.py` | automatisch/Hoststeuerung | kein Secret; IDs intern halten | `EXISTING_CONFIGURATION` |
| `DASHBOARD_API_KEY` | Wispbyte, Vercel, separater Statushost: `bot/api/custom_bot_routing.py` | Pflicht/abhängig vom genutzten Feature | ja | `EXISTING_PRIVATE_VALUE` |
| `DASHBOARD_PORT` | Wispbyte: `bot/api/server.py` | optional/Featurekonfiguration | kein Secret; IDs intern halten | `EXISTING_CONFIGURATION` |
| `DASHBOARD_PUBLIC_URL` | Wispbyte: `bot/utils/links.py` | optional/Featurekonfiguration | kein Secret; IDs intern halten | `EXISTING_CONFIGURATION` |
| `DASHBOARD_URL` | Wispbyte: `bot/utils/links.py` | automatisch/Hoststeuerung | kein Secret; IDs intern halten | `EXISTING_CONFIGURATION` |
| `DATA_DIR` | Wispbyte: `bot/database/deploy_backup.py` | automatisch/Hoststeuerung | kein Secret; IDs intern halten | `EXISTING_CONFIGURATION` |
| `DISCORD_CLIENT_ID` | Wispbyte, Vercel: `bot/api/routes/servers.py` | optional/Featurekonfiguration | kein Secret; IDs intern halten | `EXISTING_CONFIGURATION` |
| `DISCORD_CLIENT_SECRET` | Wispbyte, Vercel: `bot/api/routes/verify.py` | optional/Featurekonfiguration | ja | `EXISTING_PRIVATE_VALUE` |
| `EMOJI_SYNC` | Wispbyte: `bot/utils/sync_emojis.py` | optional/Featurekonfiguration | kein Secret; IDs intern halten | `EXISTING_CONFIGURATION` |
| `FOOTER_EMAIL` | Vercel: `dashboard/app/layout.tsx` | optional/Featurekonfiguration | kein Secret; IDs intern halten | `EXISTING_CONFIGURATION` |
| `GIPHY_API_KEY` | Wispbyte: `bot/cogs/commands/fun.py` | optional/Featurekonfiguration | ja | `EXISTING_PRIVATE_VALUE` |
| `GIT_COMMIT` | Wispbyte: `bot/api/routes/support_operations.py` | optional/Featurekonfiguration | kein Secret; IDs intern halten | `EXISTING_CONFIGURATION` |
| `GOOGLE_API_KEY` | Wispbyte: `bot/api/routes/team_tools.py` | optional/Featurekonfiguration | ja | `EXISTING_PRIVATE_VALUE` |
| `GOOGLE_SITE_VERIFICATION` | Vercel: `dashboard/app/layout.tsx` | optional/Featurekonfiguration | kein Secret; IDs intern halten | `EXISTING_CONFIGURATION` |
| `GROK_API_KEY` | Wispbyte: `bot/api/routes/firewall.py` | optional/Featurekonfiguration | ja | `EXISTING_PRIVATE_VALUE` |
| `GROK_FIREWALL_MODEL` | Wispbyte: `bot/api/routes/firewall.py` | optional/Featurekonfiguration | kein Secret; IDs intern halten | `EXISTING_CONFIGURATION` |
| `GROQ_API_KEY` | Wispbyte: `bot/api/routes/team_tools.py` | optional/Featurekonfiguration | ja | `EXISTING_PRIVATE_VALUE` |
| `GROQ_TICKET_AI_KEY` | Wispbyte: `bot/utils/ticket_ai.py` | optional/Featurekonfiguration | ja | `EXISTING_PRIVATE_VALUE` |
| `GROQ_TICKET_AI_MODEL` | Wispbyte: `bot/utils/ticket_ai.py` | optional/Featurekonfiguration | kein Secret; IDs intern halten | `EXISTING_CONFIGURATION` |
| `GROQ_TICKET_AI_VISION_MODEL` | Wispbyte: `bot/utils/ticket_ai.py` | optional/Featurekonfiguration | kein Secret; IDs intern halten | `EXISTING_CONFIGURATION` |
| `HOME_GUILD_ID` | Wispbyte, separater Statushost: `bot/api/routes/compose.py` | optional/Featurekonfiguration | kein Secret; IDs intern halten | `EXISTING_CONFIGURATION` |
| `HOSTNAME` | Wispbyte: `bot/api/routes/support_operations.py` | optional/Featurekonfiguration | kein Secret; IDs intern halten | `EXISTING_CONFIGURATION` |
| `JISHAKU_FORCE_PAGINATOR` | Wispbyte: `bot/university_bot.py` | optional/Featurekonfiguration | kein Secret; IDs intern halten | `EXISTING_CONFIGURATION` |
| `JISHAKU_HIDE` | Wispbyte: `bot/university_bot.py` | optional/Featurekonfiguration | kein Secret; IDs intern halten | `EXISTING_CONFIGURATION` |
| `JISHAKU_NO_DM_TRACEBACK` | Wispbyte: `bot/university_bot.py` | optional/Featurekonfiguration | kein Secret; IDs intern halten | `EXISTING_CONFIGURATION` |
| `JISHAKU_NO_UNDERSCORE` | Wispbyte: `bot/university_bot.py` | optional/Featurekonfiguration | kein Secret; IDs intern halten | `EXISTING_CONFIGURATION` |
| `LAVALINK_HOST` | Wispbyte: `bot/cogs/commands/music.py` | optional/Featurekonfiguration | kein Secret; IDs intern halten | `EXISTING_CONFIGURATION` |
| `LAVALINK_PASSWORD` | Wispbyte: `bot/cogs/commands/music.py` | optional/Featurekonfiguration | ja | `EXISTING_PRIVATE_VALUE` |
| `LAVALINK_PORT` | Wispbyte: `bot/cogs/commands/music.py` | optional/Featurekonfiguration | kein Secret; IDs intern halten | `EXISTING_CONFIGURATION` |
| `LAVALINK_SECURE` | Wispbyte: `bot/cogs/commands/music.py` | optional/Featurekonfiguration | kein Secret; IDs intern halten | `EXISTING_CONFIGURATION` |
| `LOUCKUP_BASE_URL` | Wispbyte: `louckup/louckup_app/config.py` | automatisch/Hoststeuerung | kein Secret; IDs intern halten | `EXISTING_CONFIGURATION` |
| `LOUCKUP_BRAND_NAME` | Wispbyte: `louckup/louckup_app/config.py` | optional/Featurekonfiguration | kein Secret; IDs intern halten | `EXISTING_CONFIGURATION` |
| `LOUCKUP_COOKIE_NAME` | Wispbyte: `louckup/louckup_app/config.py` | optional/Featurekonfiguration | kein Secret; IDs intern halten | `EXISTING_CONFIGURATION` |
| `LOUCKUP_COOKIE_PATH` | Wispbyte: `louckup/louckup_app/config.py` | optional/Featurekonfiguration | kein Secret; IDs intern halten | `EXISTING_CONFIGURATION` |
| `LOUCKUP_DB_PATH` | Wispbyte: `bot/database/deploy_backup.py` | automatisch/Hoststeuerung | kein Secret; IDs intern halten | `EXISTING_CONFIGURATION` |
| `LOUCKUP_DISCORD_CLIENT_ID` | Wispbyte: `louckup/louckup_app/config.py` | optional/Featurekonfiguration | kein Secret; IDs intern halten | `EXISTING_CONFIGURATION` |
| `LOUCKUP_DISCORD_CLIENT_SECRET` | Wispbyte: `louckup/louckup_app/config.py` | optional/Featurekonfiguration | ja | `EXISTING_PRIVATE_VALUE` |
| `LOUCKUP_FALLBACK_URL` | Wispbyte: `louckup/louckup_app/config.py` | optional/Featurekonfiguration | kein Secret; IDs intern halten | `EXISTING_CONFIGURATION` |
| `LOUCKUP_FOOTER` | Wispbyte: `louckup/louckup_app/config.py` | optional/Featurekonfiguration | kein Secret; IDs intern halten | `EXISTING_CONFIGURATION` |
| `LOUCKUP_HOST` | Wispbyte: `louckup/louckup_app/config.py` | optional/Featurekonfiguration | kein Secret; IDs intern halten | `EXISTING_CONFIGURATION` |
| `LOUCKUP_IP_AUFBEWAHREN_TAGE` | Wispbyte: `louckup/louckup_app/config.py` | optional/Featurekonfiguration | kein Secret; IDs intern halten | `EXISTING_CONFIGURATION` |
| `LOUCKUP_IP_SUCHEN_LIMIT` | Wispbyte: `louckup/louckup_app/config.py` | optional/Featurekonfiguration | kein Secret; IDs intern halten | `EXISTING_CONFIGURATION` |
| `LOUCKUP_IP_ZEITLIMIT` | Wispbyte: `louckup/louckup_app/config.py` | optional/Featurekonfiguration | kein Secret; IDs intern halten | `EXISTING_CONFIGURATION` |
| `LOUCKUP_LOGIN_RATE_LIMIT` | Wispbyte: `louckup/louckup_app/config.py` | optional/Featurekonfiguration | kein Secret; IDs intern halten | `EXISTING_CONFIGURATION` |
| `LOUCKUP_LOOKUP_MAX_REQUESTS` | Wispbyte: `louckup/louckup_app/config.py` | optional/Featurekonfiguration | kein Secret; IDs intern halten | `EXISTING_CONFIGURATION` |
| `LOUCKUP_LOOKUP_TIMEOUT` | Wispbyte: `louckup/louckup_app/config.py` | optional/Featurekonfiguration | kein Secret; IDs intern halten | `EXISTING_CONFIGURATION` |
| `LOUCKUP_OAUTH_SCOPES` | Wispbyte: `louckup/louckup_app/config.py` | optional/Featurekonfiguration | kein Secret; IDs intern halten | `EXISTING_CONFIGURATION` |
| `LOUCKUP_OWNER_IDS` | Wispbyte: `louckup/louckup_app/config.py` | automatisch/Hoststeuerung | kein Secret; IDs intern halten | `EXISTING_CONFIGURATION` |
| `LOUCKUP_PORT` | Wispbyte: `louckup/louckup_app/config.py` | optional/Featurekonfiguration | kein Secret; IDs intern halten | `EXISTING_CONFIGURATION` |
| `LOUCKUP_PRIMARY_BOT_ENABLED` | Wispbyte: `louckup/louckup_app/config.py` | optional/Featurekonfiguration | kein Secret; IDs intern halten | `EXISTING_CONFIGURATION` |
| `LOUCKUP_PRIMARY_BOT_LABEL` | Wispbyte: `louckup/louckup_app/config.py` | optional/Featurekonfiguration | kein Secret; IDs intern halten | `EXISTING_CONFIGURATION` |
| `LOUCKUP_SECRET_KEY` | Wispbyte: `louckup/louckup_app/config.py` | automatisch/Hoststeuerung | ja | `EXISTING_PRIVATE_VALUE` |
| `LOUCKUP_SESSION_MAX_AGE` | Wispbyte: `louckup/louckup_app/config.py` | optional/Featurekonfiguration | kein Secret; IDs intern halten | `EXISTING_CONFIGURATION` |
| `MAIN_BOT_CLIENT_ID` | Vercel: `dashboard/app/api/verify/callback/route.ts` | optional/Featurekonfiguration | kein Secret; IDs intern halten | `EXISTING_CONFIGURATION` |
| `MAIN_BOT_CLIENT_SECRET` | Vercel: `dashboard/app/api/verify/callback/route.ts` | optional/Featurekonfiguration | ja | `EXISTING_PRIVATE_VALUE` |
| `MAIN_BOT_URL` | separater Statushost: `statusbot/status_bot.py` | optional/Featurekonfiguration | kein Secret; IDs intern halten | `EXISTING_CONFIGURATION` |
| `NEXTAUTH_SECRET` | Wispbyte, Vercel: `bot/cogs/events/feature_enforcement.py` | Pflicht/abhängig vom genutzten Feature | ja | `EXISTING_PRIVATE_VALUE` |
| `NEXTAUTH_URL` | Wispbyte, Vercel, separater Statushost: `bot/utils/links.py` | Pflicht/abhängig vom genutzten Feature | kein Secret; IDs intern halten | `EXISTING_CONFIGURATION` |
| `NEXT_PUBLIC_ADMIN_IDS` | Wispbyte, Vercel: `bot/utils/dashboard_roles.py` | optional/Featurekonfiguration | kein Secret; IDs intern halten | `EXISTING_CONFIGURATION` |
| `NEXT_PUBLIC_BOT_INVITE_URL` | Vercel: `dashboard/app/dashboard/guilds/page.tsx` | optional/Featurekonfiguration | kein Secret; IDs intern halten | `EXISTING_CONFIGURATION` |
| `NEXT_PUBLIC_BRAND_NAME` | Vercel, separater Statushost: `dashboard/app/docs/page.tsx` | optional/Featurekonfiguration | kein Secret; IDs intern halten | `EXISTING_CONFIGURATION` |
| `NEXT_PUBLIC_BRAND_NAME_WORD` | Vercel: `dashboard/lib/brand.ts` | optional/Featurekonfiguration | kein Secret; IDs intern halten | `EXISTING_CONFIGURATION` |
| `NEXT_PUBLIC_DISCORD_CLIENT_ID` | Vercel: `dashboard/lib/discord-component-embed.ts` | optional/Featurekonfiguration | kein Secret; IDs intern halten | `EXISTING_CONFIGURATION` |
| `NEXT_PUBLIC_SUPPORT_INVITE` | Wispbyte: `bot/utils/links.py` | optional/Featurekonfiguration | kein Secret; IDs intern halten | `EXISTING_CONFIGURATION` |
| `NEXT_PUBLIC_TEAM_JSON` | Vercel: `dashboard/lib/public-team.ts` | optional/Featurekonfiguration | kein Secret; IDs intern halten | `EXISTING_CONFIGURATION` |
| `NODE_ENV` | Vercel: `dashboard/app/526etrzeqwgoqfu32qzi/page.tsx` | automatisch/Hoststeuerung | kein Secret; IDs intern halten | `EXISTING_CONFIGURATION` |
| `OAUTH_TOKEN_SECRET` | Wispbyte: `bot/utils/custom_bots.py` | optional/Featurekonfiguration | ja | `EXISTING_PRIVATE_VALUE` |
| `OWNER_IDS` | Wispbyte, Vercel: `bot/database/migration.py` | Pflicht/abhängig vom genutzten Feature | kein Secret; IDs intern halten | `EXISTING_CONFIGURATION` |
| `OWNER_LOUCKUP_TOTP_SECRET` | Wispbyte: `bot/utils/owner_louckup.py` | optional/Featurekonfiguration | ja | `EXISTING_PRIVATE_VALUE` |
| `PARTNERSHIP_APPLY_URL` | Wispbyte: `bot/utils/partnership_messages.py` | optional/Featurekonfiguration | kein Secret; IDs intern halten | `EXISTING_CONFIGURATION` |
| `PARTNER_BOT_CLIENT_ID` | Wispbyte: `bot/api/routes/nukealert.py` | optional/Featurekonfiguration | kein Secret; IDs intern halten | `EXISTING_CONFIGURATION` |
| `PARTNER_HANDSHAKE_SECRET` | Wispbyte: `bot/utils/partner_bot.py` | optional/Featurekonfiguration | ja | `EXISTING_PRIVATE_VALUE` |
| `PARTNER_SERVER` | separater Statushost: `statusbot/status_bot.py` | optional/Featurekonfiguration | kein Secret; IDs intern halten | `EXISTING_CONFIGURATION` |
| `PORT` | Wispbyte, Vercel, separater Statushost: `bot/university_bot.py` | automatisch/Hoststeuerung | kein Secret; IDs intern halten | `EXISTING_CONFIGURATION` |
| `PREMIUM_KEY_PEPPER` | Wispbyte: `bot/utils/premium_store.py` | optional/Featurekonfiguration | kein Secret; IDs intern halten | `EXISTING_CONFIGURATION` |
| `PREMIUM_PARTNER_TOKEN` | Wispbyte: `bot/api/dependencies.py` | optional/Featurekonfiguration | ja | `EXISTING_PRIVATE_VALUE` |
| `PRIVACY_HASH_PEPPER` | Wispbyte: `bot/utils/privacy_erasure.py` | optional/Featurekonfiguration | kein Secret; IDs intern halten | `EXISTING_CONFIGURATION` |
| `PRIVACY_REVIEWER_ID` | Wispbyte: `bot/utils/privacy_erasure.py` | optional/Featurekonfiguration | kein Secret; IDs intern halten | `EXISTING_CONFIGURATION` |
| `PROXYCHECK_API_KEY` | Wispbyte: `bot/utils/verification_security.py` | optional/Featurekonfiguration | ja | `EXISTING_PRIVATE_VALUE` |
| `RAILWAY_DEPLOYMENT_ID` | Wispbyte: `bot/api/routes/support_operations.py` | optional/Featurekonfiguration | kein Secret; IDs intern halten | `EXISTING_CONFIGURATION` |
| `RAILWAY_ENVIRONMENT_ID` | Wispbyte: `bot/database/deploy_backup.py` | automatisch/Hoststeuerung | kein Secret; IDs intern halten | `EXISTING_CONFIGURATION` |
| `RAILWAY_GIT_COMMIT_MESSAGE` | Wispbyte: `bot/utils/changelog.py` | optional/Featurekonfiguration | kein Secret; IDs intern halten | `EXISTING_CONFIGURATION` |
| `RAILWAY_GIT_COMMIT_SHA` | Wispbyte: `bot/api/routes/support_operations.py` | optional/Featurekonfiguration | kein Secret; IDs intern halten | `EXISTING_CONFIGURATION` |
| `RAILWAY_PUBLIC_DOMAIN` | Wispbyte, Vercel: `bot/api/server.py` | automatisch/Hoststeuerung | kein Secret; IDs intern halten | `EXISTING_CONFIGURATION` |
| `RAILWAY_SERVICE_ID` | Wispbyte: `bot/database/deploy_backup.py` | automatisch/Hoststeuerung | kein Secret; IDs intern halten | `EXISTING_CONFIGURATION` |
| `RAILWAY_SERVICE_NAME` | Wispbyte: `bot/api/routes/support_operations.py` | optional/Featurekonfiguration | kein Secret; IDs intern halten | `EXISTING_CONFIGURATION` |
| `STATUS_ALERT_ROLE_ID` | separater Statushost: `statusbot/status_bot.py` | optional/Featurekonfiguration | kein Secret; IDs intern halten | `EXISTING_CONFIGURATION` |
| `STATUS_BOT_TOKEN` | separater Statushost: `statusbot/status_bot.py` | optional/Featurekonfiguration | ja | `EXISTING_PRIVATE_VALUE` |
| `STATUS_BOT_URL` | Wispbyte, Vercel: `bot/api/routes/compose.py` | optional/Featurekonfiguration | kein Secret; IDs intern halten | `EXISTING_CONFIGURATION` |
| `STATUS_CHANNEL_ID` | separater Statushost: `statusbot/status_bot.py` | optional/Featurekonfiguration | kein Secret; IDs intern halten | `EXISTING_CONFIGURATION` |
| `STATUS_DATA_DIR` | separater Statushost: `statusbot/history.py` | optional/Featurekonfiguration | kein Secret; IDs intern halten | `EXISTING_CONFIGURATION` |
| `STATUS_FAILURES_BEFORE_DOWN` | separater Statushost: `statusbot/status_bot.py` | optional/Featurekonfiguration | kein Secret; IDs intern halten | `EXISTING_CONFIGURATION` |
| `STATUS_HISTORY_DAYS` | separater Statushost: `statusbot/history.py` | optional/Featurekonfiguration | kein Secret; IDs intern halten | `EXISTING_CONFIGURATION` |
| `STATUS_HISTORY_KEEP_DAYS` | separater Statushost: `statusbot/history.py` | optional/Featurekonfiguration | kein Secret; IDs intern halten | `EXISTING_CONFIGURATION` |
| `STATUS_POLL_SECONDS` | separater Statushost: `statusbot/status_bot.py` | optional/Featurekonfiguration | kein Secret; IDs intern halten | `EXISTING_CONFIGURATION` |
| `STATUS_PREFIX` | separater Statushost: `statusbot/status_bot.py` | optional/Featurekonfiguration | kein Secret; IDs intern halten | `EXISTING_CONFIGURATION` |
| `STATUS_RATELIMIT_WAIT` | separater Statushost: `statusbot/status_bot.py` | optional/Featurekonfiguration | kein Secret; IDs intern halten | `EXISTING_CONFIGURATION` |
| `STATUS_SAMPLE_SECONDS` | separater Statushost: `statusbot/history.py` | optional/Featurekonfiguration | kein Secret; IDs intern halten | `EXISTING_CONFIGURATION` |
| `SUPPORT_INVITE_URL` | Wispbyte: `bot/utils/links.py` | optional/Featurekonfiguration | kein Secret; IDs intern halten | `EXISTING_CONFIGURATION` |
| `TEMPLATE_BOT_URL` | Wispbyte: `bot/api/routes/premium.py` | optional/Featurekonfiguration | kein Secret; IDs intern halten | `EXISTING_CONFIGURATION` |
| `TEMPLATE_KEY_SECRET` | Wispbyte: `bot/utils/template_store.py` | optional/Featurekonfiguration | ja | `EXISTING_PRIVATE_VALUE` |
| `TOKEN` | Wispbyte: `bot/university_bot.py` | Pflicht/abhängig vom genutzten Feature | ja | `EXISTING_PRIVATE_VALUE` |
| `TRUSTED_BOTS` | Wispbyte: `bot/utils/trusted_bots.py` | optional/Featurekonfiguration | kein Secret; IDs intern halten | `EXISTING_CONFIGURATION` |
| `TURNSTILE_SECRET_KEY` | Wispbyte: `bot/utils/verification_security.py` | optional/Featurekonfiguration | ja | `EXISTING_PRIVATE_VALUE` |
| `TURNSTILE_SITE_KEY` | Wispbyte: `bot/utils/verification_security.py` | optional/Featurekonfiguration | ja | `EXISTING_PRIVATE_VALUE` |
| `UNIVERSITY_DISCORD_CLIENT_ID` | Vercel: `dashboard/app/api/verify/callback/route.ts` | Pflicht/abhängig vom genutzten Feature | kein Secret; IDs intern halten | `EXISTING_CONFIGURATION` |
| `UNIVERSITY_DISCORD_CLIENT_SECRET` | Vercel: `dashboard/app/api/verify/callback/route.ts` | Pflicht/abhängig vom genutzten Feature | ja | `EXISTING_PRIVATE_VALUE` |
| `VERCEL` | Vercel: `dashboard/lib/backend-url.ts` | automatisch/Hoststeuerung | kein Secret; IDs intern halten | `EXISTING_CONFIGURATION` |
| `VERIFICATION_OAUTH_SECRET` | Vercel: `dashboard/lib/verification-oauth.ts` | optional/Featurekonfiguration | ja | `EXISTING_PRIVATE_VALUE` |
| `VERIFY_TRUSTED_IP_HEADER` | Wispbyte, Vercel: `bot/utils/verification_security.py` | optional/Featurekonfiguration | kein Secret; IDs intern halten | `EXISTING_CONFIGURATION` |
| `WARTUNG` | Vercel: `dashboard/lib/maintenance.ts` | optional/Featurekonfiguration | kein Secret; IDs intern halten | `EXISTING_CONFIGURATION` |
| `WARTUNG_PASSWORT` | Vercel: `dashboard/lib/maintenance.ts` | optional/Featurekonfiguration | kein Secret; IDs intern halten | `EXISTING_CONFIGURATION` |
| `WEBSITE_URL` | Wispbyte, Vercel, separater Statushost: `bot/utils/links.py` | automatisch/Hoststeuerung | kein Secret; IDs intern halten | `EXISTING_CONFIGURATION` |
| `XAI_API_KEY` | Wispbyte: `bot/api/routes/firewall.py` | optional/Featurekonfiguration | ja | `EXISTING_PRIVATE_VALUE` |

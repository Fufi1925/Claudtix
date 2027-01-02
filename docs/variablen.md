<p align="center"><img src="assets/banner/variablen.svg" alt="Umgebungsvariablen" width="100%"></p>

# Umgebungsvariablen

Diese Seite listet alle Namen, die CloudTIX liest. Sie enthält **keine Werte**.

> [!IMPORTANT]
> Trage nur ein, was du brauchst. Optionale Werte lässt du weg, statt sie leer zu setzen.

## Vorlagen

| Für | Datei |
|---|---|
| Lokal | [`.env.example`](../.env.example) |
| Website auf Vercel | [`hosting/vercel/.env.example`](../hosting/vercel/.env.example) |
| Bot auf Infynix | [`hosting/wispbyte/.env.example`](../hosting/wispbyte/.env.example) |
| Statusbot | [statusbot/ENV.md](../statusbot/ENV.md) |

Die wichtigsten Schlüssel erklärt [Schlüssel & Migration](betrieb/schluessel.md).

## Alle Namen

Diese Tabelle entsteht aus dem Quellcode:

```bash
python hosting/variable_inventory.py
```

🔒 markiert Geheimnisse. Weitere Fundstellen stehen in [`hosting/variables.json`](../hosting/variables.json).

| Variable | Läuft auf | | Verwendet in |
|---|---|:-:|---|
| `ADMIN_IDS` | Infynix, Vercel |  | `bot/api/routes/admin.py` |
| `AIVEN_CA_CERT` | Infynix | 🔒 | `bot/database/postgres.py` |
| `AIVEN_DATABASE_URL` | Infynix | 🔒 | `bot/database/postgres.py` |
| `AI_CHAT_GEMINI_MODEL` | Infynix |  | `bot/utils/gemini_api.py` |
| `ALLOW_KEYLESS_API` | Infynix |  | `bot/utils/security_keys.py` |
| `ALLOW_UNSIGNED_BACKUP_RESTORE` | Infynix |  | `bot/api/umzug.py` |
| `API_BASE_URL` | Vercel |  | `dashboard/lib/backend-tls.ts` |
| `API_BIND_HOST` | Infynix |  | `bot/utils/security_keys.py` |
| `API_ENABLED` | Infynix |  | `bot/university_bot.py` |
| `API_HOST` | Infynix |  | `bot/utils/security_keys.py` |
| `API_PORT` | Infynix |  | `bot/university_bot.py` |
| `BACKEND_TLS_CA_CERT` | Vercel | 🔒 | `dashboard/app/api/health/route.ts` |
| `BACKUP_INTERVAL_SECONDS` | Infynix |  | `bot/utils/feature_services.py` |
| `BACKUP_KEEP` | Infynix |  | `bot/utils/feature_services.py` |
| `BACKUP_SIGNING_KEY` | Infynix | 🔒 | `bot/utils/claudex_safety.py` |
| `BOT_INSTANCE` | Infynix |  | `bot/utils/support_operations.py` |
| `BOT_OWNER_IDS` | Infynix |  | `bot/utils/firewall.py` |
| `BRAND_NAME` | Infynix, Statusbot |  | `bot/utils/config.py` |
| `CHANGELOG_DB_PATH` | Infynix |  | `bot/utils/changelog.py` |
| `CLOUDTIX_API_SSL_CERTFILE` | Infynix |  | `bot/university_bot.py` |
| `CLOUDTIX_API_SSL_KEYFILE` | Infynix |  | `bot/university_bot.py` |
| `CLOUDTIX_CHANNEL_LOG_GUILD_ID` | Vercel |  | `dashboard/app/dashboard/guild/[guildId]/compose/page.tsx` |
| `CLOUDTIX_CPU_REPORT_SECONDS` | Infynix |  | `bot/cpu_sample.py` |
| `CLOUDTIX_CUTOVER_APPROVED` | Infynix |  | `hosting/wispbyte/bootstrap.py` |
| `CLOUDTIX_EMOJI_CACHE_DIR` | Infynix |  | `bot/utils/application_emojis.py` |
| `CLOUDTIX_EMOJI_SYNC` | Infynix, Statusbot |  | `bot/utils/application_emojis.py` |
| `CLOUDTIX_ENV` | Infynix |  | `bot/utils/security_keys.py` |
| `CLOUDTIX_HOSTING_PROFILE` | Infynix |  | `bot/api/server.py` |
| `CLOUDTIX_LAVALINK_PROFILE` | Infynix |  | `bot/utils/lavalink_config.py` |
| `CLOUDTIX_LOCAL_LAVALINK_STATUS` | Infynix |  | `bot/utils/lavalink_config.py` |
| `CLOUDTIX_NATIVE_API_SECURITY` | Infynix |  | `bot/database/api_security.py` |
| `CLOUDTIX_STORAGE_SCOPE` | Infynix |  | `bot/api/routes/guilds.py` |
| `CLOUDTIX_VERCEL_ACTIVATED` | Vercel |  | `dashboard/scripts/vercel-preflight.cjs` |
| `CLOUDTIX_VERIFIED_EMOJI_APPLICATION_ID` | Infynix |  | `bot/utils/application_emojis.py` |
| `CLOUDTIX_VOICE_RESTART_SEED` | Infynix |  | `bot/utils/voice_restart.py` |
| `CMD_WEBHOOK_URL` | Infynix | 🔒 | `bot/utils/config.py` |
| `CORS_ORIGINS` | Infynix |  | `bot/api/server.py` |
| `CUSTOM_BOT_DB_PATH` | Infynix |  | `bot/custom_bot_worker.py` |
| `CUSTOM_BOT_ENCRYPTION_KEY` | Infynix | 🔒 | `bot/utils/custom_bots.py` |
| `CUSTOM_BOT_GUILD_ID` | Infynix |  | `bot/cogs/commands/partnership.py` |
| `CUSTOM_BOT_MAIN_ID` | Infynix |  | `bot/utils/custom_bot_runtime.py` |
| `CUSTOM_BOT_REVISION` | Infynix |  | `bot/custom_bot_worker.py` |
| `CUSTOM_BOT_RUNTIME_ID` | Infynix |  | `bot/custom_bot_worker.py` |
| `CUSTOM_BOT_SOCKET` | Infynix |  | `bot/university_bot.py` |
| `CUSTOM_BOT_WORKER` | Infynix |  | `bot/core/universitybot.py` |
| `DASHBOARD_API_KEY` | Infynix, Vercel, Statusbot | 🔒 | `bot/api/custom_bot_routing.py` |
| `DASHBOARD_PORT` | Infynix |  | `bot/api/server.py` |
| `DASHBOARD_PUBLIC_URL` | Infynix |  | `bot/utils/links.py` |
| `DASHBOARD_URL` | Infynix |  | `bot/utils/links.py` |
| `DATA_DIR` | Infynix |  | `bot/database/deploy_backup.py` |
| `DISCORD_CLIENT_ID` | Infynix, Vercel |  | `bot/api/routes/servers.py` |
| `DISCORD_CLIENT_SECRET` | Infynix, Vercel | 🔒 | `bot/api/routes/verify.py` |
| `EMOJI_SYNC` | Infynix |  | `bot/utils/sync_emojis.py` |
| `ENABLE_JISHAKU` | Infynix |  | `bot/university_bot.py` |
| `FOOTER_EMAIL` | Vercel |  | `dashboard/app/layout.tsx` |
| `GEMINI_MODEL` | Infynix |  | `bot/utils/gemini_api.py` |
| `GIPHY_API_KEY` | Infynix | 🔒 | `bot/cogs/commands/fun.py` |
| `GIT_COMMIT` | Infynix |  | `bot/api/routes/support_operations.py` |
| `GOOGLE_API_KEY` | Infynix | 🔒 | `bot/cogs/commands/ai.py` |
| `GOOGLE_SITE_VERIFICATION` | Vercel |  | `dashboard/app/layout.tsx` |
| `GROK_API_KEY` | Infynix | 🔒 | `bot/api/routes/firewall.py` |
| `GROK_FIREWALL_MODEL` | Infynix |  | `bot/api/routes/firewall.py` |
| `GROQ_API_KEY` | Infynix | 🔒 | `bot/cogs/commands/ai.py` |
| `GROQ_TICKET_AI_KEY` | Infynix | 🔒 | `bot/utils/claudex_safety.py` |
| `GROQ_TICKET_AI_MODEL` | Infynix |  | `bot/utils/ticket_ai.py` |
| `GROQ_TICKET_AI_VISION_MODEL` | Infynix |  | `bot/utils/ticket_ai.py` |
| `HOME_GUILD_ID` | Infynix, Statusbot |  | `bot/api/routes/compose.py` |
| `HOSTNAME` | Infynix |  | `bot/api/routes/support_operations.py` |
| `INTERNAL_ACTOR_SECRET` | Infynix | 🔒 | `bot/utils/claudex_safety.py` |
| `JISHAKU_FORCE_PAGINATOR` | Infynix |  | `bot/university_bot.py` |
| `JISHAKU_HIDE` | Infynix |  | `bot/university_bot.py` |
| `JISHAKU_NO_DM_TRACEBACK` | Infynix |  | `bot/university_bot.py` |
| `JISHAKU_NO_UNDERSCORE` | Infynix |  | `bot/university_bot.py` |
| `LAVALINK_FALLBACK_NODES` | Infynix |  | `bot/utils/lavalink_config.py` |
| `LAVALINK_HOST` | Infynix |  | `bot/utils/lavalink_config.py` |
| `LAVALINK_NODE_ID` | Infynix |  | `bot/utils/lavalink_config.py` |
| `LAVALINK_PASSWORD` | Infynix | 🔒 | `bot/utils/lavalink_config.py` |
| `LAVALINK_PORT` | Infynix |  | `bot/utils/lavalink_config.py` |
| `LAVALINK_SECURE` | Infynix |  | `bot/utils/lavalink_config.py` |
| `LOUCKUP_BASE_URL` | Infynix |  | `louckup/louckup_app/config.py` |
| `LOUCKUP_BRAND_NAME` | Infynix |  | `louckup/louckup_app/config.py` |
| `LOUCKUP_COOKIE_NAME` | Infynix |  | `louckup/louckup_app/config.py` |
| `LOUCKUP_COOKIE_PATH` | Infynix |  | `louckup/louckup_app/config.py` |
| `LOUCKUP_DB_PATH` | Infynix |  | `bot/database/deploy_backup.py` |
| `LOUCKUP_DISCORD_CLIENT_ID` | Infynix |  | `louckup/louckup_app/config.py` |
| `LOUCKUP_DISCORD_CLIENT_SECRET` | Infynix | 🔒 | `louckup/louckup_app/config.py` |
| `LOUCKUP_FALLBACK_URL` | Infynix |  | `louckup/louckup_app/config.py` |
| `LOUCKUP_FOOTER` | Infynix |  | `louckup/louckup_app/config.py` |
| `LOUCKUP_HOST` | Infynix |  | `louckup/louckup_app/config.py` |
| `LOUCKUP_IP_AUFBEWAHREN_TAGE` | Infynix |  | `louckup/louckup_app/config.py` |
| `LOUCKUP_IP_SUCHEN_LIMIT` | Infynix |  | `louckup/louckup_app/config.py` |
| `LOUCKUP_IP_ZEITLIMIT` | Infynix |  | `louckup/louckup_app/config.py` |
| `LOUCKUP_LEGACY_KEYS` | Infynix |  | `louckup/louckup_app/krypto.py` |
| `LOUCKUP_LOGIN_RATE_LIMIT` | Infynix |  | `louckup/louckup_app/config.py` |
| `LOUCKUP_LOOKUP_MAX_REQUESTS` | Infynix |  | `louckup/louckup_app/config.py` |
| `LOUCKUP_LOOKUP_TIMEOUT` | Infynix |  | `louckup/louckup_app/config.py` |
| `LOUCKUP_OAUTH_SCOPES` | Infynix |  | `louckup/louckup_app/config.py` |
| `LOUCKUP_OWNER_IDS` | Infynix |  | `louckup/louckup_app/config.py` |
| `LOUCKUP_PORT` | Infynix |  | `louckup/louckup_app/config.py` |
| `LOUCKUP_PRIMARY_BOT_ENABLED` | Infynix |  | `louckup/louckup_app/config.py` |
| `LOUCKUP_PRIMARY_BOT_LABEL` | Infynix |  | `louckup/louckup_app/config.py` |
| `LOUCKUP_SECRET_KEY` | Infynix | 🔒 | `bot/utils/security_keys.py` |
| `LOUCKUP_SESSION_MAX_AGE` | Infynix |  | `louckup/louckup_app/config.py` |
| `MAINTENANCE_CONFIRM_SECRET` | Infynix | 🔒 | `bot/utils/security_keys.py` |
| `MAINTENANCE_OWNER_IDS` | Infynix |  | `bot/utils/maintenance_security.py` |
| `MAIN_BOT_CA_CERT` | Statusbot | 🔒 | `statusbot/tls.py` |
| `MAIN_BOT_CA_FILE` | Statusbot |  | `statusbot/tls.py` |
| `MAIN_BOT_CLIENT_ID` | Vercel |  | `dashboard/app/api/verify/callback/route.ts` |
| `MAIN_BOT_CLIENT_SECRET` | Vercel | 🔒 | `dashboard/app/api/verify/callback/route.ts` |
| `MAIN_BOT_URL` | Statusbot |  | `statusbot/status_bot.py` |
| `NEXTAUTH_SECRET` | Infynix, Vercel | 🔒 | `bot/cogs/events/feature_enforcement.py` |
| `NEXTAUTH_URL` | Infynix, Vercel, Statusbot |  | `bot/api/proxy_transport.py` |
| `NEXT_PUBLIC_ADMIN_IDS` | Infynix, Vercel |  | `bot/utils/dashboard_roles.py` |
| `NEXT_PUBLIC_BOT_INVITE_URL` | Vercel |  | `dashboard/app/dashboard/guilds/page.tsx` |
| `NEXT_PUBLIC_BRAND_NAME` | Vercel, Statusbot |  | `dashboard/app/layout.tsx` |
| `NEXT_PUBLIC_BRAND_NAME_WORD` | Vercel |  | `dashboard/lib/brand.ts` |
| `NEXT_PUBLIC_DISCORD_CLIENT_ID` | Vercel |  | `dashboard/lib/discord-component-embed.ts` |
| `NEXT_PUBLIC_SUPPORT_INVITE` | Infynix |  | `bot/utils/links.py` |
| `NEXT_PUBLIC_TEAM_JSON` | Vercel |  | `dashboard/lib/public-team.ts` |
| `NODE_ENV` | Vercel |  | `dashboard/app/api/owner-louckup/[...path]/route.ts` |
| `OAUTH_SNAPSHOT_RETENTION_HOURS` | Infynix |  | `bot/utils/owner_louckup.py` |
| `OAUTH_TOKEN_SECRET` | Infynix | 🔒 | `bot/utils/claudex_safety.py` |
| `OWNER_IDS` | Infynix, Vercel |  | `bot/api/routes/personal_voice.py` |
| `OWNER_LOUCKUP_TOTP_SECRET` | Infynix | 🔒 | `bot/utils/owner_louckup.py` |
| `PARTNERSHIP_APPLY_URL` | Infynix |  | `bot/utils/partnership_messages.py` |
| `PARTNER_BOT_CLIENT_ID` | Infynix |  | `bot/api/routes/nukealert.py` |
| `PARTNER_HANDSHAKE_SECRET` | Infynix | 🔒 | `bot/utils/partner_bot.py` |
| `PARTNER_SERVER` | Statusbot |  | `statusbot/status_bot.py` |
| `PATH` | Infynix |  | `bot/utils/claudex_knowledge.py` |
| `PERSONAL_VOICE_GUILD_ID` | Infynix |  | `bot/api/routes/personal_voice.py` |
| `PERSONAL_VOICE_OWNER_ID` | Infynix |  | `bot/api/routes/personal_voice.py` |
| `PEXELS_API_KEY` | Infynix | 🔒 | `bot/cogs/commands/image.py` |
| `PORT` | Infynix, Vercel, Statusbot |  | `bot/university_bot.py` |
| `PREMIUM_KEY_PEPPER` | Infynix |  | `bot/utils/premium_store.py` |
| `PREMIUM_PARTNER_TOKEN` | Infynix | 🔒 | `bot/api/dependencies.py` |
| `PRIVACY_HASH_PEPPER` | Infynix |  | `bot/utils/privacy_erasure.py` |
| `PRIVACY_REVIEWER_ID` | Infynix |  | `bot/utils/privacy_erasure.py` |
| `PROXYCHECK_API_KEY` | Infynix | 🔒 | `bot/utils/verification_security.py` |
| `RAILWAY_DEPLOYMENT_ID` | Infynix |  | `bot/api/routes/support_operations.py` |
| `RAILWAY_ENVIRONMENT_ID` | Infynix |  | `bot/database/deploy_backup.py` |
| `RAILWAY_GIT_COMMIT_MESSAGE` | Infynix |  | `bot/utils/changelog.py` |
| `RAILWAY_GIT_COMMIT_SHA` | Infynix |  | `bot/api/routes/support_operations.py` |
| `RAILWAY_PUBLIC_DOMAIN` | Infynix, Vercel |  | `bot/api/server.py` |
| `RAILWAY_SERVICE_ID` | Infynix |  | `bot/database/deploy_backup.py` |
| `RAILWAY_SERVICE_NAME` | Infynix |  | `bot/api/routes/support_operations.py` |
| `SELF_TEST_OWNER_IDS` | Infynix |  | `bot/utils/system_self_test.py` |
| `SPOTIFY_CLIENT_ID` | Infynix |  | `bot/utils/spotify_catalogue.py` |
| `SPOTIFY_CLIENT_SECRET` | Infynix | 🔒 | `bot/utils/spotify_catalogue.py` |
| `STATUS_ALERT_ROLE_ID` | Statusbot |  | `statusbot/status_bot.py` |
| `STATUS_BOT_TLS_CA_CERT` | Vercel | 🔒 | `dashboard/app/api/status/lookup/route.ts` |
| `STATUS_BOT_TOKEN` | Statusbot | 🔒 | `statusbot/status_bot.py` |
| `STATUS_BOT_URL` | Infynix, Vercel |  | `bot/api/routes/compose.py` |
| `STATUS_CHANNEL_ID` | Statusbot |  | `statusbot/status_bot.py` |
| `STATUS_DATA_DIR` | Statusbot |  | `statusbot/history.py` |
| `STATUS_FAILURES_BEFORE_DOWN` | Statusbot |  | `statusbot/status_bot.py` |
| `STATUS_HISTORY_DAYS` | Statusbot |  | `statusbot/history.py` |
| `STATUS_HISTORY_KEEP_DAYS` | Statusbot |  | `statusbot/history.py` |
| `STATUS_POLL_SECONDS` | Statusbot |  | `statusbot/status_bot.py` |
| `STATUS_PREFIX` | Statusbot |  | `statusbot/status_bot.py` |
| `STATUS_PUBLIC_URL` | Statusbot |  | `statusbot/status_bot.py` |
| `STATUS_RATELIMIT_WAIT` | Statusbot |  | `statusbot/status_bot.py` |
| `STATUS_SAMPLE_SECONDS` | Statusbot |  | `statusbot/history.py` |
| `STATUS_SSL_CERTFILE` | Statusbot |  | `statusbot/tls.py` |
| `STATUS_SSL_KEYFILE` | Statusbot |  | `statusbot/tls.py` |
| `STATUS_STORAGE_MODE` | Statusbot |  | `statusbot/history.py` |
| `SUPPORT_INVITE_URL` | Infynix |  | `bot/utils/links.py` |
| `TEMPLATE_BOT_URL` | Infynix |  | `bot/api/routes/premium.py` |
| `TEMPLATE_KEY_SECRET` | Infynix | 🔒 | `bot/utils/template_store.py` |
| `TIKTOK_CLIENT_KEY` | Infynix | 🔒 | `bot/utils/social_platforms.py` |
| `TIKTOK_CLIENT_SECRET` | Infynix | 🔒 | `bot/utils/social_platforms.py` |
| `TOKEN` | Infynix | 🔒 | `bot/university_bot.py` |
| `TRUSTED_BOTS` | Infynix |  | `bot/utils/trusted_bots.py` |
| `TRUSTED_PROXY_CIDRS` | Infynix |  | `bot/api/trusted_actor.py` |
| `TURNSTILE_SECRET_KEY` | Infynix | 🔒 | `bot/utils/verification_security.py` |
| `TURNSTILE_SITE_KEY` | Infynix | 🔒 | `bot/utils/verification_security.py` |
| `TWITCH_CLIENT_ID` | Infynix |  | `bot/utils/social_platforms.py` |
| `TWITCH_CLIENT_SECRET` | Infynix | 🔒 | `bot/utils/social_platforms.py` |
| `UNIVERSITY_DISCORD_CLIENT_ID` | Vercel |  | `dashboard/app/api/verify/callback/route.ts` |
| `UNIVERSITY_DISCORD_CLIENT_SECRET` | Vercel | 🔒 | `dashboard/app/api/verify/callback/route.ts` |
| `VERCEL` | Vercel |  | `dashboard/lib/backend-url.ts` |
| `VERCEL_ENV` | Vercel |  | `dashboard/lib/link-preview-metadata.ts` |
| `VERIFICATION_OAUTH_SECRET` | Infynix | 🔒 | `bot/utils/claudex_safety.py` |
| `VERIFY_TRUSTED_IP_HEADER` | Vercel |  | `dashboard/lib/verification-security.ts` |
| `WARTUNG` | Vercel |  | `dashboard/lib/maintenance.ts` |
| `WARTUNG_PASSWORT` | Vercel |  | `dashboard/lib/maintenance.ts` |
| `WEBSITE_URL` | Infynix, Vercel, Statusbot |  | `bot/utils/links.py` |
| `XAI_API_KEY` | Infynix | 🔒 | `bot/api/routes/firewall.py` |
| `YOUTUBE_API_KEY` | Infynix | 🔒 | `bot/utils/social_platforms.py` |

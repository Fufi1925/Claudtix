<p align="center"><img src="../docs/assets/banner/variablen.svg" alt="Umgebungsvariablen" width="100%"></p>

# Variablen des Statusbots

Auf Infynix stehen diese Werte in `status-config.json`. Für die Überwachung allein genügt `STATUS_PUBLIC_URL`.

## Grundlagen

| Name | Nötig für | Bedeutung |
|---|---|---|
| `STATUS_PUBLIC_URL` | Start | HTTPS-Adresse und Port dieses Servers |
| `STATUS_POLL_SECONDS` | – | Abstand der Prüfungen, Standard `30` |
| `STATUS_FAILURES_BEFORE_DOWN` | – | Fehlversuche bis zur Störung, Standard `3` |
| `STATUS_DATA_DIR` | – | Ort des Verlaufs |
| `STATUS_HISTORY_DAYS` | – | Zeitraum im Panel, Standard `7` |
| `STATUS_HISTORY_KEEP_DAYS` | – | Aufbewahrung, Standard `90` Tage |

## Nachrichten in Discord

| Name | Bedeutung |
|---|---|
| `STATUS_BOT_TOKEN` | Token einer **eigenen** Discord-Anwendung, nie der des Hauptbots |
| `STATUS_CHANNEL_ID` | Kanal für das Panel |
| `HOME_GUILD_ID` | Support-Server |
| `STATUS_ALERT_ROLE_ID` | Rolle für Alarme oder `everyone`, leer heißt ohne Ping |
| `PARTNER_SERVER` | Weitere Server-IDs, durch Komma getrennt. Dort darf jeder `/status` nutzen |
| `STATUS_PREFIX` | Textbefehl, etwa `!`. Vorher den **Message Content Intent** einschalten |
| `CLOUDTIX_EMOJI_SYNC` | `false` schaltet den Emoji-Upload ab |
| `WEBSITE_URL`, `BOT_INVITE_URL` | Ziele der Knöpfe |

## Direkte Verbindung zum Hauptbot

Nur nötig, wenn der Statusbot den Hauptbot ohne Umweg über die Website prüfen soll.

| Name | Bedeutung |
|---|---|
| `MAIN_BOT_URL` | HTTPS-Adresse des Hauptbots |
| `MAIN_BOT_CA_FILE` | Öffentliches Zertifikat des Hauptbots |
| `DASHBOARD_API_KEY` | Derselbe Wert wie beim Hauptbot |

## Auf Vercel

| Name | Bedeutung |
|---|---|
| `STATUS_BOT_URL` | Derselbe Wert wie `STATUS_PUBLIC_URL` |
| `STATUS_BOT_TLS_CA_CERT` | Kompletter Inhalt von `status-data/tls/ca.pem` |

## Wenn Discord mit 429 antwortet

Starte **nicht** mehrfach neu, das verlängert die Sperre. Der Bot wartet selbst und meldet im Log, wann er es wieder versucht. Häufige Ursache sind zwei Dienste mit demselben Token.

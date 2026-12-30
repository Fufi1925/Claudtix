<p align="center"><img src="../assets/banner/website.svg" alt="Website auf Vercel" width="100%"></p>

# Website auf Vercel

Die Website läuft unter **https://cloudtix.vercel.app** in der Region Frankfurt (`fra1`).

## Projekt einrichten

| Einstellung | Wert |
|---|---|
| Repository | `Fufi1925/Claudtix` |
| Produktions-Branch | `main` |
| Root Directory | `dashboard` |
| Framework | Next.js |
| Node.js | 24.x |
| Install / Build | kommen aus `dashboard/vercel.json` |

Vor jedem Build prüft `scripts/vercel-preflight.cjs` die wichtigsten Angaben. Der Build bricht ab, wenn er nicht von `main` kommt, `CLOUDTIX_VERCEL_ACTIVATED=1` fehlt oder ein Geheimnis versehentlich mit `NEXT_PUBLIC_` beginnt.

## Variablen

Eine Vorlage liegt in [`hosting/vercel/.env.example`](../../hosting/vercel/.env.example).

| Variable | Inhalt |
|---|---|
| `NEXTAUTH_URL` | `https://cloudtix.vercel.app`, ohne Pfad |
| `NEXTAUTH_SECRET` | Schlüssel für Sitzungen, mindestens 32 Zeichen |
| `API_BASE_URL` | HTTPS-Adresse des Bots auf Infynix mit `/api/v1` am Ende |
| `BACKEND_TLS_CA_CERT` | Öffentliches Zertifikat des Bots |
| `DASHBOARD_API_KEY` | Derselbe Wert wie beim Bot |
| `INTERNAL_ACTOR_SECRET` | Derselbe Wert wie beim Bot |
| `VERIFICATION_OAUTH_SECRET` | Eigener Schlüssel für die Verifizierung |
| `UNIVERSITY_DISCORD_CLIENT_ID` und `…_SECRET` | Discord-Anwendung des Hauptbots, alternativ `DISCORD_CLIENT_*` |
| `OWNER_IDS` | Discord-IDs der Owner |
| `CLOUDTIX_VERCEL_ACTIVATED` | `1` |

Nicht auf Vercel gehören `TOKEN`, die Enzonic-Zugangsdaten und private Zertifikatsschlüssel.

Geänderte Werte gelten erst nach einem neuen Deployment.

## Discord-Redirects

Trage im [Discord Developer Portal](https://discord.com/developers/applications) unter **OAuth2 → Redirects** beide Adressen ein:

```text
https://cloudtix.vercel.app/api/auth/callback/discord
https://cloudtix.vercel.app/api/verify/callback
```

## Nach dem Deployment

1. Startseite und `/api/health?backend=1` öffnen.
2. Mit Discord anmelden und einen Server öffnen.
3. Eine unkritische Einstellung speichern und neu laden.

## Wenn der Bot langsam antwortet

Seiten warten nicht auf den Bot, Daten schon:

| Vorgang | Verhalten |
|---|---|
| Öffentliche Seiten, Weg zur Anmeldung, Klick auf Discord | Warten höchstens 0,3 Sekunden auf die Firewall. Eine spätere Sperre gilt ab dem nächsten Aufruf. |
| Rahmen von Dashboard, Konto und Server | Erscheint sofort, die Kontoprüfung läuft weiter |
| Daten und Änderungen | Warten immer auf Firewall, Kontosperre und Serverrechte |

Die Antwortzeit des Bots steht unter `/api/status` als `latency_ms`. Liegt sie dauerhaft über 1000, prüfe Auslastung und Protokoll auf Infynix.

## Grenzen

- Vercel nimmt pro Anfrage höchstens 4,5 MB an. Größere Uploads brauchen einen anderen Weg.
- Dauerhafte Verbindungen zu Discord und Lavalink laufen nur beim Bot.
- Vercel speichert keine Dateien. Der Bot speichert die Dashboard-Einstellungen dauerhaft bei Enzonic.

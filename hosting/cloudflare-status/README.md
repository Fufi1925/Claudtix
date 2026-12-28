<p align="center"><img src="../../docs/assets/banner/statusbot.svg" alt="Statusdienst" width="100%"></p>

# Statusdienst auf Cloudflare

Der Dienst prüft CloudTIX jede Minute und speichert den Verlauf für die Seite `/status`. Er läuft im Gratisplan von Cloudflare Workers, getrennt von Vercel und Infynix.

## Was er prüft

Er ruft `/api/health?backend=1` der Website auf und bewertet vier Dienste:

| Ergebnis | Website | Bot-Server | API | Discord-Bot |
|---|---|---|---|---|
| Alles antwortet | Läuft | Läuft | Läuft | Läuft |
| Bot startet | Läuft | Läuft | Eingeschränkt oder läuft | Eingeschränkt |
| Infynix antwortet nicht | Läuft | Ausfall | Ausfall | Unbestätigt |
| Website antwortet nicht | Ausfall | Unbestätigt | Unbestätigt | Unbestätigt |

Ein Fehler wird nach zehn Sekunden noch einmal geprüft, bevor er zählt. Lücken über 150 Sekunden gelten als nicht gemessen. Der Verlauf reicht 90 Tage zurück.

## Adressen

| Pfad | Inhalt |
|---|---|
| `/status.json` | Aktueller Zustand |
| `/history.json?hours=2160` | Tageswerte |
| `/health` | Lebenszeichen des Dienstes |

Alle Angaben sind öffentlich und ohne Zugangsdaten. Es gibt keine Schreibzugriffe von außen.

## Neu einrichten

1. In diesem Ordner die Datenbank anlegen und die ID in `wrangler.jsonc` eintragen:

```bash
npx wrangler d1 create cloudtix-status
```

2. Tabellen anlegen:

```bash
npx wrangler d1 execute cloudtix-status --remote --file schema.sql
```

3. Dienst veröffentlichen:

```bash
npx wrangler deploy
```

4. Die angezeigte `workers.dev`-Adresse auf Vercel als `STATUS_BOT_URL` eintragen und die Website neu ausrollen. `STATUS_BOT_TLS_CA_CERT` wird dafür nicht gebraucht.

Eine Änderung an `worker.js` wird erst mit einer neuen Veröffentlichung aktiv. Ein Git-Push allein genügt nicht.

## Meldungen in Discord

Mit einem Webhook pflegt der Dienst ein Status-Panel und meldet Störungen. Ein eigener Bot ist dafür nicht nötig.

1. In Discord einen Kanal öffnen, in dem nur das Team schreiben darf. **Kanal bearbeiten → Integrationen → Webhooks → Neuer Webhook → Webhook-URL kopieren**.
2. Im Cloudflare-Dashboard **Workers & Pages → cloudtix-status → Einstellungen → Variablen und Geheimnisse → Hinzufügen** wählen.
3. Typ **Secret**, Name `DISCORD_WEBHOOK_URL`, als Wert die kopierte URL. Danach **Bereitstellen**.

Das Panel erscheint nach spätestens zwei Minuten und wird alle fünf Minuten sowie bei jeder Zustandsänderung bearbeitet.

| Secret | Nötig | Bedeutung |
|---|---|---|
| `DISCORD_WEBHOOK_URL` | Für Discord | Kanal für Panel und Meldungen |
| `DISCORD_ALERT_ROLE_ID` | – | Rolle, die bei einer Störung erwähnt wird |

Eine Störung wird gemeldet, wenn sie etwa zwei Minuten anhält. Das Ende folgt nach zwei guten Prüfungen. Kurze Neustarts bleiben still, stehen aber im Verlauf.

> [!IMPORTANT]
> Wer die Webhook-URL kennt, kann im Kanal schreiben. Nicht in Chats oder ins Repository kopieren. Im Notfall den Webhook in Discord löschen und einen neuen eintragen.

## Prüfen

```bash
cd dashboard && node --test tests/cloudflare-status.test.cjs
```

Logs und Aufrufe stehen im Cloudflare-Dashboard unter **Workers & Pages → cloudtix-status**.

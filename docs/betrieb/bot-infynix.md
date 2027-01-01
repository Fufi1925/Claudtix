<p align="center"><img src="../assets/banner/bot-hosting.svg" alt="Bot auf Infynix" width="100%"></p>

# Bot auf Infynix

[Infynix](https://infynix.de) ist unser Hosting-Partner. Dort laufen der Hauptbot und der Musikserver.

## Einstellungen im Panel

| Einstellung | Wert |
|---|---|
| Docker-Image | Python 3.11 |
| MAIN FILE | `start.py` |
| REQUIREMENTS FILE | `requirements-host-unused.txt` (diese Datei gibt es absichtlich nicht) |

Im Hauptverzeichnis liegt die aktive `start.py` neben dem Projektordner `CloudTIX/` und dem Datenordner `data/`. Ältere Starter gehören ins Archiv. Bei zwei erkannten Projektordnern bricht der Start ab.

Node.js, FFmpeg und Opus bringt der Starter selbst mit. Auf dem Server muss nichts installiert werden.

## Aktualisieren

1. Unter [Releases](https://github.com/Fufi1925/Claudtix/releases) das Release `infynix-cpu-…` mit dem neuesten Datum öffnen. GitHub sortiert die Liste nicht immer nach Datum.
2. Die `start.py` herunterladen. Lief der Bot schon einmal mit eigenem HTTPS-Zertifikat, liegt es unter `.infynix-https` auf dem Server und wird weiter verwendet.
3. Bot stoppen, die Datei als `/home/container/start.py` hochladen und wieder starten.

Nur bei einer neuen Installation oder einem neuen Zertifikat brauchst du eine persönliche `start.py`. Du erstellst sie mit `hosting/cpu_fix/prepare_tls_entry.py`.

> [!CAUTION]
> Die persönliche `start.py` enthält einen privaten Schlüssel. Sie gehört weder in GitHub noch in einen Chat.

### Was beim Start passiert

- Der Starter vergleicht jede Datei mit den bekannten Versionen. Bei unbekannten Änderungen bricht er ab, statt sie zu überschreiben.
- Die bisherigen Dateien liegen danach unter `.cpu-source-backups/<Commit>/`.
- Die Meldung „Quelldatei weicht vom vorgesehenen Stand ab“ nennt alle betroffenen Dateien mit einer Kennung. Schick sie vollständig an die Entwicklung und starte bis dahin mit der vorherigen `start.py`.
- Die bekannte Voice-Fassung mit eigenen Logins bleibt unverändert liegen.
- `.env`, Datenbanken, Schlüssel und Zertifikate bleiben unangetastet.

Diese Ordner nicht löschen: `.security-start`, `.infynix-https`, `.lavalink-runtime` und das Datenverzeichnis.

## HTTPS zur Website

Die private Startdatei richtet das Zertifikat unter `.infynix-https` ein. Vercel bekommt nur den öffentlichen Teil als `BACKEND_TLS_CA_CERT`. Adresse, Name und Gültigkeit werden bei jeder Verbindung geprüft.

Das Zertifikat ist zwei Jahre gültig. Plane die Verlängerung rechtzeitig ein.

## Wichtige Variablen

Eine Vorlage liegt in [`hosting/wispbyte/.env.example`](../../hosting/wispbyte/.env.example).

| Variable | Zweck |
|---|---|
| `TOKEN` | Token des Hauptbots |
| `OWNER_IDS` | Discord-IDs der Owner |
| `AIVEN_DATABASE_URL`, `AIVEN_CA_CERT` | Verbindung zur [Datenbank](datenbank.md) |
| `CLOUDTIX_STORAGE_SCOPE` | Kennung des Datenbestands, niemals ändern |
| `DASHBOARD_API_KEY`, `INTERNAL_ACTOR_SECRET` | Gleich wie auf Vercel |
| `NEXTAUTH_URL` | Adresse der Website |
| `PORT` | Der von Infynix zugewiesene Port |

## Bio des Bots

Der Hauptbot setzt seine Bio nach dem Start selbst. Text und Zahlen stehen in `bot/utils/app_bio.py`, die Emojis kommen aus dem Paket „mono“.

- Discord erlaubt 400 Zeichen. Jedes Emoji zählt dabei mit seinem ganzen Code, also rund 30 Zeichen.
- Jede Fassung wird nur einmal gesetzt. Änderungen im Discord Developer Portal bleiben bis zur nächsten Fassung stehen.
- Die vorherige Bio liegt im Datenverzeichnis unter `jsondb/cloudtix-bio.json`.
- Eigene Bots und Installationen ohne `cloudtix.vercel.app` in der Bio bleiben unverändert.

## Wenn etwas ausfällt

- **Enzonic nicht erreichbar:** Der Bot schließt defekte Verbindungen und versucht es mit wachsenden Pausen erneut. Er schreibt in der Zeit nicht heimlich lokal weiter.
- **Musikserver fehlt:** Alle anderen Funktionen laufen weiter.
- **Ein fehlerhafter eigener Befehl:** Er wird übersprungen und protokolliert, der Rest startet normal.

## Lastmessung

Kurz nach dem Start misst der Bot einmal 60 Sekunden lang seine Auslastung. Der Bericht liegt unter `.cpu-reports/`. Mit `CLOUDTIX_CPU_REPORT_SECONDS=0` schaltest du das ab.

## Musikserver und Statusdienst

- [Eigenen Musikserver einrichten](../INFYNIX_LAVALINK_SETUP.md)
- [Statusdienst auf Cloudflare](../../hosting/cloudflare-status/README.md), getrennt von Infynix

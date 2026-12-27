<p align="center"><img src="../../docs/assets/banner/statusbot.svg" alt="Statusbot" width="100%"></p>

# Statusbot auf Infynix

Der Statusbot läuft getrennt vom Hauptbot auf einem zweiten Python-Server. Den Verlauf speichert er lokal, eine Datenbank braucht er nicht.

## Einrichten

1. Beim **zweiten** Server Python 3.11 wählen.
2. `github_start.py` aus diesem Ordner als `/home/container/start.py` hochladen.
3. Im Panel einstellen: **MAIN FILE** `start.py`, **REQUIREMENTS FILE** `requirements-host-unused.txt`.
4. Einmal starten. Fehlt die Adresse, stoppt der Starter mit einem Hinweis.
5. In `status-config.json` die eigene Adresse eintragen und neu starten:

```json
{ "STATUS_PUBLIC_URL": "https://server.infynix.de:12345" }
```

Adresse und Port stehen unter **Netzwerk**. Die SFTP-Adresse ist hier falsch.

## Aktualisieren

Ein Neustart genügt. Die Startdatei lädt den neuesten Stand des Branches **`kostenlos`** aus GitHub. Ist GitHub nicht erreichbar, startet der letzte geprüfte Stand.

> [!NOTE]
> Der Statusbot folgt `kostenlos`, nicht `main`. Änderungen auf `main` erreichen ihn erst, wenn dieser Branch nachgezogen oder `BRANCH` in der Startdatei umgestellt wird.

Das Repository ist öffentlich. Ein `GITHUB_TOKEN` mit reinem Leserecht bleibt möglich und wird nur an GitHub gesendet.

## Mit der Website verbinden

Nach dem ersten Start liegt das Zertifikat unter `status-data/tls`. Trage in Vercel ein:

| Variable | Wert |
|---|---|
| `STATUS_BOT_URL` | Dieselbe Adresse wie `STATUS_PUBLIC_URL` |
| `STATUS_BOT_TLS_CA_CERT` | Kompletter Inhalt von `status-data/tls/ca.pem` |

Danach die Website neu ausrollen. Übertrage nur `ca.pem`. Die Dateien mit `private-key` bleiben auf dem Server.

## Was überwacht wird

Der Dienst fragt `/api/health?backend=1` der Website ab. Darüber sieht er Website, Bot, Schnittstelle und Discord-Verbindung getrennt. Ist die Website selbst weg, gilt der Zustand des Bots als unbekannt.

Der Knopf **Server Lookup** prüft die Rechte der fragenden Person beim Hauptbot. Das Ergebnis sieht nur sie.

## Diese Dateien behalten

`status-config.json`, `status-data/` und `.venv-status/`. Nimm die ersten beiden in deine Sicherung auf.

Fehlende Tage bleiben im Verlauf grau. Für Discord-Nachrichten siehe [Variablen des Statusbots](../../statusbot/ENV.md).

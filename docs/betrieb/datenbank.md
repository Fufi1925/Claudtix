<p align="center"><img src="../assets/banner/datenbank.svg" alt="Datenbank" width="100%"></p>

# Datenbank

Die Daten von CloudTIX liegen bei **Enzonic** in einer PostgreSQL-Datenbank. Sie ist der verbindliche Speicher. Auf Infynix liegen nur Arbeits- und Rückfallkopien.

<p align="center"><img src="../assets/grafik/speicher.svg" alt="Änderung, geänderte Blöcke, Bestätigung durch Enzonic, lokale Kopie" width="100%"></p>

## So funktioniert es

- Der Bot nutzt weiter SQLite für seine Abfragen, jede Funktion hat eine eigene Datei unter `db/`.
- In PostgreSQL liegen diese Dateien als Blöcke zu 4 KiB, mit Version und Prüfsumme.
- Bei einer Änderung werden nur die betroffenen Blöcke übertragen, alle zusammen in einer Transaktion.
- Bestätigt wird erst, wenn Enzonic gespeichert hat. Fällt die Verbindung aus, meldet das Dashboard einen Fehler, statt Daten still lokal abzulegen.

Unter den lokalen Pfaden stehen danach nur Verweise. Lesbare Rückfallkopien liegen in `DATA_DIR/backups/pg-current/`.

## Verbindung

Seit dem Wechsel von Aiven zu Enzonic am 29. November 2026 verwendet der Bot weiterhin die Variablennamen mit `AIVEN_`. Trage dort die Verbindungsdaten von Enzonic ein.

| Variable | Inhalt |
|---|---|
| `AIVEN_DATABASE_URL` | Vollständige PostgreSQL-URI von Enzonic, inklusive Benutzer und Passwort |
| `AIVEN_CA_CERT` | CA-Zertifikat im PEM-Format, mehrzeilig oder mit `\n` |
| `CLOUDTIX_STORAGE_SCOPE` | Kennung des Datenbestands |

Alle drei gehören nur zum Bot auf Infynix. Die Verbindung prüft Zertifikat und Servername (`verify-full`).

> [!WARNING]
> Die Kennung entscheidet, welchen Datenbestand der Bot öffnet. Ältere Installationen leiten sie aus `RAILWAY_ENVIRONMENT_ID` und `RAILWAY_SERVICE_ID` ab. Diese beiden Werte deshalb behalten, auch wenn der frühere Anbieter nicht mehr genutzt wird.

Das Prüfskript hat seinen alten Namen behalten. Es prüft die konfigurierte Verbindung und gibt die belegte Datenbankgröße in Bytes unter `aiven.database_bytes` aus. Das Speicherlimit findest du im gebuchten Tarif bei Enzonic.

```bash
python tools/aiven_readiness.py --check-aiven
```

## Was wo gespeichert ist

| Datei | Inhalt |
|---|---|
| `db/ticket.db` | Tickets, Panels, Wissen der Ticket-KI |
| `db/support_queue.db` | Fälle des Support-Warteraums |
| `db/team_operations.db` | Schichten, Checks, Planung |
| `db/anti.db` | Anti-Nuke und Schwellen |
| `db/trusted_bots.db` | Vertraute Bots |
| `db/bot_bans.db` | Globale Bot-Sperren |
| `db/custom_commands.db` | Eigene Befehle |
| `db/cookie_consent.db` | Bestätigungen des Cookie-Hinweises |
| `db/dashboard_settings.db` | Anmelde-Einstellungen des Dashboards |
| `db/changelog.db` | Änderungsverlauf für Tester |

Die Liste nennt die wichtigsten Dateien, nicht alle.

## Sichern und wiederherstellen

Vollständige Sicherungen liegen im Admin-Bereich unter **Backups**. Nur Owner dürfen sie herunterladen oder einspielen, und jede Aktion braucht einen frischen Code aus der Authenticator-App.

- Archive sind mit `BACKUP_SIGNING_KEY` signiert. Nimm den Schlüssel bei einem Umzug mit.
- Grenzen: 256 MiB gepackt, 1 GiB entpackt, 2048 Dateien.
- Nach einer Wiederherstellung werden bekannte Kontolöschungen erneut angewendet.

Einzelne Server sichern ihre Nutzer selbst, siehe [Backups & Vorlagen](../funktionen/backups-vorlagen.md).

## Regeln

1. Starte nie zwei Hauptbots mit demselben Token und demselben Datenbestand.
2. Spiele keinen alten Stand über neuere Daten ein, ohne vorher zu sichern.
3. Teile Service-URI und Zertifikat nicht in Chats oder Screenshots.

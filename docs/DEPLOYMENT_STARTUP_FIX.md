# Deployment-Neustartschleife vom 18. Oktober 2026

Das bereitgestellte Log zeigt wiederholt zwei getrennte Startfehler.

## Falscher Deadlock nach langsamem Start

Die Cogs laden etwa 130 Sekunden. Der Watchdog vergleicht anschließend die
verstrichene Zeit mit einem Heartbeat, der schon beim Modulimport angelegt wurde.
Die Heartbeat-Task wartet zudem auf Discord-Bereitschaft. Nach etwa 143 Sekunden
beendet der Watchdog den Prozess mit Exit 1, obwohl der Start gerade den Gateway
öffnen will. `start.sh` beendet daraufhin auch das Dashboard.

Der Heartbeat startet jetzt unabhängig von Discord-Bereitschaft und wird beim
Aktivieren der Überwachung neu gesetzt. Zeitabstände werden mit einer monotonen
Uhr gemessen, damit Änderungen der Systemzeit keine Neustarts auslösen.
Ein tatsächlicher Stillstand über dem bisherigen Grenzwert löst weiterhin Exit 1
aus; der Schutz wird nicht abgeschaltet.

## Datenbankzugriff bei URL-Normalisierung

Beide Python-Schritte zur URL-Normalisierung importierten `utils.links` als
Untermodul. Dadurch führte Python auch `utils/__init__.py` und `utils/Tools.py`
aus. Letzteres öffnet `db/prefix.db`. Bei aktiviertem PostgreSQL-Speicher ist
dieser lokale Pfad bewusst eine Referenzdatei; ohne installierten Speicheradapter
kann SQLite sie nicht lesen und meldet `file is not a database`.

Das Startskript lädt die ausschließlich auf Standardbibliotheken beruhende
Link-Hilfsdatei jetzt direkt. Dadurch führt die URL-Normalisierung keinen
Bot-Paketcode aus und öffnet keine Datenbank. PostgreSQL-Aktivierung,
Sicherungsprüfung und Referenzdateien bleiben erhalten. Die Referenzen dürfen
nicht zur vermeintlichen Reparatur gelöscht oder durch leere Datenbanken ersetzt
werden.

## Prüfung

- Fünf neue Regressionstests: beide URL-Schritte bei vorhandener PostgreSQL-
  Referenzdatei, unveränderte Referenzbytes, Heartbeat vor Discord-Bereitschaft,
  langer Start/Systemzeitsprung, echter Stillstand und deaktiviertes Feature-Flag.
- Zusammen mit den bestehenden Tests zur Fehlerrekursion: 13 Tests bestanden.
- Importcheck: 166 Cogs, 546 Präfixbefehle und 74 App-Befehle, keine Ladefehler.
- Python-Kompilierung der geänderten Dateien, `bash -n start.sh` und
  `git diff --check` erfolgreich.

Die Tests verwenden keine produktiven Daten oder Discord-Anmeldungen. Die direkte
Railway-Abfrage des angegebenen Services wurde vom verbundenen Konto wegen
fehlender Viewer-Berechtigung abgewiesen; eine erfolgreiche Live-Auslieferung
ist damit noch nicht bestätigt.

Betroffener Service: Projekt `96ce3c3a-7849-4baf-90b1-0e46f0af8d34`,
Service `0f61839e-0fab-4073-b19d-aa3068d5c554`,
Umgebung `28bd9b17-7cd6-4011-af9f-7ad642df7ed6`.

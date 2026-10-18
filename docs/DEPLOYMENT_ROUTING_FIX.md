# Discord-Blockade und Startabbruch aus dem Laufzeitlog vom 18.10.2026

Das bereitgestellte Log `logs.1792341762472.log.txt` zeigt zwei weitere
Fehler nach dem Deployment von `1377111f`: Um 16:37:55 bricht das optionale
Vorladen der PostgreSQL-Datenbankbilder mit `QueryCanceled` ab. Um 16:41:53
wartet Discords synchroner Ereignisverteiler in `custom_bots.assignments()`
auf eine freie PostgreSQL-Verbindung. Der Gateway-Heartbeat bleibt stehen.

## Änderung

- Routing-Abfragen laufen in einem einzelnen Hintergrund-Thread. Eine
  periodische Aufgabe aktualisiert den Cache auch ohne Gateway-Ereignisse.
  Ereignisverteiler, Guild-/Channel-Zugriffe und HTTP-Zuständigkeitsprüfungen
  warten im Discord-Thread nicht auf Datenbankverbindungen.
- Die Zuständigkeit wird vor dem Gateway-Start geladen. Unbekannte,
  ausdrücklich invalidierte oder über eine Sekunde alte Zuständigkeiten
  verweigern Aktionen bis zur nächsten erfolgreichen Prüfung. Guild,
  Bot-ID, Runtime-ID, Übergabezustand und Ablauf der Lease bleiben geprüft.
  Eine vor einer lokalen Übergabe begonnene Abfrage darf deren
  Invalidierung nicht nachträglich aufheben.
- Die Datenbankarbeiten des Custom-Bot-Supervisors, seiner Lease-Erneuerung
  und der Start-/Rückgabeabläufe laufen über `asyncio.to_thread`.
  Discord-Aufrufe und Prozessverwaltung bleiben im Ereignisloop.
- Custom-Bot-Schemata werden einmal je Speicheridentität initialisiert.
  Zusammengehörige SQL-Anweisungen teilen eine Transaktion und eine
  PostgreSQL-Verbindung, statt für jede Anweisung neue Sperren anzufordern.
- Das Vorladen verwendet einen konsistenten, schreibgeschützten
  PostgreSQL-Snapshot ohne globale Schreibsperre. Transfers umfassen
  höchstens 1 MiB reguläre Nutzdaten je Abfrage; große Bilder werden
  seitenweise gelesen. Fehlende/zusätzliche Seiten und Hashfehler werden
  weiterhin abgewiesen.
- Ein Statement-/Sperrzeitlimit ausschließlich beim optionalen Vorladen
  beendet den Prozess nicht mehr. Die obligatorische Migrationsprüfung
  bleibt bestehen. Danach lädt und verifiziert jeder erste Datenbankzugriff
  seinen Inhalt aus PostgreSQL. Es gibt keinen lokalen Schreib-Fallback
  und kein Zurücksetzen vorhandener Daten.
- `/health` prüft Next.js über dessen neue minimale Route `/api/health`
  und lässt den Discord-Loop innerhalb einer Sekunde antworten. Das neue
  Feld `bot_responsive` unterscheidet Reaktionsfähigkeit vom Discord-
  Online-Flag. Bei aktivem Deployment-Health-Gate führt ein blockierter
  Discord-Loop zu HTTP 503. Die minimale Next.js-Route prüft nur den
  Website-Prozess; sie lädt keine Seite und ruft keine Bot-API auf.

## Benutzung und Prüfung

Die Änderungen greifen nach dem Deployment ohne neue Umgebungsvariablen.
Der öffentliche `/health`-Endpunkt zeigt zusätzlich `bot_responsive`.
Die Website-Anmeldung und die Authentifizierung der Bot-API bleiben erhalten.

Lokal geprüft:

- 114 PostgreSQL-TLS-Integrationstests: unter anderem vollständig belegter
  Verbindungspool bei weiterlaufendem Heartbeat, Wiederaufnahme nach
  Freigabe der Verbindungen, einmalige Schemaarbeit, ein Lease je
  Supervisor-Operation, Warmup-Zeitlimits mit erhaltener Integritätsprüfung,
  paralleler Writer ohne gemischte Revisionen und begrenzte Transfers.
- 33 gezielte Python-Tests zu Routing, verzögerter Ereignisverarbeitung,
  Zuständigkeitswechsel, Supervisor-Abfragen, Website-Unabhängigkeit,
  Health-Prüfung, Deployment-Start und Ticket-KI/Formularen.
- Erfolgreicher Next.js-Produktionsbuild einschließlich `/api/health`.
  Die gestartete Produktionsversion liefert dort HTTP 200 und
  `{"status":"ok"}` ohne Bot-API-Zugriff.
- Python-Kompilierung und `git diff --check`.

Die PostgreSQL-Prüfungen verwenden ausschließlich eine wegwerfbare lokale
TLS-Datenbank. Live-Discord-Befehle können ohne Bot-Zugang nicht ausgeführt
werden. Ein erfolgreicher lokaler Test oder Railway-Build allein bestätigt
keinen stabilen Produktivbetrieb.

# Ausbleibende Bot-Antworten und langsames Ticket-Dashboard

Das bereitgestellte Railway-Log `logs.1792344544039.log.txt` zeigt nach dem
Login falsche Zuständigkeitsfehler beim Registrieren von Befehlen, Reparieren
von Panels und Lesen von Serverdetails. Gleichzeitig dauerten mehrere
Premium-Anfragen etwa 15,8 Sekunden; Nickname-Abfragen liefen in PostgreSQL-
Sperrzeiten. Die einsekündige Zuständigkeitsfrist konnte trotz laufendem Bot
ablaufen, wenn der allgemeine Datenbankpool oder der Ereignisloop beschäftigt war.

## Änderungen und Benutzung

- Die Zuständigkeit wird in einem eigenen Hintergrundthread aktualisiert.
  Ein reservierter PostgreSQL-Lesezugang liest einen konsistenten, geprüften
  MVCC-Snapshot. Er wartet weder auf den allgemeinen Vierer-Pool noch auf
  Schreib-/Backup-Sperren. HTTP-Aktionen warten bei unbekannter Zuständigkeit
  auf eine frische Prüfung. Veraltete oder beschädigte Zuordnungen geben keine
  fremden Server frei. Pro Prozess kommt höchstens eine Verbindung hinzu.
- Lokale Wartende für dasselbe Datenbankabbild belegen keine PostgreSQL-
  Verbindungen mehr. Dadurch kann der Transaktionsbesitzer eine andere
  Datenbank verwenden und seine Arbeit abschließen. Die Nickname-Tabellen
  werden einmal pro Speicheridentität vorbereitet.
- `help` sendet das Menü direkt. Die künstliche Zwei-Sekunden-Pause und eine
  ungenutzte Prüfung aller rund 700 Befehle entfallen. Blacklist und Ignore-
  Regeln werden weiterhin geprüft, mit weniger separaten Speicherzugriffen.
- Ticket-Vorbereitung liest Kategorie, Regeln und Panel gemeinsam außerhalb
  des Discord-Loops. Nach einer Sekunde langsamer Vorbereitung wird die
  Interaktion bestätigt. Falls ein Formular nötig ist, öffnet es anschließend
  der persönliche Knopf „Formular öffnen“ über eine frische Interaktion.
  Formularantworten werden sofort bestätigt; Fehlermeldungen nach einer
  Bestätigung benutzen die Followup-Antwort.
- Die Ticket-Übersicht liest Panels, Kategorien, Einstellungen und Zähler
  gesammelt in einer eigenen kurzen Transaktion. Die Anzahl der Kategorien
  erzeugt keine zusätzlichen Abfragen. Schema-Prüfungen werden je Verbindung
  einmal ausgeführt statt mehrfach pro Abruf.
- Die Serverauswahl lädt Discord, Bot-Server und Freigaben parallel. Premium-
  Kennzeichnungen kommen als Sammelübersicht mit der Serverliste. Einzelne
  Premium-Abfragen laufen außerhalb des Bot-Loops. Firewall-Einstellungen und
  Regeln teilen einen Snapshot; bereits vertrauenswürdige interne Aufrufe
  brauchen dafür keine Datenbankabfrage.

Die Änderungen greifen beim Deployment. Hilfe und Tickets benutzen die
vorhandenen Befehle und Panels; es sind keine neuen Einstellungen nötig.

## Prüfung und Grenzen

- 119 PostgreSQL-TLS-Integrationstests bestehen, einschließlich echtem
  Cog-/API-Start und 117 simulierten Servern nach dem Login.
- Der Konkurrenztest hält alle vier allgemeinen PostgreSQL-Verbindungen und
  die exklusive Backup-Sperre besetzt. Zuständigkeiten bleiben aktuell und
  der Heartbeat läuft weiter. Ein weiterer Test hält eine unbestätigte
  Zuordnungsänderung offen und prüft Korruptionsablehnung.
- Vier parallele Ticket-Übersichten mit jeweils acht Panels und 64 Kategorien
  benötigen zusammen 0,629 Sekunden bei 50 ms künstlicher Verzögerung der
  PostgreSQL-Antworten, nach Verbindungsaufbau und Cache-Aufwärmung. Jede
  Übersicht benötigt einen Ticket-Datenbankzugang. Die Premium-Berechtigung
  ist in diesem Speicherlasttest kontrolliert vorgegeben und separat geprüft.
- 26 gezielte Python-Tests und zehn Frontend-Tests bestehen. Sie prüfen das
  echte Hilfe-Payload, verspätete Formulare, Nutzerbindung, Blacklist/Ignore,
  Premium-Zustände, Schema-Konkurrenz und geschützte Dashboard-Zugriffe.
- Dashboard-Produktionsbuild, Kompilierung und Diff-Prüfung bestehen. Die
  eigenständigen Firewall-, Hilfe-Menü-, Ticket-Panel- und Premium-Mitgliedschafts-
  Prüfungen bestehen ebenfalls.

Die ältere `test_ticket_workflow.py` hat drei Feedback-Fixture-Fehler und
`test_ticket_restart.py` einen threadgebundenen SQLite-Test-Dummy. Beide
scheitern identisch im unveränderten Vergleichsstand `1107a4a7`; sie werden
nicht als bestandene Prüfungen gezählt.

Die Messung bestätigt das lokale Lastszenario. Eine Ladezeit unter einer
Sekunde für alle angemeldeten produktiven Dashboard-Seiten und echte Discord-
Befehle ist damit noch nicht gemessen. Der verbundene Railway-Zugang erlaubt
weiterhin keinen direkten Zugriff auf diesen Service; Deploy-Status und
öffentliche Erreichbarkeit werden nach dem Push getrennt geprüft.

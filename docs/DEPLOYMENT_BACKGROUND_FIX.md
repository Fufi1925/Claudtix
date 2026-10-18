# Blockierende Hintergrundaufgaben nach dem Discord-Login

Nach `46d1b294` war die Website erreichbar und der Discord-Heartbeat wurde
wieder aktualisiert. Die neue Health-Prüfung zeigte jedoch weiterhin
einzelne Unterbrechungen des Bot-Loops. Direkter Railway-Logzugriff ist
für das verbundene Konto nicht freigegeben.

## Lokale Reproduktion

Ein isolierter Test startete die echten Cogs und die API mit PostgreSQL
über einen lokalen TLS-Verzögerungsproxy, fügte 117 simulierte Server
hinzu und löste den Ready-Zustand aus. Es wurden keine Discord-Zugänge
oder Produktivdaten verwendet.

Vor der Änderung wurden nach dem Login 44 synchrone Speicheroperationen
im Ereignisloop aufgezeichnet: Datenschutz-Benachrichtigungen,
automatische Server-Backups, Premium-Probewochen und die Jail-Prüfung.
Die längste Unterbrechung betrug 17,881 Sekunden. Im gleichen Szenario
nach der Änderung wurden keine solchen Operationen mehr aufgezeichnet;
die längste Unterbrechung betrug 0,047 Sekunden.

## Änderung und Benutzung

- Datenschutz-Routen und ihre Benachrichtigungsaufgabe führen synchrone
  Speicherarbeit über `asyncio.to_thread` aus. Discord-Aufrufe bleiben
  im Bot-Loop. Die Erkennung bereits offener Löschanträge und das Anlegen
  eines neuen Antrags laufen zusammen unter einer Transaktion; parallele
  Anfragen erzeugen keinen doppelten offenen Antrag.
- Datenbankarbeiten automatischer Server-Backups und der
  Premium-Benachrichtigungen laufen ebenfalls außerhalb des Bot-Loops.
  Fehlgeschlagene Zustellungen werden weiterhin vermerkt; Sicherungsfehler
  und Laufzeitpunkte werden weiterhin gespeichert.
- Die Jail-Prüfung und Jail-Befehle verwenden gesperrte Speicherhelfer
  außerhalb des Loops. Zusammengehörige Schreibvorgänge bilden eine
  Transaktion mit Rollback bei Fehlern. Die gemeinsam verwendete
  Verbindung erlaubt Thread-Wechsel und wird durch einen Lock geschützt.
- Die drei betroffenen Speichermodule initialisieren ihr Schema einmal
  pro Speicheridentität. Migrationsanweisungen teilen eine Transaktion;
  laufende Datenabfragen werden weiterhin aus PostgreSQL gelesen.

Es sind keine neuen Einstellungen nötig. Die Änderungen greifen beim
Deployment. Löschfreigaben, Undo-Frist, Benachrichtigungen, Premium-Regeln,
Backup-Aufbewahrung und Moderationsaktionen werden weiterhin von ihren
bisherigen Funktionen ausgeführt.

## Prüfung

115 PostgreSQL-TLS-Integrationstests bestehen; die zusätzliche Prüfung
paralleler Löschanträge und Benachrichtigungsansprüche besteht separat.
38 unterschiedliche gezielte Python-Tests bestehen, einschließlich des
nachträglich ergänzten Konkurrenztests. Kompilierung und Diff-Prüfung
sind erfolgreich.

Der dauerhafte PostgreSQL-Test erweitert den echten Startup-Probe um
117 simulierte Server nach dem Login. Er verlangt einen weiterlaufenden
Heartbeat und keine synchronen Speicheroperationen im laufenden Loop.
Gezielte Tests prüfen zusätzlich verzögerten Speicher, Thread-Zuordnung
der Discord-Aufrufe, fehlgeschlagene Premium-DMs, atomare Jail-Transaktionen,
einmalige Schemaarbeit und parallele Löschanträge/Benachrichtigungsansprüche.

Die direkten Tests `test_privacy_erasure.py` und `test_backups.py` bestehen.
Die alten eigenständigen Tests `test_premium_trial.py` und `test_backup.py`
sind weiterhin nicht vollständig grün: acht Produkt-/UI-Erwartungen
beziehungsweise ein fehlender `auto`-Antwortschlüssel schlagen bereits
im unveränderten Vergleichsstand `46d1b294` identisch fehl. Betroffene
Quelltextprüfungen erkennen jetzt auch die Ausführung über `to_thread`.
Diese alten Fehler werden nicht als erfolgreiche Prüfungen gezählt.

Lokale Messwerte bestätigen keine ausgeführten Live-Discord-Befehle.
Der produktive Zustand wird nach dem Deployment separat kontrolliert.

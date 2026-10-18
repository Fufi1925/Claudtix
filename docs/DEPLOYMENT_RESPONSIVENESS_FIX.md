# Discord online, aber ohne Reaktion – 18. Oktober 2026

Das zweite vom Nutzer bereitgestellte Deployment-Log zeigt eine echte Blockade
nach Öffnen des Discord-Gateways. Die Heartbeat-Stacktraces verweisen wiederholt
auf `TicketCog.load_persistent_views`, die Kategorieeinstellungen und
`premium_membership.ensure`. Synchrone PostgreSQL-Abfragen laufen dabei direkt
auf dem Discord-Event-Loop. Discord meldet 10 bis 50 Sekunden blockierte
Heartbeats, anschließend beendet der Deadlock-Watchdog den Prozess.

Die allgemeine API-Loop-Brücke leitete außerdem Homepage-, Login- und
Sitzungsabfragen auf denselben beschäftigten Bot-Loop. Das erklärt, weshalb
gleichzeitig Discord-Befehle warten und die Website 30-Sekunden-Proxyfehler liefert.

## Änderungen

- Synchrone Datenbankabfragen in asynchronen Ticket-Listenern, Interaktionen,
  Transkripten und Hintergrundarbeiten laufen in Worker-Threads. Discord-HTTP-
  Aufrufe, Views, Task-Sperren und die Registrierung persistenter Views bleiben
  auf dem Discord-Loop. Der gemeinsam verwendete Ticket-Datenbankzugriff wird
  durch eine wiedereintrittsfähige Sperre serialisiert.
- Panel-Einstellungen werden gesammelt statt dreimal je Kategorie geladen.
  Konfiguration, Kategorien und Einstellungen werden in einer kurzen gemeinsamen
  Transaktion aus dem verbindlichen Speicher gelesen. Kategorieüberschreibungen,
  Premium-Platzhalter, Custom-IDs und die aktiven Kategorien bleiben erhalten.
- Premium-Schemamigrationen werden je Datenbank und Prozess einmal ausgeführt.
  Konto- und Serverstatus werden weiterhin live gelesen; eine Berechtigung wird
  dadurch nicht zwischengespeichert. Fehlgeschlagene Initialisierungen werden
  nicht als erfolgreich gespeichert. Ein ausdrückliches `ensure(force=True)`
  führt die Migration erneut aus. Der periodische Premium-Refresh läuft im Worker.
- Datenbank-/Cache-Routen für Homepage, Cookie-Zustimmung, Sperrprüfung,
  Sitzungsprüfung und persönliche Einstellungen laufen unabhängig vom Bot-Loop.
  Ihre API-Key-, Actor- und sonstigen Middleware-Prüfungen bleiben bestehen.
  Featured-Server und synchrone Konto-/Cookie-Speicherung blockieren auch den
  API-Loop nicht. Discord-Aktionsrouten und Streaming bleiben auf ihrem bisherigen
  Ausführungspfad.
- Der Zugriff auf den Fleet-Guildcache wertet die alternative `bot.guilds`-
  Eigenschaft nicht mehr unnötig aus. Die Premium-Vorschau erkennt fehlende
  Discord-Bereitschaft vor dem Einreihen zusätzlicher Arbeit.

## Tatsächlich geprüft

- 108 PostgreSQL-Integrationstests mit TLS bestanden. Der neue Test verwendet
  den tatsächlichen Speicheradapter und künstlich verzögerte PostgreSQL-Sperren:
  Drei Panels mit 15 Kategorien werden wiederhergestellt, der Heartbeat läuft
  weiter, Views werden auf dem richtigen Loop registriert und die gespeicherten
  Kategorien sowie PostgreSQL-Referenzen bleiben erhalten.
- 43 gezielte Tests für Reaktionsfähigkeit, bisherigen Startfix, Ticket-KI,
  Formularantworten und Premium-Slot-Cooldowns bestanden.
- Die neue Website-Prüfung blockiert einen separaten Discord-Loop absichtlich.
  Homepage-/Sitzungs-/Cookie-Routen antworten weiterhin; ein fehlender API-Key
  ergibt weiterhin HTTP 401.
- Bestehender Loop-Bridge-Lauf: 40 Firewall-POSTs, 40 Discord-POSTs und zwei
  Streaming-Downloads erfolgreich. Bestehende Premium-Mitgliedschaftssuite
  erfolgreich; Freigaben, Widerruf und Ablaufverhalten bleiben geprüft.
- Importcheck: 166 Cogs, 546 Präfixbefehle, 74 App-Befehle, keine Ladefehler.
  Python-Kompilierung und `git diff --check` erfolgreich.

Vor Auslieferung antwortete die öffentliche Startseite bei einer Einzelprüfung
mit HTTP 200 in etwa 3,09 Sekunden, `/health` jedoch mit HTTP 503 in etwa
2,72 Sekunden. Diese Einzelmessung bestätigt keinen gesunden Discord-Betrieb.
Ein echter Discord-Login und Befehlsaufruf wurden in der isolierten Testumgebung
nicht ausgeführt. Direkte Railway-Serviceabfragen sind über das verbundene Konto
weiterhin nicht freigegeben; Auslieferung und öffentliche Erreichbarkeit müssen
separat kontrolliert werden.

Es werden keine Produktionsdaten gelöscht oder neu importiert. Der Watchdog,
PostgreSQL-Sperren, Prüfsummen, Sicherungsprüfung und Rechteprüfungen werden
nicht abgeschaltet. Die unabhängigen älteren UI-Quelltexttests des Repositorys
sind durch diesen gezielten Prüflauf nicht pauschal als erfolgreich bestätigt.

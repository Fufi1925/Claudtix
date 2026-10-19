# Unabhängige Wiederherstellung und Gesamtcheck

Der Bericht `7c04d8222f` und die hochgeladenen Railway-Logs zeigen einen mit
Exit 137 beendeten Bot. Das bisherige Startskript beendete daraufhin auch
Next.js. Das Container-Limit betrug ungefähr 1 GB; der Exit passt zu einem
Speicherabbruch, ein Kernel-OOM-Ereignis ist durch diese Logs allein nicht bewiesen.

Der öffentliche Nginx-Frontendprozess, Next.js und der Bot mit API laufen jetzt
unter einem gemeinsamen Supervisor mit getrennten Neustarts. Standardports sind
8080, 3000 und 8081. Beim Bot-Neustart bleiben Website und OAuth-Sitzungen bestehen;
botabhängige Anfragen erhalten währenddessen einen ehrlichen 503-Status.
Vor einem Bot-Neustart bleibt die verifizierte Speichersicherung erforderlich.
Ein Container-Neustart durch Railway selbst betrifft weiterhin alle Prozesse.

Freigegebene SQLite-Arbeitskopien behalten keine alten Datenbankabbilder mehr.
Die Speicherüberwachung kann unter Druck den überprüften Lesecache freigeben;
aktive Transaktionen und persistierte Daten bleiben erhalten. Einzelne Cog-Imports
laden nicht mehr sämtliche Module. Next.js erhält standardmäßig 256 MiB V8-Heap,
glibc weniger Arenen. Vorhandene ausdrückliche Heap-Vorgaben bleiben erhalten.

`>test-all` bleibt ausschließlich für Nutzer `1303627964734246944` verfügbar.
Das Gesamtlimit beträgt 12 Minuten, reguläre Testdateien erhalten 20 Sekunden.
Metatests und die umfangreichen Vorlagen-Integrationstests haben 45 Sekunden, vollständige AST-Scans 60 Sekunden. Ein separates Stoppsignal und begrenztes Aufräumen
beheben einen unter Python 3.11 reproduzierten Hänger beim Beenden der Statusanzeige.
Ein fehlgeschlagener Datei-Upload kann durch denselben Befehl erneut zugestellt
werden, ohne den gesamten Prüflauf zu wiederholen.

Das Produktionsimage enthält ausdrücklich ausgewählte Quelltext-Testfixtures
und pytest. Laufzeitdaten und `.env`-Geheimnisse werden nicht als Fixtures kopiert.
Ein einzelner, auf 16 MiB begrenzter TypeScript-Compiler erlaubt die tatsächlichen
Geometrieprüfungen ohne npm-Installation; weitere Abhängigkeiten werden nicht kopiert. Netzwerkzugriffe bleiben gesperrt; eigene kurzlebige lokale
HTTP-Testserver sind erlaubt. JavaScript-Rechentests dürfen Node mit gesperrtem
Netzwerk und gesperrten Kindprozessen verwenden. OAuth-Linkbuttons sind gültige
Steuerelemente ohne Callback. Statische Informationskarten benötigen keinen
Callback. Private und historische, nicht abrufbare Panels bleiben ausdrücklich
ungeprüft; fehlende öffentliche Panels werden weiterhin als Fehler gemeldet.

Weitere echte Fehler: Beta-Freischaltungen und Entzug verwenden das aktuelle
Premium-Mitgliedschaftsmodell. Alte einfache Abschiedstexte behalten bei der
Schema-Migration ihr Textformat. Aktivitätscheck-Nachrichten verwenden Components v2.

## Tatsächlich durchgeführte Prüfungen

- 122 PostgreSQL-Integrationstests einschließlich Freigabe alter Datenbankabbilder
  bestanden; nach der Änderung der Cog-Imports zusätzlich drei PostgreSQL-Start-
  und Ticketprüfungen bestanden.
- 71 gezielte Prüfungen mit fünf Unterprüfungen unter produktionsnahem Python 3.11 bestanden; außerdem
  20 Panel-/Gesamtcheck-Prüfungen einschließlich des zuvor hängenden Upload-Retry.
- Ein echter Prozessabbruch mit Exit 137 wurde lokal geprüft: Website-Prozesse
  und HTTP-Antwort blieben erhalten, der Bot startete nach verifizierter Sicherung.
- Nginx wurde im Container geprüft: Website/Session während Bot-Ausfall HTTP 200,
  API/Health HTTP 503, Wiederverbindung erfolgreich, zwei Set-Cookie-Header sowie
  HTTPS-Origin und Query erhalten.
- Die erste Stabilitätsveröffentlichung ließ die beauftragte Migration alter
  Website- und Premium-Tests ausdrücklich offen. Die nachfolgende Änderung
  behandelt diese Migration und dokumentiert ihre eigenen Prüfergebnisse.

## Anpassung an den aktuellen Funktionsstand

Die alten Vorgaben für vorherige Website-Designs, alte Navigationsdateien,
Premium-Schlüssel und die frühere Verifizierungsoberfläche wurden auf ausdrücklichen
Nutzerwunsch ersetzt. Geprüft werden die aktuellen Einstiegspunkte, Server-Slots,
OAuth-Sicherheitsregeln, Components-v2-Nachrichten und tatsächlichen Datenbankpfade.
Berechtigungs-, Datenverlust- und Vorlagen-Löschschutzprüfungen bleiben erhalten.
Die Vorlagentests prüfen zusätzlich echte API-Ablehnungen für fehlende Vorschau-Tokens
und noch nicht abgelaufene Wartezeiten; Browser-Zeitstempel umgehen diese nicht.

Testdateien mit pytest-Fixtures werden auch ohne ausdrücklichen pytest-Import
korrekt ausgeführt. Ein Regressionstest weist sowohl erfolgreiche als auch
fehlgeschlagene Assertions nach. Die Produktion liefert jetzt die benötigten
Quelltext-Fixtures, den Deploy-Verlauf für dessen eigenen Test und den begrenzten
Compiler mit. AST-Prüfungen halten nicht mehr sämtliche Syntaxbäume gleichzeitig.

Diagnoseprozesse lassen 96 MiB Reserve für Live-Anfragen und beginnen erst ab
128 MiB verfügbarem Speicher. Ihr tatsächliches Speicherlimit steht im Bericht.
Unter Linux erhalten ausschließlich die wegwerfbaren Testprozesse eine erhöhte
OOM-Priorität; die laufende Anwendung erhält diese Einstellung nicht.

Weitere behobene Laufzeitfehler:

- Standardreaktionen des Inhabers können wieder deaktiviert und aktiviert werden;
  frei eingegebene, nicht zugelassene Emojis bleiben abgelehnt.
- Fehler beim Lesen der Tester-Rolle geben keinen kostenlosen Premium-Zugriff und
  verdecken keine bestehende bezahlte Mitgliedschaft.
- OAuth-Blacklist-Ablehnungen senden eine passende Nachricht statt zweier DMs.
  Hintergrundprüfungen versenden weiterhin ihre erforderlichen Warnungen.
- Eine Teamliste ohne gewählten Kanal wird vor dem Senden verständlich abgelehnt.
- Vorlagenberichte nennen fremde Tabellen, die aus Sicherheitsgründen nicht
  übernommen wurden; die erlaubte Tabellenliste bleibt unverändert.
- Die beiden Visitor-Map-HTTP-Methoden haben getrennte OpenAPI-Operationen.
- Statusabfragen im Browser haben ein Fünf-Sekunden-Limit; der Statusbot erhält
  die vollständige Rückgabe für sauberes Herunterfahren und seinen Partner-Hinweis.

Gelöschte oder für den Bot unzugängliche Discord-Nachrichten können weiter einen
404-Verweis erzeugen. Der Gesamtcheck führt keine Moderationsaktionen aus und
veröffentlicht keine Ersatzpanels in fremden Kanälen. Er weist solche Verweise mit
Kanal- und Nachrichten-ID aus; private und beendete historische Einträge werden
separat als nicht ausgeführt behandelt. Ein lokaler Prüflauf bestätigt keine
Discord-Berechtigungen oder vollständigen Live-Funktionsumfang.

## Abschlussprüfung der zweiten Veröffentlichung

- Produktionsrunner unter Python 3.11.17: alle **178 Testdateien bestanden**, keine
  Fehler, Warnungsstatus, Zeitüberschreitungen oder übersprungenen Dateien.
  Der echte Command-Runner lieferte den Dateianhang nach **401,66 Sekunden**
  (6 Minuten 42 Sekunden). Die längste gemessene Pause seines Prüf-Eventloops
  betrug 119 ms. Laufzeitinventar und Speicherung waren in dieser lokalen
  Probe ausdrücklich leer simuliert; dies war kein Live-Discord-Audit.
- Der Bericht erfasste **1.622 aufgerufene Funktionen**. Weitere Funktionen
  bleiben ausdrücklich ungeprüft; bestandene Dateien bedeuten keine vollständige
  Funktionsabdeckung.
- **122 PostgreSQL-Integrationstests** mit einer isolierten TLS-Datenbank bestanden
  unter Python 3.11, einschließlich Ticket-Wiederherstellung und Sperrverhalten.
- **56 gezielte Runner-/Premium-/Speicherprüfungen**, anschließend **21 aktuelle
  Speicher-/Fixture-/Warteraumprüfungen** sowie **36 Funktionsprüfungen mit vier
  Unterprüfungen** bestanden. Diese Gruppen überschneiden sich teilweise.
- **19 eigenständige CI-Aufrufe** der migrierten UI-Dateien bestanden.
- **60 JavaScript-Dashboardtests** bestanden; TypeScript-Prüfung ohne Fehler.
- Nach dem ersten Stabilitätsdeploy antworteten Website, Health und Zahlen-API
  zuletzt mit HTTP 200 in 331–362 ms; der Bot meldete bereit und reaktionsfähig.
  Die zweite Veröffentlichung benötigt eine eigene anschließende Live-Kontrolle.

Die anschließende CI-Nachprüfung bestand ebenfalls: vollständige Python-Syntaxprüfung
mit Ruff E9 und die im manuellen Workflow gepflegte F/E9-Auswahl ohne Fehler.
Vier neu aufgebaute Laufzeittests haben einen eigenen Importpfad und wurden aus
einem fremden Arbeitsordner ohne PYTHONPATH und ohne Zugangsdaten erfolgreich
als Skripte ausgeführt. Vier danach erneut geprüfte Statusbot-Testdateien bestanden.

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
Metatests haben 45 Sekunden, vollständige AST-Scans 60 Sekunden. Ein separates Stoppsignal und begrenztes Aufräumen
beheben einen unter Python 3.11 reproduzierten Hänger beim Beenden der Statusanzeige.
Ein fehlgeschlagener Datei-Upload kann durch denselben Befehl erneut zugestellt
werden, ohne den gesamten Prüflauf zu wiederholen.

Das Produktionsimage enthält ausdrücklich ausgewählte Quelltext-Testfixtures
und pytest. Laufzeitdaten, `.env`-Geheimnisse und Abhängigkeiten werden nicht als
Fixtures kopiert. Netzwerkzugriffe bleiben gesperrt; eigene kurzlebige lokale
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
- Alte Tests für frühere Website- und Premium-Versionen sind damit noch nicht
  vollständig migriert. Ihre Anpassung an das aktuelle Produkt ist ausdrücklich
  beauftragt; diese Prüfungen werden nicht pauschal als bestanden ausgegeben.

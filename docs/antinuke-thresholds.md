# Erweiterte Anti-Nuke-Schwellen

Im Nutzer-Dashboard unter Anti-Nuke hat jeder Schutzbereich einen aufklappbaren
Bereich „Erweitert“. Pfeil und Inhalt verwenden die vorhandene Aufklappanimation.
„Eigene Schwelle verwenden“ einschalten, erlaubte Aktionen und Zeitfenster wählen
und mit „Schwelle speichern“ übernehmen. Die Funktion benötigt kein Premium.

Ohne eigene Schwelle bleibt der bisherige Schutz erhalten. Bei aktivierter
Erweiterung sind standardmäßig zwei Aktionen in 30 Sekunden erlaubt. Die dritte
passende Aktion desselben Nutzers in diesem gleitenden Zeitfenster löst die
bestehende Schutzaktion aus. Zeitstempel der Aktionen zählen auch bei verzögert eintreffenden Ereignissen.
Es ist kein starres Minutenraster: ältere Ereignisse
fallen einzeln aus der Zählung. Verschiedene Nutzer, Server und Schutzbereiche
werden getrennt gezählt. Webhooks und Integrationen teilen wie bisher ihren
Schutzbereich. Vor der Grenze findet auch keine Wiederherstellung statt;
bereits erlaubte Aktionen werden bei Auslösung nicht rückwirkend alle repariert.

Erlaubte Aktionen: 0–100. Null löst schon bei der ersten passenden Aktion aus.
Zeitfenster: 1–3600 Sekunden, mit Schnellauswahl für 10/30 Sekunden, eine/zwei/drei/
fünf/zehn/30/60 Minuten und einer eigenen Dauer. Speichern, Hauptschalter oder
Bereichsschalter ändern die Regelversion und setzen angefangene Zählungen zurück.
Einstellungen bleiben gespeichert. Die begrenzten Ereigniszähler sind im
aktiven Bot-Prozess und beginnen nach Neustart oder Bot-Übergabe neu.

Es zählen nur Aktionen, die der jeweilige Wächter tatsächlich überwacht. Bei
Mitgliederänderungen bleiben dies gefährliche Rollenvergaben an andere Nutzer.
Die separat bestellte Reaktion auf selbst vergebene Administratorrechte greift
weiterhin sofort; normale Selbstvergaben werden nicht ausgeweitet. @everyone
behält seine bestehende Timeout-Reaktion. Die Erweiterung ändert keine
Strafen, Discord-Rechte, Rollenrangfolge oder vorhandenen Ausnahmen. Inhaber,
vertraute Bots und pro Bereich freigegebene Nutzer verbrauchen keine Schwelle.

Für erweiterte Regeln wird die alte serverweite Audit-Abfragepause umgangen;
Discord.py wartet weiterhin auf die echten Discord-Rate-Limits. Bis zu 200
frische Audit-Einträge werden nach passendem Ziel durchsucht. Audit- und
Nachrichten-IDs verhindern doppelte Zählungen. Webhook-Wächter verwenden den
tatsächlichen Discord-Callback und ordnen Einträge über den Kanal zu, auch bei
gelöschten Webhooks über die Audit-Änderungen. Ohne lesbare Schwellenkonfiguration
wird keine zusätzliche Toleranz erzeugt, sondern der bisherige Sofortschutz
beibehalten. Zähler haben eine feste Speicherobergrenze.

Die Tabelle `antinuke_thresholds` in `db/anti.db` wird additiv angelegt. Sie ist
serverbezogene Konfiguration und wird von Konfigurationssicherungen und
Anti-Nuke-Vorlagen berücksichtigt. Die neuen API-Schreibaufrufe verwenden die
bestehenden Serverberechtigungen und signierte Dashboard-Sitzung; fremde
Browser-Identitätsangaben werden nicht vertraut. Werte außerhalb der Grenzen,
Brüche, als Zahlen ausgegebene Wahrheitswerte und unbekannte Bereiche werden
zurückgewiesen. Ein alter Hauptbot zeigt einen Update-Hinweis statt bedienbarer
Schwellen, die er noch nicht speichern könnte.

Die Prüfung erfolgt mit temporären echten SQLite-Dateien, HTTP-Routen und allen
17 echten Wächter-Callbacks, aber simulierten Discord-Ereignissen und
Strafmethoden. Es werden keine echten Banns, Timeouts, Löschungen oder DMs
zum Test ausgelöst. Browserprüfungen verwenden die tatsächlichen Komponenten
und synthetische APIs ohne Bilder oder HTML-Vorschauen.

Der Hauptbot benötigt den neuen gepinnten Starter und einen Neustart. Ein
Dashboard-Deployment alleine aktualisiert dort keine Python-Prozesse.

## Prüfungen

16 neue lokale Prüfungen umfassen unter anderem alle 17 echten Wächter-Callbacks,
die Auslösung beim N+1. Ereignis, die größte Schwelle mit 101 Audit-Ereignissen,
gleitende Fenster und verzögerte Zustellung, getrennte Nutzer/Server/Bereiche,
doppelte IDs, Ausnahmen, sofortige Selbst-Administrator-Abwehr, Webhook-Kanäle,
HTTP-Speicherung, Werteprüfung und den ursprünglichen Audit-Abfragehaushalt.
Die bestehenden Anti-Nuke-Tab-, Guard-, Report-, Alert- und Inhaberprüfungen
bestehen. Der Berichtstest berücksichtigt nun die bereits vorhandene kanonische
Dashboard-Adresse auch ohne konfigurierten Partnerbot.

Der funktionale Browserdurchlauf prüft zusätzlich den aufklappenden Bereich,
Pfeiltransition, Auswahl von zwei Minuten, explizites Speichern, Bruchablehnung,
fehlgeschlagenes Speichern mit unverändertem Serverstand und Rückkehr zum
Sofortschutz. Bestehende Navigation, Module, Inhaber-Tab und kleine Viewports
bleiben im selben Durchlauf enthalten. Keine Browserfehler, keine Bilder.
Node-Berechtigungsprüfungen und Next.js-Produktionsbuild bestehen.

16 Starter-Prüfungen bestehen, einschließlich unveränderter Quellenkompatibilität
und Ablehnung übergroßer Archive vor Schreibzugriffen. Die Grenzen bleiben bei
2 MiB komprimiert und 4 MiB entpackt. Wiederholte Kommentare wurden ohne Änderung
des ausführbaren Syntaxbaums entfernt; die frühere Abfragebremse nutzt einen
gemeinsamen Helfer. Der kompakte Manifesttext lässt ausschließlich doppelte
Hashes bereits aktueller Dateien weg, deren Hash der Updater vorher separat
prüft. Ein Test vergleicht die Menge sämtlicher akzeptierter historischer
Quellhashes einschließlich des aktuellen Stands. Copyright-Hinweise bleiben
erhalten. Kein Hash-, Pfad-, Größen- oder Quellencheck wurde abgeschaltet.

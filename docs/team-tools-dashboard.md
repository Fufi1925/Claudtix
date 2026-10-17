# Aktivitäts-Check, Schichtsystem und KI-Chat im Dashboard

Drei eigene Server-Tabs liegen in der Sidebar unter **Team-Alltag**. Sie haben
je einen Modulschalter, eine eigene Hauptaktion, eine gemeinsame Speicherleiste,
Schutz vor versehentlichem Verlassen und eine deutsche/englische Oberfläche.
Die Karten stehen auf großen Bildschirmen nebeneinander und unter 850 Pixeln
untereinander. Formularfelder und Buttons sind auch für schmale Ansichten ausgelegt.

## Aktivitäts-Check

Unter **Aktivitäts-Check** einen Discord-Textkanal, Titel, Nachrichtensprache,
Dauer von 1 bis 10080 Minuten und bis zu 25 Teamrollen einstellen. Ohne eigene
Rollenwahl gelten die Rollen aus Teamliste und Team-Update. Mit **Änderungen
speichern** werden die Vorgaben dauerhaft gesichert; **Check starten** sendet
anschließend den Bestätigungsbutton in den gespeicherten Kanal.

Die letzten 15 Checks zeigen Frist, Status und Anzahl der Antworten. Über
**Auswertung** lassen sich reagierende und nicht reagierende Teilnehmer getrennt
ansehen und deren Discord-Profile öffnen. **Beenden** veröffentlicht die vorhandene
Embed-Auswertung im Discord-Kanal. **Abbrechen** beendet den Check ohne neue
Nicht-Reagiert-Auswertung. Die bestehenden Grenzen von drei gleichzeitig laufenden
Checks und 1000 Teilnehmern bleiben erhalten. Ergebnisse und Teilnehmerlisten sind
beim Lesen und Schreiben strikt auf den aktuellen Server beschränkt.

Auch `/activity start` nutzt die Dashboard-Vorgaben; explizite Slash-Optionen für
Rolle, Dauer und Titel überschreiben sie für diesen einzelnen Check. Laufende
Checks behalten ihre ursprünglichen Teilnehmer und Fristen. Ihre automatische
Auswertung läuft weiterhin über den vorhandenen Bot-Hintergrunddienst.

## Schichtsystem

Unter **Schichtsystem** Kanal, Titel, Nachrichtensprache und erlaubte Teamrollen
wählen. Ohne Rollenwahl gilt ebenfalls die Teamliste/Team-Update-Konfiguration.
Nach dem Speichern **Schichtpanel veröffentlichen** wählen. Es erscheint
ein öffentliches Components-v2-Panel mit allen Aktionen innerhalb des Kastens:
Schicht starten/beenden, Pause starten/beenden, Meine Statistiken, Wochenübersicht,
Schichthistorie, Teamübersicht, Aktualisieren und den Link zu Meine Schichten.
Alle Buttons verwenden passende Custom-Emojis aus der aktuellen Anwendungssammlung.
Die Übersicht trennt aktive Dienstzeiten und laufende Pausen. Die Dashboard-Vorschau
zeigt dieselben Bedienelemente in der eingestellten Nachrichtensprache. Titel, Leerzustand und
Erklärung des Panels berücksichtigen die gespeicherten Einstellungen.

Pro Server ist ein Panel aktiv. Beim erneuten Veröffentlichen im selben Kanal
wird dieses aktualisiert. Ein neuer Kanal erhält ein neues Panel; die alte
Nachrichtenidentität ist anschließend ungültig. Das alte Panel erhält nach Möglichkeit einen Verschoben-Hinweis und deaktivierte
Components-v2-Buttons; selbst bei fehlenden Rechten können sie keine Schicht mehr
ändern. Die alte Nachricht wird nicht gelöscht. Die vorhandenen Discord-Befehle
`/shift on`, `/shift off` und `/shift list` bleiben verfügbar.

Die Dashboard-Übersicht zeigt alle laufenden Schichten und deren Beginn. Neue
Rolleneinstellungen lösen beim nächsten Hintergrunddurchlauf einen erneuten
Berechtigungsabgleich aus. Bestehende SQLite-Schichtdaten bleiben erhalten;
Bot-Neustarts löschen keine laufenden Schichten.

Bestehende gespeicherte Panels werden beim nächsten Hintergrunddurchlauf am selben
Nachrichtenplatz auf Components v2 umgestellt. Das geschieht auch bei deaktiviertem
Modul; dessen Buttons sind gesperrt. Titel, Farbe, Text, Buttontexte und Bild-/GIF-Link
bleiben erhalten. Speichern im Dashboard aktualisiert das veröffentlichte Panel sofort.
Alle öffentlichen Buttons prüfen die gespeicherte Kanal-/Nachrichtenidentität; die
bestehenden Custom-IDs bleiben erhalten und werden beim Bot-Start dauerhaft registriert.
Einzelne Benutzeraktionen werden serverseitig geprüft: kein zweiter Schichtstart und
keine doppelte Pause. Persönliche Antworten berücksichtigen die Discord-Sprache.

Die Teamübersicht öffnet eine private Components-v2-Karte mit zehn Personen pro Seite,
Vor-/Zurück- und Aktualisieren-Buttons. Persönliche Statistiken, Wochen und Historie
haben ebenfalls passende Custom-Emojis für alle Buttons einschließlich des
Dashboard-Links. Öffentliche Panel-Buttons haben kein Zeitlimit. Private Steuerkarten
und Teamübersichten bleiben jeweils 15 Minuten bedienbar und können danach über das
öffentliche Panel neu geöffnet werden. Statusänderungen sind im öffentlichen Dienstplan
sichtbar; persönliche Statistiken und Rückmeldungen werden privat ausgegeben.

## Persönliche Schichtstatistik, Pausen und Wochenarchive

**Meine Schichten** liegt im persönlichen Dashboard-Menü unter
`/dashboard/shifts`. Normale Teammitglieder benötigen dafür keine Rechte zum
Verwalten des Servers. Die Serverliste zeigt bekannte Team-Server; bei einer
unvollständigen Discord-Mitgliederliste kann der direkte Link aus dem Discord-
Panel oder die Server-ID verwendet werden. Die API prüft die aktuelle
Servermitgliedschaft auch bei direkten Links. Diese Freigabe öffnet keine
Server-Einstellungen. Im vorhandenen Server-Tab **Schichtsystem** steht dieselbe
Auswertung über den weiterhin vorhandenen Panel-Einstellungen.

Angezeigt werden gesamte aktive Dienstzeit, Zeit der gewählten Woche, Anzahl
abgeschlossener Schichten, gesamte Pausen, aktuelle Schicht und Pausenstatus
sowie die vollständige, seitenweise abrufbare Schichthistorie. Aktive Schichten
sind in den Zeiten enthalten, zählen jedoch erst nach dem Beenden als
abgeschlossene Schicht. Bei jeder historischen Schicht stehen Beginn, Ende,
aktive Dauer und Pausendauer. Das Dashboard aktualisiert alle 15 Sekunden und
führt laufende Zeitangaben zwischen Abfragen mit einer monotonen Browser-Uhr
weiter. Einstellungen, Bilder/GIF-Links, Farben und Button-Texte bleiben erhalten.

### Discord-Bedienung

Das bestehende gemeinsame Panel behält On-/Off-Shift und zeigt Pausen in der
Anwesenheitsliste. Neue Buttons öffnen die persönliche Schicht, Wochenübersicht
und Historie als private Components-V2-Karte mit den bestehenden Custom Emojis.
Die private Karte deaktiviert unpassende Aktionen: Start während einer laufenden
Schicht, Ende ohne Schicht und Pause ohne aktive Schicht. Der Pausenbutton
wechselt zwischen Starten und Beenden. Nach Aktionen wird die private Karte
neu aus der Datenbank aufgebaut; gemeinsame Panels folgen ebenfalls dem Status.

Zusätzliche Befehle: `/shift stats`, `/shift week`, `/shift history`,
`/shift pause`, `/shift resume`. Die drei Auswertungsbefehle nehmen optional
ein Mitglied an; Fremddaten verlangen dieselben Leitungsrechte wie bisher:
Discord-Administrator, Server verwalten oder freigegebene Teamleitung aus
Team-Update. Die Rolle wird bei jeder privaten Folgeaktion erneut geprüft.
Die Auswertungen anderer Mitglieder erlauben keine Schichtänderung für diese
Mitglieder. Normale Nutzer sehen nur ihre eigenen Auswertungen. Die bekannte
öffentliche On-Shift-Anwesenheitsliste bleibt als bisherige Funktion bestehen.

Das persönliche Panel hat Wochen-/Historiennavigation und einen direkten Link
ins Dashboard. Private Discord-Karten sind auf die jeweilige Sitzung begrenzt;
nach Ablauf über das dauerhafte gemeinsame Panel oder einen Befehl neu öffnen.
Die Daten werden dadurch nicht gelöscht. Gemeinsam veröffentlichte Panels
behalten ihre beständigen Komponenten-IDs und werden nach Deploys vom bestehenden
Hintergrunddienst aktualisiert. Discord-Zeichenlimits begrenzen lange Listen,
ohne Teilnehmer aus der ausführlichen `/shift list` zu verlieren.

### Berechnung und Abschluss

Die Geschäftswoche läuft von **Montag 00:00 bis zum nächsten Montag 00:00** in
`Europe/Berlin`. UTC-Zeitstempel messen tatsächliche Sekunden; Tagesgrenzen werden
mit `zoneinfo` aus lokalen Kalenderdaten erstellt. Sommer-/Winterzeit wird
berücksichtigt, ein Tag muss nicht 24 Stunden haben. Schichten und Pausen über
Mitternacht und Wochenwechsel werden passend aufgeteilt. Pausen werden nur
innerhalb der jeweiligen Schicht abgezogen; überlappende Pausenintervalle
werden defensiv zusammengeführt. Angezeigte Minuten werden erst nach dem
Summieren abgerundet, intern bleiben Sekunden erhalten.

Vollständig beendete Wochen werden automatisch in unveränderlichen Snapshots
gespeichert. Der Dienst prüft spätestens bei seinem nächsten minutenweisen
Archivdurchlauf; Abrufen der Statistik stößt den Abschluss ebenfalls an.
Nach einem Neustart werden verpasste Wochen nachgeholt, bei sehr alten Beständen
in Durchläufen von bis zu 52 Wochen. Laufende Schichten/Pausen werden dabei
am Wochenende rechnerisch abgeschnitten und in der aktuellen Woche fortgesetzt.
Es gibt keinen erzwungenen Off-Shift am Montag. Eine abgeschlossene Schicht
zählt in der Woche ihres Endzeitpunkts; die Stunden verteilen sich unabhängig
davon auf ihre tatsächlichen Tage. Jeder Archivschlüssel ist pro Server/Woche
eindeutig. Archivierte Wochen stehen im Auswahlfeld; Discord bietet Zurück/Weiter.

### Speicherung und Rechte

Alle Daten bleiben in `db/team_operations.db`. Die vorhandenen `shift_sessions`
werden weiterverwendet; alte abgeschlossene und laufende Schichten fließen ein.
Neue Tabellen `shift_breaks`, `shift_week_closures` und `shift_week_stats`
ergänzen Pausen und Snapshots. SQLite-Schreibtransaktionen und eindeutige Indizes
verhindern parallele aktive Schichten, doppelte offene Pausen und doppelte
Wochenabschlüsse, auch beim Bot-Wechsel zwischen Prozessen. Eine offene Pause
wird in derselben Transaktion wie die Schicht beendet. Automatisches Schichtende
bei Austritt oder Rollenverlust nutzt ebenfalls diesen Abschlussweg. Während
eines Bot-Ausfalls läuft eine nicht beendete Schicht beziehungsweise Pause anhand
der gespeicherten Zeitstempel weiter.

Die API `/shift-tools` erhält die Identität nur aus dem vom BFF gesetzten
Sitzungsheader. Fremde Nutzer-IDs und Teamübersichten verlangen zusätzlich die
aktuellen Leitungsrechte auf diesem Server. Schichtaktionen verwenden stets die
eigene Identität. Der Custom-Bot-Router delegiert die Endpunkte an den zuständigen
Bot; die Serverliste bleibt beim Hauptbot. Modul-Deaktivierung sperrt Aktionen,
gespeicherte persönliche Statistiken bleiben im Dashboard abrufbar.

Persönliche Datenexporte enthalten eigene Schichten, Pausen und Wochenwerte;
Datenlöschung entfernt diese persönlichen Datensätze. Portable Server-Templates
klonen keine Schichtbücher, Wochenarchive oder Laufzeit-Nachrichten-IDs.
Vollständige Datenbanksicherungen behalten sie. Das bestehende persistente
Railway-Volume muss weiterhin vorhanden sein; eine zusätzliche Secret-Variable
ist für diese Erweiterung nicht notwendig.

## KI-Chat

Unter **KI-Chat** automatische Kanalantworten und Chat-Befehle separat erlauben,
einen Antwortkanal auswählen, den Cooldown auf 10 bis 300 Sekunden setzen,
0 bis 10 Frage/Antwort-Paare als Kontext festlegen und bis zu 2000 Zeichen zum
gewünschten Gesprächsstil hinterlegen. Die Einstellungen wirken im gemeinsamen
Chatdienst und damit auch bei `/chat` und den bisherigen Text-Chat-Einstiegen.

Jeder Verlauf ist nach Server, Person und Kanal getrennt. 0 lädt keine alten
Nachrichten in neue Anfragen und verwirft bei der nächsten erfolgreichen Antwort
den gespeicherten Kontext dieses Gesprächs. Kleinere Grenzen beschränken sofort
die geladenen Paare und kürzen die gespeicherten Paare beim nächsten erfolgreichen
Gespräch. `/chat-clear` löscht weiterhin den eigenen Verlauf auf diesem Server.
Der Cooldown bleibt zum Schutz vor Kanal-/Serverwechseln pro Nutzer global.
Es gelten außerdem die bisherigen Provider-Zeitlimits und Parallelitätsgrenzen.

Der Tab zeigt nur an, ob ein Provider eingerichtet ist. API-Keys bleiben in der
Serverumgebung (`GROQ_API_KEY` oder `GOOGLE_API_KEY`) und gelangen nicht ins
Dashboard. Die vorhandenen Chat-Kanal-Befehle ändern nur ihre beiden Kanalfelder,
ohne Gesprächsstil, Verlaufslänge oder Cooldown zurückzusetzen.

## Speicherung, API und Rechte

- `db/team_operations.db`: neue Tabelle `team_tool_settings` für Vorgaben der
  Checks und Schichten. Die bereits vorhandene Tabelle `shift_roles` bleibt die
  maßgebliche Rollenliste für Schichten.
- `db/ai_data.db`: additive Spalten an `chatbot_settings` für Befehle,
  Cooldown, Verlaufslänge und Gesprächsstil. Bestehende Kanalkonfiguration bleibt
  erhalten. Schreibzugriffe benennen Spalten ausdrücklich.
- Neue Bot-API unter `/api/v1/team-tools/{guild_id}/{kind}` mit `activity-check`,
  `shifts` und `ai-chat`. Alle Discord-/SQLite-Aktionen laufen über die vorhandene
  Bot-Loop-Brücke. Veröffentlichung nutzt dieselben Cog-Methoden wie Discord.
- Der Browser verwendet ausschließlich den authentifizierten BFF. Lesen und
  Auswertung verlangen `guild.view`, Speichern `settings.edit`, Veröffentlichen,
  Beenden und Abbrechen `channels.manage`. Discord-Serververwaltung und vorhandene
  delegierte Zugänge werden über die bestehenden Berechtigungshelfer berücksichtigt.
  Akteur-IDs kommen aus der Sitzung. Die API bleibt durch den Server-API-Key geschützt.
- Die drei Systeme haben unabhängige Modulschalter und sind vom bisherigen
  Team-Update-Schalter getrennt. Der Bot prüft die passenden Schalter in Befehlen,
  Buttons, automatischem Chat und Hintergrunddiensten.
- Statusübersichten werden im Dashboard alle 15 Sekunden aktualisiert. Das ersetzt
  keine ungespeicherten Formulareingaben. Fehler werden angezeigt und erneut abgefragt.

## Frühere Prüfungen der ursprünglichen Tabs

Diese Ergebnisse stammen von der ursprünglichen Tab-Einführung vor der
Erweiterung um Pausen, Wochenarchive und persönliche Statistiken:

Python-Kompilierung der sieben betroffenen Bot-Dateien, TypeScript-Prüfung und
Next.js-Produktionsbuild erfolgreich. Der Build enthält alle drei neuen Routen.
`git diff --check` erfolgreich. Es wurden keine
Testsuiten hinzugefügt oder ausgeführt. Keine Browserprüfung, keine Live-Discord-
Veröffentlichung und keine kostenpflichtige KI-Anfrage ausgeführt.

## KI-Chat vorübergehend in der Navigation gesperrt

Auf Wunsch ist **KI-Chat** grau sichtbar und nicht anklickbar. Das gilt für die
Workspace-Sidebar auf Desktop und Mobilgeräten, Suchtreffer, bestehende Favoriten
und die bisherige Tab-Leiste. Der Eintrag wird ohne Linkziel und mit
`aria-disabled="true"` ausgegeben. Enter in der Sidebar-Suche überspringt gesperrte
Ziele. Es lässt sich kein neuer Favorit für einen gesperrten Eintrag anlegen.
Der Hinweis ist auf Deutsch/Englisch verfügbar. Die Änderung betrifft den
Navigationseintrag; die vorhandenen Chat-Einstellungen und Bot-Funktionen werden
nicht gelöscht oder zurückgesetzt.

Prüfung dieser Navigationsänderung: TypeScript-Prüfung und `git diff --check`
erfolgreich. Keine Testsuiten, kein neuer Produktionsbuild und keine Browser-
oder Live-Prüfung für diesen Nachtrag ausgeführt.

## Private Rückmeldungen der Discord-Buttons

Die Buttons für On-Shift, Off-Shift sowie Bestätigen und Beenden eines
Aktivitäts-Checks antworten mit Components-v2-Statuskarten und den zentralen
CloudTIX-Custom-Emojis. Das gilt für erfolgreiche Änderungen, bereits bestätigte
Aktivität beziehungsweise bereits gesetzten Schichtstatus, fehlende Rechte,
deaktivierte Module, beendete Checks und ungültige alte Panels. Auch unerwartete
Fehler in Button-Callbacks erhalten eine private Statuskarte und werden im
Bot-Log protokolliert. Antworten berücksichtigen die Discord-Sprache der
klickenden Person und erlauben keine Erwähnungen. Die gemeinsamen Schichtbefehle
`/shift on` und `/shift off` verwenden dieselben Rückmeldungen.

Mit der Statistik-Erweiterung öffnen erfolgreiche On-/Off- und Pausenaktionen
die private Components-V2-Steuerkarte samt aktuellem Status. Fehlerhinweise
verwenden weiterhin die bestehenden Statuskarten. Ein fehlgeschlagenes
Neuzeichnen des gemeinsamen Panels macht eine bereits gespeicherte Schicht-
oder Pausenänderung nicht nachträglich zu einem Fehler; der nächste Durchlauf
aktualisiert das gemeinsame Panel erneut.

## Prüfungen der Statistik-Erweiterung

Durchgeführt wurden Python-Syntaxprüfung und gezielte Ruff-Prüfungen für neun
Python-Dateien, statischer Abgleich der neuen Modul-Funktionsaufrufe,
TypeScript-Prüfung, JSON-Syntaxprüfung, i18n-Generator, Tailwind-Kompilierung
nach `/tmp` und `git diff --check`. Vorhandene ältere Übersetzungskonflikte und
die veraltete Browserslist-Datenbasis bleiben unverändert. Keine automatischen
Tests hinzugefügt oder ausgeführt. Kein vollständiger Next.js-Produktionsbuild,
Browser-/Discord-Livetest oder echtes Deployment für diese Erweiterung ausgeführt.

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
Nach dem Speichern **Schichtpanel veröffentlichen** wählen. Das Panel bietet
On-Shift und Off-Shift sowie die aktuelle Übersicht. Titel, Leerzustand und
Erklärung des Panels berücksichtigen die gespeicherten Einstellungen.

Pro Server ist ein Panel aktiv. Beim erneuten Veröffentlichen im selben Kanal
wird dieses aktualisiert. Ein neuer Kanal erhält ein neues Panel; die alte
Nachrichtenidentität ist anschließend ungültig. Die alten Buttons werden nach
Möglichkeit entfernt; selbst bei fehlenden Rechten können sie keine Schicht mehr
ändern. Die alte Nachricht wird nicht gelöscht. Die vorhandenen Discord-Befehle
`/shift on`, `/shift off` und `/shift list` bleiben verfügbar.

Die Dashboard-Übersicht zeigt alle laufenden Schichten und deren Beginn. Neue
Rolleneinstellungen lösen beim nächsten Hintergrunddurchlauf einen erneuten
Berechtigungsabgleich aus. Bestehende SQLite-Schichtdaten bleiben erhalten;
Bot-Neustarts löschen keine laufenden Schichten.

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

## Prüfungen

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

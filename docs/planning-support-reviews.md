# Schichtplanung, Supporttermine und Freigaben

## Wo die Erweiterungen liegen

- **Schichtsystem → Planung & Team**: Wochenplan, Schichttausch, Übergaben,
  Ziele/Abwesenheiten und Probezeiten. Dieser Bereich erscheint auch unter
  **Meine Schichten**. Der öffentliche Discord-Schichtkasten hat einen neuen
  Custom-Emoji-Link **Planung & Übergaben**.
- **Support-Warteraum → Fachgebiete & Termine**: Fachgebietsrollen, persönliche
  Auswahl und buchbare Supporttermine, unterhalb der bisherigen Konfiguration.
- **Moderation → Einsprüche**: Fälle, Beschwerden, Zuweisung und Entscheidungen.
- **Server einrichten → Prüfen & Freigeben**: Berechtigungssimulator,
  Rollenverwendungen und Änderungspakete.
- Mitglieder ohne Serververwaltungsrechte erreichen ihre Planung, Termine und
  Einsprüche über `/dashboard/operations?server=SERVER_ID&area=team|support|appeals`.
  Schichtplanung benötigt eine aktuelle Teamrolle. Einsprüche sind bewusst auch
  nach einem Kick/Bann zugänglich, jedoch ausschließlich für eigene Fälle.

Die neue Oberfläche hat deutsche und englische Texte, eigene Dropdowns und
neutrale Karten im bestehenden Dashboard. Kalender lassen sich wochenweise
verschieben; auf kleinen Bildschirmen sind die sieben Tage horizontal scrollbar.
Die Übersicht fragt alle 30 Sekunden neu ab. Unkontrollierte Formularfelder
liegen in stabilen Komponenten, damit diese Abfragen keine Entwürfe zurücksetzen.

## 1. Schichtplanung

Die Leitung erstellt ein Zeitfenster mit Titel, Beginn/Ende, Kapazität und
optional erforderlicher Teamrolle. Es darf höchstens 24 Stunden dauern und
innerhalb des nächsten Jahres beginnen. Mitglieder reservieren einen Platz;
die Leitung sieht belegte und freie Plätze sowie Buchungen.

Eine Buchung startet keine gemessene Dienstzeit. Der bestehende On-/Off-Shift-
Ablauf bleibt maßgeblich. Mehrfache Buchungen desselben Zeitfensters, volle
Zeitfenster und zeitlich überlappende eigene Buchungen werden serverseitig
abgelehnt. Vergangene und abgesagte Zeitfenster können nicht gebucht werden.
Eigene zukünftige Reservierungen und ganze Zeitfenster lassen sich absagen.

## 2. Schichttausch

Eine eigene zukünftige Schichtbuchung kann zum Tausch angeboten werden.
Ein anderes Mitglied übernimmt sie; Teamrollen und Überschneidungen werden
bei Annahme und nochmals bei Freigabe geprüft. Standardmäßig muss eine andere
Leitungsperson genehmigen. Der ursprüngliche Besitzer und der Kandidat dürfen
nicht selbst freigeben. Optional erlaubt das Zeitfenster direkte Übernahme.
Die Reservierung wechselt erst bei endgültiger Annahme den Besitzer.
Offene Angebote können zurückgezogen werden. Eine abgesagte Reservierung
beendet auch das zugehörige offene Tauschangebot.

## 3. Übergaben

**Schicht beenden & Übergabe hinterlassen** beendet Dienst und laufende Pause
und speichert die Notiz in derselben SQLite-Transaktion. Offene Fallnummern oder
Links können als zusätzlicher Text hinterlegt werden. Für bereits beendete
eigene Schichten gibt es ein separates Formular; je Schicht ist eine Übergabe
möglich. Ein anderes berechtigtes Teammitglied mit eigener aktiver Schicht
bestätigt die Übernahme. Bestätigung, Person und Zeitpunkt bleiben gespeichert.

## 4. Wochenziele und Abwesenheiten

Ziele werden in Minuten pro Rolle eingestellt. Bei mehreren passenden Rollen
gilt die höchste Discord-Rolle, nicht die Summe. 0 deaktiviert das Ziel dieser
Rolle. Eigene tatsächliche aktive Dienstzeit stammt aus der vorhandenen
Schichtstatistik; Pausen bleiben abgezogen.

Abwesenheiten werden mit Zeitraum und Grund beantragt. Eine andere Leitung
muss sie genehmigen. Genehmigte Zeit reduziert das Wochenziel proportional zur
Überlappung mit der Berliner Kalenderwoche. Überschneidende Abwesenheiten werden
zusammengeführt und nicht doppelt abgezogen. Ein vollständig entfallendes Ziel
zählt als erfüllt. Die aktuelle Rollenzuordnung und die aktuellen Zielvorgaben
gelten für die angezeigte laufende Woche; es wird kein neues historisches
Zielarchiv anstelle des bestehenden Dienstzeitarchivs behauptet.

## 5. Probezeit

Die Leitung hinterlegt Mitglied, anderen Betreuer mit Leitungsrechten, Enddatum
und Hinweis. Die Auswertung zeigt aktive Dienstzeit, Pausen, Schichten sowie
bestätigte/abgeschlossene Aktivitäts-Checks seit Beginn der Probezeit.
Bestanden, nicht bestanden und Verlängerung sind dokumentierte Entscheidungen
mit Begründung. Bei Verlängerung muss das neue Ende später liegen; frühere
Verlängerungsbewertungen werden im Datensatz erhalten. Offene Probezeiten
berechnen ihre Kennzahlen weiter; abgeschlossene Bewertungen speichern einen
Schnappschuss. Beim Erreichen des Enddatums erhält der Betreuer eine DM.
Eine Bewertung ändert nicht automatisch Discord-Rollen.

## 6. Einsprüche

Bestätigte Moderationsereignisse werden ab dieser Erweiterung mit eigener
Fall-ID archiviert. HTTP-/Audit-Ereignisse derselben Aktion werden nach Quelle,
Zeit, Nutzer und Audit-ID abgeglichen. Vorhandene Discord-Audit-Ereignisse werden
auch bei ausgeschaltetem Kanal-Logging archiviert. Es gibt keine nachträglich
rekonstruierte vollständige Historie vor der Einführung dieser Speicherung.

Nutzer sehen nur eigene Fälle und können je Fall einen begründeten Einspruch
anlegen. Die Leitung weist einen aktuellen unabhängigen Bearbeiter mit
Leitungsrechten zu. Betroffener und ursprünglicher Moderator sind ausgeschlossen.
Nur dieser Bearbeiter darf stattgeben/ablehnen und eine Begründung speichern.
Fehlt der ursprüngliche Moderator, bleibt die Entscheidung gesperrt, bis dessen
Zuordnung verlässlich aus dem ursprünglichen Fall geprüft werden kann.
Ein stattgegebener Einspruch hebt eine Sanktion nicht automatisch auf: Die
bewusste Moderationsaktion erfolgt über die vorhandenen Werkzeuge.

Moderations-DMs haben einen Link zur persönlichen Einspruchsseite.
`/appeal server_id case_id reason` funktioniert auch in DMs; dabei wird der
Besitz des angegebenen Falls geprüft, nicht eine gegenwärtige Mitgliedschaft
im gebannten Server vorausgesetzt. Dashboard-Sperren für das gesamte CloudTIX-
Konto bleiben bestehen.

## 7. Support nach Fachgebiet

Die Leitung erstellt Fachgebiete mit eigener Rolle. Nutzer wählen ihr Gebiet
vor dem Beitritt zum Warteraum im Dashboard oder über `/supportdesk specialty`.
Neue Fälle speichern Namen und Rolle dieses Gebiets; die vorhandene Fallkarte
zeigt sie an und bleibt dieselbe Nachricht. Ohne Auswahl gilt der allgemeine
Supportablauf.

Ohne Duty-Modus wird die Fachgebietsrolle statt der allgemeinen Ping-Rolle
verwendet. Im Duty-Modus werden nur aktive, nicht pausierte Supporter mit
passender Fachgebietsrolle und den bisherigen Zugriffs-/Ping-Rollenbedingungen
berücksichtigt. Die bestehende Support-Teamrolle bleibt für die Fallbearbeitung
maßgeblich; Fachgebietsrollen ergänzen sie. Für Rollenpings muss Discord die
Erwähnung zulassen. Ein Fall kann nur von passenden Supportern oder der Leitung
übernommen werden. Eine neue Auswahl betrifft neue Fälle und versendet keine
zusätzlichen Nachrichten oder Pings für bereits veröffentlichte Fälle.

## 8. Supporttermine

Die Leitung legt Titel, Fachgebiet, zuständigen Supporter, Kapazität und Zeitraum
fest. Der Supporter muss zum Supportteam und zum Fachgebiet gehören; die Leitung
kann diese Zuordnung aufgrund ihrer Rechte übernehmen. Überschneidende Termine
desselben Supporters werden abgelehnt. Nutzer buchen und sagen ihre eigenen
zukünftigen Reservierungen ab. Eigene Supporttermine beim selben Nutzer sind
nicht erlaubt.

Buchende und Supporter erhalten im 15-Minuten-Fenster vor Beginn eine DM.
Die Zustellungsabsicht wird vorher dauerhaft markiert, damit ein Neustart
keine doppelten Erinnerungen auslöst. Bei Discord-Sperren/Fehlern bleibt ein
Fehlerstatus gespeichert. Eine beim Prozessabbruch unklare Zustellung wird
nicht automatisch erneut verschickt. Während vollständiger Bot-Ausfallzeit
können keine pünktlichen Erinnerungen zugestellt werden; vergangene Termine
lösen beim Neustart keine verspätete Erinnerungsflut aus.

## 9. Berechtigungssimulator

Mitglied per ID und Kanal über die eigene Kanalauswahl wählen. Die Prüfung ist
rein lesend. Sie zeigt Rollenrechte, @everyone-Überschreibung, kombinierte
Rollen-Überschreibungen und Mitglieds-Überschreibung. Rollen-Allow/Deny werden
Discord-konform gemeinsam ausgewertet. Serverinhaber und Administrator werden
als Ausnahmen berücksichtigt. Abschließend ist `channel.permissions_for` die
maßgebliche Antwort einschließlich impliziter Abhängigkeiten und Timeout.
Thread-Zutritt, Archivierung und Sperrstatus werden als weitere Einschränkungen
ausgewiesen; die Anzeige behauptet dafür keine vollständige Mitgliedschaftssimulation.

## 10. Rollen-Auswirkungen vor dem Speichern

Die gemeinsamen Dashboard-API-Aufrufe prüfen geänderte Rollenfelder in den
bekannten Server-/Modul-Endpunkten. Vor dem Schreiben erscheint ein eigener
Dialog mit gespeicherten Verwendungen aus den bestehenden Vorlagenadaptern
sowie Planung, Fachgebieten und Wochenzielen. Alte und neue Rollen werden
berücksichtigt, soweit ein vorheriger Lesestand vorhanden ist. Es werden nur
Rollenprojektionen im Browser vorgehalten, keine vollständigen Konfigurationen
oder Zugangsdaten. Es handelt sich um Hinweise, nicht um kaskadierende Änderungen
anderer Module. Scheitert die Prüfung wegen fehlender Einsichtsrechte, wird das
sichtbar angezeigt; ein bereits berechtigter bisheriger Speichervorgang kann
bewusst fortgesetzt werden. Direkte API-Nutzer erhalten keinen Browserdialog;
ihre bisherigen serverseitigen Rechteprüfungen bleiben maßgeblich.

## 11. Vorlagenvergleich

Im bestehenden Schritt **Prüfen** erscheint zusätzlich ein Vergleich von
Struktur und Modulkonfiguration. Gleichnamige Rollen/Kategorien sowie Kanäle
mit passendem Namen und Kategorie werden entsprechend dem Importer als
beibehalten ausgewiesen. Neue Einträge werden ergänzt. Einstellungsunterschiede
lassen sich bis zu einzelnen JSON-Feldern aufklappen; nicht ausgewählte Module
bleiben erhalten. Die bestehende verbindliche Löschliste des Neuaufbaus bleibt
sichtbar. Quelldaten und Zielvergleich werden durch den bestehenden
Vorlagen-Sanitizer bereinigt; Mitgliederdaten und Zugangsdaten gehören nicht zur
Vorschau. Die tatsächliche Übernahme unterliegt weiterhin Premium, Tabellen-
Adaptern, auflösbaren Rollen-/Kanalreferenzen und Discord-Rechten.

## 12. Änderungspakete

Ein Manager erstellt unter **Prüfen & Freigeben** einen benannten Entwurf.
In **Schichtsystem**, **Aktivitäts-Check** und **Support-Warteraum** übernimmt
**In Änderungspaket übernehmen** die noch ungespeicherten Formulareinstellungen
in diesen eigenen Entwurf. Diese drei Adapter sind ausdrücklich unterstützt;
sonstige Tabs werden nicht über beliebige URL-/HTTP-Aufträge fernbedient.
Je Modul ist ein Stand enthalten; erneutes Hinzufügen ersetzt ihn im Entwurf.

Vorher-/Nachher-Felder werden angezeigt. Nach Einreichung ist der Entwurf
unveränderlich. Eine andere Leitung kann ablehnen oder freigeben und übernehmen.
Vor der Übernahme sowie innerhalb der jeweiligen Modul-Sperre werden die
aktuellen Einstellungen mit dem vorbereiteten Ausgangsstand verglichen.
Veraltete Pakete überschreiben keine neueren Änderungen. Bestehende Validatoren,
Premium- und Discord-Rechteprüfungen laufen erneut.

Die Module verwenden unterschiedliche bestehende Datenbanken und Discord-
Seiteneffekte. Deshalb wird kein atomarer Gesamt-Rollback behauptet: Jeder
Schritt hat einen gespeicherten Status, nach einem Fehler stoppt die Übernahme
und das Paket wird als teilweise übernommen angezeigt. Bereits abgeschlossene
Schritte werden beim erneuten Versuch nicht wiederholt. Bei einem als laufend
verbliebenen Prozessabbruch kann eine andere Leitung nach fünf Minuten den
aktuellen Stand mit Ausgangs-/Zielkonfiguration abgleichen. Abweichungen werden
nicht automatisch überschrieben. Unklare Konflikte benötigen einen frischen
Entwurf.

## Speicherung und Betriebsgrenzen

Additive Tabellen `operation_items`, `operation_bookings`, `operation_goals` und
`operation_audit` liegen in der bestehenden `db/team_operations.db`. Sie ergänzen
Schichtzeiten, Pausen und Wochenarchive. Schreibtransaktionen benutzen
`BEGIN IMMEDIATE`, Versionsnummern und eindeutige Indizes für Buchungen,
Fachgebietswahl, Übergaben, Einsprüche und aktive Tauschangebote.
`db/support_queue.db` bekommt drei zusätzliche Fachgebietsfelder pro Fall.
Keine bestehende Tabelle wird gelöscht.

Zeitpunkte werden als UTC-Epoch gespeichert und als Berliner Ortszeiten
angezeigt. Nicht existente/mehrdeutige Ortszeiten bei der Zeitumstellung werden
abgelehnt; die Formulare bieten dafür einen optionalen ISO-Zeitpunkt mit
explizitem UTC-Offset. SQLite-Zugriffe und Discord-Aktionen laufen über die
vorhandene Bot-Loop-Brücke. Der neue API-Bereich wird auch an gehostete Custom-
Bots weitergeleitet. Geheimnisse oder neue externe Dienste werden nicht benötigt.

Die Übersichten lesen begrenzte Mengen (typisch 500 Datensätze je Art,
2.000 Buchungen); die dauerhafte Speicherung wird dadurch nicht gelöscht.
Discord-Auswahllisten zeigen höchstens 25 kommende Zeitfenster/Fachgebiete;
das Dashboard bietet den umfassenderen Kalender. Erinnerungen brauchen einen
laufenden Bot und erlaubte DMs. Neue Slash-Befehle erscheinen nach dem normalen
Discord-Command-Sync beim Bot-Start.

## Durchgeführte Prüfungen

Python-AST und gezieltes Ruff, TypeScript, ESLint und Next.js-Produktionsbuild
werden für diesen Änderungsstand statisch geprüft. Konkrete Ergebnisse stehen
im Commit-/Tester-Changelog. Es werden keine automatischen Tests hinzugefügt
oder ausgeführt. Keine echten Discord-Aktionen, produktiven Datenbankmigrationen,
Browser-Livetests, DMs oder Deployments werden als geprüft behauptet.

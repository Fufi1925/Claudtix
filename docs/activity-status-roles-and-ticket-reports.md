# Statusrollen, eigene Teamnachrichten und Beschwerde-Tickets

## Aktivitäts-Check: Rollen nach der Auswertung

Im Dashboard unter **Team-Alltag → Aktivitäts-Check** den Schalter
**Nach dem Check Statusrollen vergeben** einschalten. Unter **Rolle: Aktiv /
reagiert** und **Rolle: Nicht aktiv / nicht reagiert** die gewünschten Rollen
auswählen. Eine der beiden Rollen darf leer bleiben. Die Rollen müssen
verschieden sein, dürfen keine verwalteten Rollen sein und müssen unter der
höchsten Bot-Rolle stehen. Der Bot benötigt **Rollen verwalten** oder
Administratorrechte. Eigene Rollen ausschließlich für diese beiden Status
verwenden; die jeweils andere konfigurierte Statusrolle wird entfernt.

Nach dem Speichern einen neuen Check starten. Bestätigt jemand rechtzeitig per
Button, gilt diese Person als aktiv. Nach Ablauf oder manuellem **Beenden** wird
die passende Rolle vergeben und die Gegenrolle entfernt. Andere Rollen bleiben
erhalten. Auch `/activity start` verwendet diese Vorgaben.

Jeder Check speichert seine eigene Einstellungskopie. Spätere Änderungen gelten
für neue Checks. Ein bereits zuvor gestarteter Check erhält dadurch keine
nachträgliche Rollenvergabe. Die Teilnehmer werden vor dem Start vollständig
über Discord geladen. Bei unvollständiger oder zu langsamer Antwort startet
kein Check mit einer unvollständigen Teilnehmerliste. Server Members Intent ist
weiterhin erforderlich.

Die Rollenvergabe läuft im Hintergrund und speichert den Fortschritt pro
Person. Das Dashboard zeigt angewendete, fehlgeschlagene und ausstehende
Änderungen sowie Personen, die den Server verlassen haben. Neustarts setzen
ausstehende Änderungen fort. Fehler werden in der Auswertung angezeigt.
Nach Korrektur von Rechten oder Rollenhierarchie können fehlgeschlagene
Änderungen über **Statusrollen erneut versuchen** wiederholt werden. Bereits
erfolgreiche Änderungen werden dabei übersprungen. Das Deaktivieren des Moduls
pausiert noch ausstehende Arbeit.

**Abbrechen** ist nur während eines offenen Checks möglich und ändert keine
Statusrollen. Sobald die Auswertung begonnen hat, kann sie nicht abgebrochen
werden, weil bereits Rollen vergeben sein können. Die bisherigen getrennten
Ergebnislisten für reagierende und nicht reagierende Mitglieder bleiben bestehen.

Delegierte Dashboard-Zugänge benötigen zusätzlich `roles.manage`, um die
Statusrollen einzuschalten oder zu ändern und um fehlgeschlagene Änderungen
erneut zu versuchen. Die übrigen bestehenden Berechtigungen gelten weiterhin.

## Eigene Nachrichten mit Bild oder GIF

**Aktivitäts-Check** und **Schichtsystem** bieten Titel, Nachrichtensprache,
Nachrichtentext, Farbe und einen direkten HTTPS-Link zu einem Bild oder GIF.
Eine Vorschau zeigt die Eingaben; ein leerer Text verwendet den Standardtext.
Links werden validiert und nicht vom Bot-Server heruntergeladen. Die Vorschau
lädt das Bild im Browser; Discord zeigt es in der veröffentlichten Nachricht.
Der Link muss daher öffentlich erreichbar sein und direkt ein Bild liefern.
Animierte GIFs bleiben als GIF verlinkt.

Beim Aktivitäts-Check lassen sich außerdem der Bestätigungsbutton und ein
Zusatztext für die Auswertung bearbeiten. Das Bild erscheint im Check und auf
der ersten Seite seiner Auswertung. Die Darstellung eines laufenden Checks
bleibt bei der gespeicherten Einstellungskopie.

Im Schichtsystem sind die Beschriftungen der beiden Schichtbuttons anpassbar.
Gespeicherte Änderungen erscheinen beim nächsten regulären Aktualisieren des
aktiven Schichtpanels. Ohne vorhandenes Panel zuerst **Schichtpanel
veröffentlichen** auswählen. Die Liste der laufenden Schichten bleibt dynamisch.

## Ticket-Kategorie für Beschwerden

Unter **Tickets** das gewünschte Panel oder eine seiner Kategorien in der
dauerhaften Auswahl öffnen. **Nutzerauswahl** in der Bereichsübersicht öffnet
direkt die Einstellung auf derselben Seite. Mehrere Bereiche dürfen geöffnet
bleiben; **Alle öffnen** zeigt die gesamte Konfiguration. Der komplette
Ticket-Arbeitsbereich ist in [ticket-workspace-overview.md](ticket-workspace-overview.md)
beschrieben.

Im Panel den Schalter **Gemeldeten Nutzer vor dem Öffnen auswählen** aktivieren
und speichern. Diese Vorgabe gilt für Kategorien ohne eigene Einstellung.
Unter **Kategorien** sind die Kategorien mit ihrem aktuellen Auswahlstatus
aufgeführt. **Nutzerauswahl** auf einer Kategorie-Karte öffnet direkt die passende
Einstellung. Dort zwischen **Vom Panel übernehmen**, **Für diese Kategorie
einschalten** und **Für diese Kategorie ausschalten** wählen und speichern.
So kann die Auswahl beispielsweise nur für Teambeschwerden gelten.
Bestehende ausdrückliche Kategorie-Einstellungen bleiben erhalten; mit
**Vom Panel übernehmen** wird die einzelne Vorgabe entfernt.

Dafür ist kein Premium-Formular erforderlich. Beim Öffnen dieser Kategorie erscheint zunächst eine private
Discord-Nutzerauswahl. Danach folgt das vorhandene Eröffnungsformular, sofern
Fragen eingerichtet wurden. Bestehende Ticketlimits und Rechte gelten weiterhin.

Ausgewählt werden kann ein anderes menschliches Mitglied desselben Servers.
Bots, die eigene Person und inzwischen ausgeschiedene Personen werden abgewiesen.
Nur die Person, die die Auswahl geöffnet hat, darf sie benutzen; die Auswahl
läuft nach drei Minuten ab und kann nur einmal abgeschlossen werden.

Das Ticket zeigt **Reported member** mit Erwähnung und Nutzer-ID. Die gemeldete
Person erhält dadurch keinen Zugriff und keinen Ping. Ein mitgliedsspezifisches
Kanalverbot verhindert gewöhnlichen Zugriff über Supportrollen; Discord-
Administratoren umgehen Kanalverbote weiterhin. Teamrollen, denen die gemeldete
Person angehört, werden beim Eröffnen nicht angepingt. Andere Team-Pings und der
Ping an die erstellende Person bleiben erhalten.

Die Auswahl wird in der Eröffnungsnachricht dokumentiert und ist dadurch im
bestehenden Transkript enthalten. Es wird keine zusätzliche Meldedatenbank
angelegt.

## Technische Änderungen und Prüfungen

Die SQLite-Erweiterung ergänzt `activity_checks.config_json` und die Tabelle
`activity_role_actions` additiv; vorhandene Checks und Schichten bleiben erhalten.
Das neue Fortschrittsprotokoll wird wie andere personenbezogene Laufzeitdaten
vom Konfigurationsexport ausgeschlossen. Die neue Ticketoption wird in den
bestehenden Kategorie-Einstellungen gespeichert.

Python-Kompilierung der sechs geänderten Bot-Dateien, TypeScript-Prüfung,
Next.js-Produktionsbuild und `git diff --check` wurden ausgeführt. Der Build
war erfolgreich und meldete vorhandene Lint-Warnungen. Keine Testsuiten,
Browserprüfung oder Live-Aktionen in Discord wurden ausgeführt.

Nachtrag zur Auffindbarkeit: eigener Reiter und direkte Einstiege ergänzt,
Panel-Vorgabe und Kategorie-Ausnahmen sichtbar gemacht. Deutsch/Englisch über
Übersetzungsbatch 049. TypeScript-Prüfung, Produktionsbuild und `git diff --check`
erfolgreich. Vorhandene Lint-Warnungen bleiben bestehen. Keine Testsuiten,
Browserprüfung oder Live-Aktionen in Discord ausgeführt.

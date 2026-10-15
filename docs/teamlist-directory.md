# Teamliste mit Ebenen und Discord-Karten

## Einrichtung

Im Server-Dashboard unter **Teamliste** einen Textkanal auswählen und die
vorhandenen Serverrollen den gewünschten Team-Ebenen zuordnen. Anschließend
**Liste veröffentlichen** wählen. Nach der Veröffentlichung heißt die Hauptaktion
**Jetzt aktualisieren**. Die Speicherleiste speichert den Entwurf; bei aktivierter
automatischer Aktualisierung werden vorhandene Karten danach ebenfalls erneuert.
Änderungen werden zusammen gespeichert, nicht bei jedem Tastendruck.

Das neue Standardlayout orientiert sich an den bereitgestellten Fotos:

- Unser Team als Überschrift;
- Leitungs-Ebene, Chef-Ebene, High-Team, Mid-Team, Low-Team und Nebenrollen;
- Emoji, Ebenentitel und eindeutige Mitgliederzahl;
- anklickbare Rollenüberschriften mit den tatsächlichen Discord-Rollenfarben;
- eingerückte Zeilen `╰ @Mitglied — username`, wobei der Benutzername als Code
  erscheint und bei identischem Anzeigenamen entfällt;
- sichtbare leere Rollen mit „keine Mitglieder“;
- Trennlinien zwischen Rollen und Ebenen;
- schwarze Kartenfarbe `#000000` und eine Fußzeile unter der letzten Karte.

Nebenrollen haben im Standard keinen eigenen Ebenenzähler. Es werden keine
Discord-Rollen angelegt. Jede Rolle wird über die durchsuchbare Auswahl aus dem
jeweiligen Server hinzugefügt. Bereits ausgewählte Rollen sind nicht erneut
wählbar. Bot-Accounts werden aus der Mitgliederliste und den Zählern ausgelassen.

Bis zu zwölf Ebenen und sechzig Rollen sind möglich. Name und Emoji der Ebenen,
Rollen-Emoji, zusätzliche Rollenbeschriftung, Reihenfolge und Ebenenzuordnung sind
bearbeitbar. Entfernen einer Ebene verschiebt ihre Rollen in die erste verbleibende
Ebene. Eine gelöschte Serverrolle wird im Editor erkennbar und muss dort entfernt
werden. Die automatische Ausgabe kann sie bis dahin als leere Rolle darstellen.

## Anzeige und Vorschau

Einstellbar sind Zähler pro Ebene und Rolle, leere Rollen, anklickbare Rollen,
Benutzernamen, Online-Status, Fußzeile, Kartenfarbe, Einleitung und die Form der
Mitgliederzeilen. Der Standard ist die Baumstruktur. Zitat, Zitat mit Strich,
Aufzählung, schlichte Zeilen und ein Code-Pfeil bleiben auswählbar.

Optional erscheint jede Person nur unter ihrer ersten ausgewählten Rolle. Ohne
diese Option können Personen unter mehreren Rollen vorkommen; innerhalb eines
Ebenenzählers zählen sie einmal. Die Gesamtzahl im Dashboard zählt ebenfalls
eindeutige Personen. Der Editor weist auf Mehrfachrollen hin.

Die Sprache der Discord-Liste ist unabhängig vom Dashboard einstellbar. Bei einer
neuen Einrichtung wird die Dashboard-Sprache übernommen. Standardüberschriften,
leere Rollen, Fortsetzungshinweise und die Standardfußzeile sind auf Deutsch und
Englisch verfügbar. Selbst geschriebene Namen und Texte bleiben erhalten.
Die eigene Fußzeile unterstützt `{server}` und `{updated}`.

Die Vorschau wird zeitversetzt aus dem vollständigen aktuellen Entwurf an den Bot
übergeben. Sie verwendet denselben Aufbau und dieselben echten Mitglieder wie
die Veröffentlichung. Rollen- und Mitglieder-Erwähnungen werden mit aufgelösten
Namen dargestellt. Es werden keine Beispieldaten als echte Mitglieder ausgegeben.
Während fehlende Mitglieder aus Discord geladen werden, erscheint der Ladezustand;
schlägt das Laden fehl, zeigt die Vorschau den Fehler statt einer erfundenen Null.

Jede Ebene erhält eine Components-v2-Karte. Große Ebenen werden an vollständigen
Mitgliederzeilen auf zusätzliche Nachrichten verteilt. Rollenüberschrift und
Ebenentitel werden auf Fortsetzungen wiederholt. Text- und Komponentenbudget
bleiben unter Discord-Grenzen. Mehr als vierzig Nachrichten werden mit einer
Fehlermeldung abgelehnt; die Mitgliederliste wird nicht still abgeschnitten.

Auf großen Bildschirmen stehen Editor und scrollbare Vorschau nebeneinander.
Auf schmalen Ansichten folgen die Bereiche untereinander; Felder wechseln in eine
Spalte, Rollen hinzufügen erhält eine eigene Zeile.

## Aktualisierung und Rechte

Rollenänderungen, Serverbeitritte/-austritte, Anzeigenamen, Benutzernamen sowie
Rollenname und -farbe lösen eine gebündelte Aktualisierung nach etwa drei Sekunden
aus. Bei eingeschalteter Statusanzeige werden auch Präsenzänderungen berücksichtigt.
Zusätzlich läuft alle fünfzehn Minuten ein Abgleich. Gleichzeitige Ereignisse
werden zusammengefasst; laufende Veröffentlichungen werden dafür nicht abgebrochen.
Discord-Ratelimits können die Ausgabe verzögern.

Für vollständige Mitgliederlisten benötigt der Bot den aktivierten Server Members
Intent. Vor Vorschau und Veröffentlichung wird ein unvollständiger Cache über
Discord ergänzt. Der Online-Status ist nur mit Presence Intent auswählbar.

Im Zielkanal sind **Kanal ansehen** und **Nachrichten senden** nötig; für das
Abrufen vorhandener Nachrichten auch **Nachrichtenverlauf anzeigen**.
Administrator schließt diese Rechte ein. Es werden keine zusätzlichen Rechte für
fremde Nachrichten oder Embeds verlangt. Alle Erwähnungen werden mit
`AllowedMentions.none()` versendet und bearbeitet und lösen keine Pings aus.
Der vorhandene Modulschalter und die Dashboard-Zugriffsprüfung bleiben wirksam.

## Bestehende Einrichtungen und Speicherung

Die Datenbank `db/teamlist.db` wird additiv erweitert. Bestehende Rollen,
Kanal- und Nachrichten-IDs bleiben erhalten. Unveränderte alte Standardwerte
wechseln einmalig zur Baumstruktur mit sichtbaren leeren Rollen und schwarzer
Kartenfarbe. Individuell konfigurierte bisherige Werte werden beibehalten.
Alte Rollen werden anhand ihres Namens einer Standardebene zugeordnet; die
Zuordnung lässt sich danach frei ändern. **Standardlayout übernehmen** setzt
Darstellung und Ebenen zurück, behält aber Rollen und Zielkanal.

Alle tatsächlich erzeugten Nachrichten werden serverbezogen in
`teamlist_messages` gespeichert. Die erste ID bleibt zusätzlich im bisherigen
Konfigurationsfeld für Kompatibilität erhalten. Bereits veröffentlichte Karten
werden bearbeitet. Neue Seiten werden unmittelbar nach dem Senden gespeichert,
sodass ein späterer Wiederholungsversuch vorhandene Nachrichten weiterverwenden
kann. Fehlende Nachrichten werden neu erzeugt. Bei Kanalwechsel, kürzerer Liste
oder Entfernung werden nur gespeicherte Nachrichten dieses Bots gelöscht; vor
Änderung und Löschung wird der Verfasser überprüft. Fehlgeschlagene Bereinigungen
bleiben zur erneuten Bearbeitung gespeichert und werden als Hinweis zurückgegeben.

IDs verwalteter Nachrichten werden nicht aus dem Browser übernommen. Einstellungen
und Gruppen werden validiert; doppelte oder fremde Rollen, ungültige Ebenen und
unbekannte Farben bzw. Schalterwerte werden zurückgewiesen. Operationen sind pro
Server serialisiert. Discord-Zugriffe laufen auf der Bot-Event-Loop; jede
Datenbankoperation nutzt eine eigene Verbindung statt einer über Threads geteilten
Verbindung. Das vorhandene Railway-Volume muss die Datenbank weiterhin erhalten.

## Durchgeführte Prüfungen

- Python-Kompilierung der vier geänderten Backend-Dateien erfolgreich.
- TypeScript-Prüfung ohne Fehler erfolgreich.
- Next.js-Produktionsbuild mit der vorhandenen Node-18-Toolchain erfolgreich;
  allgemeine bestehende Lint-Warnungen bleiben bestehen.
- Deutsch-/Englisch-Wörterbuch aus Autoren-Batch 041 erzeugt.
- `git diff --check` erfolgreich.
- Serverbindung, Validierung, Nachrichtenbesitz, Seitenbudget und Ereignisanbindung
  im Code durchgesehen.

Es wurden keine Testsuiten hinzugefügt oder ausgeführt. Keine Browserprüfung oder
Live-Discord-Veröffentlichung durchgeführt. Das responsive Layout ist im Code
umgesetzt, aber nicht auf echten Geräten bestätigt.

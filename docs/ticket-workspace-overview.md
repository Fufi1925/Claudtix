# Tickets gemeinsam einrichten

Der Ticket-Tab verwendet eine gemeinsame Arbeitsansicht anstelle der bisherigen
Untertabs. Vorhandene Panel-, Kategorie- und Servereinstellungen werden über
dieselben APIs gespeichert; Discord-Tickets benötigen keine Datenmigration.

## Einstieg und Auswahl

- Das erste vorhandene Panel wird beim Laden direkt geöffnet. Ohne Panel führt
  die leere Ansicht durch den Einstieg **Erstes Panel erstellen**.
- Die Auswahl **Panels und Kategorien** bleibt auf großen Bildschirmen neben dem
  Editor stehen. Sie zeigt alle Panels mit ihren Kategorien, aktuelle Auswahl
  und Aktivitätsmarkierungen. Die Suche findet Panel- und Kategorienamen.
- Auf Bildschirmen bis 1200 Pixel Breite steht dieselbe Auswahl eingeklappt über
  dem Editor. Sie lässt sich per Button öffnen; eine bestätigte Auswahl klappt
  sie wieder zu. Abgebrochene Wechsel wegen ungespeicherter Änderungen lassen
  die Auswahl offen.
- **Neues Panel** ist aus der Übersicht erreichbar. **Kategorie erstellen**
  steht im Panelkopf und im Bereich **Kategorien**. Beim Erstellen eines neuen
  Panels wird die vorherige Kategorieauswahl zurückgesetzt.

## Alle Bereiche an einem Ort

Oben stehen Anzahl der Panels, Kategorien und offenen Tickets. Der Editor
zeigt klar, ob eine Panel-Vorgabe oder eine Kategorie bearbeitet wird. Titel,
Kanal, Speicherstatus und Veröffentlichungsstatus bleiben direkt erreichbar.

Die Bereichsübersicht öffnet die gewünschte Einstellung und scrollt dorthin.
Mehrere Bereiche können gleichzeitig geöffnet bleiben. **Alle öffnen** zeigt
sämtliche für die aktuelle Auswahl verfügbaren Einstellungen; **Alle schließen**
belässt die kompakten Zusammenfassungen. Eingaben bleiben beim Zuklappen im
Formularzustand erhalten. Reduzierte Bewegung wird beim Scrollen beachtet.

Panel-Bereiche:

1. **Basis und Rechte**: Teamrollen, Ticketlimits, Kanalnamen, Teilnehmer,
   Schließrechte und Darstellung der Kategorienauswahl.
2. **Kategorien**: Karten mit Aktivstatus, offenen Tickets, Hinweis auf gewählte
   oder fehlende Discord-Kategorie, Teamrollen und Nutzerauswahl. **Bearbeiten**
   und **Nutzerauswahl** öffnen direkt die passende Kategorie.
3. **Nutzerauswahl**: Panel-Vorgabe für Beschwerde-Tickets. Kategorien können
   diese Vorgabe übernehmen oder ausdrücklich ein-/ausschalten.
4. **Nachrichten und Bilder**: Panel-Nachricht, Eröffnungstext, Bilder,
   Eröffnungsformular und die vorhandene Vorschau.
5. **Öffnungszeiten**: Zeitzone und Zeitfenster.
6. **Textbausteine**, **Bewertungen**, **Automationen** und **Übernahme**.
7. **Protokolle und Archiv**: serverweite Rollen, Protokollkanal,
   Archiv-Kategorie und Transkriptvorgabe.
8. **Benachrichtigungen**: der vorhandene DM-Editor, jetzt als eigener Bereich
   statt unter Protokolle. Diese Einstellungen speichern weiterhin sofort;
   die Bereichszusammenfassung weist darauf hin.

In einer Kategorie erscheinen ihre eigenen Bereiche **Basis und Rechte**,
**Nutzerauswahl**, **Nachrichten und Bilder**, **Eröffnungsformular**,
**Schließformular**, **Bewertungsformular** und **Automationen**. Eigene
Eröffnungsformulare behalten ihre Premium-Beschränkung und zeigen diese auch
direkt am Schalter. Vorhandene Vererbung, Grenzen und Validierung bleiben bestehen.

## Speichern und Veröffentlichen

**Änderungen speichern** steht im Editor-Kopf und in der vorhandenen
Speicherleiste. Gespeichert wird die aktuelle Panel- oder Kategorieauswahl,
einschließlich eventuell bearbeiteter serverweiter Protokollvorgaben. Der
Wechsel zu einer anderen Auswahl fragt bei ungespeicherten Eingaben weiterhin
nach dem Verwerfen. Gleichzeitige Aktionen werden abgefangen.

**Panel senden** bleibt eine getrennte Aktion. Vorher Änderungen speichern,
einen Kanal wählen und mindestens eine Kategorie erstellen. Nach dem Senden
wird der Veröffentlichungsstatus neu eingelesen. Bereits veröffentlichte Panels
bieten **In Discord öffnen**. Eine vorhandene Veröffentlichung ist kein Nachweis,
dass alle Kategorie-Rechte oder Discord-Berechtigungen korrekt eingerichtet sind.

Löschen benötigt weiterhin die bestehende ausdrückliche Bestätigung. Nach dem
Löschen eines Panels wird das nächste vorhandene Panel ausgewählt. Unterschiedliche
Server erhalten getrennte Komponenteninstanzen, damit kein Editorzustand aus dem
vorherigen Server angezeigt wird.

## Gestaltung und Sprache

Die Ansicht verwendet die vorhandenen CloudTIX-Flächen, ruhige Rahmen und die
grüne Akzentfarbe `#83c8a1`. Keine zusätzlichen Glow-Effekte. Geöffnete Bereiche
nutzen die volle Editorbreite, geschlossene Bereiche stehen auf größeren
Bildschirmen als kompakte Karten nebeneinander. Kleine Ansichten verwenden eine
Spalte. Lange eigene Namen dürfen umbrechen und werden nicht übersetzt.

Neue Texte sind über Übersetzungsbatch 050 auf Deutsch und Englisch verfügbar.
Die bestehende Ticket-KI bleibt als eigener Bereich mit ihren bisherigen
Verfügbarkeits- und Zugriffsvoraussetzungen erhalten.

## Prüfung

TypeScript-Prüfung, Next.js-Produktionsbuild und `git diff --check` erfolgreich.
Vorhandene Lint-Warnungen bleiben bestehen. Keine Testsuiten, Browser- oder
Live-Discord-Prüfungen wurden für diesen Umbau ausgeführt.

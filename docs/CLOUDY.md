# Cloudy

Cloudy ist eine kleine weiße Begleitwolke auf der Website. Sie erscheint ab
1024 Pixeln Fensterbreite auf Geräten mit präzisem Zeiger und Hover-Unterstützung.
Auf Mobilgeräten erscheint die schwebende Figur nicht.

## Benutzung

- Die Augen folgen dem Mauszeiger. Cloudy schwebt und atmet dauerhaft leicht,
  blinzelt selbstständig und sucht in kurzen Abständen einen anderen freien
  Platz oberhalb einer sichtbaren Karte oder in der freien Luft daneben. Im
  normalen Betrieb bleibt sie etwa drei Sekunden an einem Platz (2,7–3,3
  Sekunden ab Ankunft), bevor der nächste Flug beginnt.
- Der erste Klick stellt Cloudy vor. Weitere Klicks zeigen Herzen, ein fröhliches
  Gesicht und eine kurze Schüttelbewegung. Herzen und kleine Glitzerpunkte
  erscheinen gestaffelt, steigen auf und blenden vollständig aus. Die
  Effektgruppe wird nach 2,2 Sekunden entfernt; erneutes Klicken ersetzt die
  laufende Gruppe und startet die Freude neu. Die Texte folgen der gewählten
  Website-Sprache (Deutsch oder Englisch).
- Beim ersten Dashboard-Besuch eines angemeldeten Kontos folgt eine Einführung
  mit unscharfem Hintergrund. Cloudy erklärt die tatsächlich sichtbare
  Navigation, die Serverauswahl, Premium und das Kontomenü. Die Einführung kann
  übersprungen, mit Escape geschlossen oder schrittweise durchlaufen werden.
- Unter **Konto → Einstellungen → Cloudy** lassen sich die Figur ausblenden
  und die Dashboard-Einführung erneut starten. Auch die Sprechblase enthält
  für angemeldete Nutzer den Einstieg zum erneuten Rundgang.
- Sichtbarkeit und abgeschlossene Einführung werden am Konto gespeichert.
  Ein lokaler Cache überbrückt Verbindungsfehler; ausstehende Bestätigungen der
  Einführung werden beim nächsten Laden, Wiederverbinden oder Sichtbarwerden
  des Tabs erneut übertragen.

## Aufbau

- `dashboard/components/cloudy/`: Provider, animierte SVG-Figur, Szene,
  Einführung, Kontoeinstellung und Styles. Die Szene wird erst auf passenden
  Desktop-Geräten dynamisch geladen und als Portal unter `document.body`
  gerendert. Ein einziger, dauerhaft vorhandener Portal-Platz mit exklusivem
  Besitzer verhindert parallel eingebundene Figuren. Die Styles werden im
  Root-Layout geladen und bleiben bei Seitenwechseln verfügbar. Karten können
  die Wolke dadurch nicht abschneiden. Wolkenkörper und Augen bleiben beim
  Streicheln dieselben DOM-Elemente; die Stimmung ändert nur ihre Darstellung.
- `dashboard/lib/cloudy.ts`: sichtbare Oberflächen, Hindernisse, freie Plätze
  und kollisionsfreie Flugwege. Explizite Oberflächen können mit
  `data-cloudy-perch` gekennzeichnet werden. Landepunkte liegen oberhalb der
  Kartenkante, nicht innerhalb einer Karte. Wenn kein freier Platz vorhanden
  ist, wartet Cloudy ausgeblendet auf eine Layoutänderung. Wenn ein anderer
  Platz nur durch eine Karte erreichbar wäre, bleibt sie an ihrem bisherigen
  Platz. Mehrere Landepunkte je Karte, kurze Flüge durch freie Luft und
  zusätzliche Umgehungswege geben ihr auch bei wenigen Karten Bewegungsspielraum.
- Freie Luftziele und Kartenplätze werden gemeinsam nach Entfernung und
  Abwechslung ausgewählt. Kürzlich besuchte Plätze werden seltener gewählt.
  Freie Strecken erhalten sanfte Bögen, Richtungswechsel abgerundete Ecken.
  Die Kurven werden vor dem Flug auf Hindernisse geprüft; bei engem Platz
  bleibt der ursprüngliche sichere Weg erhalten. Flugneigung, Atmen und eine
  kurze weiche Ankunft ergänzen die Bewegung. Größere Sicherheitsränder
  berücksichtigen die Neigung und Körperanimation.
- Hover hält große Flüge kurz für 1,3 Sekunden an. Tastaturfokus, offene
  Sprechblasen und Dialoge erhalten eine längere Interaktionspause. Die
  Freudensprechblase schließt automatisch nach 2,4 Sekunden, die erste
  Vorstellung nach fünf Sekunden. Nach erfolgloser Zielsuche wird bereits
  nach 0,8–1,2 Sekunden erneut gesucht. Scrollen, Fensteränderungen und Layoutänderungen aktualisieren die
  Landeposition; Mausbewegungen lösen keine Layoutsuche aus. Ein normaler
  Mausklick hält die Bewegung nicht dauerhaft an. Layoutänderungen brechen
  einen laufenden Flug nur ab, wenn der Platz unsicher wird. Flugpositionen
  werden gegen die aktuell gemessenen Hindernisse geprüft.
- Die Pupillen werden über SVG-Koordinaten mit dem echten sichtbaren Gesicht
  als Bezugspunkt bewegt. Ereignisse werden auch vor dem Abfangen durch
  andere Bedienelemente erfasst. Animierte SVG-Filter und der Austausch des
  Wolkenkörpers beim Klicken entfallen, um zurückbleibende Zeichenspuren zu
  vermeiden.
- Die Einführung nutzt `data-cloudy-tour` an vorhandenen Navigationselementen.
  Sie stellt keine zusätzlichen Berechtigungen bereit. Der Fokus bleibt im
  Dialog und kehrt beim Schließen zurück. Andere Hinweise warten bis nach der
  Einführung; bereits offene Dialoge haben Vorrang.
- Bei `prefers-reduced-motion` entfallen große Flug- und
  Schüttelanimationen. Sehr sanftes Schweben, Atmen und Blinzeln bleiben
  erhalten. Herzen und Glitzerpunkte erhalten eine ruhige, endliche
  Ein- und Ausblendung. Die Rückmeldung bleibt als Gesicht und Sprechblase sichtbar.
  Versteckte Browser-Tabs pausieren die Szene.

## Speicherung und Zugriff

`GET/PATCH /api/bot/bot/account/{user_id}/companion` wird im Dashboard nur für
die ID der angemeldeten Sitzung freigegeben. Der Bot speichert
`cloudy_enabled` und `cloudy_intro_version` in `db/account_preferences.db`.
Bestehende Datenbanken erhalten die beiden Spalten additiv. Andere
Kontoeinstellungen bleiben erhalten. Datenexport und Kontolöschung erfassen
die Cloudy-Einstellungen zusammen mit der bestehenden Kontopräferenzzeile.

Der Client darf `enabled` und `complete_intro` als Wahrheitswerte senden.
Die Version der Einführung wird auf dem Server festgelegt; der Client kann
keine beliebige Versionsnummer schreiben.

## Durchgeführte Prüfungen

Produktionsbuild des Dashboards (einschließlich TypeScript-Prüfung). Die Darstellung und
Interaktionen im Browser sowie der Live-Deploy wurden nicht geprüft.

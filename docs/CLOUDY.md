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

## Weitere Reaktionen

- Beim kurzen Überfahren mit der Maus legt Cloudy neugierig den Kopf schräg.
  Die Flugpause dauert ungefähr 1,3 Sekunden; Tastaturfokus hält sie länger an.
- Beim Wechsel auf eine andere Website-Seite winkt Cloudy kurz, sofern gerade
  keine Einführung oder ein Dialog Vorrang hat.
- Nach 35 Sekunden ohne Eingabe kann Cloudy zwei Sekunden gähnen
  und anschließend sechs Sekunden dösen. Mausbewegung, Klick, Tastatureingabe
  oder Scrollen wecken sie mit einem kurzen Winken. Eine weitere Schlafreaktion
  kann frühestens 60 Sekunden nach der vorherigen beginnen.
- Auf schnelle Mausbewegungen reagiert sie verspielt. Diese Reaktion kann
  höchstens einmal innerhalb von acht Sekunden ausgelöst werden.
- Ein Doppelklick auf Cloudy startet einen kleinen Trick. Mit Tastaturfokus
  funktionieren auch **T** oder **Umschalt + Enter**. Bei ausreichend freiem
  Platz fliegt sie einen Kreis oder macht einen Rückwärtssalto; bei wenig Platz
  winkt sie. Solche kleinen Kunststücke können auch gelegentlich von selbst
  auftreten. Sie verwenden weiterhin dieselbe Wolkenfigur.
- Nach dem erfolgreichen Speichern unterstützter Dashboard-Einstellungen
  freut Cloudy sich mit Herzen und einem stolzen Gesicht. Diese Rückmeldung
  öffnet keine neue Sprechblase und verschickt keine Nachricht.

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
  und Flugwege. Explizite Oberflächen können mit `data-cloudy-perch`
  gekennzeichnet werden. Landepunkte werden streng gegen Karten, Texte und
  Bedienelemente geprüft: Cloudy landet oberhalb der Kartenkante und nicht
  innerhalb einer Karte. Für Flüge wird eine getrennte Liste
  `flightObstacles` verwendet. Im Vordergrund darf sie über Karten und Text
  hinwegfliegen; Navigation, Menüs und einzelne Bedienelemente bleiben
  geschützt. Eine Karte blockiert dadurch nicht den Weg durch die ganze Seite.
- Nur die erste Platzierung der bisher unsichtbaren Figur erfolgt sofort.
  Scrollen, Fensteränderungen und Layoutänderungen führen zu einem animierten
  Weg zum neuen sicheren Platz. Wird eine vorhandene Landefläche ungültig,
  kann Cloudy zunächst frei schweben. Sie wird bei einer erfolglosen Zielsuche
  nicht ausgeblendet und danach erneut eingeblendet. Wenn kein Weg vorhanden
  ist, bleibt sie sichtbar am bisherigen Ort.
- Freie Luftziele und Kartenplätze werden gemeinsam nach Entfernung und
  Abwechslung ausgewählt; auch weiter entfernte Plätze werden berücksichtigt.
  Kürzlich besuchte Plätze werden seltener gewählt. Direkte und einfache
  Umgehungswege werden zuerst geprüft. Falls nötig, sucht ein begrenztes
  A*-Verfahren auf einem Hindernisraster einen Weg durch freie Bereiche.
  Das Raster wird bei mehreren Zielversuchen derselben Suche wiederverwendet.
  Freie Strecken erhalten sanfte Bögen, Richtungswechsel abgerundete Ecken.
  Die Kurven werden vor dem Flug auf Hindernisse geprüft; bei engem Platz
  bleibt der ursprüngliche sichere Weg erhalten. Flugneigung, Atmen und eine
  kurze weiche Ankunft ergänzen die Bewegung. Größere Sicherheitsränder
  berücksichtigen die Neigung und Körperanimation. Kreise und Rückwärtssaltos
  werden nur angeboten, wenn der benötigte Raum frei ist.
- Hover hält große Flüge kurz für 1,3 Sekunden an. Tastaturfokus, offene
  Sprechblasen und Dialoge erhalten eine längere Interaktionspause. Die
  Freudensprechblase schließt automatisch nach 2,4 Sekunden, die erste
  Vorstellung nach fünf Sekunden. Nach erfolgloser Zielsuche wird bereits
  nach 0,8–1,2 Sekunden erneut gesucht. Scrollen, Fensteränderungen und
  Layoutänderungen aktualisieren die Landeposition; Mausbewegungen lösen
  keine Layoutsuche aus. Ein normaler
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
- Bei `prefers-reduced-motion` werden im normalen Betrieb nur kurze Flugziele
  mit 24–100 Pixeln Abstand ausgewählt; Flüge werden langsamer ausgeführt.
  Kreise, Rückwärtssaltos und die Reaktion auf schnelle Mausbewegungen
  entfallen. Sehr sanftes Schweben, Atmen und Blinzeln bleiben erhalten.
  Herzen und Glitzerpunkte erhalten eine ruhige, endliche Ein- und
  Ausblendung. Die Rückmeldung bleibt als Gesicht und Sprechblase sichtbar.
  Versteckte Browser-Tabs pausieren die Szene.

## Rückmeldung nach dem Speichern

`dashboard/lib/cloudy-events.ts` enthält eine ausdrückliche Liste unterstützter
Speicherrouten für Server-, Admin- und Kontoeinstellungen. Der API-Client löst
`cloudtix:cloudy-settings-saved` erst nach einer erfolgreichen und vollständig
gelesenen Antwort aus. Vorschauen, Chat, Testaktionen, Moderationsaktionen und
Zahlungsvorgänge gehören nicht zur Rückmeldung; Cloudys eigene Einstellungen
sind ebenfalls ausgeschlossen.

Das lokale Ereignis enthält ausschließlich den Bereich `guild`, `admin` oder
`account`, keine IDs, URLs oder gespeicherten Werte. Cloudy zeigt die Freude nur
im Dashboard und fasst kurz aufeinanderfolgende Rückmeldungen zusammen. Ein
Fehler der dekorativen Animation darf einen erfolgreichen Speichervorgang
nicht als API-Fehler erscheinen lassen.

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

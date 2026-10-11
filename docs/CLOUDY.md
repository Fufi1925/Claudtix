# Cloudy

Cloudy ist eine kleine weiße Begleitwolke auf der Website für PC, Handy und
Tablet. Ab 240 Pixeln Fensterbreite kann sie erscheinen. Unter 768 Pixeln
oder bei einem groben Zeiger (Touch-Geräte) erhält sie eine kompakte Darstellung
von 72 × 54 Pixeln; am PC bleibt sie 96 × 72 Pixel groß.

## Benutzung

- Die Augen folgen dem Mauszeiger oder dem Finger bei Berührungen. Nach dem
  Loslassen schauen sie nach 1,8 Sekunden wieder geradeaus. Cloudy schwebt und atmet dauerhaft leicht,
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
- Auf Touch-Geräten funktioniert Streicheln durch einmaliges Tippen; zweimaliges
  Tippen innerhalb von 330 Millisekunden startet einen Trick. In der Sprechblase
  gibt es außerdem einen Rückwärtssalto-Knopf. Scrollgesten auf der Figur werden
  nicht als Streicheln gewertet; nachfolgende simulierte Mausklicks lösen die
  Aktion nicht erneut aus. Cloudy wird weiterhin nur einmal gerendert.
- Beim ersten Dashboard-Besuch eines angemeldeten Kontos folgt eine Einführung
  mit unscharfem Hintergrund. Bis zu zehn kurze Schritte erklären die
  tatsächlich sichtbaren Bereiche: je nach Seite Serverauswahl, Suche,
  Überblick, Module, Tickets, Sicherheit, Speichern, Premium und Konto.
  Hinzu kommen Cloudys Vorstellung und Bedienung. Schrittnummern, eine kurze
  Funktionsliste und anklickbare Fortschrittspunkte erleichtern die Orientierung.
  Mit **← / →** oder den Knöpfen geht es zurück und weiter; **Escape** beendet
  die Einführung. Über die Punkte lässt sich direkt zu einem Schritt springen.
- Auf Handys erklärt die Einführung die Touch-Bedienung und den sichtbaren
  Menüknopf statt der ausgeblendeten Desktop-Seitenleiste. Sie erscheint als
  kompakte Sprechblase am unteren Bildschirmrand. Lange Erklärungen lassen sich
  darin scrollen, während Weiter und Zurück sichtbar bleiben. Die
  wichtigsten Knöpfe haben mindestens 44 Pixel Höhe; die Schrittflächen sind
  vergrößert und umbrechbar. Cloudy schwebt oberhalb der Einführung.
- Unter **Konto → Einstellungen → Cloudy** lassen sich die Figur ausblenden
  und die Dashboard-Einführung erneut starten. Auch die Sprechblase enthält
  für angemeldete Nutzer den Einstieg zum erneuten Rundgang.
- Sichtbarkeit und abgeschlossene Einführung werden am Konto gespeichert.
  Ein lokaler Cache überbrückt Verbindungsfehler; ausstehende Bestätigungen der
  Einführung werden beim nächsten Laden, Wiederverbinden oder Sichtbarwerden
  des Tabs erneut übertragen.
- Die gleiche Konto-Einstellung gilt auf allen Geräten. Drehen, Zoomen und
  Änderungen des sichtbaren Bildschirmbereichs werden berücksichtigt, ebenso
  die sicheren Bildschirmränder. Kleine Bildschirmgrößen verwenden engere
  Suchabstände für freie Ruheplätze und kleinere Flugkreise. Bei einer erkannten
  offenen Bildschirmtastatur in einem Textfeld pausiert Cloudy und blendet sich
  aus. Nach dem Schließen kann sie wieder weiterfliegen. Sprechblasen bleiben
  im sichtbaren Bildschirm und folgen außerhalb der Einführung weiterhin der Figur.

## Weitere Reaktionen

- Beim kurzen Überfahren mit der Maus legt Cloudy neugierig den Kopf schräg.
  Die Kopfneigung dauert 1,8 Sekunden, die Flugpause ungefähr 1,3 Sekunden;
  Tastaturfokus hält sie länger an. Ein laufender Kreis oder Rückwärtssalto
  wird für diese Reaktion nicht unterbrochen.
- Beim Wechsel auf eine andere Website-Seite winkt Cloudy kurz, sofern gerade
  keine Einführung oder ein Dialog Vorrang hat. Das gilt auch für Tabs, die
  den URL-Hash mit `replaceState` wechseln. Falls sie gerade beschäftigt ist,
  wartet die Begrüßung auf einen passenden Moment.
- Nach 18 Sekunden ohne Eingabe kann Cloudy 1,6 Sekunden gähnen
  und anschließend acht Sekunden dösen. Mausbewegung, Klick, Tastatureingabe
  oder Scrollen wecken sie mit einem kurzen Winken. Eine weitere Schlafreaktion
  kann frühestens 30 Sekunden nach der vorherigen beginnen.
- Auf schnelle Mausbewegungen reagiert sie verspielt. Diese Reaktion kann
  höchstens einmal innerhalb von acht Sekunden ausgelöst werden.
- Ein Doppelklick auf Cloudy startet einen kleinen Trick. **K** löst auf der
  Seite einen Rückwärtssalto aus, solange gerade keine Formular- oder
  Texteingabe aktiv ist. Mit Tastaturfokus auf Cloudy funktionieren zusätzlich
  **T** oder **Umschalt + Enter** für einen Trick. Bei ausreichend freiem Platz
  fliegt sie einen ungefähr zwei Sekunden langen Kreis oder macht einen
  1,4 Sekunden langen Rückwärtssalto; bei wenig Platz winkt sie. Gelegentlich
  versucht sie selbst einen Trick, mit zufälligen Abständen von 8,5–15 Sekunden
  und zusätzlicher Rücksicht auf laufende Aktionen. Die Figur bleibt dieselbe.
- Ist die aktuelle Ruheposition für den mit **K** gewünschten Salto zu eng,
  sucht Cloudy einen erreichbaren freien Platz und fliegt vor dem Salto dorthin.
  Während sie gerade über Text unterwegs ist, kann die Anforderung bis zu acht
  Sekunden ausstehen; alle 400 Millisekunden wird auf einen geeigneten Moment
  geprüft. Findet sie keinen passenden Salto-Platz, winkt sie und erklärt den
  Platzbedarf kurz in einer Sprechblase.
- Nach dem erfolgreichen Speichern unterstützter Dashboard-Einstellungen
  freut Cloudy sich mit Herzen, einem stolzen Gesicht und einer kurzen
  Sprechblase. Bei erkannten Aktivierungsänderungen nennt sie die betreffende
  Funktion; nach dem Deaktivieren schaut sie kurz traurig. Die Blase schließt
  normalerweise nach 3,2–4,2 Sekunden, bleibt beim Überfahren zum Lesen länger
  offen und folgt Cloudy während des Flugs. Es wird keine Nachricht verschickt.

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
  geschützt. Für das freie Schweben berücksichtigt `restObstacles` zusätzlich
  tatsächlich sichtbare wichtige Textzeilen. Freie Flächen vor einer Karte
  können damit als Luftziel dienen, ohne auf ihrer Fläche zu landen oder
  über einem Bedienelement oder wichtigen Text stehen zu bleiben.
- Nur die erste Platzierung der bisher unsichtbaren Figur erfolgt sofort.
  Scrollen, Fensteränderungen und Layoutänderungen führen zu einem animierten
  Weg zum neuen sicheren Platz. Wird eine vorhandene Landefläche ungültig,
  sucht Cloudy einen freien Ruheplatz. Solange ihr bisheriger Platz sicher ist,
  kann sie dort auf einen erreichbaren neuen Platz warten. Nach Textänderungen
  oder einem Flugabbruch wird erneut ein freies Luftziel gesucht. Ist kein
  Ruheplatz erreichbar, versucht sie zunächst weiter über Text hinwegzufliegen.
  Blockieren auch Steuerelemente alle gefundenen Flugwege, blendet sie sich an
  der aktuellen Position aus und wartet auf eine Layoutänderung. Später beginnt
  sie den nächsten Flug von dieser Position; sie wird nicht unsichtbar an
  einen anderen Ort versetzt.
- Freie Luftziele und Kartenplätze werden gemeinsam nach Entfernung und
  Abwechslung ausgewählt; auch weiter entfernte Plätze werden berücksichtigt.
  Kürzlich besuchte Plätze werden seltener gewählt. Direkte und einfache
  Umgehungswege werden zuerst geprüft. Falls nötig, sucht ein begrenztes
  A\*-Verfahren auf einem Hindernisraster einen Weg durch freie Bereiche.
  Das Raster wird bei mehreren Zielversuchen derselben Suche wiederverwendet.
  Freie Strecken erhalten sanfte Bögen, Richtungswechsel abgerundete Ecken.
  Die Kurven werden vor dem Flug auf Hindernisse geprüft; bei engem Platz
  bleibt der ursprüngliche sichere Weg erhalten. Flugneigung, Atmen und eine
  kurze weiche Ankunft ergänzen die Bewegung. Größere Sicherheitsränder
  berücksichtigen die Neigung und Körperanimation. Kreise und Rückwärtssaltos
  werden nur angeboten, wenn der benötigte Raum frei ist. Normale Flüge dauern
  je nach Strecke ungefähr 0,7–2,8 Sekunden; ihre Dauer wird mit 2,25
  Millisekunden pro Pixel berechnet und auf diese Grenzen beschränkt.
- Hover hält große Flüge kurz für 1,3 Sekunden an. Tastaturfokus, das Überfahren
  einer Sprechblase zum Lesen und Dialoge erhalten eine längere Interaktionspause.
  Eine offene Sprechblase allein hält normale Flüge nicht an. Die
  Freudensprechblase schließt automatisch nach 2,4 Sekunden, die erste
  Vorstellung nach fünf Sekunden. Nach erfolgloser Zielsuche wird bereits
  nach 0,8–1,2 Sekunden erneut gesucht. Scrollen, Fensteränderungen und
  Layoutänderungen aktualisieren die Landeposition; Mausbewegungen lösen
  keine Layoutsuche aus. Durch Scrollereignisse ausgelöste Text- und
  Hindernismessungen erfolgen höchstens zehnmal pro Sekunde.
  Ein normaler Mausklick hält die Bewegung nicht
  dauerhaft an. Layoutänderungen brechen
  einen laufenden Flug nur ab, wenn der Platz unsicher wird. Flugpositionen
  werden gegen die aktuell gemessenen Hindernisse geprüft.
- Sprechblasen werden beim Flug unmittelbar über DOM-Koordinaten mitbewegt.
  Ihre Größe wird nach Inhalts- oder Layoutänderungen zwischengespeichert;
  jedes Flugbild benötigt dadurch weder eine neue Größenmessung noch einen
  React-State-Wechsel. Seiten- und Hash-Wechsel werden einschließlich
  `replaceState` in kurzen Abständen erkannt.
- Die Pupillen werden über SVG-Koordinaten mit dem echten sichtbaren Gesicht
  als Bezugspunkt bewegt. Ereignisse werden auch vor dem Abfangen durch
  andere Bedienelemente erfasst. Animierte SVG-Filter und der Austausch des
  Wolkenkörpers beim Klicken entfallen, um zurückbleibende Zeichenspuren zu
  vermeiden.
- `dashboard/lib/cloudy-tour.ts` baut den Rundgang aus vorhandenen kleinen
  Navigationselementen, Karten und Knöpfen auf. Die Sichtbarkeitsprüfung
  berücksichtigt ausgeblendete Vorfahren und abgeschnittene Bereiche in
  Scrollcontainern. `data-cloudy-tour` kennzeichnet zusätzliche vorhandene Ziele.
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

Das lokale Ereignis enthält den Bereich `guild`, `admin` oder `account` und
gegebenenfalls einen festgelegten Funktionsnamen sowie den Wahrheitswert für
aktiviert/deaktiviert. Es enthält keine IDs, URLs oder eingesendeten Inhalte.
Erfolgreiche GET-Antworten initialisieren einen begrenzten Browser-Cache mit
höchstens 400 Ein/Aus-Werten. Gleich gebliebene Zustände erzeugen gewöhnliches
Speicherfeedback; Änderungen erzeugen die passende Aktivierungs- oder
Deaktivierungsreaktion. Ist der vorherige Zustand noch unbekannt, bezieht sich
die erste Rückmeldung auf den erfolgreich gespeicherten Zustand. Veraltete
GET-Antworten überschreiben den Cache nach Schreibanfragen nicht.

Beim Aktivieren von Anti-Nuke lautet die Rückmeldung, dass der Server jetzt
besser geschützt ist. Einzelne Schutzaktionen werden dabei nicht als
Aktivierung des ganzen Anti-Nuke-Systems behandelt. Es wird keine vollständige
Sicherheit zugesagt. Gemischte Sammeländerungen erhalten gewöhnliches
Speicherfeedback.

Cloudy zeigt diese Rückmeldungen im Dashboard und fasst kurz aufeinanderfolgende
gleiche Rückmeldungen zusammen. Während einer Einführung oder eines Dialogs
wartet die letzte Rückmeldung auf die Fortsetzung der Szene. Ein Fehler der
dekorativen Animation darf einen erfolgreichen Speichervorgang nicht als
API-Fehler erscheinen lassen.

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

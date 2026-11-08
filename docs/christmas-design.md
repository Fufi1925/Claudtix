# Normal und Weihnachten

Der Schalter unten links bietet **Normal** (Haus) und **Weihnachten**
(Weihnachtsmütze). Dieselbe Auswahl bleibt unter **Mein Konto → Persönliche
Einstellungen → Website-Design** verfügbar. Beide Stellen wirken sofort auf
Website und alle Dashboards; zusätzliches Speichern ist nicht nötig.

Der Eckschalter misst sichtbare Bedienelemente, Text, Sidebar, Speicherleisten
und feste Overlays. Er weicht nach oben oder rechts aus, berücksichtigt den
sichtbaren Viewport sowie den unteren Geräte-Sicherheitsabstand und wird bei
Dialogen, Cloudy-Touren oder fehlendem freien Platz ausgeblendet. Cloudys
bestehende Hinderniserkennung berücksichtigt ihn ebenfalls. Dekoration nimmt
keinen Fokus und keine Maus-/Touch-Ereignisse an.

Normal bleibt der Standard und behält das zuvor wiederhergestellte Design.
Die Auswahl wird **pro tatsächlicher Nutzer-ID in diesem Browser** gespeichert;
eine geräteübergreifende Synchronisierung wird nicht behauptet. Gäste haben
eine eigene lokale Auswahl. Kontowechsel übernehmen weder fremde noch
Gast-Einstellungen. Gleichzeitige Tabs desselben Kontos synchronisieren über
das Storage-Ereignis. Gesperrter Browserspeicher wird angezeigt; die Auswahl
bleibt dann für den Besuch aktiv. Kein Premium und keine automatische
Umschaltung des Website-Designs nach Datum.

## Farben und Schnee

Die grüne Weihnachts-Palette wurde durch Schwarz, neutrale Grautöne, Weiß und
zurückhaltende warme Akzente ersetzt. Hell/Dunkel bleiben unabhängig bedienbar;
das fest monochrome Dashboard und die dunkle Homepage behalten ihre Vorgaben.

Ein dekoratives Canvas erzeugt je nach Fensterbreite ungefähr 1,3 bis 3,5
Flocken pro Sekunde mit standardmäßig 30 bis 55 CSS-Pixeln pro Sekunde. Unter
**Nutzereinstellungen → Website-Design → Weihnachten → Fallgeschwindigkeit**
steuert ein Regler die Fallgeschwindigkeit von 50 bis 200 Prozent in Schritten
von zehn Prozent. 100 Prozent entspricht dem bisherigen Tempo. Die Auswahl
wirkt sofort auf bereits fallende Flocken, ohne die Szene oder angesammelten
Schnee zurückzusetzen. Sie wird wie das Design pro Konto in diesem Browser
gespeichert und zwischen Tabs desselben Kontos synchronisiert. Alte
Einstellungen ohne Geschwindigkeitswert verwenden weiterhin 100 Prozent.
Der Regler beeinflusst weder die Flockenerzeugung noch Cloudys Schüttelzeit,
Schwerkraft oder eine bewusst gesetzte Pause. Höchstens 90 Flocken
und 84 fallende Körner existieren gleichzeitig. Sichtbare Navigationsleisten
starten mit unregelmäßigen kleinen Schneehügeln; nachfolgende Vordergrundflocken
können sich darauf sammeln. Hintergrundflocken passieren die Navbar, damit auch
die darunterliegenden Karten Schnee erhalten. Kartenschnee entsteht erst bei
einer tatsächlichen Kollision. Grenzen: Karten sieben, Navbar elf, Cloudy fünf
CSS-Pixel. Schnee bleibt oberhalb der Beschriftungen.

Cloudys Schnee folgt der oberen Hüllkurve ihrer tatsächlich transformierten
SVG-Kontur einschließlich Weihnachtsmütze. Beim Fliegen lösen sich Körner
vorwiegend hinten und fallen mit Schwerkraft weiter. Starkes Kippen oder ein
Positionssprung löst die ganze vorhandene Schicht; entfernte Figuren lassen
ihren Schnee ebenfalls fallen. Die Körner können auf tieferen Karten landen.
Nach sechs gelandeten Flocken schüttelt sich Cloudy mit einer kurzen Dreh- und
Stauchbewegung, frühestens alle 20 Sekunden. Die Reaktion ersetzt weder ihre
Touren noch ihre bestehenden Bewegungsabläufe.

„Schneefall pausieren“, versteckte Tabs und bewusst pausierte Seiten stoppen
die Simulation. Beim Fortsetzen wird keine verstrichene Zeit nachgeholt.
Desktop bleibt entsprechend der bestehenden Bewegungsregel animiert; kleine
Touch-Geräte mit reduzierter Systembewegung erhalten die ruhige Variante.
Zurück auf Normal entfernt Canvas, Listener und Schnee-Animationen vollständig.

Popovers, Dialoge und nutzereigene Discord-Nachrichtenvorschauen sind keine
Schnee-Ablageflächen. Geeignete Karten können `data-snow-surface` tragen;
`data-snow-exclude` schließt Flächen aus. `data-snow-navbar` kennzeichnet weitere
Navigationsleisten. `data-snow-shape` markiert Cloudys Körper und Hutkontur.

## Cloudys Weihnachtsmütze

Auf ausdrücklichen Nutzerwunsch trägt Cloudy in **beiden Website-Designs**
durchgehend die Weihnachtsmütze. Die Sonderregel gilt ab 8. November 2026 bis
**27. Dezember 2026, 00:00 Uhr Europe/Berlin**. Vorherige Hutwahlen werden beim
nächsten Laden des jeweiligen Kontos lokal zurückgesetzt und über die vorhandene
API gespeichert. Das ist keine Massenänderung inaktiver Konten in der Datenbank.
Bei Verbindungsfehlern greift die bestehende lokale Warteschlange. Kleidung,
Schleife und Brille bleiben erhalten. Die vorhandene API erhält den kompatiblen
Wert `hat: none`; die Weihnachtsmütze wird während der Sonderregel unabhängig
davon gezeichnet. Ein neuer Backend-Hutwert ist nicht erforderlich.

Die Hut-Auswahl ist unscharf und nicht bedienbar. Darüber steht „Weihnachtsmütze
– Nach Weihnachten wieder änderbar.“ beziehungsweise die englische Fassung.
Kleidung und Extras bleiben bedienbar. Die normale nächtliche Schlafmütze wird
in dieser Zeit nicht zusätzlich gezeichnet. Nach dem Enddatum ist die
Hut-Auswahl wieder frei; alte Hüte werden nicht heimlich wiederhergestellt.

## Gestaltungsvorbilder

- [Andy Clarke: Let it snow](https://stuffandnonsense.co.uk/blog/let-it-snow/):
  getrennte Ebenen für fallenden und aufliegenden Schnee sowie ein direkter
  Schneemodus-Schalter.
- [HTML-in-Canvas: Snowfall](https://html-in-canvas.dev/demos/snowfall/):
  Schnee entlang echter Konturen als visuelles Vorbild. Die Umsetzung hier
  verwendet reguläre SVG-/Canvas-APIs und benötigt dessen experimentelle
  Browserfunktionen nicht.
- [react-snowfall](https://github.com/cahilfoley/react-snowfall): Canvas als
  begrenzte Dekoration. Keine zusätzliche Schneebibliothek wurde eingebaut.

Es wurden keine fremden Grafiken oder Animationen übernommen.

## Prüfen

`dashboard/tests/christmas-snow.test.cjs` prüft deterministische Kollisionen,
Konturen, Höhengrenzen, Startschnee, Tiefenebenen, Flug-/Kippschnee, Schwerkraft,
Landung, Schütteln, Zeitbegrenzungen, Kontentrennung, Hut-Enddatum und die freie
Positionierung des Schalters. Weitere Tests prüfen Website-Sprachen und SEO.

`tools/check_christmas_theme.cjs` verwendet die echten React-Komponenten und
beide CSS-Transformationen in Chromium mit synthetischen Konten/API-Antworten.
Er prüft die tatsächlichen Oberflächen einschließlich Tastatur, Kontowechsel,
Gastmodus, Hell/Dunkel, Sidebar-/Speicherleisten-Ausweichen, Dialoge, Hut-Sperre,
Hut-Reset ohne Kleidungsverlust, Navbar-Schnee, Kartenablage und Cloudys
Schütteln. Canvas-Pixel werden nur gezählt; es entstehen keine Bilder oder
HTML-Exporte. Die beschleunigte Zeit dient der Funktionsprüfung und ist kein
Leistungsbenchmark echter Geräte.

`tools/check_christmas_theme.cjs /tmp/snow-speed-proof.json --speed-only` prüft
den Geschwindigkeitsregler gezielt: Tastatur, echte vertikale Flockenbewegung
bei 50/200 Prozent, Beibehaltung derselben Szene, Pause, Neuladen, Kontentrennung,
Moduswechsel, Deutsch/Englisch und helles Design.

Es sind keine neuen Servervariablen, Backend-Routen oder Bot-Starter nötig.

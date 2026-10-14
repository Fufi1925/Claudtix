# Schriftstil im Server-Design

Im Design-Tab lassen sich Schriftarten und Effekte in einer suchbaren Auswahl
öffnen. Jede Schrift wird direkt in ihrer eigenen Schriftart angezeigt. Die
Effektauswahl zeigt kleine Textproben; die große Vorschau und die Profilvorschau
übernehmen Änderungen sofort.

## Auswahl

- Schriften: Standard, Bangers, BioRhyme, Cherry Bomb, Chicle, Museo Moderno,
  Pixelify Sans, Zilla Slab und Unbounded.
- Effekte: Einfarbig, Farbverlauf, Neon, Toon, Pop und Leuchten.
- Beim Farbverlauf gibt es zwei unabhängig einstellbare HEX-Farben.
- „Stil speichern“ speichert die Auswahl für diesen Server. „Alles speichern“
  übernimmt sie zusammen mit den übrigen Profiländerungen.
- „Stil zurücksetzen“ setzt den Entwurf auf die Standardwerte zurück; zum
  Übernehmen anschließend speichern.

Die neuen Schriftarten, Farben und Effekte gestalten die Dashboard-Vorschau.
Unter „Namensformat in Discord“ bleiben die fünf bisherigen Namensformate für
den tatsächlichen Discord-Nickname verfügbar. Für eine eigene Vorschau-Schrift
zeigt die große Vorschau den unveränderten Basisnamen in dieser Schrift; die
Discord-Namensprobe zeigt weiterhin den tatsächlich formatierten Nickname.

## Speicherung und Kompatibilität

`display_name_style` nutzt weiterhin das vorhandene JSON-Feld in der
Server-Design-Datenbank. `preview_font` und `secondary_color` ergänzen die
bisherigen Werte `font`, `effect` und `color`. Beim Laden alter Profile gelten
Standard als Vorschau-Schrift und Weiß als zweite Farbe. Die Normalisierung
verhindert, dass diese Ergänzung allein einen ungespeicherten Entwurf erzeugt.
Die API prüft Schrift-ID, Effekt und beide HEX-Farben. Die bestehenden Premium-
und Bearbeitungsrechte sowie die Regeln für Discord-Nicknames gelten weiterhin.

Die Schriftdateien und die zugehörigen SIL Open Font Licenses liegen lokal unter
`dashboard/public/fonts/design`. Unbounded verwendet die bereits vorhandene
lokale Datei. Die Latin-Teilmenge enthält deutsche Sonderzeichen. Beim Benutzen
der Auswahl wird kein externer Schriftanbieter kontaktiert.

Die Auswahl unterstützt Suche, Pfeiltasten, Enter und Escape; die Optionen
bleiben auf Handy und PC innerhalb des verfügbaren Popup-Platzes scrollbar.

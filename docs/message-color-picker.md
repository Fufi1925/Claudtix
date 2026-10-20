# Gemeinsame Nachrichten-Farbauswahl

Ein Klick auf ein Farbfeld öffnet die Auswahl mit Farbfläche, Farbton-Regler,
HEX-Eingabe und „Keine Farbe“ bzw. „No color“. Der Farbstreifen verschwindet bei
„Keine Farbe“. Schwarz (`#000000`) ist eine eigene, gültige Auswahl. Eine
unvollständige HEX-Eingabe verändert den gespeicherten Entwurf nicht.

Die gemeinsame Komponente gilt für Nachrichten-Erstellung (Embed und Components
V2), Welcome und Abschied, Tickets, Team-Updates, Teamlisten, Teamwerkzeuge,
Leveling, Join-DMs, Giveaways, Stickys, eigene Commands, To-do-Einstellungen und
Aufgabenkarten sowie das bestehende Design-Farbfeld. Bestehende Berechtigungen
und Speicherabläufe bleiben erhalten: Entwürfe werden über die jeweiligen
Speichern-Aktionen übernommen. Design-Felder, die zwingend eine zweite
Verlaufsfarbe benötigen, behalten ihre Einschränkung.

Die Auswahl liegt per Portal über den Karten, berücksichtigt den verfügbaren
Bildschirmplatz und funktioniert auch innerhalb des Aufgaben-Dialogs. Escape
schließt die Auswahl; normale Textfelder öffnen sie nicht. Pfeiltasten auf der
Farbfläche ändern Sättigung/Helligkeit, Umschalt vergrößert den Schritt. Der
Farbton-Regler ist ebenfalls per Tastatur bedienbar.

Intern bleiben die bestehenden Spaltentypen erhalten: Textfelder speichern
`none`, INTEGER-Felder `-1`. Fehlende alte Werte behalten die bisherigen
Standardfarben. Erst beim Discord-Versand wird der Marker zu `None`; es wird
kein negativer Farbcode gesendet. Gemeinsame Container wickeln Schwarz in ein
`discord.Colour`-Objekt, da discord.py den Integer `0` sonst als fehlende Farbe
serialisiert. Embed-Umwandlung und Dashboard-Vorschau erhalten diese Unterscheidung.

Prüfungen: `test_message_colors.py` testet Speicherung und tatsächliche
Discord-Payloads; `dashboard/tests/message-color.test.cjs` prüft Farbumrechnung
und Marker. `node tools/test_color_picker.cjs` testet echte Pointer-, Tastatur-,
Sprachwechsel- und mobile Interaktionen ohne externe API-Aufrufe. Der bestehende
Team-Update-Browsercheck prüft zusätzlich die Speicherung von Schwarz im ganzen
Editor.

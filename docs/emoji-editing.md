# Emojis bearbeiten und auswählen

Nachrichtentexte, Sticky-Nachrichten, Gewinnspiele, Level-Meldungen,
Verwarnungsgründe, To-do-Karten, Bewerbungsfragen und die gemeinsamen Panel-Felder verwenden
Bild-Emojis auch beim Bearbeiten. Titel und Text der Ticket-Vorschau rendern
Discord-Emojis ebenfalls als Bilder. Nur die Darstellung ändert sich: Die
Speicherwerte für Discord bleiben vollständig erhalten.

Einfügen, Einsetzen an der Cursorposition, Markierung ersetzen und Kopieren
behalten den vollständigen Emoji-Wert. Das Zeichenlimit wird einschließlich
der ersetzten Auswahl geprüft. Änderungen anderer Felder bleiben erhalten.
Markdown behandelt Emoji-Werte getrennt von seinen Formatierungsregeln,
damit Unterstriche in Emoji-Namen keine Bildattribute beschädigen.

Bilder zeigen bei Ladefehlern keinen Emoji-Namen als Ersatztext. Exakte bekannte
Namen können auf dieselbe mitgelieferte Grafik zurückfallen. So bleiben auch
Animationen aus älteren gespeicherten Werten ohne Animationskennzeichen erhalten.
Die optionalen Cloudy-Motive werden weiterhin ausschließlich ausdrücklich
gewählt; Standardnachrichten erhalten keine neuen Standard-Emojis.

Die Auswahl teilt laufende Anfragen, speichert erfolgreiche Kataloge kurzzeitig
und behält deren Bilder bei leeren oder fehlgeschlagenen Antworten. Such- und
Bereichsfilter werden beim Öffnen zurückgesetzt; ein Stilwechsel übernimmt
keinen nicht mehr verfügbaren Bereich. Öffentliche Bildvorschauen bleiben beim
Bot-Neustart erreichbar. Ohne bestätigte Discord-ID bleiben sie nicht einfügbar;
es werden keine IDs erfunden. Neue Katalogabfragen beginnen beim Öffnen und werden zwischen den Feldern geteilt.
In geöffneten Dialogen liegt die Auswahl innerhalb des Dialogs statt dahinter.

Klicks auf Text oder Bild-Emojis im Editor aktivieren nicht den Emoji-Button,
auch wenn das Panel beide Elemente in einem HTML-Label zusammenfasst. Ein Klick
zurück in den Text schließt die Auswahl und erhält den Fokus zum Weiterschreiben.
Die automatische Label-Weiterleitung wird beim Editor-Klick unterbunden;
der ausdrückliche Klick auf den Emoji-Button funktioniert weiter.

Bei Bewerbungen steht die Auswahl auch am Kategorie-Symbol sowie an Überschrift,
Beschreibung und Fragen zur Verfügung. Eigene statische und animierte Discord-Werte
können eingefügt werden. Kategorie-Symbole werden im Discord-Menü als Emoji-Feld
gesendet; alte Werte im Kategorienamen und `<emoji:ID>` werden dafür normalisiert.
Titel und Beschreibung speichern weiterhin beim Verlassen des Feldes, ausgewählte
Emojis dort sofort; Kategorie und Fragen speichern über den bestehenden Knopf.

## Geprüft

- 17 Browser-Szenarien in Chromium: Animation, Markdown/XSS, Texteingabe und
  Cursor, Einfügen, Ersetzen am Zeichenlimit, Filterwechsel, Cache bei Fehlern,
  Sticky-Editor, Dialogauswahl, Grafik-Fallback bei alter ID, leere erste
  Katalogantwort mit Wiederherstellung, Änderungen mehrerer Felder, Kopieren,
  alte Animationskennzeichen, Klicks in Label-umschlossene Editoren und
  Weiterschreiben nach geöffneter Auswahl sowie Speichern von Kategorie- und
  Fragen-Emojis im tatsächlichen Bewerbungseditor. Keine Browser-JavaScriptfehler.
- 65 JavaScript-Tests einschließlich fünf neuer Emoji-Regressionstests bestanden.
- 13 gezielte Python-Testdateien unter Python 3.12 bestanden; darunter Auswahl,
  gespeicherte Nachrichten-Codes, Tickets, Abschied, Extras, Gewinnspiele,
  Vorlagen, Vorschaufenster und Components v2.
- TypeScript-Prüfung und Produktionsbuild erfolgreich. Der Build meldet bestehende
  Hinweise zu normalen Bild-Tags und Effect-Abhängigkeiten.

Der Browser-Regressionstest lässt sich mit separat installiertem `playwright`
und `esbuild` ausführen. `CLOUDTIX_BROWSER_TOOLS` kann auf deren npm-Verzeichnis
zeigen; `CLOUDTIX_BROWSER_BINARY` kann einen Chromium-Pfad vorgeben:

```sh
node tools/test_emoji_editor.cjs
```

Der Test verwendet eine lokale HTTP-Testinstanz und simulierte API-Antworten.
Er verändert keine produktiven Nachrichten oder Einstellungen. Screenshot und
Prüfausgabe nennen ein eigenes temporäres Ausgabeverzeichnis.

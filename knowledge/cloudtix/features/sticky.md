<!-- Erzeugt von tools/knowledge/build.py. Nicht von Hand ändern. -->

# Sticky-Nachricht

## Sticky-Nachricht

> **Prüfbedürftig:** Der Quellcode hat sich seit der letzten Prüfung geändert.

### Beschreibung

Wähle die Nachricht, die im Kanal unten bleibt, und wann sie erneut erscheint.

### Funktionsweise

Eine Sticky bleibt immer unten im Kanal. Kommen neue Nachrichten, löscht der Bot die alte Kopie und postet sie neu.

Sticky-Nachrichten: pro Textkanal Text, Embed oder frei bearbeitbare Components v2 anlegen. Unter Vorlagen kann Dizzy-Kontrolle ausgewählt werden: Discord-Emoji, Roblox-Benutzername-Hinweis und violette CloudTIX-Fußleiste. Anschließend sind alle Bausteine frei bearbeitbar; die Auswahl sendet noch nichts und führt keine Roblox-Kontoprüfung aus. Der mitgeschickte GitHub-Custom-Emoji ist in der Emoji-Auswahl unter GitHub zu finden und wird beim Bot-Start automatisch hochgeladen. Der v2-Editor bietet Text, Bilder, Trennlinien und Link-Buttons mit Custom-Emoji-Vorschlägen. Verhalten einstellen steuert Verzögerung, Nachrichtenabstand und automatische Löschung. Speichern veröffentlicht bei aktivem Modul; Pausieren behält die aktuelle Kopie. Bearbeiten, Jetzt aktualisieren und Entfernen sind direkt erreichbar. Administrator umfasst die benötigten Kanalrechte; ohne Administrator sind Kanal ansehen und Nachrichten senden nötig, bei Embeds/Bildern zusätzlich Links einbetten.

### Voraussetzungen

- CloudTIX ist auf dem Server.
- Du hast Zugriff auf das Dashboard dieses Servers, etwa über „Server verwalten“ oder eine Freigabe.

### Benötigte Berechtigungen

Der Bot nutzt je nach Einstellung diese Discord-Rechte:
- Kanal ansehen
- Nachrichten senden
- Links einbetten
- Nachrichten verwalten

„Administrator“ deckt alle ab. Die Rollenposition zählt trotzdem.

### Einrichtung

1. Community → Mehr → Sticky-Nachricht öffnen.
2. Kanal wählen und Nachricht gestalten.
3. Unter „Verhalten einstellen“ Verzögerung und Abstand festlegen.
4. Speichern.

### Bedienung

Zugehörige Befehle: `stickymessage`, `stickymessage edit`, `stickymessage list`, `stickymessage remove`, `stickymessage setup`

### Dashboard-Navigationspfad

Dashboard → Server auswählen → Community → Mehr → Sticky-Nachricht

### Häufige Fehler

- Die Sticky rutscht nach oben.
- Sticky-Nachricht reagiert überhaupt nicht.

### Problemlösungen

- **Die Sticky rutscht nach oben.** Sie wird erst nach der eingestellten Verzögerung oder Nachrichtenzahl neu gesendet. Der Bot braucht „Nachrichten verwalten“, um die alte Kopie zu löschen.
- **Sticky-Nachricht reagiert überhaupt nicht.** Prüfe im Dashboard, ob der Bereich eingeschaltet und gespeichert ist. Ein ausgeschalteter Bereich ignoriert Knöpfe, Befehle und Ereignisse.

### Einschränkungen

- Verzögerung 1 bis 300 Sekunden, Abstand 1 bis 100 Nachrichten.

### Beispiele

- Community → Mehr → Sticky-Nachricht öffnen.

## Sticky-Nachricht: Sticky-Nachrichten

> **Prüfbedürftig:** Der Quellcode hat sich seit der letzten Prüfung geändert.

### Anleitung

Eine Sticky bleibt immer unten im Kanal.

1. Kanal wählen und Nachricht gestalten.
2. Unter **Verhalten einstellen** Verzögerung (1–300 Sekunden) und Abstand (1–100 Nachrichten) festlegen.
3. Speichern.

Pausieren behält die Einrichtung, Entfernen löscht sie.

## Sticky-Nachricht: Felder und Grenzwerte

> **Prüfbedürftig:** Der Quellcode hat sich seit der letzten Prüfung geändert.

### Felder

- `auto_delete_after`: Zahl von 0 bis 86400
- `channel`: vorhandener Kanal
- `delay_seconds`: Zahl von 1 bis 300
- `enabled`: Schalter an oder aus
- `ignore_bots`: Schalter an oder aus
- `ignore_commands`: Schalter an oder aus
- `layout`: eigener Aufbau, im Dashboard bearbeiten
- `message`: Text mit höchstens 1900 Zeichen
- `trigger_count`: Zahl von 1 bis 100

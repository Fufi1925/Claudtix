<!-- Erzeugt von tools/knowledge/build.py. Nicht von Hand ändern. -->

# Autoresponder

## Autoresponder

### Beschreibung

Lege für jedes Stichwort eine automatische Antwort fest.

### Funktionsweise

Der Bot antwortet automatisch, wenn jemand ein Stichwort schreibt.

### Voraussetzungen

- CloudTIX ist auf dem Server.
- Du hast Zugriff auf das Dashboard dieses Servers, etwa über „Server verwalten“ oder eine Freigabe.

### Benötigte Berechtigungen

Der Bot nutzt je nach Einstellung diese Discord-Rechte:
- Kanal ansehen
- Nachrichten senden
- Links einbetten

„Administrator“ deckt alle ab. Die Rollenposition zählt trotzdem.

### Einrichtung

1. Community → Mehr → Autoresponder öffnen.
2. Stichwort und Antwort eintragen.
3. Speichern.

### Bedienung

Zugehörige Befehle: `autoresponder`, `autoresponder config`, `autoresponder create`, `autoresponder delete`, `autoresponder edit`

### Dashboard-Navigationspfad

Dashboard → Server auswählen → Community → Mehr → Autoresponder

### Häufige Fehler

- Der Bot schreibt nicht in den gewählten Kanal.
- Autoresponder reagiert überhaupt nicht.

### Problemlösungen

- **Der Bot schreibt nicht in den gewählten Kanal.** Öffne die Kanaleinstellungen → Berechtigungen und prüfe für die Bot-Rolle „Kanal ansehen“, „Nachrichten senden“ und „Links einbetten“. Ein rotes X bei einer anderen Rolle des Bots oder in der Kategorie kann das Senden verhindern. Wähle den Kanal danach im Dashboard erneut aus und speichere.
- **Autoresponder reagiert überhaupt nicht.** Prüfe im Dashboard, ob der Bereich eingeschaltet und gespeichert ist. Ein ausgeschalteter Bereich ignoriert Knöpfe, Befehle und Ereignisse.

### Einschränkungen

Im Quellstand ist keine besondere Grenze dokumentiert.

### Beispiele

- Stichwort „ip“ antwortet mit der Serveradresse.

## Autoresponder: Automatisch antworten und reagieren

### Anleitung

- **Autoresponder** antwortet auf ein Stichwort.
- **Autoreaktion** setzt Emojis.
- **Zählen** führt ein Zählspiel im Kanal.
- **Anonymer Chat** entfernt den Absender. Das Team sieht ihn im Protokoll.

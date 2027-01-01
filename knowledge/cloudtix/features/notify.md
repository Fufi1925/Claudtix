<!-- Erzeugt von tools/knowledge/build.py. Nicht von Hand ändern. -->

# Benachrichtigungen

## Benachrichtigungen

> **Prüfbedürftig:** Der Quellcode hat sich seit der letzten Prüfung geändert.

### Beschreibung

Wähle, wo der Bot neue Videos und Livestreams ankündigt und wen er erwähnt.

### Funktionsweise

Der Bot meldet neue Videos, Shorts und Livestreams eines YouTube-Kanals und kann dabei eine Rolle pingen.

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

1. Community → Mehr → Benachrichtigungen öffnen.
2. Den @Namen des YouTube-Kanals eintragen.
3. Discord-Kanal und optional eine Rolle wählen.
4. Hinzufügen und „Testmeldung“ drücken.

### Bedienung

Zugehörige Befehle: `yt`

### Dashboard-Navigationspfad

Dashboard → Server auswählen → Community → Mehr → Benachrichtigungen

### Häufige Fehler

- Ein älteres Video wurde nicht gemeldet.
- Der Bot schreibt nicht in den gewählten Kanal.
- Benachrichtigungen reagiert überhaupt nicht.

### Problemlösungen

- **Ein älteres Video wurde nicht gemeldet.** Gemeldet wird nur, was nach dem Hinzufügen neu erscheint.
- **Der Bot schreibt nicht in den gewählten Kanal.** Öffne die Kanaleinstellungen → Berechtigungen und prüfe für die Bot-Rolle „Kanal ansehen“, „Nachrichten senden“ und „Links einbetten“. Ein rotes X bei einer anderen Rolle des Bots oder in der Kategorie kann das Senden verhindern. Wähle den Kanal danach im Dashboard erneut aus und speichere.
- **Benachrichtigungen reagiert überhaupt nicht.** Prüfe im Dashboard, ob der Bereich eingeschaltet und gespeichert ist. Ein ausgeschalteter Bereich ignoriert Knöpfe, Befehle und Ereignisse.

### Einschränkungen

Im Quellstand ist keine besondere Grenze dokumentiert.

### Beispiele

- @MrBeast in #videos mit Ping für @YouTube

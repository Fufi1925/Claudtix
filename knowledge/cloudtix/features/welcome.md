<!-- Erzeugt von tools/knowledge/build.py. Nicht von Hand ändern. -->

# Begrüßung

## Begrüßung

### Beschreibung

Gestalte die Begrüßung und wähle den Kanal für neue Mitglieder.

### Funktionsweise

Beim Beitritt sendet der Bot eine Begrüßung in den gewählten Kanal. Platzhalter wie {user}, {server_name} und {user_avatar} füllt er automatisch.

Willkommensnachricht: Kanal wählen, Nachricht und Platzhalter anpassen und speichern. Die CloudTIX-Standardvorlage nutzt Components v2, englischen Text, das animierte CloudTIX-Banner, Farbe #000000 ohne farbigen Akzent und das Mitglieder-Profilbild oben rechts. Eigene Texte, Bilder und Formatoptionen stehen im Editor. Erst die gespeicherte aktive Konfiguration wird für neue Beitritte verwendet.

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

1. Mitglieder → Begrüßung öffnen.
2. Kanal wählen.
3. Text, Bild und Platzhalter anpassen.
4. Mit „In den Kanal senden“ testen.
5. Speichern und den Bereich einschalten.

### Bedienung

Zugehörige Befehle: `greet`, `greet autodelete`, `greet channel`, `greet config`, `greet edit`, `greet reset`, `greet setup`, `greet test`

### Dashboard-Navigationspfad

Dashboard → Server auswählen → Mitglieder → Begrüßung

### Häufige Fehler

- Neue Mitglieder bekommen keine Begrüßung.
- Das Bild wird nicht angezeigt.
- Der Bot schreibt nicht in den gewählten Kanal.
- Begrüßung reagiert überhaupt nicht.

### Problemlösungen

- **Neue Mitglieder bekommen keine Begrüßung.** Prüfe, ob der Bereich eingeschaltet, ein Kanal gewählt und die Änderung gespeichert ist. Der Bot braucht „Kanal ansehen“, „Nachrichten senden“ und „Links einbetten“.
- **Das Bild wird nicht angezeigt.** Es muss eine https-Adresse sein, die auf .png, .jpg, .gif oder .webp endet.
- **Der Bot schreibt nicht in den gewählten Kanal.** Öffne die Kanaleinstellungen → Berechtigungen und prüfe für die Bot-Rolle „Kanal ansehen“, „Nachrichten senden“ und „Links einbetten“. Ein rotes X bei einer anderen Rolle des Bots oder in der Kategorie kann das Senden verhindern. Wähle den Kanal danach im Dashboard erneut aus und speichere.
- **Begrüßung reagiert überhaupt nicht.** Prüfe im Dashboard, ob der Bereich eingeschaltet und gespeichert ist. Ein ausgeschalteter Bereich ignoriert Knöpfe, Befehle und Ereignisse.

### Einschränkungen

Im Quellstand ist keine besondere Grenze dokumentiert.

### Beispiele

- Willkommen {user} auf {server_name}!

## Begrüßung: Begrüßung und Abschied

### Anleitung

Standardtexte und animierte Banner gibt es auf Deutsch und Englisch. Platzhalter wie `{user}`, `{server_name}` und `{user_avatar}` füllt der Bot automatisch.

Zusätzlich gibt es eine Direktnachricht beim Beitritt (**Join-DM**).

## Begrüßung: Felder und Grenzwerte

### Felder

- `author_name`: Text mit höchstens 256 Zeichen
- `auto_delete_duration`: Zahl von 0 bis 86400
- `channel`: vorhandener Kanal
- `footer_text`: Text mit höchstens 2048 Zeichen
- `layout`: eigener Aufbau, im Dashboard bearbeiten
- `message`: Text mit höchstens 2000 Zeichen
- `title`: Text mit höchstens 256 Zeichen
- `welcome_type`: Auswahl aus simple, embed

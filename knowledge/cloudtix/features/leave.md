<!-- Erzeugt von tools/knowledge/build.py. Nicht von Hand ändern. -->

# Abschied

## Abschied

### Beschreibung

Lege fest, welche Nachricht erscheint, wenn jemand den Server verlässt.

### Funktionsweise

Verlässt jemand den Server, sendet der Bot eine Abschiedsnachricht in den gewählten Kanal. Aufbau und Platzhalter entsprechen der Begrüßung.

Abschiedsnachricht heißt auf Englisch Goodbye. Kanal wählen, Nachricht und Platzhalter bearbeiten und speichern. Die Standardvorlage nutzt englischen Text, Components v2, das animierte CloudTIX-Abschiedsbanner, Farbe #000000 und das Mitglieder-Profilbild oben rechts. Sie gehört zum Goodbye-/Abschiedsmodul; Firewall ist ein anderer Bereich.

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

1. Community → Mehr → Abschied öffnen.
2. Kanal wählen und Text anpassen.
3. Einschalten und speichern.

### Bedienung

Die Bedienung erfolgt im Dashboard.

### Dashboard-Navigationspfad

Dashboard → Server auswählen → Community → Mehr → Abschied

### Häufige Fehler

- Der Bot schreibt nicht in den gewählten Kanal.
- Abschied reagiert überhaupt nicht.

### Problemlösungen

- **Der Bot schreibt nicht in den gewählten Kanal.** Öffne die Kanaleinstellungen → Berechtigungen und prüfe für die Bot-Rolle „Kanal ansehen“, „Nachrichten senden“ und „Links einbetten“. Ein rotes X bei einer anderen Rolle des Bots oder in der Kategorie kann das Senden verhindern. Wähle den Kanal danach im Dashboard erneut aus und speichere.
- **Abschied reagiert überhaupt nicht.** Prüfe im Dashboard, ob der Bereich eingeschaltet und gespeichert ist. Ein ausgeschalteter Bereich ignoriert Knöpfe, Befehle und Ereignisse.

### Einschränkungen

Im Quellstand ist keine besondere Grenze dokumentiert.

### Beispiele

- Community → Mehr → Abschied öffnen.

## Abschied: Felder und Grenzwerte

### Felder

- `channel`: vorhandener Kanal
- `enabled`: Schalter an oder aus
- `layout`: eigener Aufbau, im Dashboard bearbeiten
- `leave_auto_delete_duration`: Zahl von 0 bis 86400
- `leave_image_enabled`: Schalter an oder aus
- `leave_type`: Auswahl aus simple, embed
- `message`: Text mit höchstens 2000 Zeichen

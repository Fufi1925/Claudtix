<!-- Erzeugt von tools/knowledge/build.py. Nicht von Hand ändern. -->

# Gewinnspiele

## Gewinnspiele

### Beschreibung

Erstelle ein Gewinnspiel und verwalte laufende Verlosungen.

### Funktionsweise

Du startest ein Gewinnspiel mit Preis, Laufzeit und Gewinnerzahl. Mitglieder nehmen per Knopf teil. Am Ende lost der Bot automatisch aus.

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

1. Community → Gewinnspiele öffnen.
2. Preis, Kanal, Laufzeit und Gewinnerzahl eintragen.
3. Optional Bedingungen setzen, etwa Rolle, Kontoalter oder Zeit auf dem Server.
4. Gewinnspiel starten.

### Bedienung

Laufende Gewinnspiele lassen sich verlängern, vorzeitig beenden, neu auslosen oder abbrechen.

Zugehörige Befehle: `gend`, `glist`, `greroll`, `gstart`

### Dashboard-Navigationspfad

Dashboard → Server auswählen → Community → Gewinnspiele

### Häufige Fehler

- Jemand kann nicht teilnehmen.
- Der Bot schreibt nicht in den gewählten Kanal.
- Gewinnspiele reagiert überhaupt nicht.

### Problemlösungen

- **Jemand kann nicht teilnehmen.** Die Person erfüllt eine Bedingung nicht. Alle Bedingungen stehen in der Gewinnspiel-Nachricht.
- **Der Bot schreibt nicht in den gewählten Kanal.** Öffne die Kanaleinstellungen → Berechtigungen und prüfe für die Bot-Rolle „Kanal ansehen“, „Nachrichten senden“ und „Links einbetten“. Ein rotes X bei einer anderen Rolle des Bots oder in der Kategorie kann das Senden verhindern. Wähle den Kanal danach im Dashboard erneut aus und speichere.
- **Gewinnspiele reagiert überhaupt nicht.** Prüfe im Dashboard, ob der Bereich eingeschaltet und gespeichert ist. Ein ausgeschalteter Bereich ignoriert Knöpfe, Befehle und Ereignisse.

### Einschränkungen

- 1 bis 20 Gewinner.

### Beispiele

- Nitro, 1 Gewinner, 24 Stunden, nur für Mitglieder ab 7 Tagen auf dem Server.

## Gewinnspiele: Felder und Grenzwerte

### Felder

- `button_emoji`: Text mit höchstens 32 Zeichen
- `button_text`: Text mit höchstens 80 Zeichen
- `channel`: vorhandener Kanal
- `color`: Zahl von 0 bis 16777215
- `description`: Text mit höchstens 2000 Zeichen
- `duration`: Zahl von 1 bis 86400
- `heading`: Text mit höchstens 200 Zeichen
- `image_url`: öffentliche https-Adresse
- `prize`: Text mit höchstens 200 Zeichen
- `winners`: Zahl von 1 bis 20

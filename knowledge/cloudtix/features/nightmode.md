<!-- Erzeugt von tools/knowledge/build.py. Nicht von Hand ändern. -->

# Nachtmodus

## Nachtmodus

> **Prüfbedürftig:** Der Quellcode hat sich seit der letzten Prüfung geändert.

### Beschreibung

Wähle die Kanäle und Zeiten für die nächtliche Sperre.

### Funktionsweise

Der Bot schließt die gewählten Kanäle zur eingestellten Uhrzeit und öffnet sie morgens wieder.

### Voraussetzungen

- CloudTIX ist auf dem Server.
- Du hast Zugriff auf das Dashboard dieses Servers, etwa über „Server verwalten“ oder eine Freigabe.

### Benötigte Berechtigungen

Der Bot nutzt je nach Einstellung diese Discord-Rechte:
- Kanal ansehen
- Nachrichten senden
- Links einbetten
- Rollen verwalten

„Administrator“ deckt alle ab. Die Rollenposition zählt trotzdem.

### Einrichtung

1. Sicherheit → Mehr → Nachtmodus öffnen.
2. Kanäle hinzufügen.
3. Uhrzeiten und Zeitzone einstellen.
4. „Zeitplan aktiv“ einschalten und speichern.

### Bedienung

Zugehörige Befehle: `nightmode`, `nightmode disable`, `nightmode enable`

### Dashboard-Navigationspfad

Dashboard → Server auswählen → Sicherheit → Mehr → Nachtmodus

### Häufige Fehler

- Die Kanäle werden nicht geschlossen.
- Nachtmodus reagiert überhaupt nicht.

### Problemlösungen

- **Die Kanäle werden nicht geschlossen.** Dem Bot fehlt „Kanäle verwalten“ oder der Zeitplan ist aus. Prüfe auch die Zeitzone.
- **Nachtmodus reagiert überhaupt nicht.** Prüfe im Dashboard, ob der Bereich eingeschaltet und gespeichert ist. Ein ausgeschalteter Bereich ignoriert Knöpfe, Befehle und Ereignisse.

### Einschränkungen

- Nur ausgewählte Kanäle werden geschlossen.

### Beispiele

- Schließen um 22 Uhr, öffnen um 7 Uhr.

## Nachtmodus: Felder und Grenzwerte

> **Prüfbedürftig:** Der Quellcode hat sich seit der letzten Prüfung geändert.

### Felder

- `channels`: vorhandene Kanäle
- `enabled`: Schalter an oder aus
- `end_hour`: Zahl von 0 bis 23
- `start_hour`: Zahl von 0 bis 23

<!-- Erzeugt von tools/knowledge/build.py. Nicht von Hand ändern. -->

# Befehle: Benachrichtigungen

## Befehl setnotif

### Beschreibung

Notifications for YouTube, Twitch and TikTok

### Funktionsweise

- Präfix: `>setnotif`
- Kurzformen: `>notify`

### Voraussetzungen

- Der Befehl läuft auf einem Server, nicht in Direktnachrichten.
- Der Bereich „Benachrichtigungen“ ist eingeschaltet.

### Benötigte Berechtigungen

- Du: keine besondere Discord-Berechtigung im Befehl hinterlegt
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Den Bereich richtest du unter Dashboard → Server auswählen → Community → Mehr → Benachrichtigungen ein.

### Bedienung

Ohne weitere Angaben aufrufen.

Unterbefehle: `setnotif add`, `setnotif list`, `setnotif remove`

### Dashboard-Navigationspfad

Dashboard → Server auswählen → Community → Mehr → Benachrichtigungen

### Häufige Fehler

- Der Bot reagiert nicht.

### Problemlösungen

- Präfix prüfen und dem Bot im Kanal „Kanal ansehen“ und „Nachrichten senden“ erlauben.

### Einschränkungen

Keine eigene Wartezeit im Befehl hinterlegt.

### Beispiele

`>setnotif`

## Befehl setnotif add

### Beschreibung

Follow a creator

### Funktionsweise

- Präfix: `>setnotif add <name> <channel> [role]`

### Voraussetzungen

- Der Befehl läuft auf einem Server, nicht in Direktnachrichten.
- Der Bereich „Benachrichtigungen“ ist eingeschaltet.

### Benötigte Berechtigungen

- Du: Administrator
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Den Bereich richtest du unter Dashboard → Server auswählen → Community → Mehr → Benachrichtigungen ein.

### Bedienung

- `name` (Pflicht)
- `channel` (Pflicht)
- `role` (freiwillig)

### Dashboard-Navigationspfad

Dashboard → Server auswählen → Community → Mehr → Benachrichtigungen

### Häufige Fehler

- Der Bot meldet fehlende Berechtigungen.
- Der Bot bittet darum, die Angaben zu prüfen.
- Der Bot nennt eine Wartezeit.

### Problemlösungen

- Du brauchst auf dem Server: Administrator.
- Eine Pflichtangabe fehlt oder hat das falsche Format. Beispiel: `>setnotif add Text #kanal`
- Der Befehl ist 3 Mal je 30 Sekunden möglich. Warte die genannte Zeit ab.

### Einschränkungen

3 Aufruf(e) je 30 Sekunden.

### Beispiele

`>setnotif add Text #kanal`

## Befehl setnotif list

### Beschreibung

Show followed creators

### Funktionsweise

- Präfix: `>setnotif list`

### Voraussetzungen

- Der Befehl läuft auf einem Server, nicht in Direktnachrichten.
- Der Bereich „Benachrichtigungen“ ist eingeschaltet.

### Benötigte Berechtigungen

- Du: keine besondere Discord-Berechtigung im Befehl hinterlegt
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Den Bereich richtest du unter Dashboard → Server auswählen → Community → Mehr → Benachrichtigungen ein.

### Bedienung

Ohne weitere Angaben aufrufen.

### Dashboard-Navigationspfad

Dashboard → Server auswählen → Community → Mehr → Benachrichtigungen

### Häufige Fehler

- Der Bot reagiert nicht.

### Problemlösungen

- Präfix prüfen und dem Bot im Kanal „Kanal ansehen“ und „Nachrichten senden“ erlauben.

### Einschränkungen

Keine eigene Wartezeit im Befehl hinterlegt.

### Beispiele

`>setnotif list`

## Befehl setnotif remove

### Beschreibung

Stop following a creator

### Funktionsweise

- Präfix: `>setnotif remove <name>`

### Voraussetzungen

- Der Befehl läuft auf einem Server, nicht in Direktnachrichten.
- Der Bereich „Benachrichtigungen“ ist eingeschaltet.

### Benötigte Berechtigungen

- Du: Administrator
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Den Bereich richtest du unter Dashboard → Server auswählen → Community → Mehr → Benachrichtigungen ein.

### Bedienung

- `name` (Pflicht)

### Dashboard-Navigationspfad

Dashboard → Server auswählen → Community → Mehr → Benachrichtigungen

### Häufige Fehler

- Der Bot meldet fehlende Berechtigungen.
- Der Bot bittet darum, die Angaben zu prüfen.

### Problemlösungen

- Du brauchst auf dem Server: Administrator.
- Eine Pflichtangabe fehlt oder hat das falsche Format. Beispiel: `>setnotif remove Text`

### Einschränkungen

Keine eigene Wartezeit im Befehl hinterlegt.

### Beispiele

`>setnotif remove Text`

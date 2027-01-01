<!-- Erzeugt von tools/knowledge/build.py. Nicht von Hand ändern. -->

# Befehle: Willkommen

## Befehl fastgreet_add

### Beschreibung

Add a fast-greeting channel.

### Funktionsweise

- Präfix: `>fastgreet_add <channel>`

### Voraussetzungen

- Keine besonderen Voraussetzungen im Quellstand.

### Benötigte Berechtigungen

- Du: Administrator
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Keine eigene Einrichtung nötig.

### Bedienung

- `channel` (Pflicht)

### Dashboard-Navigationspfad

Kein eigener Bereich im Dashboard.

### Häufige Fehler

- Der Bot meldet fehlende Berechtigungen.
- Der Bot bittet darum, die Angaben zu prüfen.

### Problemlösungen

- Du brauchst auf dem Server: Administrator.
- Eine Pflichtangabe fehlt oder hat das falsche Format. Beispiel: `>fastgreet_add #kanal`

### Einschränkungen

Keine eigene Wartezeit im Befehl hinterlegt.

### Beispiele

`>fastgreet_add #kanal`

## Befehl fastgreet_list

### Beschreibung

List fast-greeting channels.

### Funktionsweise

- Präfix: `>fastgreet_list`

### Voraussetzungen

- Keine besonderen Voraussetzungen im Quellstand.

### Benötigte Berechtigungen

- Du: keine besondere Discord-Berechtigung im Befehl hinterlegt
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Keine eigene Einrichtung nötig.

### Bedienung

Ohne weitere Angaben aufrufen.

### Dashboard-Navigationspfad

Kein eigener Bereich im Dashboard.

### Häufige Fehler

- Der Bot reagiert nicht.

### Problemlösungen

- Präfix prüfen und dem Bot im Kanal „Kanal ansehen“ und „Nachrichten senden“ erlauben.

### Einschränkungen

Keine eigene Wartezeit im Befehl hinterlegt.

### Beispiele

`>fastgreet_list`

## Befehl fastgreet_remove

### Beschreibung

Remove a fast-greeting channel.

### Funktionsweise

- Präfix: `>fastgreet_remove <channel>`

### Voraussetzungen

- Keine besonderen Voraussetzungen im Quellstand.

### Benötigte Berechtigungen

- Du: Administrator
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Keine eigene Einrichtung nötig.

### Bedienung

- `channel` (Pflicht)

### Dashboard-Navigationspfad

Kein eigener Bereich im Dashboard.

### Häufige Fehler

- Der Bot meldet fehlende Berechtigungen.
- Der Bot bittet darum, die Angaben zu prüfen.

### Problemlösungen

- Du brauchst auf dem Server: Administrator.
- Eine Pflichtangabe fehlt oder hat das falsche Format. Beispiel: `>fastgreet_remove #kanal`

### Einschränkungen

Keine eigene Wartezeit im Befehl hinterlegt.

### Beispiele

`>fastgreet_remove #kanal`

## Befehl greet

### Beschreibung

Shows all the greet commands.

### Funktionsweise

- Präfix: `>greet`

### Voraussetzungen

- Keine besonderen Voraussetzungen im Quellstand.
- Der Bereich „Begrüßung“ ist eingeschaltet.

### Benötigte Berechtigungen

- Du: keine besondere Discord-Berechtigung im Befehl hinterlegt
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Den Bereich richtest du unter Dashboard → Server auswählen → Community → Begrüßung ein.

### Bedienung

Ohne weitere Angaben aufrufen.

Unterbefehle: `greet autodelete`, `greet channel`, `greet config`, `greet edit`, `greet reset`, `greet setup`, `greet test`

### Dashboard-Navigationspfad

Dashboard → Server auswählen → Community → Begrüßung

### Häufige Fehler

- Der Bot reagiert nicht.

### Problemlösungen

- Präfix prüfen und dem Bot im Kanal „Kanal ansehen“ und „Nachrichten senden“ erlauben.

### Einschränkungen

Keine eigene Wartezeit im Befehl hinterlegt.

### Beispiele

`>greet`

## Befehl greet autodelete

### Beschreibung

Sets the auto-delete duration for the welcome message.

### Funktionsweise

- Präfix: `>greet autodelete <time>`
- Kurzformen: `>greet autodel`

### Voraussetzungen

- Keine besonderen Voraussetzungen im Quellstand.
- Der Bereich „Begrüßung“ ist eingeschaltet.

### Benötigte Berechtigungen

- Du: Administrator
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Den Bereich richtest du unter Dashboard → Server auswählen → Community → Begrüßung ein.

### Bedienung

- `time` (Pflicht)

### Dashboard-Navigationspfad

Dashboard → Server auswählen → Community → Begrüßung

### Häufige Fehler

- Der Bot meldet fehlende Berechtigungen.
- Der Bot bittet darum, die Angaben zu prüfen.
- Der Bot nennt eine Wartezeit.

### Problemlösungen

- Du brauchst auf dem Server: Administrator.
- Eine Pflichtangabe fehlt oder hat das falsche Format. Beispiel: `>greet autodelete Text`
- Der Befehl ist 1 Mal je 6 Sekunden möglich. Warte die genannte Zeit ab.

### Einschränkungen

1 Aufruf(e) je 6 Sekunden.

### Beispiele

`>greet autodelete Text`

## Befehl greet channel

### Beschreibung

Sets the channel where welcome messages will be sent.

### Funktionsweise

- Präfix: `>greet channel`

### Voraussetzungen

- Keine besonderen Voraussetzungen im Quellstand.
- Der Bereich „Begrüßung“ ist eingeschaltet.

### Benötigte Berechtigungen

- Du: Administrator
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Den Bereich richtest du unter Dashboard → Server auswählen → Community → Begrüßung ein.

### Bedienung

Ohne weitere Angaben aufrufen.

### Dashboard-Navigationspfad

Dashboard → Server auswählen → Community → Begrüßung

### Häufige Fehler

- Der Bot meldet fehlende Berechtigungen.
- Der Bot nennt eine Wartezeit.

### Problemlösungen

- Du brauchst auf dem Server: Administrator.
- Der Befehl ist 1 Mal je 6 Sekunden möglich. Warte die genannte Zeit ab.

### Einschränkungen

1 Aufruf(e) je 6 Sekunden.

### Beispiele

`>greet channel`

## Befehl greet config

### Beschreibung

Shows the current welcome configuration.

### Funktionsweise

- Präfix: `>greet config`

### Voraussetzungen

- Keine besonderen Voraussetzungen im Quellstand.
- Der Bereich „Begrüßung“ ist eingeschaltet.

### Benötigte Berechtigungen

- Du: Administrator
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Den Bereich richtest du unter Dashboard → Server auswählen → Community → Begrüßung ein.

### Bedienung

Ohne weitere Angaben aufrufen.

### Dashboard-Navigationspfad

Dashboard → Server auswählen → Community → Begrüßung

### Häufige Fehler

- Der Bot meldet fehlende Berechtigungen.
- Der Bot nennt eine Wartezeit.

### Problemlösungen

- Du brauchst auf dem Server: Administrator.
- Der Befehl ist 1 Mal je 6 Sekunden möglich. Warte die genannte Zeit ab.

### Einschränkungen

1 Aufruf(e) je 6 Sekunden.

### Beispiele

`>greet config`

## Befehl greet edit

### Beschreibung

Edits the current welcome message settings for the server.

### Funktionsweise

- Präfix: `>greet edit`

### Voraussetzungen

- Keine besonderen Voraussetzungen im Quellstand.
- Der Bereich „Begrüßung“ ist eingeschaltet.

### Benötigte Berechtigungen

- Du: Administrator
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Den Bereich richtest du unter Dashboard → Server auswählen → Community → Begrüßung ein.

### Bedienung

Ohne weitere Angaben aufrufen.

### Dashboard-Navigationspfad

Dashboard → Server auswählen → Community → Begrüßung

### Häufige Fehler

- Der Bot meldet fehlende Berechtigungen.
- Der Bot nennt eine Wartezeit.

### Problemlösungen

- Du brauchst auf dem Server: Administrator.
- Der Befehl ist 1 Mal je 6 Sekunden möglich. Warte die genannte Zeit ab.

### Einschränkungen

1 Aufruf(e) je 6 Sekunden.

### Beispiele

`>greet edit`

## Befehl greet reset

### Beschreibung

Resets and deletes the current welcome configuration for the server.

### Funktionsweise

- Präfix: `>greet reset`
- Kurzformen: `>greet disable`

### Voraussetzungen

- Keine besonderen Voraussetzungen im Quellstand.
- Der Bereich „Begrüßung“ ist eingeschaltet.

### Benötigte Berechtigungen

- Du: Administrator
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Den Bereich richtest du unter Dashboard → Server auswählen → Community → Begrüßung ein.

### Bedienung

Ohne weitere Angaben aufrufen.

### Dashboard-Navigationspfad

Dashboard → Server auswählen → Community → Begrüßung

### Häufige Fehler

- Der Bot meldet fehlende Berechtigungen.
- Der Bot nennt eine Wartezeit.

### Problemlösungen

- Du brauchst auf dem Server: Administrator.
- Der Befehl ist 1 Mal je 6 Sekunden möglich. Warte die genannte Zeit ab.

### Einschränkungen

1 Aufruf(e) je 6 Sekunden.

### Beispiele

`>greet reset`

## Befehl greet setup

### Beschreibung

Configures a welcome message for new members joining the server.

### Funktionsweise

- Präfix: `>greet setup`

### Voraussetzungen

- Keine besonderen Voraussetzungen im Quellstand.
- Der Bereich „Begrüßung“ ist eingeschaltet.

### Benötigte Berechtigungen

- Du: Administrator
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Den Bereich richtest du unter Dashboard → Server auswählen → Community → Begrüßung ein.

### Bedienung

Ohne weitere Angaben aufrufen.

### Dashboard-Navigationspfad

Dashboard → Server auswählen → Community → Begrüßung

### Häufige Fehler

- Der Bot meldet fehlende Berechtigungen.
- Der Bot nennt eine Wartezeit.

### Problemlösungen

- Du brauchst auf dem Server: Administrator.
- Der Befehl ist 1 Mal je 6 Sekunden möglich. Warte die genannte Zeit ab.

### Einschränkungen

1 Aufruf(e) je 6 Sekunden.

### Beispiele

`>greet setup`

## Befehl greet test

### Beschreibung

Sends a test welcome message to preview the setup.

### Funktionsweise

- Präfix: `>greet test`

### Voraussetzungen

- Keine besonderen Voraussetzungen im Quellstand.
- Der Bereich „Begrüßung“ ist eingeschaltet.

### Benötigte Berechtigungen

- Du: Administrator
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Den Bereich richtest du unter Dashboard → Server auswählen → Community → Begrüßung ein.

### Bedienung

Ohne weitere Angaben aufrufen.

### Dashboard-Navigationspfad

Dashboard → Server auswählen → Community → Begrüßung

### Häufige Fehler

- Der Bot meldet fehlende Berechtigungen.
- Der Bot nennt eine Wartezeit.

### Problemlösungen

- Du brauchst auf dem Server: Administrator.
- Der Befehl ist 1 Mal je 6 Sekunden möglich. Warte die genannte Zeit ab.

### Einschränkungen

1 Aufruf(e) je 6 Sekunden.

### Beispiele

`>greet test`

## Befehl joindm

### Beschreibung

Private Willkommensnachricht.

### Funktionsweise

- Präfix: `>joindm`

### Voraussetzungen

- Keine besonderen Voraussetzungen im Quellstand.
- Der Bereich „Beitritts-DM“ ist eingeschaltet.

### Benötigte Berechtigungen

- Du: keine besondere Discord-Berechtigung im Befehl hinterlegt
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Den Bereich richtest du unter Dashboard → Server auswählen → Community → Mehr → Beitritts-DM ein.

### Bedienung

Ohne weitere Angaben aufrufen.

Unterbefehle: `joindm message`, `joindm off`, `joindm on`, `joindm test`

### Dashboard-Navigationspfad

Dashboard → Server auswählen → Community → Mehr → Beitritts-DM

### Häufige Fehler

- Der Bot reagiert nicht.

### Problemlösungen

- Präfix prüfen und dem Bot im Kanal „Kanal ansehen“ und „Nachrichten senden“ erlauben.

### Einschränkungen

Keine eigene Wartezeit im Befehl hinterlegt.

### Beispiele

`>joindm`

## Befehl joindm message

### Beschreibung

Text festlegen.

### Funktionsweise

- Präfix: `>joindm message <text>`
- Kurzformen: `>joindm set`

### Voraussetzungen

- Keine besonderen Voraussetzungen im Quellstand.
- Der Bereich „Beitritts-DM“ ist eingeschaltet.

### Benötigte Berechtigungen

- Du: Server verwalten
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Den Bereich richtest du unter Dashboard → Server auswählen → Community → Mehr → Beitritts-DM ein.

### Bedienung

- `text` (Pflicht)

### Dashboard-Navigationspfad

Dashboard → Server auswählen → Community → Mehr → Beitritts-DM

### Häufige Fehler

- Der Bot meldet fehlende Berechtigungen.
- Der Bot bittet darum, die Angaben zu prüfen.

### Problemlösungen

- Du brauchst auf dem Server: Server verwalten.
- Eine Pflichtangabe fehlt oder hat das falsche Format. Beispiel: `>joindm message Text`

### Einschränkungen

Keine eigene Wartezeit im Befehl hinterlegt.

### Beispiele

`>joindm message Text`

## Befehl joindm off

### Beschreibung

Join-DM ausschalten.

### Funktionsweise

- Präfix: `>joindm off`
- Kurzformen: `>joindm disable`

### Voraussetzungen

- Keine besonderen Voraussetzungen im Quellstand.
- Der Bereich „Beitritts-DM“ ist eingeschaltet.

### Benötigte Berechtigungen

- Du: Server verwalten
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Den Bereich richtest du unter Dashboard → Server auswählen → Community → Mehr → Beitritts-DM ein.

### Bedienung

Ohne weitere Angaben aufrufen.

### Dashboard-Navigationspfad

Dashboard → Server auswählen → Community → Mehr → Beitritts-DM

### Häufige Fehler

- Der Bot meldet fehlende Berechtigungen.

### Problemlösungen

- Du brauchst auf dem Server: Server verwalten.

### Einschränkungen

Keine eigene Wartezeit im Befehl hinterlegt.

### Beispiele

`>joindm off`

## Befehl joindm on

### Beschreibung

Join-DM einschalten.

### Funktionsweise

- Präfix: `>joindm on`
- Kurzformen: `>joindm enable`

### Voraussetzungen

- Keine besonderen Voraussetzungen im Quellstand.
- Der Bereich „Beitritts-DM“ ist eingeschaltet.

### Benötigte Berechtigungen

- Du: Server verwalten
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Den Bereich richtest du unter Dashboard → Server auswählen → Community → Mehr → Beitritts-DM ein.

### Bedienung

Ohne weitere Angaben aufrufen.

### Dashboard-Navigationspfad

Dashboard → Server auswählen → Community → Mehr → Beitritts-DM

### Häufige Fehler

- Der Bot meldet fehlende Berechtigungen.

### Problemlösungen

- Du brauchst auf dem Server: Server verwalten.

### Einschränkungen

Keine eigene Wartezeit im Befehl hinterlegt.

### Beispiele

`>joindm on`

## Befehl joindm test

### Beschreibung

Sich selbst die DM schicken.

### Funktionsweise

- Präfix: `>joindm test`

### Voraussetzungen

- Keine besonderen Voraussetzungen im Quellstand.
- Der Bereich „Beitritts-DM“ ist eingeschaltet.

### Benötigte Berechtigungen

- Du: Server verwalten
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Den Bereich richtest du unter Dashboard → Server auswählen → Community → Mehr → Beitritts-DM ein.

### Bedienung

Ohne weitere Angaben aufrufen.

### Dashboard-Navigationspfad

Dashboard → Server auswählen → Community → Mehr → Beitritts-DM

### Häufige Fehler

- Der Bot meldet fehlende Berechtigungen.

### Problemlösungen

- Du brauchst auf dem Server: Server verwalten.

### Einschränkungen

Keine eigene Wartezeit im Befehl hinterlegt.

### Beispiele

`>joindm test`

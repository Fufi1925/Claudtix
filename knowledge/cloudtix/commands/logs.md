<!-- Erzeugt von tools/knowledge/build.py. Nicht von Hand ändern. -->

# Befehle: Logs

## Befehl log

### Beschreibung

Main logging command group. Works with both slash (/) and prefix (!) commands.

### Funktionsweise

- Präfix: `>log`

### Voraussetzungen

- Keine besonderen Voraussetzungen im Quellstand.
- Der Bereich „Protokolle“ ist eingeschaltet.

### Benötigte Berechtigungen

- Du: keine besondere Discord-Berechtigung im Befehl hinterlegt
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Den Bereich richtest du unter Dashboard → Server auswählen → Allgemein → Mehr → Protokolle ein.

### Bedienung

Ohne weitere Angaben aufrufen.

Unterbefehle: `log config`, `log export`, `log ignore`, `log reset`, `log search`, `log setup`, `log status`, `log test`, `log toggle`

### Dashboard-Navigationspfad

Dashboard → Server auswählen → Allgemein → Mehr → Protokolle

### Häufige Fehler

- Der Bot reagiert nicht.

### Problemlösungen

- Präfix prüfen und dem Bot im Kanal „Kanal ansehen“ und „Nachrichten senden“ erlauben.

### Einschränkungen

Keine eigene Wartezeit im Befehl hinterlegt.

### Beispiele

`>log`

## Befehl log config

### Beschreibung

Fully interactive configuration menu.

### Funktionsweise

- Präfix: `>log config`

### Voraussetzungen

- Keine besonderen Voraussetzungen im Quellstand.
- Der Bereich „Protokolle“ ist eingeschaltet.

### Benötigte Berechtigungen

- Du: Server verwalten
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Den Bereich richtest du unter Dashboard → Server auswählen → Allgemein → Mehr → Protokolle ein.

### Bedienung

Ohne weitere Angaben aufrufen.

### Dashboard-Navigationspfad

Dashboard → Server auswählen → Allgemein → Mehr → Protokolle

### Häufige Fehler

- Der Bot meldet fehlende Berechtigungen.

### Problemlösungen

- Du brauchst auf dem Server: Server verwalten.

### Einschränkungen

Keine eigene Wartezeit im Befehl hinterlegt.

### Beispiele

`>log config`

## Befehl log export

### Beschreibung

Export log data for the specified number of days.

### Funktionsweise

- Präfix: `>log export [days=7]`

### Voraussetzungen

- Keine besonderen Voraussetzungen im Quellstand.
- Der Bereich „Protokolle“ ist eingeschaltet.

### Benötigte Berechtigungen

- Du: Server verwalten
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Den Bereich richtest du unter Dashboard → Server auswählen → Allgemein → Mehr → Protokolle ein.

### Bedienung

- `days` (freiwillig)

### Dashboard-Navigationspfad

Dashboard → Server auswählen → Allgemein → Mehr → Protokolle

### Häufige Fehler

- Der Bot meldet fehlende Berechtigungen.
- Der Bot nennt eine Wartezeit.

### Problemlösungen

- Du brauchst auf dem Server: Server verwalten.
- Der Befehl ist 1 Mal je 300 Sekunden möglich. Warte die genannte Zeit ab.

### Einschränkungen

1 Aufruf(e) je 300 Sekunden.

### Beispiele

`>log export`

## Befehl log ignore

### Beschreibung

Manage ignore lists.

### Funktionsweise

- Präfix: `>log ignore [action=list] [target_type] [target]`

### Voraussetzungen

- Keine besonderen Voraussetzungen im Quellstand.
- Der Bereich „Protokolle“ ist eingeschaltet.

### Benötigte Berechtigungen

- Du: Server verwalten
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Den Bereich richtest du unter Dashboard → Server auswählen → Allgemein → Mehr → Protokolle ein.

### Bedienung

- `action` (freiwillig)
- `target_type` (freiwillig)
- `target` (freiwillig)

### Dashboard-Navigationspfad

Dashboard → Server auswählen → Allgemein → Mehr → Protokolle

### Häufige Fehler

- Der Bot meldet fehlende Berechtigungen.

### Problemlösungen

- Du brauchst auf dem Server: Server verwalten.

### Einschränkungen

Keine eigene Wartezeit im Befehl hinterlegt.

### Beispiele

`>log ignore`

## Befehl log reset

### Beschreibung

Reset logging configuration for the guild.

### Funktionsweise

- Präfix: `>log reset`

### Voraussetzungen

- Keine besonderen Voraussetzungen im Quellstand.
- Der Bereich „Protokolle“ ist eingeschaltet.

### Benötigte Berechtigungen

- Du: Server verwalten
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Den Bereich richtest du unter Dashboard → Server auswählen → Allgemein → Mehr → Protokolle ein.

### Bedienung

Ohne weitere Angaben aufrufen.

### Dashboard-Navigationspfad

Dashboard → Server auswählen → Allgemein → Mehr → Protokolle

### Häufige Fehler

- Der Bot meldet fehlende Berechtigungen.

### Problemlösungen

- Du brauchst auf dem Server: Server verwalten.

### Einschränkungen

Keine eigene Wartezeit im Befehl hinterlegt.

### Beispiele

`>log reset`

## Befehl log search

### Beschreibung

Search through logs with comprehensive filtering options.

### Funktionsweise

- Präfix: `>log search [user] [category] [hours=24]`

### Voraussetzungen

- Keine besonderen Voraussetzungen im Quellstand.
- Der Bereich „Protokolle“ ist eingeschaltet.

### Benötigte Berechtigungen

- Du: Server verwalten
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Den Bereich richtest du unter Dashboard → Server auswählen → Allgemein → Mehr → Protokolle ein.

### Bedienung

- `user` (freiwillig)
- `category` (freiwillig)
- `hours` (freiwillig)

### Dashboard-Navigationspfad

Dashboard → Server auswählen → Allgemein → Mehr → Protokolle

### Häufige Fehler

- Der Bot meldet fehlende Berechtigungen.
- Der Bot nennt eine Wartezeit.

### Problemlösungen

- Du brauchst auf dem Server: Server verwalten.
- Der Befehl ist 5 Mal je 60 Sekunden möglich. Warte die genannte Zeit ab.

### Einschränkungen

5 Aufruf(e) je 60 Sekunden.

### Beispiele

`>log search`

## Befehl log setup

### Beschreibung

Enhanced interactive setup with improved user experience.

### Funktionsweise

- Präfix: `>log setup`

### Voraussetzungen

- Keine besonderen Voraussetzungen im Quellstand.
- Der Bereich „Protokolle“ ist eingeschaltet.

### Benötigte Berechtigungen

- Du: Server verwalten
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Den Bereich richtest du unter Dashboard → Server auswählen → Allgemein → Mehr → Protokolle ein.

### Bedienung

Ohne weitere Angaben aufrufen.

### Dashboard-Navigationspfad

Dashboard → Server auswählen → Allgemein → Mehr → Protokolle

### Häufige Fehler

- Der Bot meldet fehlende Berechtigungen.
- Der Bot nennt eine Wartezeit.

### Problemlösungen

- Du brauchst auf dem Server: Server verwalten.
- Der Befehl ist 1 Mal je 30 Sekunden möglich. Warte die genannte Zeit ab.

### Einschränkungen

1 Aufruf(e) je 30 Sekunden.

### Beispiele

`>log setup`

## Befehl log status

### Beschreibung

Display comprehensive logging status.

### Funktionsweise

- Präfix: `>log status`

### Voraussetzungen

- Keine besonderen Voraussetzungen im Quellstand.
- Der Bereich „Protokolle“ ist eingeschaltet.

### Benötigte Berechtigungen

- Du: Server verwalten
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Den Bereich richtest du unter Dashboard → Server auswählen → Allgemein → Mehr → Protokolle ein.

### Bedienung

Ohne weitere Angaben aufrufen.

### Dashboard-Navigationspfad

Dashboard → Server auswählen → Allgemein → Mehr → Protokolle

### Häufige Fehler

- Der Bot meldet fehlende Berechtigungen.

### Problemlösungen

- Du brauchst auf dem Server: Server verwalten.

### Einschränkungen

Keine eigene Wartezeit im Befehl hinterlegt.

### Beispiele

`>log status`

## Befehl log test

### Beschreibung

Send test log messages.

### Funktionsweise

- Präfix: `>log test [category]`

### Voraussetzungen

- Keine besonderen Voraussetzungen im Quellstand.
- Der Bereich „Protokolle“ ist eingeschaltet.

### Benötigte Berechtigungen

- Du: Server verwalten
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Den Bereich richtest du unter Dashboard → Server auswählen → Allgemein → Mehr → Protokolle ein.

### Bedienung

- `category` (freiwillig)

### Dashboard-Navigationspfad

Dashboard → Server auswählen → Allgemein → Mehr → Protokolle

### Häufige Fehler

- Der Bot meldet fehlende Berechtigungen.

### Problemlösungen

- Du brauchst auf dem Server: Server verwalten.

### Einschränkungen

Keine eigene Wartezeit im Befehl hinterlegt.

### Beispiele

`>log test`

## Befehl log toggle

### Beschreibung

Toggle logging categories on/off.

### Funktionsweise

- Präfix: `>log toggle <category> <enabled>`

### Voraussetzungen

- Keine besonderen Voraussetzungen im Quellstand.
- Der Bereich „Protokolle“ ist eingeschaltet.

### Benötigte Berechtigungen

- Du: Server verwalten
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Den Bereich richtest du unter Dashboard → Server auswählen → Allgemein → Mehr → Protokolle ein.

### Bedienung

- `category` (Pflicht)
- `enabled` (Pflicht)

### Dashboard-Navigationspfad

Dashboard → Server auswählen → Allgemein → Mehr → Protokolle

### Häufige Fehler

- Der Bot meldet fehlende Berechtigungen.
- Der Bot bittet darum, die Angaben zu prüfen.

### Problemlösungen

- Du brauchst auf dem Server: Server verwalten.
- Eine Pflichtangabe fehlt oder hat das falsche Format. Beispiel: `>log toggle Text true`

### Einschränkungen

Keine eigene Wartezeit im Befehl hinterlegt.

### Beispiele

`>log toggle Text true`

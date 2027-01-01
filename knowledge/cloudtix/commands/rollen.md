<!-- Erzeugt von tools/knowledge/build.py. Nicht von Hand ändern. -->

# Befehle: Rollen

## Befehl createrr

### Beschreibung

Create a reaction role.

### Funktionsweise

- Präfix: `>createrr <channel> <message_id> <emoji> <role>`

### Voraussetzungen

- Keine besonderen Voraussetzungen im Quellstand.
- Der Bereich „Reaktions-Rollen“ ist eingeschaltet.

### Benötigte Berechtigungen

- Du: Rollen verwalten
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Den Bereich richtest du unter Dashboard → Server auswählen → Community → Mehr → Reaktions-Rollen ein.

### Bedienung

- `channel` (Pflicht)
- `message_id` (Pflicht)
- `emoji` (Pflicht)
- `role` (Pflicht)

### Dashboard-Navigationspfad

Dashboard → Server auswählen → Community → Mehr → Reaktions-Rollen

### Häufige Fehler

- Der Bot meldet fehlende Berechtigungen.
- Der Bot bittet darum, die Angaben zu prüfen.

### Problemlösungen

- Du brauchst auf dem Server: Rollen verwalten.
- Eine Pflichtangabe fehlt oder hat das falsche Format. Beispiel: `>createrr #kanal 5 Text @Rolle`

### Einschränkungen

Keine eigene Wartezeit im Befehl hinterlegt.

### Beispiele

`>createrr #kanal 5 Text @Rolle`

## Befehl dmrr

### Beschreibung

Enable or disable DM messages for reaction roles.

### Funktionsweise

- Präfix: `>dmrr <enable|disable>`

### Voraussetzungen

- Keine besonderen Voraussetzungen im Quellstand.
- Der Bereich „Reaktions-Rollen“ ist eingeschaltet.

### Benötigte Berechtigungen

- Du: Server verwalten
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Den Bereich richtest du unter Dashboard → Server auswählen → Community → Mehr → Reaktions-Rollen ein.

### Bedienung

- `mode` (Pflicht)

### Dashboard-Navigationspfad

Dashboard → Server auswählen → Community → Mehr → Reaktions-Rollen

### Häufige Fehler

- Der Bot meldet fehlende Berechtigungen.
- Der Bot bittet darum, die Angaben zu prüfen.

### Problemlösungen

- Du brauchst auf dem Server: Server verwalten.
- Eine Pflichtangabe fehlt oder hat das falsche Format. Beispiel: `>dmrr Text`

### Einschränkungen

Keine eigene Wartezeit im Befehl hinterlegt.

### Beispiele

`>dmrr Text`

## Befehl setup

### Beschreibung

Set up custom role commands.

### Funktionsweise

- Präfix: `>setup`

### Voraussetzungen

- Keine besonderen Voraussetzungen im Quellstand.
- Der Bereich „Eigene Rollen“ ist eingeschaltet.

### Benötigte Berechtigungen

- Du: Administrator
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Den Bereich richtest du unter Dashboard → Server auswählen → Community → Mehr → Eigene Rollen ein.

### Bedienung

Ohne weitere Angaben aufrufen.

Unterbefehle: `setup create`, `setup delete`, `setup list`, `setup reqrole`, `setup reset`

### Dashboard-Navigationspfad

Dashboard → Server auswählen → Community → Mehr → Eigene Rollen

### Häufige Fehler

- Der Bot meldet fehlende Berechtigungen.
- Der Bot nennt eine Wartezeit.

### Problemlösungen

- Du brauchst auf dem Server: Administrator.
- Der Befehl ist 1 Mal je 3 Sekunden möglich. Warte die genannte Zeit ab.

### Einschränkungen

1 Aufruf(e) je 3 Sekunden.

### Beispiele

`>setup`

## Befehl setup create

### Beschreibung

Create a custom role command.

### Funktionsweise

- Präfix: `>setup create <name> <role>`

### Voraussetzungen

- Keine besonderen Voraussetzungen im Quellstand.
- Der Bereich „Eigene Rollen“ ist eingeschaltet.

### Benötigte Berechtigungen

- Du: Administrator
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Den Bereich richtest du unter Dashboard → Server auswählen → Community → Mehr → Eigene Rollen ein.

### Bedienung

- `name` (Pflicht)
- `role` (Pflicht)

### Dashboard-Navigationspfad

Dashboard → Server auswählen → Community → Mehr → Eigene Rollen

### Häufige Fehler

- Der Bot meldet fehlende Berechtigungen.
- Der Bot bittet darum, die Angaben zu prüfen.
- Der Bot nennt eine Wartezeit.

### Problemlösungen

- Du brauchst auf dem Server: Administrator.
- Eine Pflichtangabe fehlt oder hat das falsche Format. Beispiel: `>setup create Text @Rolle`
- Der Befehl ist 1 Mal je 5 Sekunden möglich. Warte die genannte Zeit ab.

### Einschränkungen

1 Aufruf(e) je 5 Sekunden.

### Beispiele

`>setup create Text @Rolle`

## Befehl setup delete

### Beschreibung

Delete a custom role command.

### Funktionsweise

- Präfix: `>setup delete <name>`
- Kurzformen: `>setup remove`

### Voraussetzungen

- Keine besonderen Voraussetzungen im Quellstand.
- Der Bereich „Eigene Rollen“ ist eingeschaltet.

### Benötigte Berechtigungen

- Du: Administrator
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Den Bereich richtest du unter Dashboard → Server auswählen → Community → Mehr → Eigene Rollen ein.

### Bedienung

- `name` (Pflicht)

### Dashboard-Navigationspfad

Dashboard → Server auswählen → Community → Mehr → Eigene Rollen

### Häufige Fehler

- Der Bot meldet fehlende Berechtigungen.
- Der Bot bittet darum, die Angaben zu prüfen.
- Der Bot nennt eine Wartezeit.

### Problemlösungen

- Du brauchst auf dem Server: Administrator.
- Eine Pflichtangabe fehlt oder hat das falsche Format. Beispiel: `>setup delete Text`
- Der Befehl ist 1 Mal je 5 Sekunden möglich. Warte die genannte Zeit ab.

### Einschränkungen

1 Aufruf(e) je 5 Sekunden.

### Beispiele

`>setup delete Text`

## Befehl setup list

### Beschreibung

List the custom role commands.

### Funktionsweise

- Präfix: `>setup list`
- Kurzformen: `>setup config`

### Voraussetzungen

- Keine besonderen Voraussetzungen im Quellstand.
- Der Bereich „Eigene Rollen“ ist eingeschaltet.

### Benötigte Berechtigungen

- Du: Administrator
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Den Bereich richtest du unter Dashboard → Server auswählen → Community → Mehr → Eigene Rollen ein.

### Bedienung

Ohne weitere Angaben aufrufen.

### Dashboard-Navigationspfad

Dashboard → Server auswählen → Community → Mehr → Eigene Rollen

### Häufige Fehler

- Der Bot meldet fehlende Berechtigungen.
- Der Bot nennt eine Wartezeit.

### Problemlösungen

- Du brauchst auf dem Server: Administrator.
- Der Befehl ist 1 Mal je 3 Sekunden möglich. Warte die genannte Zeit ab.

### Einschränkungen

1 Aufruf(e) je 3 Sekunden.

### Beispiele

`>setup list`

## Befehl setup reqrole

### Beschreibung

Which role may use the custom role commands

### Funktionsweise

- Präfix: `>setup reqrole <role>`

### Voraussetzungen

- Keine besonderen Voraussetzungen im Quellstand.
- Der Bereich „Eigene Rollen“ ist eingeschaltet.

### Benötigte Berechtigungen

- Du: Administrator
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Den Bereich richtest du unter Dashboard → Server auswählen → Community → Mehr → Eigene Rollen ein.

### Bedienung

- `role` (Pflicht)

### Dashboard-Navigationspfad

Dashboard → Server auswählen → Community → Mehr → Eigene Rollen

### Häufige Fehler

- Der Bot meldet fehlende Berechtigungen.
- Der Bot bittet darum, die Angaben zu prüfen.
- Der Bot nennt eine Wartezeit.

### Problemlösungen

- Du brauchst auf dem Server: Administrator.
- Eine Pflichtangabe fehlt oder hat das falsche Format. Beispiel: `>setup reqrole @Rolle`
- Der Befehl ist 1 Mal je 4 Sekunden möglich. Warte die genannte Zeit ab.

### Einschränkungen

1 Aufruf(e) je 4 Sekunden.

### Beispiele

`>setup reqrole @Rolle`

## Befehl setup reset

### Beschreibung

Delete every custom role command.

### Funktionsweise

- Präfix: `>setup reset`

### Voraussetzungen

- Keine besonderen Voraussetzungen im Quellstand.
- Der Bereich „Eigene Rollen“ ist eingeschaltet.

### Benötigte Berechtigungen

- Du: Administrator
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Den Bereich richtest du unter Dashboard → Server auswählen → Community → Mehr → Eigene Rollen ein.

### Bedienung

Ohne weitere Angaben aufrufen.

### Dashboard-Navigationspfad

Dashboard → Server auswählen → Community → Mehr → Eigene Rollen

### Häufige Fehler

- Der Bot meldet fehlende Berechtigungen.
- Der Bot nennt eine Wartezeit.

### Problemlösungen

- Du brauchst auf dem Server: Administrator.
- Der Befehl ist 1 Mal je 4 Sekunden möglich. Warte die genannte Zeit ab.

### Einschränkungen

1 Aufruf(e) je 4 Sekunden.

### Beispiele

`>setup reset`

## Befehl vanity

### Beschreibung

Rolle für Werbung im Status.

### Funktionsweise

- Präfix: `>vanity`
- Kurzformen: `>vanityroles`

### Voraussetzungen

- Keine besonderen Voraussetzungen im Quellstand.
- Der Bereich „Vanity-Rollen“ ist eingeschaltet.

### Benötigte Berechtigungen

- Du: keine besondere Discord-Berechtigung im Befehl hinterlegt
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Den Bereich richtest du unter Dashboard → Server auswählen → Community → Mehr → Vanity-Rollen ein.

### Bedienung

Ohne weitere Angaben aufrufen.

Unterbefehle: `vanity add`, `vanity remove`, `vanity sync`

### Dashboard-Navigationspfad

Dashboard → Server auswählen → Community → Mehr → Vanity-Rollen

### Häufige Fehler

- Der Bot reagiert nicht.

### Problemlösungen

- Präfix prüfen und dem Bot im Kanal „Kanal ansehen“ und „Nachrichten senden“ erlauben.

### Einschränkungen

Keine eigene Wartezeit im Befehl hinterlegt.

### Beispiele

`>vanity`

## Befehl vanity add

### Beschreibung

Auslöser anlegen.

### Funktionsweise

- Präfix: `>vanity add <trigger> <role> [log_channel]`
- Kurzformen: `>vanity setup`

### Voraussetzungen

- Keine besonderen Voraussetzungen im Quellstand.
- Der Bereich „Vanity-Rollen“ ist eingeschaltet.

### Benötigte Berechtigungen

- Du: Server verwalten
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Den Bereich richtest du unter Dashboard → Server auswählen → Community → Mehr → Vanity-Rollen ein.

### Bedienung

- `trigger` (Pflicht)
- `role` (Pflicht)
- `log_channel` (freiwillig)

### Dashboard-Navigationspfad

Dashboard → Server auswählen → Community → Mehr → Vanity-Rollen

### Häufige Fehler

- Der Bot meldet fehlende Berechtigungen.
- Der Bot bittet darum, die Angaben zu prüfen.

### Problemlösungen

- Du brauchst auf dem Server: Server verwalten.
- Eine Pflichtangabe fehlt oder hat das falsche Format. Beispiel: `>vanity add Text @Rolle`

### Einschränkungen

Keine eigene Wartezeit im Befehl hinterlegt.

### Beispiele

`>vanity add Text @Rolle`

## Befehl vanity remove

### Beschreibung

Auslöser entfernen.

### Funktionsweise

- Präfix: `>vanity remove <trigger>`
- Kurzformen: `>vanity delete`

### Voraussetzungen

- Keine besonderen Voraussetzungen im Quellstand.
- Der Bereich „Vanity-Rollen“ ist eingeschaltet.

### Benötigte Berechtigungen

- Du: Server verwalten
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Den Bereich richtest du unter Dashboard → Server auswählen → Community → Mehr → Vanity-Rollen ein.

### Bedienung

- `trigger` (Pflicht)

### Dashboard-Navigationspfad

Dashboard → Server auswählen → Community → Mehr → Vanity-Rollen

### Häufige Fehler

- Der Bot meldet fehlende Berechtigungen.
- Der Bot bittet darum, die Angaben zu prüfen.

### Problemlösungen

- Du brauchst auf dem Server: Server verwalten.
- Eine Pflichtangabe fehlt oder hat das falsche Format. Beispiel: `>vanity remove Text`

### Einschränkungen

Keine eigene Wartezeit im Befehl hinterlegt.

### Beispiele

`>vanity remove Text`

## Befehl vanity sync

### Beschreibung

Walk every member once.

Needed after adding a setup, because presence events only fire on
a *change* — somebody who already had the trigger in their status
would otherwise wait until they next edited it.

### Funktionsweise

- Präfix: `>vanity sync`

### Voraussetzungen

- Keine besonderen Voraussetzungen im Quellstand.
- Der Bereich „Vanity-Rollen“ ist eingeschaltet.

### Benötigte Berechtigungen

- Du: Server verwalten
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Den Bereich richtest du unter Dashboard → Server auswählen → Community → Mehr → Vanity-Rollen ein.

### Bedienung

Ohne weitere Angaben aufrufen.

### Dashboard-Navigationspfad

Dashboard → Server auswählen → Community → Mehr → Vanity-Rollen

### Häufige Fehler

- Der Bot meldet fehlende Berechtigungen.
- Der Bot nennt eine Wartezeit.

### Problemlösungen

- Du brauchst auf dem Server: Server verwalten.
- Der Befehl ist 1 Mal je 60 Sekunden möglich. Warte die genannte Zeit ab.

### Einschränkungen

1 Aufruf(e) je 60 Sekunden.

### Beispiele

`>vanity sync`

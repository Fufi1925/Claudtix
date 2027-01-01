<!-- Erzeugt von tools/knowledge/build.py. Nicht von Hand ändern. -->

# Befehle: Automatisch

## Befehl autoresponder

### Beschreibung

Manage autoresponders in the server.

### Funktionsweise

- Präfix: `>autoresponder`
- Kurzformen: `>ar`

### Voraussetzungen

- Keine besonderen Voraussetzungen im Quellstand.
- Der Bereich „Autoresponder“ ist eingeschaltet.

### Benötigte Berechtigungen

- Du: keine besondere Discord-Berechtigung im Befehl hinterlegt
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Den Bereich richtest du unter Dashboard → Server auswählen → Community → Mehr → Autoresponder ein.

### Bedienung

Ohne weitere Angaben aufrufen.

Unterbefehle: `autoresponder config`, `autoresponder create`, `autoresponder delete`, `autoresponder edit`

### Dashboard-Navigationspfad

Dashboard → Server auswählen → Community → Mehr → Autoresponder

### Häufige Fehler

- Der Bot nennt eine Wartezeit.

### Problemlösungen

- Der Befehl ist 1 Mal je 5 Sekunden möglich. Warte die genannte Zeit ab.

### Einschränkungen

1 Aufruf(e) je 5 Sekunden.

### Beispiele

`>autoresponder`

## Befehl autoresponder config

### Beschreibung

List all autoresponders in the server.

### Funktionsweise

- Präfix: `>autoresponder config`

### Voraussetzungen

- Keine besonderen Voraussetzungen im Quellstand.
- Der Bereich „Autoresponder“ ist eingeschaltet.

### Benötigte Berechtigungen

- Du: Administrator
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Den Bereich richtest du unter Dashboard → Server auswählen → Community → Mehr → Autoresponder ein.

### Bedienung

Ohne weitere Angaben aufrufen.

### Dashboard-Navigationspfad

Dashboard → Server auswählen → Community → Mehr → Autoresponder

### Häufige Fehler

- Der Bot meldet fehlende Berechtigungen.
- Der Bot nennt eine Wartezeit.

### Problemlösungen

- Du brauchst auf dem Server: Administrator.
- Der Befehl ist 1 Mal je 5 Sekunden möglich. Warte die genannte Zeit ab.

### Einschränkungen

1 Aufruf(e) je 5 Sekunden.

### Beispiele

`>autoresponder config`

## Befehl autoresponder create

### Beschreibung

Create a new autoresponder.

### Funktionsweise

- Präfix: `>autoresponder create <name> <message>`

### Voraussetzungen

- Keine besonderen Voraussetzungen im Quellstand.
- Der Bereich „Autoresponder“ ist eingeschaltet.

### Benötigte Berechtigungen

- Du: Administrator
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Den Bereich richtest du unter Dashboard → Server auswählen → Community → Mehr → Autoresponder ein.

### Bedienung

- `name` (Pflicht)
- `message` (Pflicht)

### Dashboard-Navigationspfad

Dashboard → Server auswählen → Community → Mehr → Autoresponder

### Häufige Fehler

- Der Bot meldet fehlende Berechtigungen.
- Der Bot bittet darum, die Angaben zu prüfen.
- Der Bot nennt eine Wartezeit.

### Problemlösungen

- Du brauchst auf dem Server: Administrator.
- Eine Pflichtangabe fehlt oder hat das falsche Format. Beispiel: `>autoresponder create Text Text`
- Der Befehl ist 1 Mal je 5 Sekunden möglich. Warte die genannte Zeit ab.

### Einschränkungen

1 Aufruf(e) je 5 Sekunden.

### Beispiele

`>autoresponder create Text Text`

## Befehl autoresponder delete

### Beschreibung

Delete an existing autoresponder.

### Funktionsweise

- Präfix: `>autoresponder delete <name>`

### Voraussetzungen

- Keine besonderen Voraussetzungen im Quellstand.
- Der Bereich „Autoresponder“ ist eingeschaltet.

### Benötigte Berechtigungen

- Du: Administrator
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Den Bereich richtest du unter Dashboard → Server auswählen → Community → Mehr → Autoresponder ein.

### Bedienung

- `name` (Pflicht)

### Dashboard-Navigationspfad

Dashboard → Server auswählen → Community → Mehr → Autoresponder

### Häufige Fehler

- Der Bot meldet fehlende Berechtigungen.
- Der Bot bittet darum, die Angaben zu prüfen.
- Der Bot nennt eine Wartezeit.

### Problemlösungen

- Du brauchst auf dem Server: Administrator.
- Eine Pflichtangabe fehlt oder hat das falsche Format. Beispiel: `>autoresponder delete Text`
- Der Befehl ist 1 Mal je 5 Sekunden möglich. Warte die genannte Zeit ab.

### Einschränkungen

1 Aufruf(e) je 5 Sekunden.

### Beispiele

`>autoresponder delete Text`

## Befehl autoresponder edit

### Beschreibung

Edit an existing autoresponder.

### Funktionsweise

- Präfix: `>autoresponder edit <name> <message>`

### Voraussetzungen

- Keine besonderen Voraussetzungen im Quellstand.
- Der Bereich „Autoresponder“ ist eingeschaltet.

### Benötigte Berechtigungen

- Du: Administrator
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Den Bereich richtest du unter Dashboard → Server auswählen → Community → Mehr → Autoresponder ein.

### Bedienung

- `name` (Pflicht)
- `message` (Pflicht)

### Dashboard-Navigationspfad

Dashboard → Server auswählen → Community → Mehr → Autoresponder

### Häufige Fehler

- Der Bot meldet fehlende Berechtigungen.
- Der Bot bittet darum, die Angaben zu prüfen.
- Der Bot nennt eine Wartezeit.

### Problemlösungen

- Du brauchst auf dem Server: Administrator.
- Eine Pflichtangabe fehlt oder hat das falsche Format. Beispiel: `>autoresponder edit Text Text`
- Der Befehl ist 1 Mal je 5 Sekunden möglich. Warte die genannte Zeit ab.

### Einschränkungen

1 Aufruf(e) je 5 Sekunden.

### Beispiele

`>autoresponder edit Text Text`

## Befehl autorole

### Beschreibung

Configure automatic roles for joining members or bots.

### Funktionsweise

- Präfix: `>autorole`

### Voraussetzungen

- Der Befehl läuft auf einem Server, nicht in Direktnachrichten.
- Der Bereich „Auto-Rolle“ ist eingeschaltet.

### Benötigte Berechtigungen

- Du: Administrator
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Den Bereich richtest du unter Dashboard → Server auswählen → Community → Mehr → Auto-Rolle ein.

### Bedienung

Ohne weitere Angaben aufrufen.

Unterbefehle: `autorole bots`, `autorole config`, `autorole humans`, `autorole reset`

### Dashboard-Navigationspfad

Dashboard → Server auswählen → Community → Mehr → Auto-Rolle

### Häufige Fehler

- Der Bot meldet fehlende Berechtigungen.
- Der Bot nennt eine Wartezeit.

### Problemlösungen

- Du brauchst auf dem Server: Administrator.
- Der Befehl ist 1 Mal je 5 Sekunden möglich. Warte die genannte Zeit ab.

### Einschränkungen

1 Aufruf(e) je 5 Sekunden.

### Beispiele

`>autorole`

## Befehl autorole bots

### Beschreibung

Setup autoroles for bots

### Funktionsweise

- Präfix: `>autorole bots`

### Voraussetzungen

- Der Befehl läuft auf einem Server, nicht in Direktnachrichten.
- Der Bereich „Auto-Rolle“ ist eingeschaltet.

### Benötigte Berechtigungen

- Du: Administrator
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Den Bereich richtest du unter Dashboard → Server auswählen → Community → Mehr → Auto-Rolle ein.

### Bedienung

Ohne weitere Angaben aufrufen.

Unterbefehle: `autorole bots add`, `autorole bots remove`

### Dashboard-Navigationspfad

Dashboard → Server auswählen → Community → Mehr → Auto-Rolle

### Häufige Fehler

- Der Bot meldet fehlende Berechtigungen.

### Problemlösungen

- Du brauchst auf dem Server: Administrator.

### Einschränkungen

Keine eigene Wartezeit im Befehl hinterlegt.

### Beispiele

`>autorole bots`

## Befehl autorole bots add

### Beschreibung

Add role to bot Autoroles.

### Funktionsweise

- Präfix: `>autorole bots add <role>`

### Voraussetzungen

- Der Befehl läuft auf einem Server, nicht in Direktnachrichten.
- Der Bereich „Auto-Rolle“ ist eingeschaltet.

### Benötigte Berechtigungen

- Du: Administrator
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Den Bereich richtest du unter Dashboard → Server auswählen → Community → Mehr → Auto-Rolle ein.

### Bedienung

- `role` (Pflicht)

### Dashboard-Navigationspfad

Dashboard → Server auswählen → Community → Mehr → Auto-Rolle

### Häufige Fehler

- Der Bot meldet fehlende Berechtigungen.
- Der Bot bittet darum, die Angaben zu prüfen.
- Der Bot nennt eine Wartezeit.

### Problemlösungen

- Du brauchst auf dem Server: Administrator.
- Eine Pflichtangabe fehlt oder hat das falsche Format. Beispiel: `>autorole bots add @Rolle`
- Der Befehl ist 1 Mal je 3 Sekunden möglich. Warte die genannte Zeit ab.

### Einschränkungen

1 Aufruf(e) je 3 Sekunden.

### Beispiele

`>autorole bots add @Rolle`

## Befehl autorole bots remove

### Beschreibung

Remove a role from bot Autoroles.

### Funktionsweise

- Präfix: `>autorole bots remove <role>`

### Voraussetzungen

- Der Befehl läuft auf einem Server, nicht in Direktnachrichten.
- Der Bereich „Auto-Rolle“ ist eingeschaltet.

### Benötigte Berechtigungen

- Du: Administrator
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Den Bereich richtest du unter Dashboard → Server auswählen → Community → Mehr → Auto-Rolle ein.

### Bedienung

- `role` (Pflicht)

### Dashboard-Navigationspfad

Dashboard → Server auswählen → Community → Mehr → Auto-Rolle

### Häufige Fehler

- Der Bot meldet fehlende Berechtigungen.
- Der Bot bittet darum, die Angaben zu prüfen.
- Der Bot nennt eine Wartezeit.

### Problemlösungen

- Du brauchst auf dem Server: Administrator.
- Eine Pflichtangabe fehlt oder hat das falsche Format. Beispiel: `>autorole bots remove @Rolle`
- Der Befehl ist 1 Mal je 3 Sekunden möglich. Warte die genannte Zeit ab.

### Einschränkungen

1 Aufruf(e) je 3 Sekunden.

### Beispiele

`>autorole bots remove @Rolle`

## Befehl autorole config

### Beschreibung

Shows the current autorole configuration

### Funktionsweise

- Präfix: `>autorole config`

### Voraussetzungen

- Der Befehl läuft auf einem Server, nicht in Direktnachrichten.
- Der Bereich „Auto-Rolle“ ist eingeschaltet.

### Benötigte Berechtigungen

- Du: Administrator
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Den Bereich richtest du unter Dashboard → Server auswählen → Community → Mehr → Auto-Rolle ein.

### Bedienung

Ohne weitere Angaben aufrufen.

### Dashboard-Navigationspfad

Dashboard → Server auswählen → Community → Mehr → Auto-Rolle

### Häufige Fehler

- Der Bot meldet fehlende Berechtigungen.
- Der Bot nennt eine Wartezeit.

### Problemlösungen

- Du brauchst auf dem Server: Administrator.
- Der Befehl ist 1 Mal je 5 Sekunden möglich. Warte die genannte Zeit ab.

### Einschränkungen

1 Aufruf(e) je 5 Sekunden.

### Beispiele

`>autorole config`

## Befehl autorole humans

### Beschreibung

Setup autoroles for human

### Funktionsweise

- Präfix: `>autorole humans`

### Voraussetzungen

- Der Befehl läuft auf einem Server, nicht in Direktnachrichten.
- Der Bereich „Auto-Rolle“ ist eingeschaltet.

### Benötigte Berechtigungen

- Du: Administrator
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Den Bereich richtest du unter Dashboard → Server auswählen → Community → Mehr → Auto-Rolle ein.

### Bedienung

Ohne weitere Angaben aufrufen.

Unterbefehle: `autorole humans add`, `autorole humans remove`

### Dashboard-Navigationspfad

Dashboard → Server auswählen → Community → Mehr → Auto-Rolle

### Häufige Fehler

- Der Bot meldet fehlende Berechtigungen.

### Problemlösungen

- Du brauchst auf dem Server: Administrator.

### Einschränkungen

Keine eigene Wartezeit im Befehl hinterlegt.

### Beispiele

`>autorole humans`

## Befehl autorole humans add

### Beschreibung

Add role to list of human Autoroles.

### Funktionsweise

- Präfix: `>autorole humans add <role>`

### Voraussetzungen

- Der Befehl läuft auf einem Server, nicht in Direktnachrichten.
- Der Bereich „Auto-Rolle“ ist eingeschaltet.

### Benötigte Berechtigungen

- Du: Administrator
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Den Bereich richtest du unter Dashboard → Server auswählen → Community → Mehr → Auto-Rolle ein.

### Bedienung

- `role` (Pflicht)

### Dashboard-Navigationspfad

Dashboard → Server auswählen → Community → Mehr → Auto-Rolle

### Häufige Fehler

- Der Bot meldet fehlende Berechtigungen.
- Der Bot bittet darum, die Angaben zu prüfen.
- Der Bot nennt eine Wartezeit.

### Problemlösungen

- Du brauchst auf dem Server: Administrator.
- Eine Pflichtangabe fehlt oder hat das falsche Format. Beispiel: `>autorole humans add @Rolle`
- Der Befehl ist 1 Mal je 3 Sekunden möglich. Warte die genannte Zeit ab.

### Einschränkungen

1 Aufruf(e) je 3 Sekunden.

### Beispiele

`>autorole humans add @Rolle`

## Befehl autorole humans remove

### Beschreibung

Remove a role from human Autoroles.

### Funktionsweise

- Präfix: `>autorole humans remove <role>`

### Voraussetzungen

- Der Befehl läuft auf einem Server, nicht in Direktnachrichten.
- Der Bereich „Auto-Rolle“ ist eingeschaltet.

### Benötigte Berechtigungen

- Du: Administrator
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Den Bereich richtest du unter Dashboard → Server auswählen → Community → Mehr → Auto-Rolle ein.

### Bedienung

- `role` (Pflicht)

### Dashboard-Navigationspfad

Dashboard → Server auswählen → Community → Mehr → Auto-Rolle

### Häufige Fehler

- Der Bot meldet fehlende Berechtigungen.
- Der Bot bittet darum, die Angaben zu prüfen.
- Der Bot nennt eine Wartezeit.

### Problemlösungen

- Du brauchst auf dem Server: Administrator.
- Eine Pflichtangabe fehlt oder hat das falsche Format. Beispiel: `>autorole humans remove @Rolle`
- Der Befehl ist 1 Mal je 3 Sekunden möglich. Warte die genannte Zeit ab.

### Einschränkungen

1 Aufruf(e) je 3 Sekunden.

### Beispiele

`>autorole humans remove @Rolle`

## Befehl autorole reset

### Beschreibung

Clear autorole config in the Guild

### Funktionsweise

- Präfix: `>autorole reset`

### Voraussetzungen

- Der Befehl läuft auf einem Server, nicht in Direktnachrichten.
- Der Bereich „Auto-Rolle“ ist eingeschaltet.

### Benötigte Berechtigungen

- Du: Administrator
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Den Bereich richtest du unter Dashboard → Server auswählen → Community → Mehr → Auto-Rolle ein.

### Bedienung

Ohne weitere Angaben aufrufen.

Unterbefehle: `autorole reset all`, `autorole reset bots`, `autorole reset humans`

### Dashboard-Navigationspfad

Dashboard → Server auswählen → Community → Mehr → Auto-Rolle

### Häufige Fehler

- Der Bot meldet fehlende Berechtigungen.

### Problemlösungen

- Du brauchst auf dem Server: Administrator.

### Einschränkungen

Keine eigene Wartezeit im Befehl hinterlegt.

### Beispiele

`>autorole reset`

## Befehl autorole reset all

### Beschreibung

Clear all autorole configuration in the Guild

### Funktionsweise

- Präfix: `>autorole reset all`

### Voraussetzungen

- Der Befehl läuft auf einem Server, nicht in Direktnachrichten.
- Der Bereich „Auto-Rolle“ ist eingeschaltet.

### Benötigte Berechtigungen

- Du: Administrator
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Den Bereich richtest du unter Dashboard → Server auswählen → Community → Mehr → Auto-Rolle ein.

### Bedienung

Ohne weitere Angaben aufrufen.

### Dashboard-Navigationspfad

Dashboard → Server auswählen → Community → Mehr → Auto-Rolle

### Häufige Fehler

- Der Bot meldet fehlende Berechtigungen.
- Der Bot nennt eine Wartezeit.

### Problemlösungen

- Du brauchst auf dem Server: Administrator.
- Der Befehl ist 1 Mal je 3 Sekunden möglich. Warte die genannte Zeit ab.

### Einschränkungen

1 Aufruf(e) je 3 Sekunden.

### Beispiele

`>autorole reset all`

## Befehl autorole reset bots

### Beschreibung

Clear autorole configuration for bots

### Funktionsweise

- Präfix: `>autorole reset bots`

### Voraussetzungen

- Der Befehl läuft auf einem Server, nicht in Direktnachrichten.
- Der Bereich „Auto-Rolle“ ist eingeschaltet.

### Benötigte Berechtigungen

- Du: Administrator
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Den Bereich richtest du unter Dashboard → Server auswählen → Community → Mehr → Auto-Rolle ein.

### Bedienung

Ohne weitere Angaben aufrufen.

### Dashboard-Navigationspfad

Dashboard → Server auswählen → Community → Mehr → Auto-Rolle

### Häufige Fehler

- Der Bot meldet fehlende Berechtigungen.
- Der Bot nennt eine Wartezeit.

### Problemlösungen

- Du brauchst auf dem Server: Administrator.
- Der Befehl ist 1 Mal je 3 Sekunden möglich. Warte die genannte Zeit ab.

### Einschränkungen

1 Aufruf(e) je 3 Sekunden.

### Beispiele

`>autorole reset bots`

## Befehl autorole reset humans

### Beschreibung

Clear autorole configuration for humans

### Funktionsweise

- Präfix: `>autorole reset humans`

### Voraussetzungen

- Der Befehl läuft auf einem Server, nicht in Direktnachrichten.
- Der Bereich „Auto-Rolle“ ist eingeschaltet.

### Benötigte Berechtigungen

- Du: Administrator
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Den Bereich richtest du unter Dashboard → Server auswählen → Community → Mehr → Auto-Rolle ein.

### Bedienung

Ohne weitere Angaben aufrufen.

### Dashboard-Navigationspfad

Dashboard → Server auswählen → Community → Mehr → Auto-Rolle

### Häufige Fehler

- Der Bot meldet fehlende Berechtigungen.
- Der Bot nennt eine Wartezeit.

### Problemlösungen

- Du brauchst auf dem Server: Administrator.
- Der Befehl ist 1 Mal je 3 Sekunden möglich. Warte die genannte Zeit ab.

### Einschränkungen

1 Aufruf(e) je 3 Sekunden.

### Beispiele

`>autorole reset humans`

## Befehl react

### Beschreibung

Lists all subcommands of autoreact group.

### Funktionsweise

- Präfix: `>react`
- Kurzformen: `>autoreact`

### Voraussetzungen

- Der Befehl läuft auf einem Server, nicht in Direktnachrichten.
- Der Bereich „Auto-Reaktion“ ist eingeschaltet.

### Benötigte Berechtigungen

- Du: Administrator
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Den Bereich richtest du unter Dashboard → Server auswählen → Community → Mehr → Auto-Reaktion ein.

### Bedienung

Ohne weitere Angaben aufrufen.

Unterbefehle: `react add`, `react list`, `react remove`, `react reset`

### Dashboard-Navigationspfad

Dashboard → Server auswählen → Community → Mehr → Auto-Reaktion

### Häufige Fehler

- Der Bot meldet fehlende Berechtigungen.
- Der Bot nennt eine Wartezeit.

### Problemlösungen

- Du brauchst auf dem Server: Administrator.
- Der Befehl ist 1 Mal je 4 Sekunden möglich. Warte die genannte Zeit ab.

### Einschränkungen

1 Aufruf(e) je 4 Sekunden.

### Beispiele

`>react`

## Befehl react add

### Beschreibung

Adds a trigger and its emojis to the autoreact.

### Funktionsweise

- Präfix: `>react add <trigger> <emojis>`
- Kurzformen: `>react create`, `>react set`

### Voraussetzungen

- Der Befehl läuft auf einem Server, nicht in Direktnachrichten.
- Der Bereich „Auto-Reaktion“ ist eingeschaltet.

### Benötigte Berechtigungen

- Du: Administrator
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Den Bereich richtest du unter Dashboard → Server auswählen → Community → Mehr → Auto-Reaktion ein.

### Bedienung

- `trigger` (Pflicht)
- `emojis` (Pflicht)

### Dashboard-Navigationspfad

Dashboard → Server auswählen → Community → Mehr → Auto-Reaktion

### Häufige Fehler

- Der Bot meldet fehlende Berechtigungen.
- Der Bot bittet darum, die Angaben zu prüfen.
- Der Bot nennt eine Wartezeit.

### Problemlösungen

- Du brauchst auf dem Server: Administrator.
- Eine Pflichtangabe fehlt oder hat das falsche Format. Beispiel: `>react add Text Text`
- Der Befehl ist 1 Mal je 4 Sekunden möglich. Warte die genannte Zeit ab.

### Einschränkungen

1 Aufruf(e) je 4 Sekunden.

### Beispiele

`>react add Text Text`

## Befehl react list

### Beschreibung

Lists all the triggers and their emojis in the autoreact module.

### Funktionsweise

- Präfix: `>react list`
- Kurzformen: `>react config`, `>react show`

### Voraussetzungen

- Der Befehl läuft auf einem Server, nicht in Direktnachrichten.
- Der Bereich „Auto-Reaktion“ ist eingeschaltet.

### Benötigte Berechtigungen

- Du: Administrator
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Den Bereich richtest du unter Dashboard → Server auswählen → Community → Mehr → Auto-Reaktion ein.

### Bedienung

Ohne weitere Angaben aufrufen.

### Dashboard-Navigationspfad

Dashboard → Server auswählen → Community → Mehr → Auto-Reaktion

### Häufige Fehler

- Der Bot meldet fehlende Berechtigungen.
- Der Bot nennt eine Wartezeit.

### Problemlösungen

- Du brauchst auf dem Server: Administrator.
- Der Befehl ist 1 Mal je 4 Sekunden möglich. Warte die genannte Zeit ab.

### Einschränkungen

1 Aufruf(e) je 4 Sekunden.

### Beispiele

`>react list`

## Befehl react remove

### Beschreibung

Removes a trigger and its emojis from the autoreact.

### Funktionsweise

- Präfix: `>react remove <trigger>`
- Kurzformen: `>react clear`, `>react delete`

### Voraussetzungen

- Der Befehl läuft auf einem Server, nicht in Direktnachrichten.
- Der Bereich „Auto-Reaktion“ ist eingeschaltet.

### Benötigte Berechtigungen

- Du: Administrator
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Den Bereich richtest du unter Dashboard → Server auswählen → Community → Mehr → Auto-Reaktion ein.

### Bedienung

- `trigger` (Pflicht)

### Dashboard-Navigationspfad

Dashboard → Server auswählen → Community → Mehr → Auto-Reaktion

### Häufige Fehler

- Der Bot meldet fehlende Berechtigungen.
- Der Bot bittet darum, die Angaben zu prüfen.
- Der Bot nennt eine Wartezeit.

### Problemlösungen

- Du brauchst auf dem Server: Administrator.
- Eine Pflichtangabe fehlt oder hat das falsche Format. Beispiel: `>react remove Text`
- Der Befehl ist 1 Mal je 4 Sekunden möglich. Warte die genannte Zeit ab.

### Einschränkungen

1 Aufruf(e) je 4 Sekunden.

### Beispiele

`>react remove Text`

## Befehl react reset

### Beschreibung

Resets all the triggers and their emojis in the autoreact module.

### Funktionsweise

- Präfix: `>react reset`

### Voraussetzungen

- Der Befehl läuft auf einem Server, nicht in Direktnachrichten.
- Der Bereich „Auto-Reaktion“ ist eingeschaltet.

### Benötigte Berechtigungen

- Du: Administrator
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Den Bereich richtest du unter Dashboard → Server auswählen → Community → Mehr → Auto-Reaktion ein.

### Bedienung

Ohne weitere Angaben aufrufen.

### Dashboard-Navigationspfad

Dashboard → Server auswählen → Community → Mehr → Auto-Reaktion

### Häufige Fehler

- Der Bot meldet fehlende Berechtigungen.
- Der Bot nennt eine Wartezeit.

### Problemlösungen

- Du brauchst auf dem Server: Administrator.
- Der Befehl ist 1 Mal je 4 Sekunden möglich. Warte die genannte Zeit ab.

### Einschränkungen

1 Aufruf(e) je 4 Sekunden.

### Beispiele

`>react reset`

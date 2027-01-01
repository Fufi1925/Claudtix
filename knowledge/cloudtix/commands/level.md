<!-- Erzeugt von tools/knowledge/build.py. Nicht von Hand ändern. -->

# Befehle: Level

## Befehl leaderboard

### Beschreibung

Die Bestenliste des Servers.

### Funktionsweise

- Präfix: `>leaderboard [page=1]`
- Slash: `/leaderboard`
- Kurzformen: `>lb`, `>top`

### Voraussetzungen

- Keine besonderen Voraussetzungen im Quellstand.
- Der Bereich „Level-System“ ist eingeschaltet.

### Benötigte Berechtigungen

- Du: keine besondere Discord-Berechtigung im Befehl hinterlegt
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Den Bereich richtest du unter Dashboard → Server auswählen → Community → Level-System ein.

### Bedienung

- `page` (freiwillig): Page number

### Dashboard-Navigationspfad

Dashboard → Server auswählen → Community → Level-System

### Häufige Fehler

- Der Bot nennt eine Wartezeit.
- Der Slash-Befehl erscheint nicht.

### Problemlösungen

- Der Befehl ist 1 Mal je 10 Sekunden möglich. Warte die genannte Zeit ab.
- Discord neu laden, „Anwendungsbefehle verwenden“ prüfen und unter Servereinstellungen → Integrationen nachsehen.

### Einschränkungen

1 Aufruf(e) je 10 Sekunden.

### Beispiele

`>leaderboard`

## Befehl level

### Beschreibung

Das Level-System einstellen.

### Funktionsweise

- Präfix: `>level`

### Voraussetzungen

- Keine besonderen Voraussetzungen im Quellstand.
- Der Bereich „Level-System“ ist eingeschaltet.

### Benötigte Berechtigungen

- Du: keine besondere Discord-Berechtigung im Befehl hinterlegt
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Den Bereich richtest du unter Dashboard → Server auswählen → Community → Level-System ein.

### Bedienung

Ohne weitere Angaben aufrufen.

Unterbefehle: `level addxp`, `level announce`, `level autodelete`, `level card`, `level channel`, `level color`, `level cooldown`, `level exclude`, `level message`, `level multiplier`, `level off`, `level on`, `level placeholders`, `level reset`, `level reward`, `level setlevel`, `level setxp`, `level stack`, `level stats`, `level thumbnail`, `level xp`

### Dashboard-Navigationspfad

Dashboard → Server auswählen → Community → Level-System

### Häufige Fehler

- Der Bot reagiert nicht.

### Problemlösungen

- Präfix prüfen und dem Bot im Kanal „Kanal ansehen“ und „Nachrichten senden“ erlauben.

### Einschränkungen

Keine eigene Wartezeit im Befehl hinterlegt.

### Beispiele

`>level`

## Befehl level addxp

### Beschreibung

Einem Mitglied XP geben.

### Funktionsweise

- Präfix: `>level addxp <member> <xp>`

### Voraussetzungen

- Keine besonderen Voraussetzungen im Quellstand.
- Der Bereich „Level-System“ ist eingeschaltet.

### Benötigte Berechtigungen

- Du: Server verwalten
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Den Bereich richtest du unter Dashboard → Server auswählen → Community → Level-System ein.

### Bedienung

- `member` (Pflicht)
- `xp` (Pflicht)

### Dashboard-Navigationspfad

Dashboard → Server auswählen → Community → Level-System

### Häufige Fehler

- Der Bot meldet fehlende Berechtigungen.
- Der Bot bittet darum, die Angaben zu prüfen.

### Problemlösungen

- Du brauchst auf dem Server: Server verwalten.
- Eine Pflichtangabe fehlt oder hat das falsche Format. Beispiel: `>level addxp @Mitglied 5`

### Einschränkungen

Keine eigene Wartezeit im Befehl hinterlegt.

### Beispiele

`>level addxp @Mitglied 5`

## Befehl level announce

### Beschreibung

Wo Level-Ups gemeldet werden.

### Funktionsweise

- Präfix: `>level announce [mode]`

### Voraussetzungen

- Keine besonderen Voraussetzungen im Quellstand.
- Der Bereich „Level-System“ ist eingeschaltet.

### Benötigte Berechtigungen

- Du: Server verwalten
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Den Bereich richtest du unter Dashboard → Server auswählen → Community → Level-System ein.

### Bedienung

- `mode` (freiwillig)

### Dashboard-Navigationspfad

Dashboard → Server auswählen → Community → Level-System

### Häufige Fehler

- Der Bot meldet fehlende Berechtigungen.

### Problemlösungen

- Du brauchst auf dem Server: Server verwalten.

### Einschränkungen

Keine eigene Wartezeit im Befehl hinterlegt.

### Beispiele

`>level announce`

## Befehl level autodelete

### Beschreibung

0 turns it off. Applies to level-ups and to command replies.

### Funktionsweise

- Präfix: `>level autodelete <seconds>`

### Voraussetzungen

- Keine besonderen Voraussetzungen im Quellstand.
- Der Bereich „Level-System“ ist eingeschaltet.

### Benötigte Berechtigungen

- Du: Server verwalten
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Den Bereich richtest du unter Dashboard → Server auswählen → Community → Level-System ein.

### Bedienung

- `seconds` (Pflicht)

### Dashboard-Navigationspfad

Dashboard → Server auswählen → Community → Level-System

### Häufige Fehler

- Der Bot meldet fehlende Berechtigungen.
- Der Bot bittet darum, die Angaben zu prüfen.

### Problemlösungen

- Du brauchst auf dem Server: Server verwalten.
- Eine Pflichtangabe fehlt oder hat das falsche Format. Beispiel: `>level autodelete 5`

### Einschränkungen

Keine eigene Wartezeit im Befehl hinterlegt.

### Beispiele

`>level autodelete 5`

## Befehl level card

### Beschreibung

Rangkarte als Bild oder als Text.

### Funktionsweise

- Präfix: `>level card [style]`

### Voraussetzungen

- Keine besonderen Voraussetzungen im Quellstand.
- Der Bereich „Level-System“ ist eingeschaltet.

### Benötigte Berechtigungen

- Du: Server verwalten
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Den Bereich richtest du unter Dashboard → Server auswählen → Community → Level-System ein.

### Bedienung

- `style` (freiwillig)

### Dashboard-Navigationspfad

Dashboard → Server auswählen → Community → Level-System

### Häufige Fehler

- Der Bot meldet fehlende Berechtigungen.

### Problemlösungen

- Du brauchst auf dem Server: Server verwalten.

### Einschränkungen

Keine eigene Wartezeit im Befehl hinterlegt.

### Beispiele

`>level card`

## Befehl level channel

### Beschreibung

Wohin die Level-Up-Nachricht geht.

### Funktionsweise

- Präfix: `>level channel [channel]`

### Voraussetzungen

- Keine besonderen Voraussetzungen im Quellstand.
- Der Bereich „Level-System“ ist eingeschaltet.

### Benötigte Berechtigungen

- Du: Server verwalten
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Den Bereich richtest du unter Dashboard → Server auswählen → Community → Level-System ein.

### Bedienung

- `channel` (freiwillig)

### Dashboard-Navigationspfad

Dashboard → Server auswählen → Community → Level-System

### Häufige Fehler

- Der Bot meldet fehlende Berechtigungen.

### Problemlösungen

- Du brauchst auf dem Server: Server verwalten.

### Einschränkungen

Keine eigene Wartezeit im Befehl hinterlegt.

### Beispiele

`>level channel`

## Befehl level color

### Beschreibung

Farbe der Level-Up-Nachricht.

### Funktionsweise

- Präfix: `>level color <colour>`
- Kurzformen: `>level colour`, `>level setcolor`

### Voraussetzungen

- Keine besonderen Voraussetzungen im Quellstand.
- Der Bereich „Level-System“ ist eingeschaltet.

### Benötigte Berechtigungen

- Du: Server verwalten
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Den Bereich richtest du unter Dashboard → Server auswählen → Community → Level-System ein.

### Bedienung

- `colour` (Pflicht)

### Dashboard-Navigationspfad

Dashboard → Server auswählen → Community → Level-System

### Häufige Fehler

- Der Bot meldet fehlende Berechtigungen.
- Der Bot bittet darum, die Angaben zu prüfen.

### Problemlösungen

- Du brauchst auf dem Server: Server verwalten.
- Eine Pflichtangabe fehlt oder hat das falsche Format. Beispiel: `>level color Text`

### Einschränkungen

Keine eigene Wartezeit im Befehl hinterlegt.

### Beispiele

`>level color Text`

## Befehl level cooldown

### Beschreibung

Abklingzeit zwischen zwei XP-Gewinnen.

### Funktionsweise

- Präfix: `>level cooldown <seconds>`

### Voraussetzungen

- Keine besonderen Voraussetzungen im Quellstand.
- Der Bereich „Level-System“ ist eingeschaltet.

### Benötigte Berechtigungen

- Du: Server verwalten
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Den Bereich richtest du unter Dashboard → Server auswählen → Community → Level-System ein.

### Bedienung

- `seconds` (Pflicht)

### Dashboard-Navigationspfad

Dashboard → Server auswählen → Community → Level-System

### Häufige Fehler

- Der Bot meldet fehlende Berechtigungen.
- Der Bot bittet darum, die Angaben zu prüfen.

### Problemlösungen

- Du brauchst auf dem Server: Server verwalten.
- Eine Pflichtangabe fehlt oder hat das falsche Format. Beispiel: `>level cooldown 5`

### Einschränkungen

Keine eigene Wartezeit im Befehl hinterlegt.

### Beispiele

`>level cooldown 5`

## Befehl level exclude

### Beschreibung

Rollen oder Kanäle vom XP ausnehmen.

### Funktionsweise

- Präfix: `>level exclude`
- Kurzformen: `>level ignore`

### Voraussetzungen

- Keine besonderen Voraussetzungen im Quellstand.
- Der Bereich „Level-System“ ist eingeschaltet.

### Benötigte Berechtigungen

- Du: Server verwalten
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Den Bereich richtest du unter Dashboard → Server auswählen → Community → Level-System ein.

### Bedienung

Ohne weitere Angaben aufrufen.

Unterbefehle: `level exclude add`, `level exclude remove`

### Dashboard-Navigationspfad

Dashboard → Server auswählen → Community → Level-System

### Häufige Fehler

- Der Bot meldet fehlende Berechtigungen.

### Problemlösungen

- Du brauchst auf dem Server: Server verwalten.

### Einschränkungen

Keine eigene Wartezeit im Befehl hinterlegt.

### Beispiele

`>level exclude`

## Befehl level exclude add

### Beschreibung

Rolle oder Kanal ausnehmen.

### Funktionsweise

- Präfix: `>level exclude add <target>`

### Voraussetzungen

- Keine besonderen Voraussetzungen im Quellstand.
- Der Bereich „Level-System“ ist eingeschaltet.

### Benötigte Berechtigungen

- Du: Server verwalten
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Den Bereich richtest du unter Dashboard → Server auswählen → Community → Level-System ein.

### Bedienung

- `target` (Pflicht)

### Dashboard-Navigationspfad

Dashboard → Server auswählen → Community → Level-System

### Häufige Fehler

- Der Bot meldet fehlende Berechtigungen.
- Der Bot bittet darum, die Angaben zu prüfen.

### Problemlösungen

- Du brauchst auf dem Server: Server verwalten.
- Eine Pflichtangabe fehlt oder hat das falsche Format. Beispiel: `>level exclude add Text`

### Einschränkungen

Keine eigene Wartezeit im Befehl hinterlegt.

### Beispiele

`>level exclude add Text`

## Befehl level exclude remove

### Beschreibung

Ausnahme aufheben.

### Funktionsweise

- Präfix: `>level exclude remove <target>`

### Voraussetzungen

- Keine besonderen Voraussetzungen im Quellstand.
- Der Bereich „Level-System“ ist eingeschaltet.

### Benötigte Berechtigungen

- Du: Server verwalten
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Den Bereich richtest du unter Dashboard → Server auswählen → Community → Level-System ein.

### Bedienung

- `target` (Pflicht)

### Dashboard-Navigationspfad

Dashboard → Server auswählen → Community → Level-System

### Häufige Fehler

- Der Bot meldet fehlende Berechtigungen.
- Der Bot bittet darum, die Angaben zu prüfen.

### Problemlösungen

- Du brauchst auf dem Server: Server verwalten.
- Eine Pflichtangabe fehlt oder hat das falsche Format. Beispiel: `>level exclude remove Text`

### Einschränkungen

Keine eigene Wartezeit im Befehl hinterlegt.

### Beispiele

`>level exclude remove Text`

## Befehl level message

### Beschreibung

Text der Level-Up-Nachricht.

### Funktionsweise

- Präfix: `>level message <text>`

### Voraussetzungen

- Keine besonderen Voraussetzungen im Quellstand.
- Der Bereich „Level-System“ ist eingeschaltet.

### Benötigte Berechtigungen

- Du: Server verwalten
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Den Bereich richtest du unter Dashboard → Server auswählen → Community → Level-System ein.

### Bedienung

- `text` (Pflicht)

### Dashboard-Navigationspfad

Dashboard → Server auswählen → Community → Level-System

### Häufige Fehler

- Der Bot meldet fehlende Berechtigungen.
- Der Bot bittet darum, die Angaben zu prüfen.

### Problemlösungen

- Du brauchst auf dem Server: Server verwalten.
- Eine Pflichtangabe fehlt oder hat das falsche Format. Beispiel: `>level message Text`

### Einschränkungen

Keine eigene Wartezeit im Befehl hinterlegt.

### Beispiele

`>level message Text`

## Befehl level multiplier

### Beschreibung

XP-Multiplikatoren für Rollen oder Kanäle.

### Funktionsweise

- Präfix: `>level multiplier`
- Kurzformen: `>level mult`

### Voraussetzungen

- Keine besonderen Voraussetzungen im Quellstand.
- Der Bereich „Level-System“ ist eingeschaltet.

### Benötigte Berechtigungen

- Du: Server verwalten
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Den Bereich richtest du unter Dashboard → Server auswählen → Community → Level-System ein.

### Bedienung

Ohne weitere Angaben aufrufen.

Unterbefehle: `level multiplier remove`, `level multiplier set`

### Dashboard-Navigationspfad

Dashboard → Server auswählen → Community → Level-System

### Häufige Fehler

- Der Bot meldet fehlende Berechtigungen.

### Problemlösungen

- Du brauchst auf dem Server: Server verwalten.

### Einschränkungen

Keine eigene Wartezeit im Befehl hinterlegt.

### Beispiele

`>level multiplier`

## Befehl level multiplier remove

### Beschreibung

Multiplikator entfernen.

### Funktionsweise

- Präfix: `>level multiplier remove <target>`

### Voraussetzungen

- Keine besonderen Voraussetzungen im Quellstand.
- Der Bereich „Level-System“ ist eingeschaltet.

### Benötigte Berechtigungen

- Du: Server verwalten
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Den Bereich richtest du unter Dashboard → Server auswählen → Community → Level-System ein.

### Bedienung

- `target` (Pflicht)

### Dashboard-Navigationspfad

Dashboard → Server auswählen → Community → Level-System

### Häufige Fehler

- Der Bot meldet fehlende Berechtigungen.
- Der Bot bittet darum, die Angaben zu prüfen.

### Problemlösungen

- Du brauchst auf dem Server: Server verwalten.
- Eine Pflichtangabe fehlt oder hat das falsche Format. Beispiel: `>level multiplier remove Text`

### Einschränkungen

Keine eigene Wartezeit im Befehl hinterlegt.

### Beispiele

`>level multiplier remove Text`

## Befehl level multiplier set

### Beschreibung

Multiplikator festlegen.

### Funktionsweise

- Präfix: `>level multiplier set <target> <factor>`

### Voraussetzungen

- Keine besonderen Voraussetzungen im Quellstand.
- Der Bereich „Level-System“ ist eingeschaltet.

### Benötigte Berechtigungen

- Du: Server verwalten
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Den Bereich richtest du unter Dashboard → Server auswählen → Community → Level-System ein.

### Bedienung

- `target` (Pflicht)
- `factor` (Pflicht)

### Dashboard-Navigationspfad

Dashboard → Server auswählen → Community → Level-System

### Häufige Fehler

- Der Bot meldet fehlende Berechtigungen.
- Der Bot bittet darum, die Angaben zu prüfen.

### Problemlösungen

- Du brauchst auf dem Server: Server verwalten.
- Eine Pflichtangabe fehlt oder hat das falsche Format. Beispiel: `>level multiplier set Text Text`

### Einschränkungen

Keine eigene Wartezeit im Befehl hinterlegt.

### Beispiele

`>level multiplier set Text Text`

## Befehl level off

### Beschreibung

Level-System ausschalten.

### Funktionsweise

- Präfix: `>level off`
- Kurzformen: `>level disable`

### Voraussetzungen

- Keine besonderen Voraussetzungen im Quellstand.
- Der Bereich „Level-System“ ist eingeschaltet.

### Benötigte Berechtigungen

- Du: Server verwalten
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Den Bereich richtest du unter Dashboard → Server auswählen → Community → Level-System ein.

### Bedienung

Ohne weitere Angaben aufrufen.

### Dashboard-Navigationspfad

Dashboard → Server auswählen → Community → Level-System

### Häufige Fehler

- Der Bot meldet fehlende Berechtigungen.

### Problemlösungen

- Du brauchst auf dem Server: Server verwalten.

### Einschränkungen

Keine eigene Wartezeit im Befehl hinterlegt.

### Beispiele

`>level off`

## Befehl level on

### Beschreibung

Level-System einschalten.

### Funktionsweise

- Präfix: `>level on`
- Kurzformen: `>level enable`

### Voraussetzungen

- Keine besonderen Voraussetzungen im Quellstand.
- Der Bereich „Level-System“ ist eingeschaltet.

### Benötigte Berechtigungen

- Du: Server verwalten
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Den Bereich richtest du unter Dashboard → Server auswählen → Community → Level-System ein.

### Bedienung

Ohne weitere Angaben aufrufen.

### Dashboard-Navigationspfad

Dashboard → Server auswählen → Community → Level-System

### Häufige Fehler

- Der Bot meldet fehlende Berechtigungen.

### Problemlösungen

- Du brauchst auf dem Server: Server verwalten.

### Einschränkungen

Keine eigene Wartezeit im Befehl hinterlegt.

### Beispiele

`>level on`

## Befehl level placeholders

### Beschreibung

Welche Platzhalter es gibt.

### Funktionsweise

- Präfix: `>level placeholders`
- Kurzformen: `>level vars`

### Voraussetzungen

- Keine besonderen Voraussetzungen im Quellstand.
- Der Bereich „Level-System“ ist eingeschaltet.

### Benötigte Berechtigungen

- Du: keine besondere Discord-Berechtigung im Befehl hinterlegt
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Den Bereich richtest du unter Dashboard → Server auswählen → Community → Level-System ein.

### Bedienung

Ohne weitere Angaben aufrufen.

### Dashboard-Navigationspfad

Dashboard → Server auswählen → Community → Level-System

### Häufige Fehler

- Der Bot reagiert nicht.

### Problemlösungen

- Präfix prüfen und dem Bot im Kanal „Kanal ansehen“ und „Nachrichten senden“ erlauben.

### Einschränkungen

Keine eigene Wartezeit im Befehl hinterlegt.

### Beispiele

`>level placeholders`

## Befehl level reset

### Beschreibung

XP eines Mitglieds oder des Servers löschen.

### Funktionsweise

- Präfix: `>level reset [member]`

### Voraussetzungen

- Keine besonderen Voraussetzungen im Quellstand.
- Der Bereich „Level-System“ ist eingeschaltet.

### Benötigte Berechtigungen

- Du: Server verwalten
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Den Bereich richtest du unter Dashboard → Server auswählen → Community → Level-System ein.

### Bedienung

- `member` (freiwillig)

### Dashboard-Navigationspfad

Dashboard → Server auswählen → Community → Level-System

### Häufige Fehler

- Der Bot meldet fehlende Berechtigungen.

### Problemlösungen

- Du brauchst auf dem Server: Server verwalten.

### Einschränkungen

Keine eigene Wartezeit im Befehl hinterlegt.

### Beispiele

`>level reset`

## Befehl level reward

### Beschreibung

Rollen als Belohnung für ein Level.

### Funktionsweise

- Präfix: `>level reward`
- Kurzformen: `>level rewards`

### Voraussetzungen

- Keine besonderen Voraussetzungen im Quellstand.
- Der Bereich „Level-System“ ist eingeschaltet.

### Benötigte Berechtigungen

- Du: Server verwalten
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Den Bereich richtest du unter Dashboard → Server auswählen → Community → Level-System ein.

### Bedienung

Ohne weitere Angaben aufrufen.

Unterbefehle: `level reward add`, `level reward remove`

### Dashboard-Navigationspfad

Dashboard → Server auswählen → Community → Level-System

### Häufige Fehler

- Der Bot meldet fehlende Berechtigungen.

### Problemlösungen

- Du brauchst auf dem Server: Server verwalten.

### Einschränkungen

Keine eigene Wartezeit im Befehl hinterlegt.

### Beispiele

`>level reward`

## Befehl level reward add

### Beschreibung

Rolle für ein Level festlegen.

### Funktionsweise

- Präfix: `>level reward add <level> <role>`

### Voraussetzungen

- Keine besonderen Voraussetzungen im Quellstand.
- Der Bereich „Level-System“ ist eingeschaltet.

### Benötigte Berechtigungen

- Du: Server verwalten
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Den Bereich richtest du unter Dashboard → Server auswählen → Community → Level-System ein.

### Bedienung

- `level` (Pflicht)
- `role` (Pflicht)

### Dashboard-Navigationspfad

Dashboard → Server auswählen → Community → Level-System

### Häufige Fehler

- Der Bot meldet fehlende Berechtigungen.
- Der Bot bittet darum, die Angaben zu prüfen.

### Problemlösungen

- Du brauchst auf dem Server: Server verwalten.
- Eine Pflichtangabe fehlt oder hat das falsche Format. Beispiel: `>level reward add 5 @Rolle`

### Einschränkungen

Keine eigene Wartezeit im Befehl hinterlegt.

### Beispiele

`>level reward add 5 @Rolle`

## Befehl level reward remove

### Beschreibung

Belohnung für ein Level entfernen.

### Funktionsweise

- Präfix: `>level reward remove <level>`

### Voraussetzungen

- Keine besonderen Voraussetzungen im Quellstand.
- Der Bereich „Level-System“ ist eingeschaltet.

### Benötigte Berechtigungen

- Du: Server verwalten
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Den Bereich richtest du unter Dashboard → Server auswählen → Community → Level-System ein.

### Bedienung

- `level` (Pflicht)

### Dashboard-Navigationspfad

Dashboard → Server auswählen → Community → Level-System

### Häufige Fehler

- Der Bot meldet fehlende Berechtigungen.
- Der Bot bittet darum, die Angaben zu prüfen.

### Problemlösungen

- Du brauchst auf dem Server: Server verwalten.
- Eine Pflichtangabe fehlt oder hat das falsche Format. Beispiel: `>level reward remove 5`

### Einschränkungen

Keine eigene Wartezeit im Befehl hinterlegt.

### Beispiele

`>level reward remove 5`

## Befehl level setlevel

### Beschreibung

Ein Mitglied auf ein Level setzen.

### Funktionsweise

- Präfix: `>level setlevel <member> <level>`

### Voraussetzungen

- Keine besonderen Voraussetzungen im Quellstand.
- Der Bereich „Level-System“ ist eingeschaltet.

### Benötigte Berechtigungen

- Du: Server verwalten
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Den Bereich richtest du unter Dashboard → Server auswählen → Community → Level-System ein.

### Bedienung

- `member` (Pflicht)
- `level` (Pflicht)

### Dashboard-Navigationspfad

Dashboard → Server auswählen → Community → Level-System

### Häufige Fehler

- Der Bot meldet fehlende Berechtigungen.
- Der Bot bittet darum, die Angaben zu prüfen.

### Problemlösungen

- Du brauchst auf dem Server: Server verwalten.
- Eine Pflichtangabe fehlt oder hat das falsche Format. Beispiel: `>level setlevel @Mitglied 5`

### Einschränkungen

Keine eigene Wartezeit im Befehl hinterlegt.

### Beispiele

`>level setlevel @Mitglied 5`

## Befehl level setxp

### Beschreibung

This is the command that silently did nothing: it wrote to a
second table that no read path ever looked at.

### Funktionsweise

- Präfix: `>level setxp <member> <xp>`

### Voraussetzungen

- Keine besonderen Voraussetzungen im Quellstand.
- Der Bereich „Level-System“ ist eingeschaltet.

### Benötigte Berechtigungen

- Du: Server verwalten
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Den Bereich richtest du unter Dashboard → Server auswählen → Community → Level-System ein.

### Bedienung

- `member` (Pflicht)
- `xp` (Pflicht)

### Dashboard-Navigationspfad

Dashboard → Server auswählen → Community → Level-System

### Häufige Fehler

- Der Bot meldet fehlende Berechtigungen.
- Der Bot bittet darum, die Angaben zu prüfen.

### Problemlösungen

- Du brauchst auf dem Server: Server verwalten.
- Eine Pflichtangabe fehlt oder hat das falsche Format. Beispiel: `>level setxp @Mitglied 5`

### Einschränkungen

Keine eigene Wartezeit im Befehl hinterlegt.

### Beispiele

`>level setxp @Mitglied 5`

## Befehl level stack

### Beschreibung

Frühere Belohnungsrollen behalten?

### Funktionsweise

- Präfix: `>level stack [on]`

### Voraussetzungen

- Keine besonderen Voraussetzungen im Quellstand.
- Der Bereich „Level-System“ ist eingeschaltet.

### Benötigte Berechtigungen

- Du: Server verwalten
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Den Bereich richtest du unter Dashboard → Server auswählen → Community → Level-System ein.

### Bedienung

- `on` (freiwillig)

### Dashboard-Navigationspfad

Dashboard → Server auswählen → Community → Level-System

### Häufige Fehler

- Der Bot meldet fehlende Berechtigungen.

### Problemlösungen

- Du brauchst auf dem Server: Server verwalten.

### Einschränkungen

Keine eigene Wartezeit im Befehl hinterlegt.

### Beispiele

`>level stack`

## Befehl level stats

### Beschreibung

Zahlen zum Level-System.

### Funktionsweise

- Präfix: `>level stats`

### Voraussetzungen

- Keine besonderen Voraussetzungen im Quellstand.
- Der Bereich „Level-System“ ist eingeschaltet.

### Benötigte Berechtigungen

- Du: keine besondere Discord-Berechtigung im Befehl hinterlegt
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Den Bereich richtest du unter Dashboard → Server auswählen → Community → Level-System ein.

### Bedienung

Ohne weitere Angaben aufrufen.

### Dashboard-Navigationspfad

Dashboard → Server auswählen → Community → Level-System

### Häufige Fehler

- Der Bot reagiert nicht.

### Problemlösungen

- Präfix prüfen und dem Bot im Kanal „Kanal ansehen“ und „Nachrichten senden“ erlauben.

### Einschränkungen

Keine eigene Wartezeit im Befehl hinterlegt.

### Beispiele

`>level stats`

## Befehl level thumbnail

### Beschreibung

Profilbild in der Level-Up-Nachricht.

### Funktionsweise

- Präfix: `>level thumbnail [on]`

### Voraussetzungen

- Keine besonderen Voraussetzungen im Quellstand.
- Der Bereich „Level-System“ ist eingeschaltet.

### Benötigte Berechtigungen

- Du: Server verwalten
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Den Bereich richtest du unter Dashboard → Server auswählen → Community → Level-System ein.

### Bedienung

- `on` (freiwillig)

### Dashboard-Navigationspfad

Dashboard → Server auswählen → Community → Level-System

### Häufige Fehler

- Der Bot meldet fehlende Berechtigungen.

### Problemlösungen

- Du brauchst auf dem Server: Server verwalten.

### Einschränkungen

Keine eigene Wartezeit im Befehl hinterlegt.

### Beispiele

`>level thumbnail`

## Befehl level xp

### Beschreibung

XP pro Nachricht festlegen.

### Funktionsweise

- Präfix: `>level xp <minimum> [maximum]`

### Voraussetzungen

- Keine besonderen Voraussetzungen im Quellstand.
- Der Bereich „Level-System“ ist eingeschaltet.

### Benötigte Berechtigungen

- Du: Server verwalten
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Den Bereich richtest du unter Dashboard → Server auswählen → Community → Level-System ein.

### Bedienung

- `minimum` (Pflicht)
- `maximum` (freiwillig)

### Dashboard-Navigationspfad

Dashboard → Server auswählen → Community → Level-System

### Häufige Fehler

- Der Bot meldet fehlende Berechtigungen.
- Der Bot bittet darum, die Angaben zu prüfen.

### Problemlösungen

- Du brauchst auf dem Server: Server verwalten.
- Eine Pflichtangabe fehlt oder hat das falsche Format. Beispiel: `>level xp 5`

### Einschränkungen

Keine eigene Wartezeit im Befehl hinterlegt.

### Beispiele

`>level xp 5`

## Befehl rank

### Beschreibung

Zeigt dein Level und deinen Platz.

### Funktionsweise

- Präfix: `>rank [member]`
- Slash: `/rank`

### Voraussetzungen

- Keine besonderen Voraussetzungen im Quellstand.
- Der Bereich „Level-System“ ist eingeschaltet.

### Benötigte Berechtigungen

- Du: keine besondere Discord-Berechtigung im Befehl hinterlegt
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Den Bereich richtest du unter Dashboard → Server auswählen → Community → Level-System ein.

### Bedienung

- `member` (freiwillig): The server member

### Dashboard-Navigationspfad

Dashboard → Server auswählen → Community → Level-System

### Häufige Fehler

- Der Bot nennt eine Wartezeit.
- Der Slash-Befehl erscheint nicht.

### Problemlösungen

- Der Befehl ist 1 Mal je 5 Sekunden möglich. Warte die genannte Zeit ab.
- Discord neu laden, „Anwendungsbefehle verwenden“ prüfen und unter Servereinstellungen → Integrationen nachsehen.

### Einschränkungen

1 Aufruf(e) je 5 Sekunden.

### Beispiele

`>rank`

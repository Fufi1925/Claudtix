<!-- Erzeugt von tools/knowledge/build.py. Nicht von Hand ändern. -->

# Befehle: Werkzeuge

## Befehl addinvites

### Beschreibung

Add bonus invites to a member.

### Funktionsweise

- Präfix: `>addinvites <member> <amount>`
- Kurzformen: `>addinvs`

### Voraussetzungen

- Der Befehl läuft auf einem Server, nicht in Direktnachrichten.
- Der Bereich „Einladungen“ ist eingeschaltet.

### Benötigte Berechtigungen

- Du: Administrator
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Den Bereich richtest du unter Dashboard → Server auswählen → Allgemein → Mehr → Einladungen ein.

### Bedienung

- `member` (Pflicht)
- `amount` (Pflicht)

### Dashboard-Navigationspfad

Dashboard → Server auswählen → Allgemein → Mehr → Einladungen

### Häufige Fehler

- Der Bot meldet fehlende Berechtigungen.
- Der Bot bittet darum, die Angaben zu prüfen.

### Problemlösungen

- Du brauchst auf dem Server: Administrator.
- Eine Pflichtangabe fehlt oder hat das falsche Format. Beispiel: `>addinvites @Mitglied Text`

### Einschränkungen

Keine eigene Wartezeit im Befehl hinterlegt.

### Beispiele

`>addinvites @Mitglied Text`

## Befehl anime

### Beschreibung

Fetch a safe-for-work anime image.

### Funktionsweise

- Präfix: `>anime`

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

`>anime`

## Befehl decode

### Beschreibung

All decode methods

### Funktionsweise

- Präfix: `>decode`

### Voraussetzungen

- Keine besonderen Voraussetzungen im Quellstand.

### Benötigte Berechtigungen

- Du: keine besondere Discord-Berechtigung im Befehl hinterlegt
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Keine eigene Einrichtung nötig.

### Bedienung

Ohne weitere Angaben aufrufen.

Unterbefehle: `decode ascii85`, `decode base32`, `decode base64`, `decode base85`, `decode hex`, `decode rot13`

### Dashboard-Navigationspfad

Kein eigener Bereich im Dashboard.

### Häufige Fehler

- Der Bot reagiert nicht.

### Problemlösungen

- Präfix prüfen und dem Bot im Kanal „Kanal ansehen“ und „Nachrichten senden“ erlauben.

### Einschränkungen

Keine eigene Wartezeit im Befehl hinterlegt.

### Beispiele

`>decode`

## Befehl decode ascii85

### Beschreibung

Decode in ASCII85

### Funktionsweise

- Präfix: `>decode ascii85 <txtinput>`
- Kurzformen: `>decode a85`

### Voraussetzungen

- Keine besonderen Voraussetzungen im Quellstand.

### Benötigte Berechtigungen

- Du: keine besondere Discord-Berechtigung im Befehl hinterlegt
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Keine eigene Einrichtung nötig.

### Bedienung

- `txtinput` (Pflicht)

### Dashboard-Navigationspfad

Kein eigener Bereich im Dashboard.

### Häufige Fehler

- Der Bot bittet darum, die Angaben zu prüfen.

### Problemlösungen

- Eine Pflichtangabe fehlt oder hat das falsche Format. Beispiel: `>decode ascii85 Text`

### Einschränkungen

Keine eigene Wartezeit im Befehl hinterlegt.

### Beispiele

`>decode ascii85 Text`

## Befehl decode base32

### Beschreibung

Decode in base32

### Funktionsweise

- Präfix: `>decode base32 <txtinput>`
- Kurzformen: `>decode b32`

### Voraussetzungen

- Keine besonderen Voraussetzungen im Quellstand.

### Benötigte Berechtigungen

- Du: keine besondere Discord-Berechtigung im Befehl hinterlegt
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Keine eigene Einrichtung nötig.

### Bedienung

- `txtinput` (Pflicht)

### Dashboard-Navigationspfad

Kein eigener Bereich im Dashboard.

### Häufige Fehler

- Der Bot bittet darum, die Angaben zu prüfen.

### Problemlösungen

- Eine Pflichtangabe fehlt oder hat das falsche Format. Beispiel: `>decode base32 Text`

### Einschränkungen

Keine eigene Wartezeit im Befehl hinterlegt.

### Beispiele

`>decode base32 Text`

## Befehl decode base64

### Beschreibung

Decode in base64

### Funktionsweise

- Präfix: `>decode base64 <txtinput>`
- Kurzformen: `>decode b64`

### Voraussetzungen

- Keine besonderen Voraussetzungen im Quellstand.

### Benötigte Berechtigungen

- Du: keine besondere Discord-Berechtigung im Befehl hinterlegt
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Keine eigene Einrichtung nötig.

### Bedienung

- `txtinput` (Pflicht)

### Dashboard-Navigationspfad

Kein eigener Bereich im Dashboard.

### Häufige Fehler

- Der Bot bittet darum, die Angaben zu prüfen.

### Problemlösungen

- Eine Pflichtangabe fehlt oder hat das falsche Format. Beispiel: `>decode base64 Text`

### Einschränkungen

Keine eigene Wartezeit im Befehl hinterlegt.

### Beispiele

`>decode base64 Text`

## Befehl decode base85

### Beschreibung

Decode in base85

### Funktionsweise

- Präfix: `>decode base85 <txtinput>`
- Kurzformen: `>decode b85`

### Voraussetzungen

- Keine besonderen Voraussetzungen im Quellstand.

### Benötigte Berechtigungen

- Du: keine besondere Discord-Berechtigung im Befehl hinterlegt
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Keine eigene Einrichtung nötig.

### Bedienung

- `txtinput` (Pflicht)

### Dashboard-Navigationspfad

Kein eigener Bereich im Dashboard.

### Häufige Fehler

- Der Bot bittet darum, die Angaben zu prüfen.

### Problemlösungen

- Eine Pflichtangabe fehlt oder hat das falsche Format. Beispiel: `>decode base85 Text`

### Einschränkungen

Keine eigene Wartezeit im Befehl hinterlegt.

### Beispiele

`>decode base85 Text`

## Befehl decode hex

### Beschreibung

Decode in hex

### Funktionsweise

- Präfix: `>decode hex <txtinput>`

### Voraussetzungen

- Keine besonderen Voraussetzungen im Quellstand.

### Benötigte Berechtigungen

- Du: keine besondere Discord-Berechtigung im Befehl hinterlegt
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Keine eigene Einrichtung nötig.

### Bedienung

- `txtinput` (Pflicht)

### Dashboard-Navigationspfad

Kein eigener Bereich im Dashboard.

### Häufige Fehler

- Der Bot bittet darum, die Angaben zu prüfen.

### Problemlösungen

- Eine Pflichtangabe fehlt oder hat das falsche Format. Beispiel: `>decode hex Text`

### Einschränkungen

Keine eigene Wartezeit im Befehl hinterlegt.

### Beispiele

`>decode hex Text`

## Befehl decode rot13

### Beschreibung

Decode in rot13

### Funktionsweise

- Präfix: `>decode rot13 <txtinput>`
- Kurzformen: `>decode r13`

### Voraussetzungen

- Keine besonderen Voraussetzungen im Quellstand.

### Benötigte Berechtigungen

- Du: keine besondere Discord-Berechtigung im Befehl hinterlegt
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Keine eigene Einrichtung nötig.

### Bedienung

- `txtinput` (Pflicht)

### Dashboard-Navigationspfad

Kein eigener Bereich im Dashboard.

### Häufige Fehler

- Der Bot bittet darum, die Angaben zu prüfen.

### Problemlösungen

- Eine Pflichtangabe fehlt oder hat das falsche Format. Beispiel: `>decode rot13 Text`

### Einschränkungen

Keine eigene Wartezeit im Befehl hinterlegt.

### Beispiele

`>decode rot13 Text`

## Befehl embed

### Beschreibung

Build and send a formatted message.

### Funktionsweise

- Präfix: `>embed`
- Slash: `/embed`

### Voraussetzungen

- Keine besonderen Voraussetzungen im Quellstand.

### Benötigte Berechtigungen

- Du: Nachrichten verwalten
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Keine eigene Einrichtung nötig.

### Bedienung

Ohne weitere Angaben aufrufen.

### Dashboard-Navigationspfad

Kein eigener Bereich im Dashboard.

### Häufige Fehler

- Der Bot meldet fehlende Berechtigungen.
- Der Bot nennt eine Wartezeit.
- Der Slash-Befehl erscheint nicht.

### Problemlösungen

- Du brauchst auf dem Server: Nachrichten verwalten.
- Der Befehl ist 1 Mal je 7 Sekunden möglich. Warte die genannte Zeit ab.
- Discord neu laden, „Anwendungsbefehle verwenden“ prüfen und unter Servereinstellungen → Integrationen nachsehen.

### Einschränkungen

1 Aufruf(e) je 7 Sekunden.

### Beispiele

`>embed`

## Befehl encode

### Beschreibung

All encode methods

### Funktionsweise

- Präfix: `>encode`

### Voraussetzungen

- Keine besonderen Voraussetzungen im Quellstand.

### Benötigte Berechtigungen

- Du: keine besondere Discord-Berechtigung im Befehl hinterlegt
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Keine eigene Einrichtung nötig.

### Bedienung

Ohne weitere Angaben aufrufen.

Unterbefehle: `encode ascii85`, `encode base32`, `encode base64`, `encode base85`, `encode hex`, `encode rot13`

### Dashboard-Navigationspfad

Kein eigener Bereich im Dashboard.

### Häufige Fehler

- Der Bot reagiert nicht.

### Problemlösungen

- Präfix prüfen und dem Bot im Kanal „Kanal ansehen“ und „Nachrichten senden“ erlauben.

### Einschränkungen

Keine eigene Wartezeit im Befehl hinterlegt.

### Beispiele

`>encode`

## Befehl encode ascii85

### Beschreibung

Encode in ASCII85

### Funktionsweise

- Präfix: `>encode ascii85 <txtinput>`
- Kurzformen: `>encode a85`

### Voraussetzungen

- Keine besonderen Voraussetzungen im Quellstand.

### Benötigte Berechtigungen

- Du: keine besondere Discord-Berechtigung im Befehl hinterlegt
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Keine eigene Einrichtung nötig.

### Bedienung

- `txtinput` (Pflicht)

### Dashboard-Navigationspfad

Kein eigener Bereich im Dashboard.

### Häufige Fehler

- Der Bot bittet darum, die Angaben zu prüfen.

### Problemlösungen

- Eine Pflichtangabe fehlt oder hat das falsche Format. Beispiel: `>encode ascii85 Text`

### Einschränkungen

Keine eigene Wartezeit im Befehl hinterlegt.

### Beispiele

`>encode ascii85 Text`

## Befehl encode base32

### Beschreibung

Encode in base32

### Funktionsweise

- Präfix: `>encode base32 <txtinput>`
- Kurzformen: `>encode b32`

### Voraussetzungen

- Keine besonderen Voraussetzungen im Quellstand.

### Benötigte Berechtigungen

- Du: keine besondere Discord-Berechtigung im Befehl hinterlegt
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Keine eigene Einrichtung nötig.

### Bedienung

- `txtinput` (Pflicht)

### Dashboard-Navigationspfad

Kein eigener Bereich im Dashboard.

### Häufige Fehler

- Der Bot bittet darum, die Angaben zu prüfen.

### Problemlösungen

- Eine Pflichtangabe fehlt oder hat das falsche Format. Beispiel: `>encode base32 Text`

### Einschränkungen

Keine eigene Wartezeit im Befehl hinterlegt.

### Beispiele

`>encode base32 Text`

## Befehl encode base64

### Beschreibung

Encode in base64

### Funktionsweise

- Präfix: `>encode base64 <txtinput>`
- Kurzformen: `>encode b64`

### Voraussetzungen

- Keine besonderen Voraussetzungen im Quellstand.

### Benötigte Berechtigungen

- Du: keine besondere Discord-Berechtigung im Befehl hinterlegt
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Keine eigene Einrichtung nötig.

### Bedienung

- `txtinput` (Pflicht)

### Dashboard-Navigationspfad

Kein eigener Bereich im Dashboard.

### Häufige Fehler

- Der Bot bittet darum, die Angaben zu prüfen.

### Problemlösungen

- Eine Pflichtangabe fehlt oder hat das falsche Format. Beispiel: `>encode base64 Text`

### Einschränkungen

Keine eigene Wartezeit im Befehl hinterlegt.

### Beispiele

`>encode base64 Text`

## Befehl encode base85

### Beschreibung

Encode in base85

### Funktionsweise

- Präfix: `>encode base85 <txtinput>`
- Kurzformen: `>encode b85`

### Voraussetzungen

- Keine besonderen Voraussetzungen im Quellstand.

### Benötigte Berechtigungen

- Du: keine besondere Discord-Berechtigung im Befehl hinterlegt
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Keine eigene Einrichtung nötig.

### Bedienung

- `txtinput` (Pflicht)

### Dashboard-Navigationspfad

Kein eigener Bereich im Dashboard.

### Häufige Fehler

- Der Bot bittet darum, die Angaben zu prüfen.

### Problemlösungen

- Eine Pflichtangabe fehlt oder hat das falsche Format. Beispiel: `>encode base85 Text`

### Einschränkungen

Keine eigene Wartezeit im Befehl hinterlegt.

### Beispiele

`>encode base85 Text`

## Befehl encode hex

### Beschreibung

Encode in hex

### Funktionsweise

- Präfix: `>encode hex <txtinput>`

### Voraussetzungen

- Keine besonderen Voraussetzungen im Quellstand.

### Benötigte Berechtigungen

- Du: keine besondere Discord-Berechtigung im Befehl hinterlegt
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Keine eigene Einrichtung nötig.

### Bedienung

- `txtinput` (Pflicht)

### Dashboard-Navigationspfad

Kein eigener Bereich im Dashboard.

### Häufige Fehler

- Der Bot bittet darum, die Angaben zu prüfen.

### Problemlösungen

- Eine Pflichtangabe fehlt oder hat das falsche Format. Beispiel: `>encode hex Text`

### Einschränkungen

Keine eigene Wartezeit im Befehl hinterlegt.

### Beispiele

`>encode hex Text`

## Befehl encode rot13

### Beschreibung

Encode in rot13

### Funktionsweise

- Präfix: `>encode rot13 <txtinput>`
- Kurzformen: `>encode r13`

### Voraussetzungen

- Keine besonderen Voraussetzungen im Quellstand.

### Benötigte Berechtigungen

- Du: keine besondere Discord-Berechtigung im Befehl hinterlegt
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Keine eigene Einrichtung nötig.

### Bedienung

- `txtinput` (Pflicht)

### Dashboard-Navigationspfad

Kein eigener Bereich im Dashboard.

### Häufige Fehler

- Der Bot bittet darum, die Angaben zu prüfen.

### Problemlösungen

- Eine Pflichtangabe fehlt oder hat das falsche Format. Beispiel: `>encode rot13 Text`

### Einschränkungen

Keine eigene Wartezeit im Befehl hinterlegt.

### Beispiele

`>encode rot13 Text`

## Befehl ignore

### Beschreibung

Manage ignored commands, channels, users, and bypassed users.

### Funktionsweise

- Präfix: `>ignore`

### Voraussetzungen

- Der Befehl läuft auf einem Server, nicht in Direktnachrichten.

### Benötigte Berechtigungen

- Du: Administrator
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Keine eigene Einrichtung nötig.

### Bedienung

Ohne weitere Angaben aufrufen.

Unterbefehle: `ignore bypass`, `ignore channel`, `ignore command`, `ignore user`

### Dashboard-Navigationspfad

Kein eigener Bereich im Dashboard.

### Häufige Fehler

- Der Bot meldet fehlende Berechtigungen.
- Der Bot nennt eine Wartezeit.

### Problemlösungen

- Du brauchst auf dem Server: Administrator.
- Der Befehl ist 1 Mal je 5 Sekunden möglich. Warte die genannte Zeit ab.

### Einschränkungen

1 Aufruf(e) je 5 Sekunden.

### Beispiele

`>ignore`

## Befehl ignore bypass

### Beschreibung

Manage bypassed users in this guild.

### Funktionsweise

- Präfix: `>ignore bypass`

### Voraussetzungen

- Der Befehl läuft auf einem Server, nicht in Direktnachrichten.

### Benötigte Berechtigungen

- Du: Administrator
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Keine eigene Einrichtung nötig.

### Bedienung

Ohne weitere Angaben aufrufen.

Unterbefehle: `ignore bypass add`, `ignore bypass remove`, `ignore bypass show`

### Dashboard-Navigationspfad

Kein eigener Bereich im Dashboard.

### Häufige Fehler

- Der Bot meldet fehlende Berechtigungen.
- Der Bot nennt eine Wartezeit.

### Problemlösungen

- Du brauchst auf dem Server: Administrator.
- Der Befehl ist 1 Mal je 5 Sekunden möglich. Warte die genannte Zeit ab.

### Einschränkungen

1 Aufruf(e) je 5 Sekunden.

### Beispiele

`>ignore bypass`

## Befehl ignore bypass add

### Beschreibung

Adds a user to the bypass list.

### Funktionsweise

- Präfix: `>ignore bypass add <user>`

### Voraussetzungen

- Der Befehl läuft auf einem Server, nicht in Direktnachrichten.

### Benötigte Berechtigungen

- Du: Administrator
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Keine eigene Einrichtung nötig.

### Bedienung

- `user` (Pflicht)

### Dashboard-Navigationspfad

Kein eigener Bereich im Dashboard.

### Häufige Fehler

- Der Bot meldet fehlende Berechtigungen.
- Der Bot bittet darum, die Angaben zu prüfen.

### Problemlösungen

- Du brauchst auf dem Server: Administrator.
- Eine Pflichtangabe fehlt oder hat das falsche Format. Beispiel: `>ignore bypass add @Mitglied`

### Einschränkungen

Keine eigene Wartezeit im Befehl hinterlegt.

### Beispiele

`>ignore bypass add @Mitglied`

## Befehl ignore bypass remove

### Beschreibung

Removes a user from the bypass list.

### Funktionsweise

- Präfix: `>ignore bypass remove <user>`

### Voraussetzungen

- Der Befehl läuft auf einem Server, nicht in Direktnachrichten.

### Benötigte Berechtigungen

- Du: Administrator
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Keine eigene Einrichtung nötig.

### Bedienung

- `user` (Pflicht)

### Dashboard-Navigationspfad

Kein eigener Bereich im Dashboard.

### Häufige Fehler

- Der Bot meldet fehlende Berechtigungen.
- Der Bot bittet darum, die Angaben zu prüfen.

### Problemlösungen

- Du brauchst auf dem Server: Administrator.
- Eine Pflichtangabe fehlt oder hat das falsche Format. Beispiel: `>ignore bypass remove @Mitglied`

### Einschränkungen

Keine eigene Wartezeit im Befehl hinterlegt.

### Beispiele

`>ignore bypass remove @Mitglied`

## Befehl ignore bypass show

### Beschreibung

Displays the list of bypassed users.

### Funktionsweise

- Präfix: `>ignore bypass show`
- Kurzformen: `>ignore bypass list`

### Voraussetzungen

- Der Befehl läuft auf einem Server, nicht in Direktnachrichten.

### Benötigte Berechtigungen

- Du: Administrator
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Keine eigene Einrichtung nötig.

### Bedienung

Ohne weitere Angaben aufrufen.

### Dashboard-Navigationspfad

Kein eigener Bereich im Dashboard.

### Häufige Fehler

- Der Bot meldet fehlende Berechtigungen.

### Problemlösungen

- Du brauchst auf dem Server: Administrator.

### Einschränkungen

Keine eigene Wartezeit im Befehl hinterlegt.

### Beispiele

`>ignore bypass show`

## Befehl ignore channel

### Beschreibung

Manage ignored channels in this guild.

### Funktionsweise

- Präfix: `>ignore channel`

### Voraussetzungen

- Der Befehl läuft auf einem Server, nicht in Direktnachrichten.

### Benötigte Berechtigungen

- Du: Administrator
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Keine eigene Einrichtung nötig.

### Bedienung

Ohne weitere Angaben aufrufen.

Unterbefehle: `ignore channel add`, `ignore channel remove`, `ignore channel show`

### Dashboard-Navigationspfad

Kein eigener Bereich im Dashboard.

### Häufige Fehler

- Der Bot meldet fehlende Berechtigungen.
- Der Bot nennt eine Wartezeit.

### Problemlösungen

- Du brauchst auf dem Server: Administrator.
- Der Befehl ist 1 Mal je 5 Sekunden möglich. Warte die genannte Zeit ab.

### Einschränkungen

1 Aufruf(e) je 5 Sekunden.

### Beispiele

`>ignore channel`

## Befehl ignore channel add

### Beschreibung

Adds a channel to the ignore list.

### Funktionsweise

- Präfix: `>ignore channel add <channel>`

### Voraussetzungen

- Der Befehl läuft auf einem Server, nicht in Direktnachrichten.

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
- Eine Pflichtangabe fehlt oder hat das falsche Format. Beispiel: `>ignore channel add #kanal`

### Einschränkungen

Keine eigene Wartezeit im Befehl hinterlegt.

### Beispiele

`>ignore channel add #kanal`

## Befehl ignore channel remove

### Beschreibung

Removes a channel from the ignore list.

### Funktionsweise

- Präfix: `>ignore channel remove <channel>`

### Voraussetzungen

- Der Befehl läuft auf einem Server, nicht in Direktnachrichten.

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
- Eine Pflichtangabe fehlt oder hat das falsche Format. Beispiel: `>ignore channel remove #kanal`

### Einschränkungen

Keine eigene Wartezeit im Befehl hinterlegt.

### Beispiele

`>ignore channel remove #kanal`

## Befehl ignore channel show

### Beschreibung

Displays the list of ignored channels.

### Funktionsweise

- Präfix: `>ignore channel show`

### Voraussetzungen

- Der Befehl läuft auf einem Server, nicht in Direktnachrichten.

### Benötigte Berechtigungen

- Du: Administrator
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Keine eigene Einrichtung nötig.

### Bedienung

Ohne weitere Angaben aufrufen.

### Dashboard-Navigationspfad

Kein eigener Bereich im Dashboard.

### Häufige Fehler

- Der Bot meldet fehlende Berechtigungen.

### Problemlösungen

- Du brauchst auf dem Server: Administrator.

### Einschränkungen

Keine eigene Wartezeit im Befehl hinterlegt.

### Beispiele

`>ignore channel show`

## Befehl ignore command

### Beschreibung

Manage ignored commands in this guild.

### Funktionsweise

- Präfix: `>ignore command`

### Voraussetzungen

- Der Befehl läuft auf einem Server, nicht in Direktnachrichten.

### Benötigte Berechtigungen

- Du: Administrator
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Keine eigene Einrichtung nötig.

### Bedienung

Ohne weitere Angaben aufrufen.

Unterbefehle: `ignore command add`, `ignore command remove`, `ignore command show`

### Dashboard-Navigationspfad

Kein eigener Bereich im Dashboard.

### Häufige Fehler

- Der Bot meldet fehlende Berechtigungen.
- Der Bot nennt eine Wartezeit.

### Problemlösungen

- Du brauchst auf dem Server: Administrator.
- Der Befehl ist 1 Mal je 5 Sekunden möglich. Warte die genannte Zeit ab.

### Einschränkungen

1 Aufruf(e) je 5 Sekunden.

### Beispiele

`>ignore command`

## Befehl ignore command add

### Beschreibung

Adds a command to the ignore list.

### Funktionsweise

- Präfix: `>ignore command add <command_name>`

### Voraussetzungen

- Der Befehl läuft auf einem Server, nicht in Direktnachrichten.

### Benötigte Berechtigungen

- Du: Administrator
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Keine eigene Einrichtung nötig.

### Bedienung

- `command_name` (Pflicht)

### Dashboard-Navigationspfad

Kein eigener Bereich im Dashboard.

### Häufige Fehler

- Der Bot meldet fehlende Berechtigungen.
- Der Bot bittet darum, die Angaben zu prüfen.

### Problemlösungen

- Du brauchst auf dem Server: Administrator.
- Eine Pflichtangabe fehlt oder hat das falsche Format. Beispiel: `>ignore command add Text`

### Einschränkungen

Keine eigene Wartezeit im Befehl hinterlegt.

### Beispiele

`>ignore command add Text`

## Befehl ignore command remove

### Beschreibung

Removes a command from the ignore list.

### Funktionsweise

- Präfix: `>ignore command remove <command_name>`

### Voraussetzungen

- Der Befehl läuft auf einem Server, nicht in Direktnachrichten.

### Benötigte Berechtigungen

- Du: Administrator
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Keine eigene Einrichtung nötig.

### Bedienung

- `command_name` (Pflicht)

### Dashboard-Navigationspfad

Kein eigener Bereich im Dashboard.

### Häufige Fehler

- Der Bot meldet fehlende Berechtigungen.
- Der Bot bittet darum, die Angaben zu prüfen.

### Problemlösungen

- Du brauchst auf dem Server: Administrator.
- Eine Pflichtangabe fehlt oder hat das falsche Format. Beispiel: `>ignore command remove Text`

### Einschränkungen

Keine eigene Wartezeit im Befehl hinterlegt.

### Beispiele

`>ignore command remove Text`

## Befehl ignore command show

### Beschreibung

Displays the list of ignored commands.

### Funktionsweise

- Präfix: `>ignore command show`

### Voraussetzungen

- Der Befehl läuft auf einem Server, nicht in Direktnachrichten.

### Benötigte Berechtigungen

- Du: Administrator
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Keine eigene Einrichtung nötig.

### Bedienung

Ohne weitere Angaben aufrufen.

### Dashboard-Navigationspfad

Kein eigener Bereich im Dashboard.

### Häufige Fehler

- Der Bot meldet fehlende Berechtigungen.

### Problemlösungen

- Du brauchst auf dem Server: Administrator.

### Einschränkungen

Keine eigene Wartezeit im Befehl hinterlegt.

### Beispiele

`>ignore command show`

## Befehl ignore user

### Beschreibung

Manage ignored users in this guild.

### Funktionsweise

- Präfix: `>ignore user`

### Voraussetzungen

- Der Befehl läuft auf einem Server, nicht in Direktnachrichten.

### Benötigte Berechtigungen

- Du: Administrator
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Keine eigene Einrichtung nötig.

### Bedienung

Ohne weitere Angaben aufrufen.

Unterbefehle: `ignore user add`, `ignore user remove`, `ignore user show`

### Dashboard-Navigationspfad

Kein eigener Bereich im Dashboard.

### Häufige Fehler

- Der Bot meldet fehlende Berechtigungen.
- Der Bot nennt eine Wartezeit.

### Problemlösungen

- Du brauchst auf dem Server: Administrator.
- Der Befehl ist 1 Mal je 5 Sekunden möglich. Warte die genannte Zeit ab.

### Einschränkungen

1 Aufruf(e) je 5 Sekunden.

### Beispiele

`>ignore user`

## Befehl ignore user add

### Beschreibung

Adds a user to the ignore list.

### Funktionsweise

- Präfix: `>ignore user add <user>`

### Voraussetzungen

- Der Befehl läuft auf einem Server, nicht in Direktnachrichten.

### Benötigte Berechtigungen

- Du: Administrator
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Keine eigene Einrichtung nötig.

### Bedienung

- `user` (Pflicht)

### Dashboard-Navigationspfad

Kein eigener Bereich im Dashboard.

### Häufige Fehler

- Der Bot meldet fehlende Berechtigungen.
- Der Bot bittet darum, die Angaben zu prüfen.

### Problemlösungen

- Du brauchst auf dem Server: Administrator.
- Eine Pflichtangabe fehlt oder hat das falsche Format. Beispiel: `>ignore user add @Mitglied`

### Einschränkungen

Keine eigene Wartezeit im Befehl hinterlegt.

### Beispiele

`>ignore user add @Mitglied`

## Befehl ignore user remove

### Beschreibung

Removes a user from the ignore list.

### Funktionsweise

- Präfix: `>ignore user remove <user>`

### Voraussetzungen

- Der Befehl läuft auf einem Server, nicht in Direktnachrichten.

### Benötigte Berechtigungen

- Du: Administrator
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Keine eigene Einrichtung nötig.

### Bedienung

- `user` (Pflicht)

### Dashboard-Navigationspfad

Kein eigener Bereich im Dashboard.

### Häufige Fehler

- Der Bot meldet fehlende Berechtigungen.
- Der Bot bittet darum, die Angaben zu prüfen.

### Problemlösungen

- Du brauchst auf dem Server: Administrator.
- Eine Pflichtangabe fehlt oder hat das falsche Format. Beispiel: `>ignore user remove @Mitglied`

### Einschränkungen

Keine eigene Wartezeit im Befehl hinterlegt.

### Beispiele

`>ignore user remove @Mitglied`

## Befehl ignore user show

### Beschreibung

Displays the list of ignored users.

### Funktionsweise

- Präfix: `>ignore user show`

### Voraussetzungen

- Der Befehl läuft auf einem Server, nicht in Direktnachrichten.

### Benötigte Berechtigungen

- Du: Administrator
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Keine eigene Einrichtung nötig.

### Bedienung

Ohne weitere Angaben aufrufen.

### Dashboard-Navigationspfad

Kein eigener Bereich im Dashboard.

### Häufige Fehler

- Der Bot meldet fehlende Berechtigungen.

### Problemlösungen

- Du brauchst auf dem Server: Administrator.

### Einschränkungen

Keine eigene Wartezeit im Befehl hinterlegt.

### Beispiele

`>ignore user show`

## Befehl invitelogging

### Beschreibung

Configure the invite log channel.

### Funktionsweise

- Präfix: `>invitelogging <channel>`
- Kurzformen: `>invlog`

### Voraussetzungen

- Der Befehl läuft auf einem Server, nicht in Direktnachrichten.
- Der Bereich „Einladungen“ ist eingeschaltet.

### Benötigte Berechtigungen

- Du: Administrator
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Den Bereich richtest du unter Dashboard → Server auswählen → Allgemein → Mehr → Einladungen ein.

### Bedienung

- `channel` (Pflicht)

### Dashboard-Navigationspfad

Dashboard → Server auswählen → Allgemein → Mehr → Einladungen

### Häufige Fehler

- Der Bot meldet fehlende Berechtigungen.
- Der Bot bittet darum, die Angaben zu prüfen.

### Problemlösungen

- Du brauchst auf dem Server: Administrator.
- Eine Pflichtangabe fehlt oder hat das falsche Format. Beispiel: `>invitelogging #kanal`

### Einschränkungen

Keine eigene Wartezeit im Befehl hinterlegt.

### Beispiele

`>invitelogging #kanal`

## Befehl invites

### Beschreibung

Show tracked invite statistics.

### Funktionsweise

- Präfix: `>invites [member]`
- Kurzformen: `>inv`

### Voraussetzungen

- Der Befehl läuft auf einem Server, nicht in Direktnachrichten.
- Der Bereich „Einladungen“ ist eingeschaltet.

### Benötigte Berechtigungen

- Du: keine besondere Discord-Berechtigung im Befehl hinterlegt
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Den Bereich richtest du unter Dashboard → Server auswählen → Allgemein → Mehr → Einladungen ein.

### Bedienung

- `member` (freiwillig)

### Dashboard-Navigationspfad

Dashboard → Server auswählen → Allgemein → Mehr → Einladungen

### Häufige Fehler

- Der Bot reagiert nicht.

### Problemlösungen

- Präfix prüfen und dem Bot im Kanal „Kanal ansehen“ und „Nachrichten senden“ erlauben.

### Einschränkungen

Keine eigene Wartezeit im Befehl hinterlegt.

### Beispiele

`>invites`

## Befehl invitesleaderboard

### Beschreibung

Show the invite leaderboard.

### Funktionsweise

- Präfix: `>invitesleaderboard`
- Kurzformen: `>invlb`

### Voraussetzungen

- Der Befehl läuft auf einem Server, nicht in Direktnachrichten.
- Der Bereich „Einladungen“ ist eingeschaltet.

### Benötigte Berechtigungen

- Du: keine besondere Discord-Berechtigung im Befehl hinterlegt
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Den Bereich richtest du unter Dashboard → Server auswählen → Allgemein → Mehr → Einladungen ein.

### Bedienung

Ohne weitere Angaben aufrufen.

### Dashboard-Navigationspfad

Dashboard → Server auswählen → Allgemein → Mehr → Einladungen

### Häufige Fehler

- Der Bot reagiert nicht.

### Problemlösungen

- Präfix prüfen und dem Bot im Kanal „Kanal ansehen“ und „Nachrichten senden“ erlauben.

### Einschränkungen

Keine eigene Wartezeit im Befehl hinterlegt.

### Beispiele

`>invitesleaderboard`

## Befehl media

### Beschreibung

Setup Media channel, Media channel will not allow users to send messages other than media files.

### Funktionsweise

- Präfix: `>media`

### Voraussetzungen

- Keine besonderen Voraussetzungen im Quellstand.

### Benötigte Berechtigungen

- Du: keine besondere Discord-Berechtigung im Befehl hinterlegt
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Keine eigene Einrichtung nötig.

### Bedienung

Ohne weitere Angaben aufrufen.

Unterbefehle: `media bypass`, `media config`, `media remove`, `media setup`

### Dashboard-Navigationspfad

Kein eigener Bereich im Dashboard.

### Häufige Fehler

- Der Bot nennt eine Wartezeit.

### Problemlösungen

- Der Befehl ist 1 Mal je 3 Sekunden möglich. Warte die genannte Zeit ab.

### Einschränkungen

1 Aufruf(e) je 3 Sekunden.

### Beispiele

`>media`

## Befehl media bypass

### Beschreibung

Add/Remove user to bypass in Media only channel, Bypassed users can send messages in Media channel.

### Funktionsweise

- Präfix: `>media bypass`

### Voraussetzungen

- Keine besonderen Voraussetzungen im Quellstand.

### Benötigte Berechtigungen

- Du: Administrator
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Keine eigene Einrichtung nötig.

### Bedienung

Ohne weitere Angaben aufrufen.

Unterbefehle: `media bypass add`, `media bypass remove`, `media bypass show`

### Dashboard-Navigationspfad

Kein eigener Bereich im Dashboard.

### Häufige Fehler

- Der Bot meldet fehlende Berechtigungen.
- Der Bot nennt eine Wartezeit.

### Problemlösungen

- Du brauchst auf dem Server: Administrator.
- Der Befehl ist 1 Mal je 3 Sekunden möglich. Warte die genannte Zeit ab.

### Einschränkungen

1 Aufruf(e) je 3 Sekunden.

### Beispiele

`>media bypass`

## Befehl media bypass add

### Beschreibung

Adds a user to the bypass list

### Funktionsweise

- Präfix: `>media bypass add <user>`

### Voraussetzungen

- Keine besonderen Voraussetzungen im Quellstand.

### Benötigte Berechtigungen

- Du: Administrator
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Keine eigene Einrichtung nötig.

### Bedienung

- `user` (Pflicht)

### Dashboard-Navigationspfad

Kein eigener Bereich im Dashboard.

### Häufige Fehler

- Der Bot meldet fehlende Berechtigungen.
- Der Bot bittet darum, die Angaben zu prüfen.
- Der Bot nennt eine Wartezeit.

### Problemlösungen

- Du brauchst auf dem Server: Administrator.
- Eine Pflichtangabe fehlt oder hat das falsche Format. Beispiel: `>media bypass add @Mitglied`
- Der Befehl ist 1 Mal je 3 Sekunden möglich. Warte die genannte Zeit ab.

### Einschränkungen

1 Aufruf(e) je 3 Sekunden.

### Beispiele

`>media bypass add @Mitglied`

## Befehl media bypass remove

### Beschreibung

Removes a user from the bypass list

### Funktionsweise

- Präfix: `>media bypass remove <user>`

### Voraussetzungen

- Keine besonderen Voraussetzungen im Quellstand.

### Benötigte Berechtigungen

- Du: Administrator
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Keine eigene Einrichtung nötig.

### Bedienung

- `user` (Pflicht)

### Dashboard-Navigationspfad

Kein eigener Bereich im Dashboard.

### Häufige Fehler

- Der Bot meldet fehlende Berechtigungen.
- Der Bot bittet darum, die Angaben zu prüfen.
- Der Bot nennt eine Wartezeit.

### Problemlösungen

- Du brauchst auf dem Server: Administrator.
- Eine Pflichtangabe fehlt oder hat das falsche Format. Beispiel: `>media bypass remove @Mitglied`
- Der Befehl ist 1 Mal je 3 Sekunden möglich. Warte die genannte Zeit ab.

### Einschränkungen

1 Aufruf(e) je 3 Sekunden.

### Beispiele

`>media bypass remove @Mitglied`

## Befehl media bypass show

### Beschreibung

Shows the bypass list

### Funktionsweise

- Präfix: `>media bypass show`
- Kurzformen: `>media bypass list`, `>media bypass view`

### Voraussetzungen

- Keine besonderen Voraussetzungen im Quellstand.

### Benötigte Berechtigungen

- Du: Administrator
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Keine eigene Einrichtung nötig.

### Bedienung

Ohne weitere Angaben aufrufen.

### Dashboard-Navigationspfad

Kein eigener Bereich im Dashboard.

### Häufige Fehler

- Der Bot meldet fehlende Berechtigungen.
- Der Bot nennt eine Wartezeit.

### Problemlösungen

- Du brauchst auf dem Server: Administrator.
- Der Befehl ist 1 Mal je 3 Sekunden möglich. Warte die genannte Zeit ab.

### Einschränkungen

1 Aufruf(e) je 3 Sekunden.

### Beispiele

`>media bypass show`

## Befehl media config

### Beschreibung

Shows the configured media-only channel

### Funktionsweise

- Präfix: `>media config`
- Kurzformen: `>media settings`, `>media show`

### Voraussetzungen

- Keine besonderen Voraussetzungen im Quellstand.

### Benötigte Berechtigungen

- Du: Administrator
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Keine eigene Einrichtung nötig.

### Bedienung

Ohne weitere Angaben aufrufen.

### Dashboard-Navigationspfad

Kein eigener Bereich im Dashboard.

### Häufige Fehler

- Der Bot meldet fehlende Berechtigungen.
- Der Bot nennt eine Wartezeit.

### Problemlösungen

- Du brauchst auf dem Server: Administrator.
- Der Befehl ist 1 Mal je 3 Sekunden möglich. Warte die genannte Zeit ab.

### Einschränkungen

1 Aufruf(e) je 3 Sekunden.

### Beispiele

`>media config`

## Befehl media remove

### Beschreibung

Removes the current media-only channel

### Funktionsweise

- Präfix: `>media remove`
- Kurzformen: `>media delete`, `>media reset`

### Voraussetzungen

- Keine besonderen Voraussetzungen im Quellstand.

### Benötigte Berechtigungen

- Du: Administrator
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Keine eigene Einrichtung nötig.

### Bedienung

Ohne weitere Angaben aufrufen.

### Dashboard-Navigationspfad

Kein eigener Bereich im Dashboard.

### Häufige Fehler

- Der Bot meldet fehlende Berechtigungen.
- Der Bot nennt eine Wartezeit.

### Problemlösungen

- Du brauchst auf dem Server: Administrator.
- Der Befehl ist 1 Mal je 3 Sekunden möglich. Warte die genannte Zeit ab.

### Einschränkungen

1 Aufruf(e) je 3 Sekunden.

### Beispiele

`>media remove`

## Befehl media setup

### Beschreibung

Sets up a media-only channel for the server

### Funktionsweise

- Präfix: `>media setup <channel>`
- Kurzformen: `>media add`, `>media set`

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
- Der Bot nennt eine Wartezeit.

### Problemlösungen

- Du brauchst auf dem Server: Administrator.
- Eine Pflichtangabe fehlt oder hat das falsche Format. Beispiel: `>media setup #kanal`
- Der Befehl ist 1 Mal je 3 Sekunden möglich. Warte die genannte Zeit ab.

### Einschränkungen

1 Aufruf(e) je 3 Sekunden.

### Beispiele

`>media setup #kanal`

## Befehl password

### Beschreibung

Generates a random secure password for you

### Funktionsweise

- Präfix: `>password`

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

`>password`

## Befehl resetinvites

### Beschreibung

Reset tracked invite counts.

### Funktionsweise

- Präfix: `>resetinvites <member>`
- Kurzformen: `>resetinvs`

### Voraussetzungen

- Der Befehl läuft auf einem Server, nicht in Direktnachrichten.
- Der Bereich „Einladungen“ ist eingeschaltet.

### Benötigte Berechtigungen

- Du: Administrator
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Den Bereich richtest du unter Dashboard → Server auswählen → Allgemein → Mehr → Einladungen ein.

### Bedienung

- `member` (Pflicht)

### Dashboard-Navigationspfad

Dashboard → Server auswählen → Allgemein → Mehr → Einladungen

### Häufige Fehler

- Der Bot meldet fehlende Berechtigungen.
- Der Bot bittet darum, die Angaben zu prüfen.

### Problemlösungen

- Du brauchst auf dem Server: Administrator.
- Eine Pflichtangabe fehlt oder hat das falsche Format. Beispiel: `>resetinvites @Mitglied`

### Einschränkungen

Keine eigene Wartezeit im Befehl hinterlegt.

### Beispiele

`>resetinvites @Mitglied`

## Befehl setinvites

### Beschreibung

Set a member invite total.

### Funktionsweise

- Präfix: `>setinvites <member> <amount>`
- Kurzformen: `>setinvs`

### Voraussetzungen

- Der Befehl läuft auf einem Server, nicht in Direktnachrichten.
- Der Bereich „Einladungen“ ist eingeschaltet.

### Benötigte Berechtigungen

- Du: Administrator
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Den Bereich richtest du unter Dashboard → Server auswählen → Allgemein → Mehr → Einladungen ein.

### Bedienung

- `member` (Pflicht)
- `amount` (Pflicht)

### Dashboard-Navigationspfad

Dashboard → Server auswählen → Allgemein → Mehr → Einladungen

### Häufige Fehler

- Der Bot meldet fehlende Berechtigungen.
- Der Bot bittet darum, die Angaben zu prüfen.

### Problemlösungen

- Du brauchst auf dem Server: Administrator.
- Eine Pflichtangabe fehlt oder hat das falsche Format. Beispiel: `>setinvites @Mitglied Text`

### Einschränkungen

Keine eigene Wartezeit im Befehl hinterlegt.

### Beispiele

`>setinvites @Mitglied Text`

## Befehl stats

### Beschreibung

Explore bot usage, uptime, system resources and commands.

### Funktionsweise

- Präfix: `>stats`
- Slash: `/stats`
- Kurzformen: `>botinfo`, `>botstats`, `>statistics`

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

- Der Bot nennt eine Wartezeit.
- Der Slash-Befehl erscheint nicht.

### Problemlösungen

- Der Befehl ist 1 Mal je 7 Sekunden möglich. Warte die genannte Zeit ab.
- Discord neu laden, „Anwendungsbefehle verwenden“ prüfen und unter Servereinstellungen → Integrationen nachsehen.

### Einschränkungen

1 Aufruf(e) je 7 Sekunden.

### Beispiele

`>stats`

## Befehl steal

### Beschreibung

Steal an emoji or sticker

### Funktionsweise

- Präfix: `>steal <emoji>`
- Kurzformen: `>eadd`

### Voraussetzungen

- Keine besonderen Voraussetzungen im Quellstand.

### Benötigte Berechtigungen

- Du: Ausdrücke verwalten
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Keine eigene Einrichtung nötig.

### Bedienung

- `emote` (freiwillig)

### Dashboard-Navigationspfad

Kein eigener Bereich im Dashboard.

### Häufige Fehler

- Der Bot meldet fehlende Berechtigungen.
- Der Bot nennt eine Wartezeit.

### Problemlösungen

- Du brauchst auf dem Server: Ausdrücke verwalten.
- Der Befehl ist 1 Mal je 3 Sekunden möglich. Warte die genannte Zeit ab.

### Einschränkungen

1 Aufruf(e) je 3 Sekunden.

### Beispiele

`>steal`

## Befehl stickymessage

### Beschreibung

Manage sticky messages for this server.

### Funktionsweise

- Präfix: `>stickymessage`
- Kurzformen: `>sm`, `>sticky`

### Voraussetzungen

- Keine besonderen Voraussetzungen im Quellstand.
- Der Bereich „Sticky-Nachricht“ ist eingeschaltet.

### Benötigte Berechtigungen

- Du: Nachrichten verwalten
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Den Bereich richtest du unter Dashboard → Server auswählen → Community → Mehr → Sticky-Nachricht ein.

### Bedienung

Ohne weitere Angaben aufrufen.

Unterbefehle: `stickymessage edit`, `stickymessage list`, `stickymessage remove`, `stickymessage setup`

### Dashboard-Navigationspfad

Dashboard → Server auswählen → Community → Mehr → Sticky-Nachricht

### Häufige Fehler

- Der Bot meldet fehlende Berechtigungen.

### Problemlösungen

- Du brauchst auf dem Server: Nachrichten verwalten.

### Einschränkungen

Keine eigene Wartezeit im Befehl hinterlegt.

### Beispiele

`>stickymessage`

## Befehl stickymessage edit

### Beschreibung

Edit a sticky message.

### Funktionsweise

- Präfix: `>stickymessage edit [channel]`

### Voraussetzungen

- Keine besonderen Voraussetzungen im Quellstand.
- Der Bereich „Sticky-Nachricht“ ist eingeschaltet.

### Benötigte Berechtigungen

- Du: Nachrichten verwalten
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Den Bereich richtest du unter Dashboard → Server auswählen → Community → Mehr → Sticky-Nachricht ein.

### Bedienung

- `channel` (freiwillig)

### Dashboard-Navigationspfad

Dashboard → Server auswählen → Community → Mehr → Sticky-Nachricht

### Häufige Fehler

- Der Bot meldet fehlende Berechtigungen.

### Problemlösungen

- Du brauchst auf dem Server: Nachrichten verwalten.

### Einschränkungen

Keine eigene Wartezeit im Befehl hinterlegt.

### Beispiele

`>stickymessage edit`

## Befehl stickymessage list

### Beschreibung

List configured sticky messages.

### Funktionsweise

- Präfix: `>stickymessage list`

### Voraussetzungen

- Keine besonderen Voraussetzungen im Quellstand.
- Der Bereich „Sticky-Nachricht“ ist eingeschaltet.

### Benötigte Berechtigungen

- Du: Nachrichten verwalten
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Den Bereich richtest du unter Dashboard → Server auswählen → Community → Mehr → Sticky-Nachricht ein.

### Bedienung

Ohne weitere Angaben aufrufen.

### Dashboard-Navigationspfad

Dashboard → Server auswählen → Community → Mehr → Sticky-Nachricht

### Häufige Fehler

- Der Bot meldet fehlende Berechtigungen.

### Problemlösungen

- Du brauchst auf dem Server: Nachrichten verwalten.

### Einschränkungen

Keine eigene Wartezeit im Befehl hinterlegt.

### Beispiele

`>stickymessage list`

## Befehl stickymessage remove

### Beschreibung

Remove a sticky message.

### Funktionsweise

- Präfix: `>stickymessage remove [channel]`
- Kurzformen: `>stickymessage del`, `>stickymessage delete`

### Voraussetzungen

- Keine besonderen Voraussetzungen im Quellstand.
- Der Bereich „Sticky-Nachricht“ ist eingeschaltet.

### Benötigte Berechtigungen

- Du: Nachrichten verwalten
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Den Bereich richtest du unter Dashboard → Server auswählen → Community → Mehr → Sticky-Nachricht ein.

### Bedienung

- `channel` (freiwillig)

### Dashboard-Navigationspfad

Dashboard → Server auswählen → Community → Mehr → Sticky-Nachricht

### Häufige Fehler

- Der Bot meldet fehlende Berechtigungen.

### Problemlösungen

- Du brauchst auf dem Server: Nachrichten verwalten.

### Einschränkungen

Keine eigene Wartezeit im Befehl hinterlegt.

### Beispiele

`>stickymessage remove`

## Befehl stickymessage setup

### Beschreibung

Create a sticky message.

### Funktionsweise

- Präfix: `>stickymessage setup [channel]`

### Voraussetzungen

- Keine besonderen Voraussetzungen im Quellstand.
- Der Bereich „Sticky-Nachricht“ ist eingeschaltet.

### Benötigte Berechtigungen

- Du: Nachrichten verwalten
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Den Bereich richtest du unter Dashboard → Server auswählen → Community → Mehr → Sticky-Nachricht ein.

### Bedienung

- `channel` (freiwillig)

### Dashboard-Navigationspfad

Dashboard → Server auswählen → Community → Mehr → Sticky-Nachricht

### Häufige Fehler

- Der Bot meldet fehlende Berechtigungen.

### Problemlösungen

- Du brauchst auf dem Server: Nachrichten verwalten.

### Einschränkungen

Keine eigene Wartezeit im Befehl hinterlegt.

### Beispiele

`>stickymessage setup`

## Befehl team-stats

### Beschreibung

Post hourly team-role statistics / Stündliche Team-Statistik

### Funktionsweise

- Slash: `/team-stats`

### Voraussetzungen

- Keine besonderen Voraussetzungen im Quellstand.

### Benötigte Berechtigungen

- Du: Server verwalten
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Keine eigene Einrichtung nötig.

### Bedienung

- `team-rolle` (Pflicht): Required: team role for these statistics
- `kanal` (Pflicht): Text channel for the public statistics panel

### Dashboard-Navigationspfad

Kein eigener Bereich im Dashboard.

### Häufige Fehler

- Der Bot meldet fehlende Berechtigungen.
- Der Bot bittet darum, die Angaben zu prüfen.
- Der Slash-Befehl erscheint nicht.

### Problemlösungen

- Du brauchst auf dem Server: Server verwalten.
- Eine Pflichtangabe fehlt oder hat das falsche Format. Beispiel: `/team-stats team-rolle:Wert kanal:Wert`
- Discord neu laden, „Anwendungsbefehle verwenden“ prüfen und unter Servereinstellungen → Integrationen nachsehen.

### Einschränkungen

Keine eigene Wartezeit im Befehl hinterlegt.

### Beispiele

`/team-stats team-rolle:Wert kanal:Wert`

## Befehl timer

### Beschreibung

Startet einen Timer, der auch einen Neustart uebersteht

### Funktionsweise

- Präfix: `>timer <dauer> [titel]`
- Slash: `/timer`
- Kurzformen: `>tstart`

### Voraussetzungen

- Der Befehl läuft auf einem Server, nicht in Direktnachrichten.

### Benötigte Berechtigungen

- Du: keine besondere Discord-Berechtigung im Befehl hinterlegt
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Keine eigene Einrichtung nötig.

### Bedienung

- `times` (Pflicht): Duration, for example 10m, 2h or 1d
- `title` (freiwillig): Title of the timer

### Dashboard-Navigationspfad

Kein eigener Bereich im Dashboard.

### Häufige Fehler

- Der Bot bittet darum, die Angaben zu prüfen.
- Der Bot nennt eine Wartezeit.
- Der Slash-Befehl erscheint nicht.

### Problemlösungen

- Eine Pflichtangabe fehlt oder hat das falsche Format. Beispiel: `>timer Text`
- Der Befehl ist 1 Mal je 10 Sekunden möglich. Warte die genannte Zeit ab.
- Discord neu laden, „Anwendungsbefehle verwenden“ prüfen und unter Servereinstellungen → Integrationen nachsehen.

### Einschränkungen

1 Aufruf(e) je 10 Sekunden.

### Beispiele

`>timer Text`

## Befehl timers

### Beschreibung

Zeigt deine laufenden Timer

### Funktionsweise

- Präfix: `>timers`
- Slash: `/timers`

### Voraussetzungen

- Der Befehl läuft auf einem Server, nicht in Direktnachrichten.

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

- Der Bot nennt eine Wartezeit.
- Der Slash-Befehl erscheint nicht.

### Problemlösungen

- Der Befehl ist 1 Mal je 10 Sekunden möglich. Warte die genannte Zeit ab.
- Discord neu laden, „Anwendungsbefehle verwenden“ prüfen und unter Servereinstellungen → Integrationen nachsehen.

### Einschränkungen

1 Aufruf(e) je 10 Sekunden.

### Beispiele

`>timers`

## Befehl timerstop

### Beschreibung

Bricht einen deiner Timer ab

### Funktionsweise

- Präfix: `>timerstop <nummer>`
- Slash: `/timerstop`
- Kurzformen: `>tstop`

### Voraussetzungen

- Der Befehl läuft auf einem Server, nicht in Direktnachrichten.

### Benötigte Berechtigungen

- Du: keine besondere Discord-Berechtigung im Befehl hinterlegt
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Keine eigene Einrichtung nötig.

### Bedienung

- `timer_id` (Pflicht): ID of the timer

### Dashboard-Navigationspfad

Kein eigener Bereich im Dashboard.

### Häufige Fehler

- Der Bot bittet darum, die Angaben zu prüfen.
- Der Bot nennt eine Wartezeit.
- Der Slash-Befehl erscheint nicht.

### Problemlösungen

- Eine Pflichtangabe fehlt oder hat das falsche Format. Beispiel: `>timerstop 5`
- Der Befehl ist 1 Mal je 5 Sekunden möglich. Warte die genannte Zeit ab.
- Discord neu laden, „Anwendungsbefehle verwenden“ prüfen und unter Servereinstellungen → Integrationen nachsehen.

### Einschränkungen

1 Aufruf(e) je 5 Sekunden.

### Beispiele

`>timerstop 5`

## Befehl topcheck

### Beschreibung

Manage topcheck settings for the server.

### Funktionsweise

- Präfix: `>topcheck`

### Voraussetzungen

- Der Befehl läuft auf einem Server, nicht in Direktnachrichten.

### Benötigte Berechtigungen

- Du: keine besondere Discord-Berechtigung im Befehl hinterlegt
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Keine eigene Einrichtung nötig.

### Bedienung

Ohne weitere Angaben aufrufen.

Unterbefehle: `topcheck disable`, `topcheck enable`

### Dashboard-Navigationspfad

Kein eigener Bereich im Dashboard.

### Häufige Fehler

- Der Bot reagiert nicht.

### Problemlösungen

- Präfix prüfen und dem Bot im Kanal „Kanal ansehen“ und „Nachrichten senden“ erlauben.

### Einschränkungen

Keine eigene Wartezeit im Befehl hinterlegt.

### Beispiele

`>topcheck`

## Befehl topcheck disable

### Beschreibung

Disable topcheck for the guild

### Funktionsweise

- Präfix: `>topcheck disable`

### Voraussetzungen

- Der Befehl läuft auf einem Server, nicht in Direktnachrichten.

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

`>topcheck disable`

## Befehl topcheck enable

### Beschreibung

Enable topcheck for the guild

### Funktionsweise

- Präfix: `>topcheck enable`

### Voraussetzungen

- Der Befehl läuft auf einem Server, nicht in Direktnachrichten.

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

`>topcheck enable`

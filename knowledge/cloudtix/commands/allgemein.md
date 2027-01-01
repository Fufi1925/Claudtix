<!-- Erzeugt von tools/knowledge/build.py. Nicht von Hand ändern. -->

# Befehle: Allgemein

## Befehl activity cancel

### Beschreibung

Cancel a check without counting nonresponders

### Funktionsweise

- Slash: `/activity cancel`

### Voraussetzungen

- Keine besonderen Voraussetzungen im Quellstand.
- Der Bereich „Schichtsystem“ ist eingeschaltet.

### Benötigte Berechtigungen

- Du: keine besondere Discord-Berechtigung im Befehl hinterlegt
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Den Bereich richtest du unter Dashboard → Server auswählen → Support & Team → Schichtsystem ein.

### Bedienung

- `check_id` (Pflicht): ID of the activity check

### Dashboard-Navigationspfad

Dashboard → Server auswählen → Support & Team → Schichtsystem

### Häufige Fehler

- Der Bot bittet darum, die Angaben zu prüfen.
- Der Slash-Befehl erscheint nicht.

### Problemlösungen

- Eine Pflichtangabe fehlt oder hat das falsche Format. Beispiel: `/activity cancel check_id:Wert`
- Discord neu laden, „Anwendungsbefehle verwenden“ prüfen und unter Servereinstellungen → Integrationen nachsehen.

### Einschränkungen

Keine eigene Wartezeit im Befehl hinterlegt.

### Beispiele

`/activity cancel check_id:Wert`

## Befehl activity end

### Beschreibung

End an activity check and publish the summary

### Funktionsweise

- Slash: `/activity end`

### Voraussetzungen

- Keine besonderen Voraussetzungen im Quellstand.
- Der Bereich „Schichtsystem“ ist eingeschaltet.

### Benötigte Berechtigungen

- Du: keine besondere Discord-Berechtigung im Befehl hinterlegt
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Den Bereich richtest du unter Dashboard → Server auswählen → Support & Team → Schichtsystem ein.

### Bedienung

- `check_id` (Pflicht): ID of the activity check

### Dashboard-Navigationspfad

Dashboard → Server auswählen → Support & Team → Schichtsystem

### Häufige Fehler

- Der Bot bittet darum, die Angaben zu prüfen.
- Der Slash-Befehl erscheint nicht.

### Problemlösungen

- Eine Pflichtangabe fehlt oder hat das falsche Format. Beispiel: `/activity end check_id:Wert`
- Discord neu laden, „Anwendungsbefehle verwenden“ prüfen und unter Servereinstellungen → Integrationen nachsehen.

### Einschränkungen

Keine eigene Wartezeit im Befehl hinterlegt.

### Beispiele

`/activity end check_id:Wert`

## Befehl activity list

### Beschreibung

List open checks and their IDs

### Funktionsweise

- Slash: `/activity list`

### Voraussetzungen

- Keine besonderen Voraussetzungen im Quellstand.
- Der Bereich „Schichtsystem“ ist eingeschaltet.

### Benötigte Berechtigungen

- Du: keine besondere Discord-Berechtigung im Befehl hinterlegt
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Den Bereich richtest du unter Dashboard → Server auswählen → Support & Team → Schichtsystem ein.

### Bedienung

Ohne weitere Angaben aufrufen.

### Dashboard-Navigationspfad

Dashboard → Server auswählen → Support & Team → Schichtsystem

### Häufige Fehler

- Der Slash-Befehl erscheint nicht.

### Problemlösungen

- Discord neu laden, „Anwendungsbefehle verwenden“ prüfen und unter Servereinstellungen → Integrationen nachsehen.

### Einschränkungen

Keine eigene Wartezeit im Befehl hinterlegt.

### Beispiele

`/activity list`

## Befehl activity report

### Beschreibung

Show everyone who responded and who has not responded

### Funktionsweise

- Slash: `/activity report`

### Voraussetzungen

- Keine besonderen Voraussetzungen im Quellstand.
- Der Bereich „Schichtsystem“ ist eingeschaltet.

### Benötigte Berechtigungen

- Du: keine besondere Discord-Berechtigung im Befehl hinterlegt
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Den Bereich richtest du unter Dashboard → Server auswählen → Support & Team → Schichtsystem ein.

### Bedienung

- `check_id` (Pflicht): ID of the activity check

### Dashboard-Navigationspfad

Dashboard → Server auswählen → Support & Team → Schichtsystem

### Häufige Fehler

- Der Bot bittet darum, die Angaben zu prüfen.
- Der Slash-Befehl erscheint nicht.

### Problemlösungen

- Eine Pflichtangabe fehlt oder hat das falsche Format. Beispiel: `/activity report check_id:Wert`
- Discord neu laden, „Anwendungsbefehle verwenden“ prüfen und unter Servereinstellungen → Integrationen nachsehen.

### Einschränkungen

Keine eigene Wartezeit im Befehl hinterlegt.

### Beispiele

`/activity report check_id:Wert`

## Befehl activity start

### Beschreibung

Start a button-based activity check for your team

### Funktionsweise

- Slash: `/activity start`

### Voraussetzungen

- Keine besonderen Voraussetzungen im Quellstand.
- Der Bereich „Schichtsystem“ ist eingeschaltet.

### Benötigte Berechtigungen

- Du: keine besondere Discord-Berechtigung im Befehl hinterlegt
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Den Bereich richtest du unter Dashboard → Server auswählen → Support & Team → Schichtsystem ein.

### Bedienung

- `minutes` (freiwillig): Duration in minutes (1–10080)
- `role` (freiwillig): Optional team role; otherwise uses configured team roles
- `title` (freiwillig): Title of this check

### Dashboard-Navigationspfad

Dashboard → Server auswählen → Support & Team → Schichtsystem

### Häufige Fehler

- Der Slash-Befehl erscheint nicht.

### Problemlösungen

- Discord neu laden, „Anwendungsbefehle verwenden“ prüfen und unter Servereinstellungen → Integrationen nachsehen.

### Einschränkungen

Keine eigene Wartezeit im Befehl hinterlegt.

### Beispiele

`/activity start`

## Befehl afk

### Beschreibung

Set your AFK status with a reason (Global or Local).

### Funktionsweise

- Präfix: `>afk [reason=I am AFK]`
- Slash: `/afk`

### Voraussetzungen

- Der Befehl läuft auf einem Server, nicht in Direktnachrichten.

### Benötigte Berechtigungen

- Du: keine besondere Discord-Berechtigung im Befehl hinterlegt
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Keine eigene Einrichtung nötig.

### Bedienung

- `reason` (freiwillig): Reason

### Dashboard-Navigationspfad

Kein eigener Bereich im Dashboard.

### Häufige Fehler

- Der Bot nennt eine Wartezeit.
- Der Slash-Befehl erscheint nicht.

### Problemlösungen

- Der Befehl ist 1 Mal je 5 Sekunden möglich. Warte die genannte Zeit ab.
- Discord neu laden, „Anwendungsbefehle verwenden“ prüfen und unter Servereinstellungen → Integrationen nachsehen.

### Einschränkungen

1 Aufruf(e) je 5 Sekunden.

### Beispiele

`>afk`

## Befehl anon

### Beschreibung

Anonyme Kanäle verwalten.

### Funktionsweise

- Präfix: `>anon`
- Kurzformen: `>anonchat`

### Voraussetzungen

- Keine besonderen Voraussetzungen im Quellstand.

### Benötigte Berechtigungen

- Du: Server verwalten
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Keine eigene Einrichtung nötig.

### Bedienung

Ohne weitere Angaben aufrufen.

Unterbefehle: `anon add`, `anon block`, `anon remove`, `anon unblock`, `anon who`

### Dashboard-Navigationspfad

Kein eigener Bereich im Dashboard.

### Häufige Fehler

- Der Bot meldet fehlende Berechtigungen.

### Problemlösungen

- Du brauchst auf dem Server: Server verwalten.

### Einschränkungen

Keine eigene Wartezeit im Befehl hinterlegt.

### Beispiele

`>anon`

## Befehl anon add

### Beschreibung

Einen Kanal anonym machen.

### Funktionsweise

- Präfix: `>anon add <channel>`

### Voraussetzungen

- Keine besonderen Voraussetzungen im Quellstand.

### Benötigte Berechtigungen

- Du: Server verwalten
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

- Du brauchst auf dem Server: Server verwalten.
- Eine Pflichtangabe fehlt oder hat das falsche Format. Beispiel: `>anon add #kanal`

### Einschränkungen

Keine eigene Wartezeit im Befehl hinterlegt.

### Beispiele

`>anon add #kanal`

## Befehl anon block

### Beschreibung

Jemanden vom anonymen Chat sperren.

### Funktionsweise

- Präfix: `>anon block <member> [reason]`

### Voraussetzungen

- Keine besonderen Voraussetzungen im Quellstand.

### Benötigte Berechtigungen

- Du: Server verwalten
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Keine eigene Einrichtung nötig.

### Bedienung

- `member` (Pflicht)
- `reason` (freiwillig)

### Dashboard-Navigationspfad

Kein eigener Bereich im Dashboard.

### Häufige Fehler

- Der Bot meldet fehlende Berechtigungen.
- Der Bot bittet darum, die Angaben zu prüfen.

### Problemlösungen

- Du brauchst auf dem Server: Server verwalten.
- Eine Pflichtangabe fehlt oder hat das falsche Format. Beispiel: `>anon block @Mitglied`

### Einschränkungen

Keine eigene Wartezeit im Befehl hinterlegt.

### Beispiele

`>anon block @Mitglied`

## Befehl anon remove

### Beschreibung

Kanal wieder normal machen.

### Funktionsweise

- Präfix: `>anon remove <channel>`

### Voraussetzungen

- Keine besonderen Voraussetzungen im Quellstand.

### Benötigte Berechtigungen

- Du: Server verwalten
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

- Du brauchst auf dem Server: Server verwalten.
- Eine Pflichtangabe fehlt oder hat das falsche Format. Beispiel: `>anon remove #kanal`

### Einschränkungen

Keine eigene Wartezeit im Befehl hinterlegt.

### Beispiele

`>anon remove #kanal`

## Befehl anon unblock

### Beschreibung

Anonym-Chat-Sperre aufheben.

### Funktionsweise

- Präfix: `>anon unblock <member>`

### Voraussetzungen

- Keine besonderen Voraussetzungen im Quellstand.

### Benötigte Berechtigungen

- Du: Server verwalten
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Keine eigene Einrichtung nötig.

### Bedienung

- `member` (Pflicht)

### Dashboard-Navigationspfad

Kein eigener Bereich im Dashboard.

### Häufige Fehler

- Der Bot meldet fehlende Berechtigungen.
- Der Bot bittet darum, die Angaben zu prüfen.

### Problemlösungen

- Du brauchst auf dem Server: Server verwalten.
- Eine Pflichtangabe fehlt oder hat das falsche Format. Beispiel: `>anon unblock @Mitglied`

### Einschränkungen

Keine eigene Wartezeit im Befehl hinterlegt.

### Beispiele

`>anon unblock @Mitglied`

## Befehl anon who

### Beschreibung

Autor einer anonymen Nachricht finden.

### Funktionsweise

- Präfix: `>anon who <message_id>`

### Voraussetzungen

- Keine besonderen Voraussetzungen im Quellstand.

### Benötigte Berechtigungen

- Du: Server verwalten
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Keine eigene Einrichtung nötig.

### Bedienung

- `message_id` (Pflicht)

### Dashboard-Navigationspfad

Kein eigener Bereich im Dashboard.

### Häufige Fehler

- Der Bot meldet fehlende Berechtigungen.
- Der Bot bittet darum, die Angaben zu prüfen.

### Problemlösungen

- Du brauchst auf dem Server: Server verwalten.
- Eine Pflichtangabe fehlt oder hat das falsche Format. Beispiel: `>anon who Text`

### Einschränkungen

Keine eigene Wartezeit im Befehl hinterlegt.

### Beispiele

`>anon who Text`

## Befehl appeal

### Beschreibung

Submit an appeal for your moderation case, including in DMs

### Funktionsweise

- Slash: `/appeal`

### Voraussetzungen

- Keine besonderen Voraussetzungen im Quellstand.

### Benötigte Berechtigungen

- Du: keine besondere Discord-Berechtigung im Befehl hinterlegt
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Keine eigene Einrichtung nötig.

### Bedienung

- `server_id` (Pflicht): ID of the server
- `case_id` (Pflicht): ID of the case
- `reason` (Pflicht): Why should the decision be reviewed?

### Dashboard-Navigationspfad

Kein eigener Bereich im Dashboard.

### Häufige Fehler

- Der Bot bittet darum, die Angaben zu prüfen.
- Der Slash-Befehl erscheint nicht.

### Problemlösungen

- Eine Pflichtangabe fehlt oder hat das falsche Format. Beispiel: `/appeal server_id:Wert case_id:Wert reason:Wert`
- Discord neu laden, „Anwendungsbefehle verwenden“ prüfen und unter Servereinstellungen → Integrationen nachsehen.

### Einschränkungen

Keine eigene Wartezeit im Befehl hinterlegt.

### Beispiele

`/appeal server_id:Wert case_id:Wert reason:Wert`

## Befehl avatar

### Beschreibung

Get User avater/Guild avatar & Banner of a user.

### Funktionsweise

- Präfix: `>avatar Avatar <member>`
- Slash: `/avatar`
- Kurzformen: `>av`

### Voraussetzungen

- Keine besonderen Voraussetzungen im Quellstand.

### Benötigte Berechtigungen

- Du: keine besondere Discord-Berechtigung im Befehl hinterlegt
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Keine eigene Einrichtung nötig.

### Bedienung

- `member` (freiwillig): The server member

### Dashboard-Navigationspfad

Kein eigener Bereich im Dashboard.

### Häufige Fehler

- Der Bot nennt eine Wartezeit.
- Der Slash-Befehl erscheint nicht.

### Problemlösungen

- Der Befehl ist 1 Mal je 3 Sekunden möglich. Warte die genannte Zeit ab.
- Discord neu laden, „Anwendungsbefehle verwenden“ prüfen und unter Servereinstellungen → Integrationen nachsehen.

### Einschränkungen

1 Aufruf(e) je 3 Sekunden.

### Beispiele

`>avatar`

## Befehl banner

### Beschreibung

View a user or server banner.

### Funktionsweise

- Präfix: `>banner`

### Voraussetzungen

- Keine besonderen Voraussetzungen im Quellstand.

### Benötigte Berechtigungen

- Du: keine besondere Discord-Berechtigung im Befehl hinterlegt
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Keine eigene Einrichtung nötig.

### Bedienung

Ohne weitere Angaben aufrufen.

Unterbefehle: `banner server`, `banner user`

### Dashboard-Navigationspfad

Kein eigener Bereich im Dashboard.

### Häufige Fehler

- Der Bot nennt eine Wartezeit.

### Problemlösungen

- Der Befehl ist 1 Mal je 3 Sekunden möglich. Warte die genannte Zeit ab.

### Einschränkungen

1 Aufruf(e) je 3 Sekunden.

### Beispiele

`>banner`

## Befehl banner server

### Beschreibung

View this server banner.

### Funktionsweise

- Präfix: `>banner server`
- Slash: `/banner server`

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

- Der Befehl ist 1 Mal je 3 Sekunden möglich. Warte die genannte Zeit ab.
- Discord neu laden, „Anwendungsbefehle verwenden“ prüfen und unter Servereinstellungen → Integrationen nachsehen.

### Einschränkungen

1 Aufruf(e) je 3 Sekunden.

### Beispiele

`>banner server`

## Befehl banner user

### Beschreibung

View a Discord user banner.

### Funktionsweise

- Präfix: `>banner user [member]`
- Slash: `/banner user`

### Voraussetzungen

- Der Befehl läuft auf einem Server, nicht in Direktnachrichten.

### Benötigte Berechtigungen

- Du: keine besondere Discord-Berechtigung im Befehl hinterlegt
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Keine eigene Einrichtung nötig.

### Bedienung

- `member` (freiwillig): The server member

### Dashboard-Navigationspfad

Kein eigener Bereich im Dashboard.

### Häufige Fehler

- Der Bot nennt eine Wartezeit.
- Der Slash-Befehl erscheint nicht.

### Problemlösungen

- Der Befehl ist 1 Mal je 3 Sekunden möglich. Warte die genannte Zeit ab.
- Discord neu laden, „Anwendungsbefehle verwenden“ prüfen und unter Servereinstellungen → Integrationen nachsehen.

### Einschränkungen

1 Aufruf(e) je 3 Sekunden.

### Beispiele

`>banner user`

## Befehl boostcount

### Beschreibung

Shows boosts count

### Funktionsweise

- Präfix: `>boostcount boosts`
- Kurzformen: `>bco`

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

### Problemlösungen

- Der Befehl ist 1 Mal je 3 Sekunden möglich. Warte die genannte Zeit ab.

### Einschränkungen

1 Aufruf(e) je 3 Sekunden.

### Beispiele

`>boostcount`

## Befehl calculator

### Beschreibung

Starts a calculator session

### Funktionsweise

- Präfix: `>calculator`
- Kurzformen: `>calc`, `>calculate`, `>math`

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

`>calculator`

## Befehl channelinfo

### Beschreibung

Get information about a channel.

### Funktionsweise

- Präfix: `>channelinfo <Channel>`
- Slash: `/channelinfo`
- Kurzformen: `>ci`, `>cinfo`

### Voraussetzungen

- Keine besonderen Voraussetzungen im Quellstand.

### Benötigte Berechtigungen

- Du: keine besondere Discord-Berechtigung im Befehl hinterlegt
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Keine eigene Einrichtung nötig.

### Bedienung

- `channel` (freiwillig): The channel

### Dashboard-Navigationspfad

Kein eigener Bereich im Dashboard.

### Häufige Fehler

- Der Bot nennt eine Wartezeit.
- Der Slash-Befehl erscheint nicht.

### Problemlösungen

- Der Befehl ist 1 Mal je 3 Sekunden möglich. Warte die genannte Zeit ab.
- Discord neu laden, „Anwendungsbefehle verwenden“ prüfen und unter Servereinstellungen → Integrationen nachsehen.

### Einschränkungen

1 Aufruf(e) je 3 Sekunden.

### Beispiele

`>channelinfo`

## Befehl chat

### Beschreibung

Chat with Claudex KI in the configured Premium AI channel

### Funktionsweise

- Präfix: `>chat <text>`
- Slash: `/chat`

### Voraussetzungen

- Der Befehl läuft auf einem Server, nicht in Direktnachrichten.

### Benötigte Berechtigungen

- Du: keine besondere Discord-Berechtigung im Befehl hinterlegt
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Keine eigene Einrichtung nötig.

### Bedienung

- `text` (Pflicht): Your message

### Dashboard-Navigationspfad

Kein eigener Bereich im Dashboard.

### Häufige Fehler

- Der Bot bittet darum, die Angaben zu prüfen.
- Der Slash-Befehl erscheint nicht.

### Problemlösungen

- Eine Pflichtangabe fehlt oder hat das falsche Format. Beispiel: `>chat Text`
- Discord neu laden, „Anwendungsbefehle verwenden“ prüfen und unter Servereinstellungen → Integrationen nachsehen.

### Einschränkungen

Keine eigene Wartezeit im Befehl hinterlegt.

### Beispiele

`>chat Text`

## Befehl chat-channel

### Beschreibung

Configure Claudex; five slowmode removals in 60 seconds delete the selected channel

### Funktionsweise

- Präfix: `>chat-channel [channel] [enabled=True] [confirm_deletion=False]`
- Slash: `/chat-channel`

### Voraussetzungen

- Der Befehl läuft auf einem Server, nicht in Direktnachrichten.

### Benötigte Berechtigungen

- Du: Kanäle verwalten
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Keine eigene Einrichtung nötig.

### Bedienung

- `channel` (freiwillig): The channel
- `enabled` (freiwillig): Turn on or off
- `confirm_deletion` (freiwillig): Confirm the deletion

### Dashboard-Navigationspfad

Kein eigener Bereich im Dashboard.

### Häufige Fehler

- Der Bot meldet fehlende Berechtigungen.
- Der Slash-Befehl erscheint nicht.

### Problemlösungen

- Du brauchst auf dem Server: Kanäle verwalten.
- Discord neu laden, „Anwendungsbefehle verwenden“ prüfen und unter Servereinstellungen → Integrationen nachsehen.

### Einschränkungen

Keine eigene Wartezeit im Befehl hinterlegt.

### Beispiele

`>chat-channel`

## Befehl chat-clear

### Beschreibung

Delete your saved Claudex conversation on this server

### Funktionsweise

- Präfix: `>chat-clear`
- Slash: `/chat-clear`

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

- Der Slash-Befehl erscheint nicht.

### Problemlösungen

- Discord neu laden, „Anwendungsbefehle verwenden“ prüfen und unter Servereinstellungen → Integrationen nachsehen.

### Einschränkungen

Keine eigene Wartezeit im Befehl hinterlegt.

### Beispiele

`>chat-clear`

## Befehl encryption

### Beschreibung

Show all available encryption commands

### Funktionsweise

- Präfix: `>encryption`
- Kurzformen: `>encrypt`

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

`>encryption`

## Befehl github

### Beschreibung

Search GitHub repositories by a search query.

### Funktionsweise

- Präfix: `>github [search]`

### Voraussetzungen

- Keine besonderen Voraussetzungen im Quellstand.

### Benötigte Berechtigungen

- Du: keine besondere Discord-Berechtigung im Befehl hinterlegt
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Keine eigene Einrichtung nötig.

### Bedienung

- `search_query` (Pflicht)

### Dashboard-Navigationspfad

Kein eigener Bereich im Dashboard.

### Häufige Fehler

- Der Bot bittet darum, die Angaben zu prüfen.
- Der Bot nennt eine Wartezeit.

### Problemlösungen

- Eine Pflichtangabe fehlt oder hat das falsche Format. Beispiel: `>github Text`
- Der Befehl ist 1 Mal je 3 Sekunden möglich. Warte die genannte Zeit ab.

### Einschränkungen

1 Aufruf(e) je 3 Sekunden.

### Beispiele

`>github Text`

## Befehl hack

### Beschreibung

hack someone's discord account

### Funktionsweise

- Präfix: `>hack Hack <member>`

### Voraussetzungen

- Keine besonderen Voraussetzungen im Quellstand.

### Benötigte Berechtigungen

- Du: keine besondere Discord-Berechtigung im Befehl hinterlegt
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Keine eigene Einrichtung nötig.

### Bedienung

- `member` (Pflicht)

### Dashboard-Navigationspfad

Kein eigener Bereich im Dashboard.

### Häufige Fehler

- Der Bot bittet darum, die Angaben zu prüfen.
- Der Bot nennt eine Wartezeit.

### Problemlösungen

- Eine Pflichtangabe fehlt oder hat das falsche Format. Beispiel: `>hack @Mitglied`
- Der Befehl ist 1 Mal je 3 Sekunden möglich. Warte die genannte Zeit ab.

### Einschränkungen

1 Aufruf(e) je 3 Sekunden.

### Beispiele

`>hack @Mitglied`

## Befehl hash

### Beschreibung

Hashes provided text with provided algorithm

### Funktionsweise

- Präfix: `>hash <algorithm> <message>`

### Voraussetzungen

- Keine besonderen Voraussetzungen im Quellstand.

### Benötigte Berechtigungen

- Du: keine besondere Discord-Berechtigung im Befehl hinterlegt
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Keine eigene Einrichtung nötig.

### Bedienung

- `algorithm` (Pflicht)
- `message` (Pflicht)

### Dashboard-Navigationspfad

Kein eigener Bereich im Dashboard.

### Häufige Fehler

- Der Bot bittet darum, die Angaben zu prüfen.
- Der Bot nennt eine Wartezeit.

### Problemlösungen

- Eine Pflichtangabe fehlt oder hat das falsche Format. Beispiel: `>hash Text Text`
- Der Befehl ist 1 Mal je 3 Sekunden möglich. Warte die genannte Zeit ab.

### Einschränkungen

1 Aufruf(e) je 3 Sekunden.

### Beispiele

`>hash Text Text`

## Befehl help

### Beschreibung

Shows help about bot, a command, or a category

### Funktionsweise

- Präfix: `>help [command]`
- Kurzformen: `>h`

### Voraussetzungen

- Keine besonderen Voraussetzungen im Quellstand.

### Benötigte Berechtigungen

- Du: keine besondere Discord-Berechtigung im Befehl hinterlegt
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Keine eigene Einrichtung nötig.

### Bedienung

- `command` (freiwillig)

### Dashboard-Navigationspfad

Kein eigener Bereich im Dashboard.

### Häufige Fehler

- Der Bot nennt eine Wartezeit.

### Problemlösungen

- Der Befehl ist 1 Mal je 5 Sekunden möglich. Warte die genannte Zeit ab.

### Einschränkungen

1 Aufruf(e) je 5 Sekunden.

### Beispiele

`>help`

## Befehl hinglish

### Beschreibung

Translate informal Hinglish to proper English.

### Funktionsweise

- Präfix: `>hinglish !hinglish chlo udhr chat active krlo idhr nai`

### Voraussetzungen

- Keine besonderen Voraussetzungen im Quellstand.

### Benötigte Berechtigungen

- Du: keine besondere Discord-Berechtigung im Befehl hinterlegt
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Keine eigene Einrichtung nötig.

### Bedienung

- `text` (freiwillig)

### Dashboard-Navigationspfad

Kein eigener Bereich im Dashboard.

### Häufige Fehler

- Der Bot reagiert nicht.

### Problemlösungen

- Präfix prüfen und dem Bot im Kanal „Kanal ansehen“ und „Nachrichten senden“ erlauben.

### Einschränkungen

Keine eigene Wartezeit im Befehl hinterlegt.

### Beispiele

`>hinglish`

## Befehl invite

### Beschreibung

Get Support & Bot invite link!

### Funktionsweise

- Präfix: `>invite`
- Kurzformen: `>invite-bot`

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

### Problemlösungen

- Der Befehl ist 1 Mal je 3 Sekunden möglich. Warte die genannte Zeit ab.

### Einschränkungen

1 Aufruf(e) je 3 Sekunden.

### Beispiele

`>invite`

## Befehl joined-at

### Beschreibung

Shows when a user joined

### Funktionsweise

- Präfix: `>joined-at [user]`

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

### Problemlösungen

- Der Befehl ist 1 Mal je 3 Sekunden möglich. Warte die genannte Zeit ab.

### Einschränkungen

1 Aufruf(e) je 3 Sekunden.

### Beispiele

`>joined-at`

## Befehl list

### Beschreibung

List server members, roles or emojis by category.

### Funktionsweise

- Präfix: `>list`

### Voraussetzungen

- Keine besonderen Voraussetzungen im Quellstand.

### Benötigte Berechtigungen

- Du: keine besondere Discord-Berechtigung im Befehl hinterlegt
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Keine eigene Einrichtung nötig.

### Bedienung

Ohne weitere Angaben aufrufen.

Unterbefehle: `list activedeveloper`, `list admins`, `list bans`, `list boosters`, `list bots`, `list createdat`, `list early`, `list emojis`, `list inrole`, `list invoice`, `list joinedat`, `list moderators`, `list roles`

### Dashboard-Navigationspfad

Kein eigener Bereich im Dashboard.

### Häufige Fehler

- Der Bot nennt eine Wartezeit.

### Problemlösungen

- Der Befehl ist 1 Mal je 3 Sekunden möglich. Warte die genannte Zeit ab.

### Einschränkungen

1 Aufruf(e) je 3 Sekunden.

### Beispiele

`>list`

## Befehl list activedeveloper

### Beschreibung

List of members that have Active Developer badge.

### Funktionsweise

- Präfix: `>list activedeveloper`
- Kurzformen: `>list activedev`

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

### Problemlösungen

- Der Befehl ist 1 Mal je 3 Sekunden möglich. Warte die genannte Zeit ab.

### Einschränkungen

1 Aufruf(e) je 3 Sekunden.

### Beispiele

`>list activedeveloper`

## Befehl list admins

### Beschreibung

List of all Admins of the Guild

### Funktionsweise

- Präfix: `>list admins`
- Slash: `/list admins`
- Kurzformen: `>list admin`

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

- Der Befehl ist 1 Mal je 3 Sekunden möglich. Warte die genannte Zeit ab.
- Discord neu laden, „Anwendungsbefehle verwenden“ prüfen und unter Servereinstellungen → Integrationen nachsehen.

### Einschränkungen

1 Aufruf(e) je 3 Sekunden.

### Beispiele

`>list admins`

## Befehl list bans

### Beschreibung

List of all banned members in Guild

### Funktionsweise

- Präfix: `>list bans`
- Slash: `/list bans`
- Kurzformen: `>list ban`

### Voraussetzungen

- Keine besonderen Voraussetzungen im Quellstand.

### Benötigte Berechtigungen

- Du: Audit-Log einsehen
- Bot: Audit-Log einsehen

### Einrichtung

Keine eigene Einrichtung nötig.

### Bedienung

Ohne weitere Angaben aufrufen.

### Dashboard-Navigationspfad

Kein eigener Bereich im Dashboard.

### Häufige Fehler

- Der Bot meldet fehlende Berechtigungen.
- Der Bot meldet, dass ihm Rechte fehlen.
- Der Bot nennt eine Wartezeit.
- Der Slash-Befehl erscheint nicht.

### Problemlösungen

- Du brauchst auf dem Server: Audit-Log einsehen.
- Gib der Bot-Rolle: Audit-Log einsehen. Prüfe außerdem ihre Position in der Rollenliste.
- Der Befehl ist 1 Mal je 3 Sekunden möglich. Warte die genannte Zeit ab.
- Discord neu laden, „Anwendungsbefehle verwenden“ prüfen und unter Servereinstellungen → Integrationen nachsehen.

### Einschränkungen

1 Aufruf(e) je 3 Sekunden.

### Beispiele

`>list bans`

## Befehl list boosters

### Beschreibung

List of boosters in the Guild

### Funktionsweise

- Präfix: `>list boosters List boosters`
- Slash: `/list boosters`
- Kurzformen: `>list boost`, `>list booster`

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

- Der Befehl ist 1 Mal je 3 Sekunden möglich. Warte die genannte Zeit ab.
- Discord neu laden, „Anwendungsbefehle verwenden“ prüfen und unter Servereinstellungen → Integrationen nachsehen.

### Einschränkungen

1 Aufruf(e) je 3 Sekunden.

### Beispiele

`>list boosters`

## Befehl list bots

### Beschreibung

List of All Bots in a server

### Funktionsweise

- Präfix: `>list bots`
- Slash: `/list bots`
- Kurzformen: `>list bot`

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

- Der Befehl ist 1 Mal je 3 Sekunden möglich. Warte die genannte Zeit ab.
- Discord neu laden, „Anwendungsbefehle verwenden“ prüfen und unter Servereinstellungen → Integrationen nachsehen.

### Einschränkungen

1 Aufruf(e) je 3 Sekunden.

### Beispiele

`>list bots`

## Befehl list createdat

### Beschreibung

List of Account Creation Date of all Users

### Funktionsweise

- Präfix: `>list createdat`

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

### Problemlösungen

- Der Befehl ist 1 Mal je 3 Sekunden möglich. Warte die genannte Zeit ab.

### Einschränkungen

1 Aufruf(e) je 3 Sekunden.

### Beispiele

`>list createdat`

## Befehl list early

### Beschreibung

List of members that have Early Supporter badge.

### Funktionsweise

- Präfix: `>list early`
- Kurzformen: `>list sup`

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

### Problemlösungen

- Der Befehl ist 1 Mal je 3 Sekunden möglich. Warte die genannte Zeit ab.

### Einschränkungen

1 Aufruf(e) je 3 Sekunden.

### Beispiele

`>list early`

## Befehl list emojis

### Beschreibung

List of emojis in the Guild with ids

### Funktionsweise

- Präfix: `>list emojis`
- Slash: `/list emojis`
- Kurzformen: `>list emoji`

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

- Der Befehl ist 1 Mal je 3 Sekunden möglich. Warte die genannte Zeit ab.
- Discord neu laden, „Anwendungsbefehle verwenden“ prüfen und unter Servereinstellungen → Integrationen nachsehen.

### Einschränkungen

1 Aufruf(e) je 3 Sekunden.

### Beispiele

`>list emojis`

## Befehl list inrole

### Beschreibung

List of members that are in the specified role

### Funktionsweise

- Präfix: `>list inrole <role>`
- Slash: `/list inrole`
- Kurzformen: `>list inside-role`

### Voraussetzungen

- Keine besonderen Voraussetzungen im Quellstand.

### Benötigte Berechtigungen

- Du: keine besondere Discord-Berechtigung im Befehl hinterlegt
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Keine eigene Einrichtung nötig.

### Bedienung

- `role` (Pflicht): The role

### Dashboard-Navigationspfad

Kein eigener Bereich im Dashboard.

### Häufige Fehler

- Der Bot bittet darum, die Angaben zu prüfen.
- Der Bot nennt eine Wartezeit.
- Der Slash-Befehl erscheint nicht.

### Problemlösungen

- Eine Pflichtangabe fehlt oder hat das falsche Format. Beispiel: `>list inrole @Rolle`
- Der Befehl ist 1 Mal je 3 Sekunden möglich. Warte die genannte Zeit ab.
- Discord neu laden, „Anwendungsbefehle verwenden“ prüfen und unter Servereinstellungen → Integrationen nachsehen.

### Einschränkungen

1 Aufruf(e) je 3 Sekunden.

### Beispiele

`>list inrole @Rolle`

## Befehl list invoice

### Beschreibung

List of all users in a voice channel

### Funktionsweise

- Präfix: `>list invoice`
- Slash: `/list invoice`
- Kurzformen: `>list invc`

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

- Der Befehl ist 1 Mal je 3 Sekunden möglich. Warte die genannte Zeit ab.
- Discord neu laden, „Anwendungsbefehle verwenden“ prüfen und unter Servereinstellungen → Integrationen nachsehen.

### Einschränkungen

1 Aufruf(e) je 3 Sekunden.

### Beispiele

`>list invoice`

## Befehl list joinedat

### Beschreibung

List of Guild Joined date of all Users

### Funktionsweise

- Präfix: `>list joinedat`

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

### Problemlösungen

- Der Befehl ist 1 Mal je 3 Sekunden möglich. Warte die genannte Zeit ab.

### Einschränkungen

1 Aufruf(e) je 3 Sekunden.

### Beispiele

`>list joinedat`

## Befehl list moderators

### Beschreibung

List all moderators in the server

### Funktionsweise

- Präfix: `>list moderators`
- Slash: `/list moderators`
- Kurzformen: `>list mods`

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

- Der Befehl ist 1 Mal je 3 Sekunden möglich. Warte die genannte Zeit ab.
- Discord neu laden, „Anwendungsbefehle verwenden“ prüfen und unter Servereinstellungen → Integrationen nachsehen.

### Einschränkungen

1 Aufruf(e) je 3 Sekunden.

### Beispiele

`>list moderators`

## Befehl list roles

### Beschreibung

List of all roles in the server with ids

### Funktionsweise

- Präfix: `>list roles`
- Slash: `/list roles`
- Kurzformen: `>list role`

### Voraussetzungen

- Keine besonderen Voraussetzungen im Quellstand.

### Benötigte Berechtigungen

- Du: Rollen verwalten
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

- Du brauchst auf dem Server: Rollen verwalten.
- Der Befehl ist 1 Mal je 3 Sekunden möglich. Warte die genannte Zeit ab.
- Discord neu laden, „Anwendungsbefehle verwenden“ prüfen und unter Servereinstellungen → Integrationen nachsehen.

### Einschränkungen

1 Aufruf(e) je 3 Sekunden.

### Beispiele

`>list roles`

## Befehl membercount

### Beschreibung

Get total member count of the server

### Funktionsweise

- Präfix: `>membercount`
- Slash: `/membercount`
- Kurzformen: `>mc`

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

- Der Befehl ist 1 Mal je 2 Sekunden möglich. Warte die genannte Zeit ab.
- Discord neu laden, „Anwendungsbefehle verwenden“ prüfen und unter Servereinstellungen → Integrationen nachsehen.

### Einschränkungen

1 Aufruf(e) je 2 Sekunden.

### Beispiele

`>membercount`

## Befehl messages

### Beschreibung

Show tracked message counts for a member.

### Funktionsweise

- Präfix: `>messages [member]`
- Kurzformen: `>msg`

### Voraussetzungen

- Keine besonderen Voraussetzungen im Quellstand.

### Benötigte Berechtigungen

- Du: keine besondere Discord-Berechtigung im Befehl hinterlegt
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Keine eigene Einrichtung nötig.

### Bedienung

- `member` (freiwillig)

### Dashboard-Navigationspfad

Kein eigener Bereich im Dashboard.

### Häufige Fehler

- Der Bot reagiert nicht.

### Problemlösungen

- Präfix prüfen und dem Bot im Kanal „Kanal ansehen“ und „Nachrichten senden“ erlauben.

### Einschränkungen

Keine eigene Wartezeit im Befehl hinterlegt.

### Beispiele

`>messages`

## Befehl minecraft reset

### Beschreibung

Remove the Minecraft server status setup.

### Funktionsweise

- Slash: `/minecraft reset`

### Voraussetzungen

- Keine besonderen Voraussetzungen im Quellstand.

### Benötigte Berechtigungen

- Du: Server verwalten
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Keine eigene Einrichtung nötig.

### Bedienung

Ohne weitere Angaben aufrufen.

### Dashboard-Navigationspfad

Kein eigener Bereich im Dashboard.

### Häufige Fehler

- Der Bot meldet fehlende Berechtigungen.
- Der Slash-Befehl erscheint nicht.

### Problemlösungen

- Du brauchst auf dem Server: Server verwalten.
- Discord neu laden, „Anwendungsbefehle verwenden“ prüfen und unter Servereinstellungen → Integrationen nachsehen.

### Einschränkungen

Keine eigene Wartezeit im Befehl hinterlegt.

### Beispiele

`/minecraft reset`

## Befehl minecraft setup

### Beschreibung

Set up the auto-updating Minecraft server status.

### Funktionsweise

- Slash: `/minecraft setup`

### Voraussetzungen

- Keine besonderen Voraussetzungen im Quellstand.

### Benötigte Berechtigungen

- Du: Server verwalten
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Keine eigene Einrichtung nötig.

### Bedienung

Ohne weitere Angaben aufrufen.

### Dashboard-Navigationspfad

Kein eigener Bereich im Dashboard.

### Häufige Fehler

- Der Bot meldet fehlende Berechtigungen.
- Der Slash-Befehl erscheint nicht.

### Problemlösungen

- Du brauchst auf dem Server: Server verwalten.
- Discord neu laden, „Anwendungsbefehle verwenden“ prüfen und unter Servereinstellungen → Integrationen nachsehen.

### Einschränkungen

Keine eigene Wartezeit im Befehl hinterlegt.

### Beispiele

`/minecraft setup`

## Befehl minecraft status

### Beschreibung

Get a one-time status of the configured server.

### Funktionsweise

- Slash: `/minecraft status`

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

- Der Slash-Befehl erscheint nicht.

### Problemlösungen

- Discord neu laden, „Anwendungsbefehle verwenden“ prüfen und unter Servereinstellungen → Integrationen nachsehen.

### Einschränkungen

Keine eigene Wartezeit im Befehl hinterlegt.

### Beispiele

`/minecraft status`

## Befehl nitro

### Beschreibung

Show a fictional Nitro joke; does not grant a Nitro subscription.

### Funktionsweise

- Präfix: `>nitro`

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

`>nitro`

## Befehl permissions

### Beschreibung

Check and list the key permissions of a specific user

### Funktionsweise

- Präfix: `>permissions perms <user>`
- Kurzformen: `>perms`

### Voraussetzungen

- Keine besonderen Voraussetzungen im Quellstand.

### Benötigte Berechtigungen

- Du: keine besondere Discord-Berechtigung im Befehl hinterlegt
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Keine eigene Einrichtung nötig.

### Bedienung

- `member` (Pflicht)

### Dashboard-Navigationspfad

Kein eigener Bereich im Dashboard.

### Häufige Fehler

- Der Bot bittet darum, die Angaben zu prüfen.
- Der Bot nennt eine Wartezeit.

### Problemlösungen

- Eine Pflichtangabe fehlt oder hat das falsche Format. Beispiel: `>permissions @Mitglied`
- Der Befehl ist 1 Mal je 3 Sekunden möglich. Warte die genannte Zeit ab.

### Einschränkungen

1 Aufruf(e) je 3 Sekunden.

### Beispiele

`>permissions @Mitglied`

## Befehl ping

### Beschreibung

Measure Discord delivery, gateway heartbeat and database response.

### Funktionsweise

- Präfix: `>ping`
- Slash: `/ping`
- Kurzformen: `>latency`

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

- Der Befehl ist 1 Mal je 3 Sekunden möglich. Warte die genannte Zeit ab.
- Discord neu laden, „Anwendungsbefehle verwenden“ prüfen und unter Servereinstellungen → Integrationen nachsehen.

### Einschränkungen

1 Aufruf(e) je 3 Sekunden.

### Beispiele

`>ping`

## Befehl poll

### Beschreibung

Create a poll in this channel.

### Funktionsweise

- Präfix: `>poll Poll <message>`
- Slash: `/poll`

### Voraussetzungen

- Keine besonderen Voraussetzungen im Quellstand.

### Benötigte Berechtigungen

- Du: keine besondere Discord-Berechtigung im Befehl hinterlegt
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Keine eigene Einrichtung nötig.

### Bedienung

- `message` (Pflicht): The poll question

### Dashboard-Navigationspfad

Kein eigener Bereich im Dashboard.

### Häufige Fehler

- Der Bot bittet darum, die Angaben zu prüfen.
- Der Bot nennt eine Wartezeit.
- Der Slash-Befehl erscheint nicht.

### Problemlösungen

- Eine Pflichtangabe fehlt oder hat das falsche Format. Beispiel: `>poll Text`
- Der Befehl ist 1 Mal je 3 Sekunden möglich. Warte die genannte Zeit ab.
- Discord neu laden, „Anwendungsbefehle verwenden“ prüfen und unter Servereinstellungen → Integrationen nachsehen.

### Einschränkungen

1 Aufruf(e) je 3 Sekunden.

### Beispiele

`>poll Text`

## Befehl qr

### Beschreibung

Sends a QR code image.

### Funktionsweise

- Präfix: `>qr`
- Kurzformen: `>qrcode`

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
- Der Befehl ist 1 Mal je 5 Sekunden möglich. Warte die genannte Zeit ab.

### Einschränkungen

1 Aufruf(e) je 5 Sekunden.

### Beispiele

`>qr`

## Befehl report

### Beschreibung

Report a bug to the Development team.

### Funktionsweise

- Präfix: `>report Report <bug>`
- Slash: `/report`
- Kurzformen: `>bug`

### Voraussetzungen

- Keine besonderen Voraussetzungen im Quellstand.

### Benötigte Berechtigungen

- Du: keine besondere Discord-Berechtigung im Befehl hinterlegt
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Keine eigene Einrichtung nötig.

### Bedienung

- `bug` (Pflicht): Describe the error

### Dashboard-Navigationspfad

Kein eigener Bereich im Dashboard.

### Häufige Fehler

- Der Bot bittet darum, die Angaben zu prüfen.
- Der Bot nennt eine Wartezeit.
- Der Slash-Befehl erscheint nicht.

### Problemlösungen

- Eine Pflichtangabe fehlt oder hat das falsche Format. Beispiel: `>report Text`
- Der Befehl ist 1 Mal je 30 Sekunden möglich. Warte die genannte Zeit ab.
- Discord neu laden, „Anwendungsbefehle verwenden“ prüfen und unter Servereinstellungen → Integrationen nachsehen.

### Einschränkungen

1 Aufruf(e) je 30 Sekunden.

### Beispiele

`>report Text`

## Befehl rickroll

### Beschreibung

Detects if provided url is a rick-roll

### Funktionsweise

- Präfix: `>rickroll Rickroll <url>`

### Voraussetzungen

- Keine besonderen Voraussetzungen im Quellstand.

### Benötigte Berechtigungen

- Du: keine besondere Discord-Berechtigung im Befehl hinterlegt
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Keine eigene Einrichtung nötig.

### Bedienung

- `url` (Pflicht)

### Dashboard-Navigationspfad

Kein eigener Bereich im Dashboard.

### Häufige Fehler

- Der Bot bittet darum, die Angaben zu prüfen.
- Der Bot nennt eine Wartezeit.

### Problemlösungen

- Eine Pflichtangabe fehlt oder hat das falsche Format. Beispiel: `>rickroll Text`
- Der Befehl ist 1 Mal je 3 Sekunden möglich. Warte die genannte Zeit ab.

### Einschränkungen

1 Aufruf(e) je 3 Sekunden.

### Beispiele

`>rickroll Text`

## Befehl roleinfo

### Beschreibung

Displays information about a specified role.

### Funktionsweise

- Präfix: `>roleinfo <role>`
- Slash: `/roleinfo`
- Kurzformen: `>ri`

### Voraussetzungen

- Keine besonderen Voraussetzungen im Quellstand.

### Benötigte Berechtigungen

- Du: keine besondere Discord-Berechtigung im Befehl hinterlegt
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Keine eigene Einrichtung nötig.

### Bedienung

- `role` (Pflicht): The role

### Dashboard-Navigationspfad

Kein eigener Bereich im Dashboard.

### Häufige Fehler

- Der Bot bittet darum, die Angaben zu prüfen.
- Der Bot nennt eine Wartezeit.
- Der Slash-Befehl erscheint nicht.

### Problemlösungen

- Eine Pflichtangabe fehlt oder hat das falsche Format. Beispiel: `>roleinfo @Rolle`
- Der Befehl ist 1 Mal je 3 Sekunden möglich. Warte die genannte Zeit ab.
- Discord neu laden, „Anwendungsbefehle verwenden“ prüfen und unter Servereinstellungen → Integrationen nachsehen.

### Einschränkungen

1 Aufruf(e) je 3 Sekunden.

### Beispiele

`>roleinfo @Rolle`

## Befehl servericon

### Beschreibung

Get the server icon

### Funktionsweise

- Präfix: `>servericon Servericon`
- Slash: `/servericon`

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

- Der Befehl ist 1 Mal je 3 Sekunden möglich. Warte die genannte Zeit ab.
- Discord neu laden, „Anwendungsbefehle verwenden“ prüfen und unter Servereinstellungen → Integrationen nachsehen.

### Einschränkungen

1 Aufruf(e) je 3 Sekunden.

### Beispiele

`>servericon`

## Befehl serverinfo

### Beschreibung

Show information about this server.

### Funktionsweise

- Präfix: `>serverinfo`
- Slash: `/serverinfo`
- Kurzformen: `>si`, `>sinfo`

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

- Der Befehl ist 1 Mal je 3 Sekunden möglich. Warte die genannte Zeit ab.
- Discord neu laden, „Anwendungsbefehle verwenden“ prüfen und unter Servereinstellungen → Integrationen nachsehen.

### Einschränkungen

1 Aufruf(e) je 3 Sekunden.

### Beispiele

`>serverinfo`

## Befehl shift history

### Beschreibung

Browse your saved shift history

### Funktionsweise

- Slash: `/shift history`

### Voraussetzungen

- Keine besonderen Voraussetzungen im Quellstand.
- Der Bereich „Schichtsystem“ ist eingeschaltet.

### Benötigte Berechtigungen

- Du: keine besondere Discord-Berechtigung im Befehl hinterlegt
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Den Bereich richtest du unter Dashboard → Server auswählen → Support & Team → Schichtsystem ein.

### Bedienung

- `member` (freiwillig): The server member

### Dashboard-Navigationspfad

Dashboard → Server auswählen → Support & Team → Schichtsystem

### Häufige Fehler

- Der Slash-Befehl erscheint nicht.

### Problemlösungen

- Discord neu laden, „Anwendungsbefehle verwenden“ prüfen und unter Servereinstellungen → Integrationen nachsehen.

### Einschränkungen

Keine eigene Wartezeit im Befehl hinterlegt.

### Beispiele

`/shift history`

## Befehl shift list

### Beschreibung

Show every team member currently on-shift

### Funktionsweise

- Slash: `/shift list`

### Voraussetzungen

- Keine besonderen Voraussetzungen im Quellstand.
- Der Bereich „Schichtsystem“ ist eingeschaltet.

### Benötigte Berechtigungen

- Du: keine besondere Discord-Berechtigung im Befehl hinterlegt
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Den Bereich richtest du unter Dashboard → Server auswählen → Support & Team → Schichtsystem ein.

### Bedienung

Ohne weitere Angaben aufrufen.

### Dashboard-Navigationspfad

Dashboard → Server auswählen → Support & Team → Schichtsystem

### Häufige Fehler

- Der Slash-Befehl erscheint nicht.

### Problemlösungen

- Discord neu laden, „Anwendungsbefehle verwenden“ prüfen und unter Servereinstellungen → Integrationen nachsehen.

### Einschränkungen

Keine eigene Wartezeit im Befehl hinterlegt.

### Beispiele

`/shift list`

## Befehl shift off

### Beschreibung

End your team shift

### Funktionsweise

- Slash: `/shift off`

### Voraussetzungen

- Keine besonderen Voraussetzungen im Quellstand.
- Der Bereich „Schichtsystem“ ist eingeschaltet.

### Benötigte Berechtigungen

- Du: keine besondere Discord-Berechtigung im Befehl hinterlegt
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Den Bereich richtest du unter Dashboard → Server auswählen → Support & Team → Schichtsystem ein.

### Bedienung

Ohne weitere Angaben aufrufen.

### Dashboard-Navigationspfad

Dashboard → Server auswählen → Support & Team → Schichtsystem

### Häufige Fehler

- Der Slash-Befehl erscheint nicht.

### Problemlösungen

- Discord neu laden, „Anwendungsbefehle verwenden“ prüfen und unter Servereinstellungen → Integrationen nachsehen.

### Einschränkungen

Keine eigene Wartezeit im Befehl hinterlegt.

### Beispiele

`/shift off`

## Befehl shift on

### Beschreibung

Start your team shift

### Funktionsweise

- Slash: `/shift on`

### Voraussetzungen

- Keine besonderen Voraussetzungen im Quellstand.
- Der Bereich „Schichtsystem“ ist eingeschaltet.

### Benötigte Berechtigungen

- Du: keine besondere Discord-Berechtigung im Befehl hinterlegt
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Den Bereich richtest du unter Dashboard → Server auswählen → Support & Team → Schichtsystem ein.

### Bedienung

Ohne weitere Angaben aufrufen.

### Dashboard-Navigationspfad

Dashboard → Server auswählen → Support & Team → Schichtsystem

### Häufige Fehler

- Der Slash-Befehl erscheint nicht.

### Problemlösungen

- Discord neu laden, „Anwendungsbefehle verwenden“ prüfen und unter Servereinstellungen → Integrationen nachsehen.

### Einschränkungen

Keine eigene Wartezeit im Befehl hinterlegt.

### Beispiele

`/shift on`

## Befehl shift panel

### Beschreibung

Publish shift buttons and a live on-shift overview

### Funktionsweise

- Slash: `/shift panel`

### Voraussetzungen

- Keine besonderen Voraussetzungen im Quellstand.
- Der Bereich „Schichtsystem“ ist eingeschaltet.

### Benötigte Berechtigungen

- Du: keine besondere Discord-Berechtigung im Befehl hinterlegt
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Den Bereich richtest du unter Dashboard → Server auswählen → Support & Team → Schichtsystem ein.

### Bedienung

- `role` (freiwillig): The role

### Dashboard-Navigationspfad

Dashboard → Server auswählen → Support & Team → Schichtsystem

### Häufige Fehler

- Der Slash-Befehl erscheint nicht.

### Problemlösungen

- Discord neu laden, „Anwendungsbefehle verwenden“ prüfen und unter Servereinstellungen → Integrationen nachsehen.

### Einschränkungen

Keine eigene Wartezeit im Befehl hinterlegt.

### Beispiele

`/shift panel`

## Befehl shift pause

### Beschreibung

Start a break in your current shift

### Funktionsweise

- Slash: `/shift pause`

### Voraussetzungen

- Keine besonderen Voraussetzungen im Quellstand.
- Der Bereich „Schichtsystem“ ist eingeschaltet.

### Benötigte Berechtigungen

- Du: keine besondere Discord-Berechtigung im Befehl hinterlegt
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Den Bereich richtest du unter Dashboard → Server auswählen → Support & Team → Schichtsystem ein.

### Bedienung

Ohne weitere Angaben aufrufen.

### Dashboard-Navigationspfad

Dashboard → Server auswählen → Support & Team → Schichtsystem

### Häufige Fehler

- Der Slash-Befehl erscheint nicht.

### Problemlösungen

- Discord neu laden, „Anwendungsbefehle verwenden“ prüfen und unter Servereinstellungen → Integrationen nachsehen.

### Einschränkungen

Keine eigene Wartezeit im Befehl hinterlegt.

### Beispiele

`/shift pause`

## Befehl shift resume

### Beschreibung

End your break and continue active duty

### Funktionsweise

- Slash: `/shift resume`

### Voraussetzungen

- Keine besonderen Voraussetzungen im Quellstand.
- Der Bereich „Schichtsystem“ ist eingeschaltet.

### Benötigte Berechtigungen

- Du: keine besondere Discord-Berechtigung im Befehl hinterlegt
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Den Bereich richtest du unter Dashboard → Server auswählen → Support & Team → Schichtsystem ein.

### Bedienung

Ohne weitere Angaben aufrufen.

### Dashboard-Navigationspfad

Dashboard → Server auswählen → Support & Team → Schichtsystem

### Häufige Fehler

- Der Slash-Befehl erscheint nicht.

### Problemlösungen

- Discord neu laden, „Anwendungsbefehle verwenden“ prüfen und unter Servereinstellungen → Integrationen nachsehen.

### Einschränkungen

Keine eigene Wartezeit im Befehl hinterlegt.

### Beispiele

`/shift resume`

## Befehl shift stats

### Beschreibung

View private shift statistics; team leaders can select a member

### Funktionsweise

- Slash: `/shift stats`

### Voraussetzungen

- Keine besonderen Voraussetzungen im Quellstand.
- Der Bereich „Schichtsystem“ ist eingeschaltet.

### Benötigte Berechtigungen

- Du: keine besondere Discord-Berechtigung im Befehl hinterlegt
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Den Bereich richtest du unter Dashboard → Server auswählen → Support & Team → Schichtsystem ein.

### Bedienung

- `member` (freiwillig): The server member

### Dashboard-Navigationspfad

Dashboard → Server auswählen → Support & Team → Schichtsystem

### Häufige Fehler

- Der Slash-Befehl erscheint nicht.

### Problemlösungen

- Discord neu laden, „Anwendungsbefehle verwenden“ prüfen und unter Servereinstellungen → Integrationen nachsehen.

### Einschränkungen

Keine eigene Wartezeit im Befehl hinterlegt.

### Beispiele

`/shift stats`

## Befehl shift week

### Beschreibung

View daily duty time and archived weeks

### Funktionsweise

- Slash: `/shift week`

### Voraussetzungen

- Keine besonderen Voraussetzungen im Quellstand.
- Der Bereich „Schichtsystem“ ist eingeschaltet.

### Benötigte Berechtigungen

- Du: keine besondere Discord-Berechtigung im Befehl hinterlegt
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Den Bereich richtest du unter Dashboard → Server auswählen → Support & Team → Schichtsystem ein.

### Bedienung

- `member` (freiwillig): The server member

### Dashboard-Navigationspfad

Dashboard → Server auswählen → Support & Team → Schichtsystem

### Häufige Fehler

- Der Slash-Befehl erscheint nicht.

### Problemlösungen

- Discord neu laden, „Anwendungsbefehle verwenden“ prüfen und unter Servereinstellungen → Integrationen nachsehen.

### Einschränkungen

Keine eigene Wartezeit im Befehl hinterlegt.

### Beispiele

`/shift week`

## Befehl status

### Beschreibung

Show CloudTIX service status, or a server member's presence: status [member].

### Funktionsweise

- Präfix: `>status [user]`

### Voraussetzungen

- Der Befehl läuft auf einem Server, nicht in Direktnachrichten.

### Benötigte Berechtigungen

- Du: keine besondere Discord-Berechtigung im Befehl hinterlegt
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Keine eigene Einrichtung nötig.

### Bedienung

- `user` (freiwillig)

### Dashboard-Navigationspfad

Kein eigener Bereich im Dashboard.

### Häufige Fehler

- Der Bot nennt eine Wartezeit.

### Problemlösungen

- Der Befehl ist 1 Mal je 3 Sekunden möglich. Warte die genannte Zeit ab.

### Einschränkungen

1 Aufruf(e) je 3 Sekunden.

### Beispiele

`>status`

## Befehl supportdesk appointments

### Beschreibung

Browse and book support appointments

### Funktionsweise

- Slash: `/supportdesk appointments`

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

- Der Slash-Befehl erscheint nicht.

### Problemlösungen

- Discord neu laden, „Anwendungsbefehle verwenden“ prüfen und unter Servereinstellungen → Integrationen nachsehen.

### Einschränkungen

Keine eigene Wartezeit im Befehl hinterlegt.

### Beispiele

`/supportdesk appointments`

## Befehl supportdesk cancel

### Beschreibung

Cancel your support appointment booking

### Funktionsweise

- Slash: `/supportdesk cancel`

### Voraussetzungen

- Keine besonderen Voraussetzungen im Quellstand.

### Benötigte Berechtigungen

- Du: keine besondere Discord-Berechtigung im Befehl hinterlegt
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Keine eigene Einrichtung nötig.

### Bedienung

- `booking_id` (Pflicht): ID of the booking

### Dashboard-Navigationspfad

Kein eigener Bereich im Dashboard.

### Häufige Fehler

- Der Bot bittet darum, die Angaben zu prüfen.
- Der Slash-Befehl erscheint nicht.

### Problemlösungen

- Eine Pflichtangabe fehlt oder hat das falsche Format. Beispiel: `/supportdesk cancel booking_id:Wert`
- Discord neu laden, „Anwendungsbefehle verwenden“ prüfen und unter Servereinstellungen → Integrationen nachsehen.

### Einschränkungen

Keine eigene Wartezeit im Befehl hinterlegt.

### Beispiele

`/supportdesk cancel booking_id:Wert`

## Befehl supportdesk specialty

### Beschreibung

Choose your specialty before joining voice support

### Funktionsweise

- Slash: `/supportdesk specialty`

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

- Der Slash-Befehl erscheint nicht.

### Problemlösungen

- Discord neu laden, „Anwendungsbefehle verwenden“ prüfen und unter Servereinstellungen → Integrationen nachsehen.

### Einschränkungen

Keine eigene Wartezeit im Befehl hinterlegt.

### Beispiele

`/supportdesk specialty`

## Befehl teamplan accept

### Beschreibung

Accept an offered shift exchange

### Funktionsweise

- Slash: `/teamplan accept`

### Voraussetzungen

- Keine besonderen Voraussetzungen im Quellstand.

### Benötigte Berechtigungen

- Du: keine besondere Discord-Berechtigung im Befehl hinterlegt
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Keine eigene Einrichtung nötig.

### Bedienung

- `exchange_id` (Pflicht): ID of the exchange request

### Dashboard-Navigationspfad

Kein eigener Bereich im Dashboard.

### Häufige Fehler

- Der Bot bittet darum, die Angaben zu prüfen.
- Der Slash-Befehl erscheint nicht.

### Problemlösungen

- Eine Pflichtangabe fehlt oder hat das falsche Format. Beispiel: `/teamplan accept exchange_id:Wert`
- Discord neu laden, „Anwendungsbefehle verwenden“ prüfen und unter Servereinstellungen → Integrationen nachsehen.

### Einschränkungen

Keine eigene Wartezeit im Befehl hinterlegt.

### Beispiele

`/teamplan accept exchange_id:Wert`

## Befehl teamplan acknowledge

### Beschreibung

Accept a handover during your active shift

### Funktionsweise

- Slash: `/teamplan acknowledge`

### Voraussetzungen

- Keine besonderen Voraussetzungen im Quellstand.

### Benötigte Berechtigungen

- Du: keine besondere Discord-Berechtigung im Befehl hinterlegt
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Keine eigene Einrichtung nötig.

### Bedienung

- `handover_id` (Pflicht): ID of the handover

### Dashboard-Navigationspfad

Kein eigener Bereich im Dashboard.

### Häufige Fehler

- Der Bot bittet darum, die Angaben zu prüfen.
- Der Slash-Befehl erscheint nicht.

### Problemlösungen

- Eine Pflichtangabe fehlt oder hat das falsche Format. Beispiel: `/teamplan acknowledge handover_id:Wert`
- Discord neu laden, „Anwendungsbefehle verwenden“ prüfen und unter Servereinstellungen → Integrationen nachsehen.

### Einschränkungen

Keine eigene Wartezeit im Befehl hinterlegt.

### Beispiele

`/teamplan acknowledge handover_id:Wert`

## Befehl teamplan cancel

### Beschreibung

Cancel your future shift booking

### Funktionsweise

- Slash: `/teamplan cancel`

### Voraussetzungen

- Keine besonderen Voraussetzungen im Quellstand.

### Benötigte Berechtigungen

- Du: keine besondere Discord-Berechtigung im Befehl hinterlegt
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Keine eigene Einrichtung nötig.

### Bedienung

- `booking_id` (Pflicht): ID of the booking

### Dashboard-Navigationspfad

Kein eigener Bereich im Dashboard.

### Häufige Fehler

- Der Bot bittet darum, die Angaben zu prüfen.
- Der Slash-Befehl erscheint nicht.

### Problemlösungen

- Eine Pflichtangabe fehlt oder hat das falsche Format. Beispiel: `/teamplan cancel booking_id:Wert`
- Discord neu laden, „Anwendungsbefehle verwenden“ prüfen und unter Servereinstellungen → Integrationen nachsehen.

### Einschränkungen

Keine eigene Wartezeit im Befehl hinterlegt.

### Beispiele

`/teamplan cancel booking_id:Wert`

## Befehl teamplan end

### Beschreibung

End your shift and save a handover together

### Funktionsweise

- Slash: `/teamplan end`

### Voraussetzungen

- Keine besonderen Voraussetzungen im Quellstand.

### Benötigte Berechtigungen

- Du: keine besondere Discord-Berechtigung im Befehl hinterlegt
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Keine eigene Einrichtung nötig.

### Bedienung

- `note` (Pflicht): Note for the next shift
- `cases` (freiwillig): Open cases to hand over

### Dashboard-Navigationspfad

Kein eigener Bereich im Dashboard.

### Häufige Fehler

- Der Bot bittet darum, die Angaben zu prüfen.
- Der Slash-Befehl erscheint nicht.

### Problemlösungen

- Eine Pflichtangabe fehlt oder hat das falsche Format. Beispiel: `/teamplan end note:Wert`
- Discord neu laden, „Anwendungsbefehle verwenden“ prüfen und unter Servereinstellungen → Integrationen nachsehen.

### Einschränkungen

Keine eigene Wartezeit im Befehl hinterlegt.

### Beispiele

`/teamplan end note:Wert`

## Befehl teamplan goal

### Beschreibung

Show your weekly duty target and progress

### Funktionsweise

- Slash: `/teamplan goal`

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

- Der Slash-Befehl erscheint nicht.

### Problemlösungen

- Discord neu laden, „Anwendungsbefehle verwenden“ prüfen und unter Servereinstellungen → Integrationen nachsehen.

### Einschränkungen

Keine eigene Wartezeit im Befehl hinterlegt.

### Beispiele

`/teamplan goal`

## Befehl teamplan handover

### Beschreibung

Add a handover to an ended shift

### Funktionsweise

- Slash: `/teamplan handover`

### Voraussetzungen

- Keine besonderen Voraussetzungen im Quellstand.

### Benötigte Berechtigungen

- Du: keine besondere Discord-Berechtigung im Befehl hinterlegt
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Keine eigene Einrichtung nötig.

### Bedienung

- `session_id` (Pflicht): ID of the shift
- `note` (Pflicht): Note for the next shift
- `cases` (freiwillig): Open cases to hand over

### Dashboard-Navigationspfad

Kein eigener Bereich im Dashboard.

### Häufige Fehler

- Der Bot bittet darum, die Angaben zu prüfen.
- Der Slash-Befehl erscheint nicht.

### Problemlösungen

- Eine Pflichtangabe fehlt oder hat das falsche Format. Beispiel: `/teamplan handover session_id:Wert note:Wert`
- Discord neu laden, „Anwendungsbefehle verwenden“ prüfen und unter Servereinstellungen → Integrationen nachsehen.

### Einschränkungen

Keine eigene Wartezeit im Befehl hinterlegt.

### Beispiele

`/teamplan handover session_id:Wert note:Wert`

## Befehl teamplan swap

### Beschreibung

Offer your booked shift for exchange

### Funktionsweise

- Slash: `/teamplan swap`

### Voraussetzungen

- Keine besonderen Voraussetzungen im Quellstand.

### Benötigte Berechtigungen

- Du: keine besondere Discord-Berechtigung im Befehl hinterlegt
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Keine eigene Einrichtung nötig.

### Bedienung

- `booking_id` (Pflicht): ID of the booking

### Dashboard-Navigationspfad

Kein eigener Bereich im Dashboard.

### Häufige Fehler

- Der Bot bittet darum, die Angaben zu prüfen.
- Der Slash-Befehl erscheint nicht.

### Problemlösungen

- Eine Pflichtangabe fehlt oder hat das falsche Format. Beispiel: `/teamplan swap booking_id:Wert`
- Discord neu laden, „Anwendungsbefehle verwenden“ prüfen und unter Servereinstellungen → Integrationen nachsehen.

### Einschränkungen

Keine eigene Wartezeit im Befehl hinterlegt.

### Beispiele

`/teamplan swap booking_id:Wert`

## Befehl teamplan view

### Beschreibung

Browse future shifts and book a place

### Funktionsweise

- Slash: `/teamplan view`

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

- Der Slash-Befehl erscheint nicht.

### Problemlösungen

- Discord neu laden, „Anwendungsbefehle verwenden“ prüfen und unter Servereinstellungen → Integrationen nachsehen.

### Einschränkungen

Keine eigene Wartezeit im Befehl hinterlegt.

### Beispiele

`/teamplan view`

## Befehl todo

### Beschreibung

Erstelle eine Aufgabe für eine zugewiesene Abteilung.

### Funktionsweise

- Slash: `/todo`

### Voraussetzungen

- Keine besonderen Voraussetzungen im Quellstand.
- Der Bereich „To-do“ ist eingeschaltet.

### Benötigte Berechtigungen

- Du: keine besondere Discord-Berechtigung im Befehl hinterlegt
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Den Bereich richtest du unter Dashboard → Server auswählen → Support & Team → Mehr → To-do ein.

### Bedienung

- `abteilung` (Pflicht): The role of the responsible department
- `aufgabe` (Pflicht): What needs to be done?
- `titel` (freiwillig): Optional title for the task card

### Dashboard-Navigationspfad

Dashboard → Server auswählen → Support & Team → Mehr → To-do

### Häufige Fehler

- Der Bot bittet darum, die Angaben zu prüfen.
- Der Slash-Befehl erscheint nicht.

### Problemlösungen

- Eine Pflichtangabe fehlt oder hat das falsche Format. Beispiel: `/todo abteilung:Wert aufgabe:Wert`
- Discord neu laden, „Anwendungsbefehle verwenden“ prüfen und unter Servereinstellungen → Integrationen nachsehen.

### Einschränkungen

Keine eigene Wartezeit im Befehl hinterlegt.

### Beispiele

`/todo abteilung:Wert aufgabe:Wert`

## Befehl token

### Beschreibung

Generate a fictional token as a joke; never reveals Discord credentials.

### Funktionsweise

- Präfix: `>token Token <member>`

### Voraussetzungen

- Keine besonderen Voraussetzungen im Quellstand.

### Benötigte Berechtigungen

- Du: keine besondere Discord-Berechtigung im Befehl hinterlegt
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Keine eigene Einrichtung nötig.

### Bedienung

- `user` (freiwillig)

### Dashboard-Navigationspfad

Kein eigener Bereich im Dashboard.

### Häufige Fehler

- Der Bot nennt eine Wartezeit.

### Problemlösungen

- Der Befehl ist 1 Mal je 2 Sekunden möglich. Warte die genannte Zeit ab.

### Einschränkungen

1 Aufruf(e) je 2 Sekunden.

### Beispiele

`>token`

## Befehl uptime

### Beschreibung

Shows the Bot's Uptime.

### Funktionsweise

- Präfix: `>uptime`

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

### Problemlösungen

- Der Befehl ist 1 Mal je 3 Sekunden möglich. Warte die genannte Zeit ab.

### Einschränkungen

1 Aufruf(e) je 3 Sekunden.

### Beispiele

`>uptime`

## Befehl urban

### Beschreibung

Get meaning of specified phrase

### Funktionsweise

- Präfix: `>urban Urban <phrase>`

### Voraussetzungen

- Keine besonderen Voraussetzungen im Quellstand.

### Benötigte Berechtigungen

- Du: keine besondere Discord-Berechtigung im Befehl hinterlegt
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Keine eigene Einrichtung nötig.

### Bedienung

- `phrase` (Pflicht)

### Dashboard-Navigationspfad

Kein eigener Bereich im Dashboard.

### Häufige Fehler

- Der Bot bittet darum, die Angaben zu prüfen.
- Der Bot nennt eine Wartezeit.

### Problemlösungen

- Eine Pflichtangabe fehlt oder hat das falsche Format. Beispiel: `>urban Text`
- Der Befehl ist 1 Mal je 3 Sekunden möglich. Warte die genannte Zeit ab.

### Einschränkungen

1 Aufruf(e) je 3 Sekunden.

### Beispiele

`>urban Text`

## Befehl userinfo

### Beschreibung

Show information about a Discord user.

### Funktionsweise

- Präfix: `>userinfo Userinfo [user]`
- Slash: `/userinfo`
- Kurzformen: `>ui`, `>whois`

### Voraussetzungen

- Der Befehl läuft auf einem Server, nicht in Direktnachrichten.

### Benötigte Berechtigungen

- Du: keine besondere Discord-Berechtigung im Befehl hinterlegt
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Keine eigene Einrichtung nötig.

### Bedienung

- `member` (freiwillig): The server member

### Dashboard-Navigationspfad

Kein eigener Bereich im Dashboard.

### Häufige Fehler

- Der Bot nennt eine Wartezeit.
- Der Slash-Befehl erscheint nicht.

### Problemlösungen

- Der Befehl ist 1 Mal je 3 Sekunden möglich. Warte die genannte Zeit ab.
- Discord neu laden, „Anwendungsbefehle verwenden“ prüfen und unter Servereinstellungen → Integrationen nachsehen.

### Einschränkungen

1 Aufruf(e) je 3 Sekunden.

### Beispiele

`>userinfo`

## Befehl users

### Beschreibung

checks total users of CloudTIX.

### Funktionsweise

- Präfix: `>users`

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

### Problemlösungen

- Der Befehl ist 1 Mal je 3 Sekunden möglich. Warte die genannte Zeit ab.

### Einschränkungen

1 Aufruf(e) je 3 Sekunden.

### Beispiele

`>users`

## Befehl vcinfo

### Beschreibung

View information about a voice channel.

### Funktionsweise

- Präfix: `>vcinfo <VoiceChannel>`
- Slash: `/vcinfo`

### Voraussetzungen

- Keine besonderen Voraussetzungen im Quellstand.

### Benötigte Berechtigungen

- Du: keine besondere Discord-Berechtigung im Befehl hinterlegt
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Keine eigene Einrichtung nötig.

### Bedienung

- `channel` (freiwillig): The channel

### Dashboard-Navigationspfad

Kein eigener Bereich im Dashboard.

### Häufige Fehler

- Der Bot nennt eine Wartezeit.
- Der Slash-Befehl erscheint nicht.

### Problemlösungen

- Der Befehl ist 1 Mal je 3 Sekunden möglich. Warte die genannte Zeit ab.
- Discord neu laden, „Anwendungsbefehle verwenden“ prüfen und unter Servereinstellungen → Integrationen nachsehen.

### Einschränkungen

1 Aufruf(e) je 3 Sekunden.

### Beispiele

`>vcinfo`

## Befehl wizz

### Beschreibung

Play a simulated raid joke; no server settings are changed.

### Funktionsweise

- Präfix: `>wizz Wizz`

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

### Problemlösungen

- Der Befehl ist 1 Mal je 3 Sekunden möglich. Warte die genannte Zeit ab.

### Einschränkungen

1 Aufruf(e) je 3 Sekunden.

### Beispiele

`>wizz`

## Befehl yt

### Beschreibung

Open YouTube search for a title or artist: yt <query>.

### Funktionsweise

- Präfix: `>yt <search_query>`
- Kurzformen: `>youtube`

### Voraussetzungen

- Keine besonderen Voraussetzungen im Quellstand.
- Der Bereich „Benachrichtigungen“ ist eingeschaltet.

### Benötigte Berechtigungen

- Du: keine besondere Discord-Berechtigung im Befehl hinterlegt
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Den Bereich richtest du unter Dashboard → Server auswählen → Community → Mehr → Benachrichtigungen ein.

### Bedienung

- `search_query` (Pflicht)

### Dashboard-Navigationspfad

Dashboard → Server auswählen → Community → Mehr → Benachrichtigungen

### Häufige Fehler

- Der Bot bittet darum, die Angaben zu prüfen.

### Problemlösungen

- Eine Pflichtangabe fehlt oder hat das falsche Format. Beispiel: `>yt Text`

### Einschränkungen

Keine eigene Wartezeit im Befehl hinterlegt.

### Beispiele

`>yt Text`

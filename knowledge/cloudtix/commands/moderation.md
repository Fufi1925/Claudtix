<!-- Erzeugt von tools/knowledge/build.py. Nicht von Hand ändern. -->

# Befehle: Moderation

## Befehl audit

### Beschreibung

See recents audit log action in the server .

### Funktionsweise

- Präfix: `>audit <limit>`
- Slash: `/audit`

### Voraussetzungen

- Der Befehl läuft auf einem Server, nicht in Direktnachrichten.

### Benötigte Berechtigungen

- Du: Audit-Log einsehen
- Bot: Audit-Log einsehen

### Einrichtung

Keine eigene Einrichtung nötig.

### Bedienung

- `limit` (Pflicht): Number of entries

### Dashboard-Navigationspfad

Kein eigener Bereich im Dashboard.

### Häufige Fehler

- Der Bot meldet fehlende Berechtigungen.
- Der Bot meldet, dass ihm Rechte fehlen.
- Der Bot bittet darum, die Angaben zu prüfen.
- Der Bot nennt eine Wartezeit.
- Der Slash-Befehl erscheint nicht.

### Problemlösungen

- Du brauchst auf dem Server: Audit-Log einsehen.
- Gib der Bot-Rolle: Audit-Log einsehen. Prüfe außerdem ihre Position in der Rollenliste.
- Eine Pflichtangabe fehlt oder hat das falsche Format. Beispiel: `>audit 5`
- Der Befehl ist 1 Mal je 5 Sekunden möglich. Warte die genannte Zeit ab.
- Discord neu laden, „Anwendungsbefehle verwenden“ prüfen und unter Servereinstellungen → Integrationen nachsehen.

### Einschränkungen

1 Aufruf(e) je 5 Sekunden.

### Beispiele

`>audit 5`

## Befehl ban

### Beschreibung

Bans a user from the Server

### Funktionsweise

- Präfix: `>ban <member>`
- Slash: `/ban`
- Kurzformen: `>fuckban`, `>hackban`, `>kuttaban`

### Voraussetzungen

- Der Befehl läuft auf einem Server, nicht in Direktnachrichten.

### Benötigte Berechtigungen

- Du: Mitglieder bannen
- Bot: Mitglieder bannen

### Einrichtung

Keine eigene Einrichtung nötig.

### Bedienung

- `user` (Pflicht): The user
- `reason` (freiwillig): Reason

### Dashboard-Navigationspfad

Kein eigener Bereich im Dashboard.

### Häufige Fehler

- Der Bot meldet fehlende Berechtigungen.
- Der Bot meldet, dass ihm Rechte fehlen.
- Der Bot bittet darum, die Angaben zu prüfen.
- Der Bot nennt eine Wartezeit.
- Der Slash-Befehl erscheint nicht.

### Problemlösungen

- Du brauchst auf dem Server: Mitglieder bannen.
- Gib der Bot-Rolle: Mitglieder bannen. Prüfe außerdem ihre Position in der Rollenliste.
- Eine Pflichtangabe fehlt oder hat das falsche Format. Beispiel: `>ban @Mitglied`
- Der Befehl ist 1 Mal je 10 Sekunden möglich. Warte die genannte Zeit ab.
- Discord neu laden, „Anwendungsbefehle verwenden“ prüfen und unter Servereinstellungen → Integrationen nachsehen.

### Einschränkungen

1 Aufruf(e) je 10 Sekunden.

### Beispiele

`>ban @Mitglied`

## Befehl clear

### Beschreibung

Clears the messages

### Funktionsweise

- Präfix: `>clear <Choice> [Amount]`
- Kurzformen: `>purge`

### Voraussetzungen

- Keine besonderen Voraussetzungen im Quellstand.

### Benötigte Berechtigungen

- Du: Nachrichten verwalten
- Bot: Nachrichten verwalten

### Einrichtung

Keine eigene Einrichtung nötig.

### Bedienung

- `Choice` (Pflicht)
- `Amount` (freiwillig)

Unterbefehle: `clear all`, `clear bot`, `clear contains`, `clear embeds`, `clear emoji`, `clear files`, `clear images`, `clear reactions`, `clear user`

### Dashboard-Navigationspfad

Kein eigener Bereich im Dashboard.

### Häufige Fehler

- Der Bot meldet fehlende Berechtigungen.
- Der Bot meldet, dass ihm Rechte fehlen.
- Der Bot bittet darum, die Angaben zu prüfen.
- Der Bot nennt eine Wartezeit.

### Problemlösungen

- Du brauchst auf dem Server: Nachrichten verwalten.
- Gib der Bot-Rolle: Nachrichten verwalten. Prüfe außerdem ihre Position in der Rollenliste.
- Eine Pflichtangabe fehlt oder hat das falsche Format. Beispiel: `>clear Text`
- Der Befehl ist 1 Mal je 3 Sekunden möglich. Warte die genannte Zeit ab.

### Einschränkungen

1 Aufruf(e) je 3 Sekunden.

### Beispiele

`>clear Text`

## Befehl clear all

### Beschreibung

Clears all messages

### Funktionsweise

- Präfix: `>clear all [search=100]`

### Voraussetzungen

- Keine besonderen Voraussetzungen im Quellstand.

### Benötigte Berechtigungen

- Du: Nachrichten verwalten
- Bot: Nachrichten verwalten

### Einrichtung

Keine eigene Einrichtung nötig.

### Bedienung

- `search` (freiwillig)

### Dashboard-Navigationspfad

Kein eigener Bereich im Dashboard.

### Häufige Fehler

- Der Bot meldet fehlende Berechtigungen.
- Der Bot meldet, dass ihm Rechte fehlen.
- Der Bot nennt eine Wartezeit.

### Problemlösungen

- Du brauchst auf dem Server: Nachrichten verwalten.
- Gib der Bot-Rolle: Nachrichten verwalten. Prüfe außerdem ihre Position in der Rollenliste.
- Der Befehl ist 1 Mal je 3 Sekunden möglich. Warte die genannte Zeit ab.

### Einschränkungen

1 Aufruf(e) je 3 Sekunden.

### Beispiele

`>clear all`

## Befehl clear bot

### Beschreibung

Clears the messages sent by bot

### Funktionsweise

- Präfix: `>clear bot [prefix] [search=100]`
- Kurzformen: `>clear b`, `>clear bots`

### Voraussetzungen

- Keine besonderen Voraussetzungen im Quellstand.

### Benötigte Berechtigungen

- Du: Nachrichten verwalten
- Bot: Nachrichten verwalten

### Einrichtung

Keine eigene Einrichtung nötig.

### Bedienung

- `prefix` (freiwillig)
- `search` (freiwillig)

### Dashboard-Navigationspfad

Kein eigener Bereich im Dashboard.

### Häufige Fehler

- Der Bot meldet fehlende Berechtigungen.
- Der Bot meldet, dass ihm Rechte fehlen.
- Der Bot nennt eine Wartezeit.

### Problemlösungen

- Du brauchst auf dem Server: Nachrichten verwalten.
- Gib der Bot-Rolle: Nachrichten verwalten. Prüfe außerdem ihre Position in der Rollenliste.
- Der Befehl ist 1 Mal je 3 Sekunden möglich. Warte die genannte Zeit ab.

### Einschränkungen

1 Aufruf(e) je 3 Sekunden.

### Beispiele

`>clear bot`

## Befehl clear contains

### Beschreibung

Clears the messages containing a specifix string

### Funktionsweise

- Präfix: `>clear contains <string>`

### Voraussetzungen

- Keine besonderen Voraussetzungen im Quellstand.

### Benötigte Berechtigungen

- Du: Nachrichten verwalten
- Bot: Nachrichten verwalten

### Einrichtung

Keine eigene Einrichtung nötig.

### Bedienung

- `string` (Pflicht)

### Dashboard-Navigationspfad

Kein eigener Bereich im Dashboard.

### Häufige Fehler

- Der Bot meldet fehlende Berechtigungen.
- Der Bot meldet, dass ihm Rechte fehlen.
- Der Bot bittet darum, die Angaben zu prüfen.
- Der Bot nennt eine Wartezeit.

### Problemlösungen

- Du brauchst auf dem Server: Nachrichten verwalten.
- Gib der Bot-Rolle: Nachrichten verwalten. Prüfe außerdem ihre Position in der Rollenliste.
- Eine Pflichtangabe fehlt oder hat das falsche Format. Beispiel: `>clear contains Text`
- Der Befehl ist 1 Mal je 3 Sekunden möglich. Warte die genannte Zeit ab.

### Einschränkungen

1 Aufruf(e) je 3 Sekunden.

### Beispiele

`>clear contains Text`

## Befehl clear embeds

### Beschreibung

Clears the messages having embeds

### Funktionsweise

- Präfix: `>clear embeds [search=100]`

### Voraussetzungen

- Keine besonderen Voraussetzungen im Quellstand.

### Benötigte Berechtigungen

- Du: Nachrichten verwalten
- Bot: Nachrichten verwalten

### Einrichtung

Keine eigene Einrichtung nötig.

### Bedienung

- `search` (freiwillig)

### Dashboard-Navigationspfad

Kein eigener Bereich im Dashboard.

### Häufige Fehler

- Der Bot meldet fehlende Berechtigungen.
- Der Bot meldet, dass ihm Rechte fehlen.
- Der Bot nennt eine Wartezeit.

### Problemlösungen

- Du brauchst auf dem Server: Nachrichten verwalten.
- Gib der Bot-Rolle: Nachrichten verwalten. Prüfe außerdem ihre Position in der Rollenliste.
- Der Befehl ist 1 Mal je 3 Sekunden möglich. Warte die genannte Zeit ab.

### Einschränkungen

1 Aufruf(e) je 3 Sekunden.

### Beispiele

`>clear embeds`

## Befehl clear emoji

### Beschreibung

Clears the messages having emojis

### Funktionsweise

- Präfix: `>clear emoji [search=100]`
- Kurzformen: `>clear emojis`

### Voraussetzungen

- Keine besonderen Voraussetzungen im Quellstand.

### Benötigte Berechtigungen

- Du: Nachrichten verwalten
- Bot: Nachrichten verwalten

### Einrichtung

Keine eigene Einrichtung nötig.

### Bedienung

- `search` (freiwillig)

### Dashboard-Navigationspfad

Kein eigener Bereich im Dashboard.

### Häufige Fehler

- Der Bot meldet fehlende Berechtigungen.
- Der Bot meldet, dass ihm Rechte fehlen.
- Der Bot nennt eine Wartezeit.

### Problemlösungen

- Du brauchst auf dem Server: Nachrichten verwalten.
- Gib der Bot-Rolle: Nachrichten verwalten. Prüfe außerdem ihre Position in der Rollenliste.
- Der Befehl ist 1 Mal je 3 Sekunden möglich. Warte die genannte Zeit ab.

### Einschränkungen

1 Aufruf(e) je 3 Sekunden.

### Beispiele

`>clear emoji`

## Befehl clear files

### Beschreibung

Clears the messages having files

### Funktionsweise

- Präfix: `>clear files [search=100]`

### Voraussetzungen

- Keine besonderen Voraussetzungen im Quellstand.

### Benötigte Berechtigungen

- Du: Nachrichten verwalten
- Bot: Nachrichten verwalten

### Einrichtung

Keine eigene Einrichtung nötig.

### Bedienung

- `search` (freiwillig)

### Dashboard-Navigationspfad

Kein eigener Bereich im Dashboard.

### Häufige Fehler

- Der Bot meldet fehlende Berechtigungen.
- Der Bot meldet, dass ihm Rechte fehlen.
- Der Bot nennt eine Wartezeit.

### Problemlösungen

- Du brauchst auf dem Server: Nachrichten verwalten.
- Gib der Bot-Rolle: Nachrichten verwalten. Prüfe außerdem ihre Position in der Rollenliste.
- Der Befehl ist 1 Mal je 3 Sekunden möglich. Warte die genannte Zeit ab.

### Einschränkungen

1 Aufruf(e) je 3 Sekunden.

### Beispiele

`>clear files`

## Befehl clear images

### Beschreibung

Clears the messages having images

### Funktionsweise

- Präfix: `>clear images [search=100]`

### Voraussetzungen

- Keine besonderen Voraussetzungen im Quellstand.

### Benötigte Berechtigungen

- Du: Nachrichten verwalten
- Bot: Nachrichten verwalten

### Einrichtung

Keine eigene Einrichtung nötig.

### Bedienung

- `search` (freiwillig)

### Dashboard-Navigationspfad

Kein eigener Bereich im Dashboard.

### Häufige Fehler

- Der Bot meldet fehlende Berechtigungen.
- Der Bot meldet, dass ihm Rechte fehlen.
- Der Bot nennt eine Wartezeit.

### Problemlösungen

- Du brauchst auf dem Server: Nachrichten verwalten.
- Gib der Bot-Rolle: Nachrichten verwalten. Prüfe außerdem ihre Position in der Rollenliste.
- Der Befehl ist 1 Mal je 3 Sekunden möglich. Warte die genannte Zeit ab.

### Einschränkungen

1 Aufruf(e) je 3 Sekunden.

### Beispiele

`>clear images`

## Befehl clear reactions

### Beschreibung

Clears the reaction from the messages

### Funktionsweise

- Präfix: `>clear reactions [search=100]`

### Voraussetzungen

- Keine besonderen Voraussetzungen im Quellstand.

### Benötigte Berechtigungen

- Du: Nachrichten verwalten
- Bot: Nachrichten verwalten

### Einrichtung

Keine eigene Einrichtung nötig.

### Bedienung

- `search` (freiwillig)

### Dashboard-Navigationspfad

Kein eigener Bereich im Dashboard.

### Häufige Fehler

- Der Bot meldet fehlende Berechtigungen.
- Der Bot meldet, dass ihm Rechte fehlen.
- Der Bot nennt eine Wartezeit.

### Problemlösungen

- Du brauchst auf dem Server: Nachrichten verwalten.
- Gib der Bot-Rolle: Nachrichten verwalten. Prüfe außerdem ihre Position in der Rollenliste.
- Der Befehl ist 1 Mal je 3 Sekunden möglich. Warte die genannte Zeit ab.

### Einschränkungen

1 Aufruf(e) je 3 Sekunden.

### Beispiele

`>clear reactions`

## Befehl clear user

### Beschreibung

Clears the messages of a specific user

### Funktionsweise

- Präfix: `>clear user <member> [search=100]`

### Voraussetzungen

- Keine besonderen Voraussetzungen im Quellstand.

### Benötigte Berechtigungen

- Du: Nachrichten verwalten
- Bot: Nachrichten verwalten

### Einrichtung

Keine eigene Einrichtung nötig.

### Bedienung

- `member` (Pflicht)
- `search` (freiwillig)

### Dashboard-Navigationspfad

Kein eigener Bereich im Dashboard.

### Häufige Fehler

- Der Bot meldet fehlende Berechtigungen.
- Der Bot meldet, dass ihm Rechte fehlen.
- Der Bot bittet darum, die Angaben zu prüfen.

### Problemlösungen

- Du brauchst auf dem Server: Nachrichten verwalten.
- Gib der Bot-Rolle: Nachrichten verwalten. Prüfe außerdem ihre Position in der Rollenliste.
- Eine Pflichtangabe fehlt oder hat das falsche Format. Beispiel: `>clear user @Mitglied`

### Einschränkungen

Keine eigene Wartezeit im Befehl hinterlegt.

### Beispiele

`>clear user @Mitglied`

## Befehl clearwarns

### Beschreibung

Clear all warnings for a user

### Funktionsweise

- Präfix: `>clearwarns <user>`
- Slash: `/clearwarns`
- Kurzformen: `>clearwarn`, `>clearwarnings`

### Voraussetzungen

- Der Befehl läuft auf einem Server, nicht in Direktnachrichten.

### Benötigte Berechtigungen

- Du: Mitglieder im Timeout
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Keine eigene Einrichtung nötig.

### Bedienung

- `user` (Pflicht): The user

### Dashboard-Navigationspfad

Kein eigener Bereich im Dashboard.

### Häufige Fehler

- Der Bot meldet fehlende Berechtigungen.
- Der Bot bittet darum, die Angaben zu prüfen.
- Der Bot nennt eine Wartezeit.
- Der Slash-Befehl erscheint nicht.

### Problemlösungen

- Du brauchst auf dem Server: Mitglieder im Timeout.
- Eine Pflichtangabe fehlt oder hat das falsche Format. Beispiel: `>clearwarns @Mitglied`
- Der Befehl ist 1 Mal je 10 Sekunden möglich. Warte die genannte Zeit ab.
- Discord neu laden, „Anwendungsbefehle verwenden“ prüfen und unter Servereinstellungen → Integrationen nachsehen.

### Einschränkungen

1 Aufruf(e) je 10 Sekunden.

### Beispiele

`>clearwarns @Mitglied`

## Befehl clone

### Beschreibung

Clones a channel.

### Funktionsweise

- Präfix: `>clone <channel>`
- Slash: `/clone`

### Voraussetzungen

- Keine besonderen Voraussetzungen im Quellstand.

### Benötigte Berechtigungen

- Du: Kanäle verwalten
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Keine eigene Einrichtung nötig.

### Bedienung

- `channel` (Pflicht): The channel

### Dashboard-Navigationspfad

Kein eigener Bereich im Dashboard.

### Häufige Fehler

- Der Bot meldet fehlende Berechtigungen.
- Der Bot bittet darum, die Angaben zu prüfen.
- Der Slash-Befehl erscheint nicht.

### Problemlösungen

- Du brauchst auf dem Server: Kanäle verwalten.
- Eine Pflichtangabe fehlt oder hat das falsche Format. Beispiel: `>clone #kanal`
- Discord neu laden, „Anwendungsbefehle verwenden“ prüfen und unter Servereinstellungen → Integrationen nachsehen.

### Einschränkungen

Keine eigene Wartezeit im Befehl hinterlegt.

### Beispiele

`>clone #kanal`

## Befehl delemoji

### Beschreibung

Deletes the emoji from the server

### Funktionsweise

- Präfix: `>delemoji [emoji]`
- Kurzformen: `>deleteemoji`, `>removeemoji`

### Voraussetzungen

- Keine besonderen Voraussetzungen im Quellstand.

### Benötigte Berechtigungen

- Du: Ausdrücke verwalten
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Keine eigene Einrichtung nötig.

### Bedienung

- `emoji` (freiwillig)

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

`>delemoji`

## Befehl delsticker

### Beschreibung

Delete the sticker from the server

### Funktionsweise

- Präfix: `>delsticker [name]`
- Kurzformen: `>deletesticker`, `>removesticker`

### Voraussetzungen

- Keine besonderen Voraussetzungen im Quellstand.

### Benötigte Berechtigungen

- Du: Ausdrücke verwalten
- Bot: Ausdrücke verwalten

### Einrichtung

Keine eigene Einrichtung nötig.

### Bedienung

- `name` (freiwillig)

### Dashboard-Navigationspfad

Kein eigener Bereich im Dashboard.

### Häufige Fehler

- Der Bot meldet fehlende Berechtigungen.
- Der Bot meldet, dass ihm Rechte fehlen.
- Der Bot nennt eine Wartezeit.

### Problemlösungen

- Du brauchst auf dem Server: Ausdrücke verwalten.
- Gib der Bot-Rolle: Ausdrücke verwalten. Prüfe außerdem ihre Position in der Rollenliste.
- Der Befehl ist 1 Mal je 3 Sekunden möglich. Warte die genannte Zeit ab.

### Einschränkungen

1 Aufruf(e) je 3 Sekunden.

### Beispiele

`>delsticker`

## Befehl enlarge

### Beschreibung

Show a larger version of an emoji.

### Funktionsweise

- Präfix: `>enlarge <emoji>`

### Voraussetzungen

- Keine besonderen Voraussetzungen im Quellstand.

### Benötigte Berechtigungen

- Du: keine besondere Discord-Berechtigung im Befehl hinterlegt
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Keine eigene Einrichtung nötig.

### Bedienung

- `emoji` (Pflicht)

### Dashboard-Navigationspfad

Kein eigener Bereich im Dashboard.

### Häufige Fehler

- Der Bot bittet darum, die Angaben zu prüfen.
- Der Bot nennt eine Wartezeit.

### Problemlösungen

- Eine Pflichtangabe fehlt oder hat das falsche Format. Beispiel: `>enlarge Text`
- Der Befehl ist 1 Mal je 3 Sekunden möglich. Warte die genannte Zeit ab.

### Einschränkungen

1 Aufruf(e) je 3 Sekunden.

### Beispiele

`>enlarge Text`

## Befehl give

### Beschreibung

Gives the mentioned user a role.

### Funktionsweise

- Präfix: `>give <user> <role>`
- Slash: `/give`
- Kurzformen: `>addrole`

### Voraussetzungen

- Keine besonderen Voraussetzungen im Quellstand.

### Benötigte Berechtigungen

- Du: Rollen verwalten
- Bot: Rollen verwalten

### Einrichtung

Keine eigene Einrichtung nötig.

### Bedienung

- `member` (Pflicht): The server member
- `role` (Pflicht): The role

### Dashboard-Navigationspfad

Kein eigener Bereich im Dashboard.

### Häufige Fehler

- Der Bot meldet fehlende Berechtigungen.
- Der Bot meldet, dass ihm Rechte fehlen.
- Der Bot bittet darum, die Angaben zu prüfen.
- Der Bot nennt eine Wartezeit.
- Der Slash-Befehl erscheint nicht.

### Problemlösungen

- Du brauchst auf dem Server: Rollen verwalten.
- Gib der Bot-Rolle: Rollen verwalten. Prüfe außerdem ihre Position in der Rollenliste.
- Eine Pflichtangabe fehlt oder hat das falsche Format. Beispiel: `>give @Mitglied @Rolle`
- Der Befehl ist 1 Mal je 10 Sekunden möglich. Warte die genannte Zeit ab.
- Discord neu laden, „Anwendungsbefehle verwenden“ prüfen und unter Servereinstellungen → Integrationen nachsehen.

### Einschränkungen

1 Aufruf(e) je 10 Sekunden.

### Beispiele

`>give @Mitglied @Rolle`

## Befehl hide

### Beschreibung

Hides a channel from the default role (@everyone).

### Funktionsweise

- Präfix: `>hide [channel]`
- Slash: `/hide`
- Kurzformen: `>hidechannel`

### Voraussetzungen

- Keine besonderen Voraussetzungen im Quellstand.

### Benötigte Berechtigungen

- Du: Kanäle verwalten
- Bot: Kanäle verwalten

### Einrichtung

Keine eigene Einrichtung nötig.

### Bedienung

- `channel` (freiwillig): The channel

### Dashboard-Navigationspfad

Kein eigener Bereich im Dashboard.

### Häufige Fehler

- Der Bot meldet fehlende Berechtigungen.
- Der Bot meldet, dass ihm Rechte fehlen.
- Der Slash-Befehl erscheint nicht.

### Problemlösungen

- Du brauchst auf dem Server: Kanäle verwalten.
- Gib der Bot-Rolle: Kanäle verwalten. Prüfe außerdem ihre Position in der Rollenliste.
- Discord neu laden, „Anwendungsbefehle verwenden“ prüfen und unter Servereinstellungen → Integrationen nachsehen.

### Einschränkungen

Keine eigene Wartezeit im Befehl hinterlegt.

### Beispiele

`>hide`

## Befehl hideall

### Beschreibung

Hides all the channels .

### Funktionsweise

- Präfix: `>hideall`
- Slash: `/hideall`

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
- Der Bot nennt eine Wartezeit.
- Der Slash-Befehl erscheint nicht.

### Problemlösungen

- Du brauchst auf dem Server: Administrator.
- Der Befehl ist 1 Mal je 15 Sekunden möglich. Warte die genannte Zeit ab.
- Discord neu laden, „Anwendungsbefehle verwenden“ prüfen und unter Servereinstellungen → Integrationen nachsehen.

### Einschränkungen

1 Aufruf(e) je 15 Sekunden.

### Beispiele

`>hideall`

## Befehl jail

### Beschreibung

Restrict a member using the configured jail system.

### Funktionsweise

- Präfix: `>jail <member> [duration] [reason=No reason provided]`

### Voraussetzungen

- Keine besonderen Voraussetzungen im Quellstand.
- Der Bereich „Jail“ ist eingeschaltet.

### Benötigte Berechtigungen

- Du: Rollen verwalten
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Den Bereich richtest du unter Dashboard → Server auswählen → Sicherheit → Mehr → Jail ein.

### Bedienung

- `member` (Pflicht)
- `duration` (freiwillig)
- `reason` (freiwillig)

### Dashboard-Navigationspfad

Dashboard → Server auswählen → Sicherheit → Mehr → Jail

### Häufige Fehler

- Der Bot meldet fehlende Berechtigungen.
- Der Bot bittet darum, die Angaben zu prüfen.

### Problemlösungen

- Du brauchst auf dem Server: Rollen verwalten.
- Eine Pflichtangabe fehlt oder hat das falsche Format. Beispiel: `>jail @Mitglied`

### Einschränkungen

Keine eigene Wartezeit im Befehl hinterlegt.

### Beispiele

`>jail @Mitglied`

## Befehl jailhistory

### Beschreibung

Show a member jail history.

### Funktionsweise

- Präfix: `>jailhistory <member>`

### Voraussetzungen

- Keine besonderen Voraussetzungen im Quellstand.
- Der Bereich „Jail“ ist eingeschaltet.

### Benötigte Berechtigungen

- Du: keine besondere Discord-Berechtigung im Befehl hinterlegt
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Den Bereich richtest du unter Dashboard → Server auswählen → Sicherheit → Mehr → Jail ein.

### Bedienung

- `member` (Pflicht)

### Dashboard-Navigationspfad

Dashboard → Server auswählen → Sicherheit → Mehr → Jail

### Häufige Fehler

- Der Bot bittet darum, die Angaben zu prüfen.

### Problemlösungen

- Eine Pflichtangabe fehlt oder hat das falsche Format. Beispiel: `>jailhistory @Mitglied`

### Einschränkungen

Keine eigene Wartezeit im Befehl hinterlegt.

### Beispiele

`>jailhistory @Mitglied`

## Befehl kick

### Beschreibung

Kicks a member from the server.

### Funktionsweise

- Präfix: `>kick <member> [reason]`
- Slash: `/kick`
- Kurzformen: `>kickmember`

### Voraussetzungen

- Der Befehl läuft auf einem Server, nicht in Direktnachrichten.

### Benötigte Berechtigungen

- Du: Mitglieder kicken
- Bot: Mitglieder kicken

### Einrichtung

Keine eigene Einrichtung nötig.

### Bedienung

- `member` (Pflicht): The server member
- `reason` (freiwillig): Reason

### Dashboard-Navigationspfad

Kein eigener Bereich im Dashboard.

### Häufige Fehler

- Der Bot meldet fehlende Berechtigungen.
- Der Bot meldet, dass ihm Rechte fehlen.
- Der Bot bittet darum, die Angaben zu prüfen.
- Der Slash-Befehl erscheint nicht.

### Problemlösungen

- Du brauchst auf dem Server: Mitglieder kicken.
- Gib der Bot-Rolle: Mitglieder kicken. Prüfe außerdem ihre Position in der Rollenliste.
- Eine Pflichtangabe fehlt oder hat das falsche Format. Beispiel: `>kick @Mitglied`
- Discord neu laden, „Anwendungsbefehle verwenden“ prüfen und unter Servereinstellungen → Integrationen nachsehen.

### Einschränkungen

Keine eigene Wartezeit im Befehl hinterlegt.

### Beispiele

`>kick @Mitglied`

## Befehl lock

### Beschreibung

Locks the specified channel or the current one if none is provided.

### Funktionsweise

- Präfix: `>lock [channel]`
- Slash: `/lock`
- Kurzformen: `>lockchannel`

### Voraussetzungen

- Keine besonderen Voraussetzungen im Quellstand.

### Benötigte Berechtigungen

- Du: Kanäle verwalten
- Bot: Kanäle verwalten

### Einrichtung

Keine eigene Einrichtung nötig.

### Bedienung

- `channel` (freiwillig): The channel

### Dashboard-Navigationspfad

Kein eigener Bereich im Dashboard.

### Häufige Fehler

- Der Bot meldet fehlende Berechtigungen.
- Der Bot meldet, dass ihm Rechte fehlen.
- Der Slash-Befehl erscheint nicht.

### Problemlösungen

- Du brauchst auf dem Server: Kanäle verwalten.
- Gib der Bot-Rolle: Kanäle verwalten. Prüfe außerdem ihre Position in der Rollenliste.
- Discord neu laden, „Anwendungsbefehle verwenden“ prüfen und unter Servereinstellungen → Integrationen nachsehen.

### Einschränkungen

Keine eigene Wartezeit im Befehl hinterlegt.

### Beispiele

`>lock`

## Befehl lockall

### Beschreibung

locks all the channels in Guild.

### Funktionsweise

- Präfix: `>lockall`
- Slash: `/lockall`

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
- Der Bot nennt eine Wartezeit.
- Der Slash-Befehl erscheint nicht.

### Problemlösungen

- Du brauchst auf dem Server: Administrator.
- Der Befehl ist 1 Mal je 15 Sekunden möglich. Warte die genannte Zeit ab.
- Discord neu laden, „Anwendungsbefehle verwenden“ prüfen und unter Servereinstellungen → Integrationen nachsehen.

### Einschränkungen

1 Aufruf(e) je 15 Sekunden.

### Beispiele

`>lockall`

## Befehl mute

### Beschreibung

Mutes a user with optional time and reason

### Funktionsweise

- Präfix: `>mute <member> [time] [reason]`
- Slash: `/mute`
- Kurzformen: `>chup`, `>stfu`, `>timeout`

### Voraussetzungen

- Der Befehl läuft auf einem Server, nicht in Direktnachrichten.

### Benötigte Berechtigungen

- Du: Mitglieder im Timeout
- Bot: Mitglieder im Timeout

### Einrichtung

Keine eigene Einrichtung nötig.

### Bedienung

- `user` (Pflicht): The user
- `time` (freiwillig): Duration, for example 10m, 2h or 1d
- `reason` (freiwillig): Reason

### Dashboard-Navigationspfad

Kein eigener Bereich im Dashboard.

### Häufige Fehler

- Der Bot meldet fehlende Berechtigungen.
- Der Bot meldet, dass ihm Rechte fehlen.
- Der Bot bittet darum, die Angaben zu prüfen.
- Der Bot nennt eine Wartezeit.
- Der Slash-Befehl erscheint nicht.

### Problemlösungen

- Du brauchst auf dem Server: Mitglieder im Timeout.
- Gib der Bot-Rolle: Mitglieder im Timeout. Prüfe außerdem ihre Position in der Rollenliste.
- Eine Pflichtangabe fehlt oder hat das falsche Format. Beispiel: `>mute @Mitglied`
- Der Befehl ist 1 Mal je 10 Sekunden möglich. Warte die genannte Zeit ab.
- Discord neu laden, „Anwendungsbefehle verwenden“ prüfen und unter Servereinstellungen → Integrationen nachsehen.

### Einschränkungen

1 Aufruf(e) je 10 Sekunden.

### Beispiele

`>mute @Mitglied`

## Befehl nick

### Beschreibung

To change someone's nickname.

### Funktionsweise

- Präfix: `>nick [member]`
- Slash: `/nick`
- Kurzformen: `>setnick`

### Voraussetzungen

- Keine besonderen Voraussetzungen im Quellstand.

### Benötigte Berechtigungen

- Du: Nicknames verwalten
- Bot: Nicknames verwalten

### Einrichtung

Keine eigene Einrichtung nötig.

### Bedienung

- `member` (Pflicht): The server member
- `name` (freiwillig): The new nickname

### Dashboard-Navigationspfad

Kein eigener Bereich im Dashboard.

### Häufige Fehler

- Der Bot meldet fehlende Berechtigungen.
- Der Bot meldet, dass ihm Rechte fehlen.
- Der Bot bittet darum, die Angaben zu prüfen.
- Der Slash-Befehl erscheint nicht.

### Problemlösungen

- Du brauchst auf dem Server: Nicknames verwalten.
- Gib der Bot-Rolle: Nicknames verwalten. Prüfe außerdem ihre Position in der Rollenliste.
- Eine Pflichtangabe fehlt oder hat das falsche Format. Beispiel: `>nick @Mitglied`
- Discord neu laden, „Anwendungsbefehle verwenden“ prüfen und unter Servereinstellungen → Integrationen nachsehen.

### Einschränkungen

Keine eigene Wartezeit im Befehl hinterlegt.

### Beispiele

`>nick @Mitglied`

## Befehl nuke

### Beschreibung

Nukes a channel

### Funktionsweise

- Präfix: `>nuke`
- Slash: `/nuke`

### Voraussetzungen

- Keine besonderen Voraussetzungen im Quellstand.

### Benötigte Berechtigungen

- Du: Kanäle verwalten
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

- Du brauchst auf dem Server: Kanäle verwalten.
- Der Befehl ist 1 Mal je 7 Sekunden möglich. Warte die genannte Zeit ab.
- Discord neu laden, „Anwendungsbefehle verwenden“ prüfen und unter Servereinstellungen → Integrationen nachsehen.

### Einschränkungen

1 Aufruf(e) je 7 Sekunden.

### Beispiele

`>nuke`

## Befehl prefix

### Beschreibung

Allows you to change the prefix of the bot for this server

### Funktionsweise

- Präfix: `>prefix <prefix>`
- Slash: `/prefix`
- Kurzformen: `>prefixset`, `>setprefix`

### Voraussetzungen

- Der Befehl läuft auf einem Server, nicht in Direktnachrichten.

### Benötigte Berechtigungen

- Du: Administrator
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Keine eigene Einrichtung nötig.

### Bedienung

- `prefix` (Pflicht): The new prefix

### Dashboard-Navigationspfad

Kein eigener Bereich im Dashboard.

### Häufige Fehler

- Der Bot meldet fehlende Berechtigungen.
- Der Bot bittet darum, die Angaben zu prüfen.
- Der Bot nennt eine Wartezeit.
- Der Slash-Befehl erscheint nicht.

### Problemlösungen

- Du brauchst auf dem Server: Administrator.
- Eine Pflichtangabe fehlt oder hat das falsche Format. Beispiel: `>prefix Text`
- Der Befehl ist 1 Mal je 10 Sekunden möglich. Warte die genannte Zeit ab.
- Discord neu laden, „Anwendungsbefehle verwenden“ prüfen und unter Servereinstellungen → Integrationen nachsehen.

### Einschränkungen

1 Aufruf(e) je 10 Sekunden.

### Beispiele

`>prefix Text`

## Befehl purgebots

### Beschreibung

Clear recently bot messages in channel

### Funktionsweise

- Präfix: `>purgebots [prefix] [search=100]`
- Kurzformen: `>cleanup`, `>clearbot`, `>clearbots`, `>pb`

### Voraussetzungen

- Keine besonderen Voraussetzungen im Quellstand.

### Benötigte Berechtigungen

- Du: Nachrichten verwalten
- Bot: Nachrichten verwalten

### Einrichtung

Keine eigene Einrichtung nötig.

### Bedienung

- `prefix` (freiwillig)
- `search` (freiwillig)

### Dashboard-Navigationspfad

Kein eigener Bereich im Dashboard.

### Häufige Fehler

- Der Bot meldet fehlende Berechtigungen.
- Der Bot meldet, dass ihm Rechte fehlen.
- Der Bot nennt eine Wartezeit.

### Problemlösungen

- Du brauchst auf dem Server: Nachrichten verwalten.
- Gib der Bot-Rolle: Nachrichten verwalten. Prüfe außerdem ihre Position in der Rollenliste.
- Der Befehl ist 1 Mal je 3 Sekunden möglich. Warte die genannte Zeit ab.

### Einschränkungen

1 Aufruf(e) je 3 Sekunden.

### Beispiele

`>purgebots`

## Befehl purgeuser

### Beschreibung

Clear recent messages of a user in channel

### Funktionsweise

- Präfix: `>purgeuser <member> [search=100]`
- Kurzformen: `>clearuser`, `>cu`, `>pu`

### Voraussetzungen

- Keine besonderen Voraussetzungen im Quellstand.

### Benötigte Berechtigungen

- Du: Nachrichten verwalten
- Bot: Nachrichten verwalten

### Einrichtung

Keine eigene Einrichtung nötig.

### Bedienung

- `member` (Pflicht)
- `search` (freiwillig)

### Dashboard-Navigationspfad

Kein eigener Bereich im Dashboard.

### Häufige Fehler

- Der Bot meldet fehlende Berechtigungen.
- Der Bot meldet, dass ihm Rechte fehlen.
- Der Bot bittet darum, die Angaben zu prüfen.
- Der Bot nennt eine Wartezeit.

### Problemlösungen

- Du brauchst auf dem Server: Nachrichten verwalten.
- Gib der Bot-Rolle: Nachrichten verwalten. Prüfe außerdem ihre Position in der Rollenliste.
- Eine Pflichtangabe fehlt oder hat das falsche Format. Beispiel: `>purgeuser @Mitglied`
- Der Befehl ist 1 Mal je 3 Sekunden möglich. Warte die genannte Zeit ab.

### Einschränkungen

1 Aufruf(e) je 3 Sekunden.

### Beispiele

`>purgeuser @Mitglied`

## Befehl removerole

### Beschreibung

remove a role from all members .

### Funktionsweise

- Präfix: `>removerole`
- Kurzformen: `>rrole`

### Voraussetzungen

- Der Befehl läuft auf einem Server, nicht in Direktnachrichten.

### Benötigte Berechtigungen

- Du: Administrator
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Keine eigene Einrichtung nötig.

### Bedienung

Ohne weitere Angaben aufrufen.

Unterbefehle: `removerole all`, `removerole bots`, `removerole humans`, `removerole unverified`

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

`>removerole`

## Befehl removerole all

### Beschreibung

Removes a role from all members in the server.

### Funktionsweise

- Präfix: `>removerole all <role>`

### Voraussetzungen

- Der Befehl läuft auf einem Server, nicht in Direktnachrichten.

### Benötigte Berechtigungen

- Du: Administrator
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Keine eigene Einrichtung nötig.

### Bedienung

- `role` (Pflicht)

### Dashboard-Navigationspfad

Kein eigener Bereich im Dashboard.

### Häufige Fehler

- Der Bot meldet fehlende Berechtigungen.
- Der Bot bittet darum, die Angaben zu prüfen.
- Der Bot nennt eine Wartezeit.

### Problemlösungen

- Du brauchst auf dem Server: Administrator.
- Eine Pflichtangabe fehlt oder hat das falsche Format. Beispiel: `>removerole all @Rolle`
- Der Befehl ist 1 Mal je 10 Sekunden möglich. Warte die genannte Zeit ab.

### Einschränkungen

1 Aufruf(e) je 10 Sekunden.

### Beispiele

`>removerole all @Rolle`

## Befehl removerole bots

### Beschreibung

Removes a role from all the bots in the server.

### Funktionsweise

- Präfix: `>removerole bots <role>`

### Voraussetzungen

- Der Befehl läuft auf einem Server, nicht in Direktnachrichten.

### Benötigte Berechtigungen

- Du: Administrator
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Keine eigene Einrichtung nötig.

### Bedienung

- `role` (Pflicht)

### Dashboard-Navigationspfad

Kein eigener Bereich im Dashboard.

### Häufige Fehler

- Der Bot meldet fehlende Berechtigungen.
- Der Bot bittet darum, die Angaben zu prüfen.
- Der Bot nennt eine Wartezeit.

### Problemlösungen

- Du brauchst auf dem Server: Administrator.
- Eine Pflichtangabe fehlt oder hat das falsche Format. Beispiel: `>removerole bots @Rolle`
- Der Befehl ist 1 Mal je 10 Sekunden möglich. Warte die genannte Zeit ab.

### Einschränkungen

1 Aufruf(e) je 10 Sekunden.

### Beispiele

`>removerole bots @Rolle`

## Befehl removerole humans

### Beschreibung

Removes a role from all the humans in the server.

### Funktionsweise

- Präfix: `>removerole humans <role>`

### Voraussetzungen

- Der Befehl läuft auf einem Server, nicht in Direktnachrichten.

### Benötigte Berechtigungen

- Du: Administrator
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Keine eigene Einrichtung nötig.

### Bedienung

- `role` (Pflicht)

### Dashboard-Navigationspfad

Kein eigener Bereich im Dashboard.

### Häufige Fehler

- Der Bot meldet fehlende Berechtigungen.
- Der Bot bittet darum, die Angaben zu prüfen.
- Der Bot nennt eine Wartezeit.

### Problemlösungen

- Du brauchst auf dem Server: Administrator.
- Eine Pflichtangabe fehlt oder hat das falsche Format. Beispiel: `>removerole humans @Rolle`
- Der Befehl ist 1 Mal je 10 Sekunden möglich. Warte die genannte Zeit ab.

### Einschränkungen

1 Aufruf(e) je 10 Sekunden.

### Beispiele

`>removerole humans @Rolle`

## Befehl removerole unverified

### Beschreibung

Removes a role from all the unverified members in the server.

### Funktionsweise

- Präfix: `>removerole unverified <role>`

### Voraussetzungen

- Der Befehl läuft auf einem Server, nicht in Direktnachrichten.

### Benötigte Berechtigungen

- Du: Administrator
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Keine eigene Einrichtung nötig.

### Bedienung

- `role` (Pflicht)

### Dashboard-Navigationspfad

Kein eigener Bereich im Dashboard.

### Häufige Fehler

- Der Bot meldet fehlende Berechtigungen.
- Der Bot bittet darum, die Angaben zu prüfen.
- Der Bot nennt eine Wartezeit.

### Problemlösungen

- Du brauchst auf dem Server: Administrator.
- Eine Pflichtangabe fehlt oder hat das falsche Format. Beispiel: `>removerole unverified @Rolle`
- Der Befehl ist 1 Mal je 10 Sekunden möglich. Warte die genannte Zeit ab.

### Einschränkungen

1 Aufruf(e) je 10 Sekunden.

### Beispiele

`>removerole unverified @Rolle`

## Befehl role

### Beschreibung

Manage member roles using the available subcommands.

### Funktionsweise

- Präfix: `>role <member> <role>`

### Voraussetzungen

- Der Befehl läuft auf einem Server, nicht in Direktnachrichten.

### Benötigte Berechtigungen

- Du: Rollen verwalten
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Keine eigene Einrichtung nötig.

### Bedienung

- `member` (Pflicht)
- `role` (Pflicht)

Unterbefehle: `role all`, `role bots`, `role create`, `role delete`, `role humans`, `role rename`, `role temp`, `role unverified`

### Dashboard-Navigationspfad

Kein eigener Bereich im Dashboard.

### Häufige Fehler

- Der Bot meldet fehlende Berechtigungen.
- Der Bot bittet darum, die Angaben zu prüfen.
- Der Bot nennt eine Wartezeit.

### Problemlösungen

- Du brauchst auf dem Server: Rollen verwalten.
- Eine Pflichtangabe fehlt oder hat das falsche Format. Beispiel: `>role @Mitglied @Rolle`
- Der Befehl ist 1 Mal je 5 Sekunden möglich. Warte die genannte Zeit ab.

### Einschränkungen

1 Aufruf(e) je 5 Sekunden.

### Beispiele

`>role @Mitglied @Rolle`

## Befehl role all

### Beschreibung

Gives role to all the members in the guild

### Funktionsweise

- Präfix: `>role all <role>`

### Voraussetzungen

- Der Befehl läuft auf einem Server, nicht in Direktnachrichten.

### Benötigte Berechtigungen

- Du: Administrator, Rollen verwalten
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Keine eigene Einrichtung nötig.

### Bedienung

- `role` (Pflicht)

### Dashboard-Navigationspfad

Kein eigener Bereich im Dashboard.

### Häufige Fehler

- Der Bot meldet fehlende Berechtigungen.
- Der Bot bittet darum, die Angaben zu prüfen.
- Der Bot nennt eine Wartezeit.

### Problemlösungen

- Du brauchst auf dem Server: Administrator, Rollen verwalten.
- Eine Pflichtangabe fehlt oder hat das falsche Format. Beispiel: `>role all @Rolle`
- Der Befehl ist 1 Mal je 15 Sekunden möglich. Warte die genannte Zeit ab.

### Einschränkungen

1 Aufruf(e) je 15 Sekunden.

### Beispiele

`>role all @Rolle`

## Befehl role bots

### Beschreibung

Gives role to all the bots in the guild

### Funktionsweise

- Präfix: `>role bots <role>`

### Voraussetzungen

- Der Befehl läuft auf einem Server, nicht in Direktnachrichten.

### Benötigte Berechtigungen

- Du: Administrator, Rollen verwalten
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Keine eigene Einrichtung nötig.

### Bedienung

- `role` (Pflicht)

### Dashboard-Navigationspfad

Kein eigener Bereich im Dashboard.

### Häufige Fehler

- Der Bot meldet fehlende Berechtigungen.
- Der Bot bittet darum, die Angaben zu prüfen.
- Der Bot nennt eine Wartezeit.

### Problemlösungen

- Du brauchst auf dem Server: Administrator, Rollen verwalten.
- Eine Pflichtangabe fehlt oder hat das falsche Format. Beispiel: `>role bots @Rolle`
- Der Befehl ist 1 Mal je 10 Sekunden möglich. Warte die genannte Zeit ab.

### Einschränkungen

1 Aufruf(e) je 10 Sekunden.

### Beispiele

`>role bots @Rolle`

## Befehl role create

### Beschreibung

Create a role in the guild

### Funktionsweise

- Präfix: `>role create <name>`

### Voraussetzungen

- Der Befehl läuft auf einem Server, nicht in Direktnachrichten.

### Benötigte Berechtigungen

- Du: Administrator, Rollen verwalten
- Bot: Rollen verwalten

### Einrichtung

Keine eigene Einrichtung nötig.

### Bedienung

- `name` (Pflicht)

### Dashboard-Navigationspfad

Kein eigener Bereich im Dashboard.

### Häufige Fehler

- Der Bot meldet fehlende Berechtigungen.
- Der Bot meldet, dass ihm Rechte fehlen.
- Der Bot bittet darum, die Angaben zu prüfen.
- Der Bot nennt eine Wartezeit.

### Problemlösungen

- Du brauchst auf dem Server: Administrator, Rollen verwalten.
- Gib der Bot-Rolle: Rollen verwalten. Prüfe außerdem ihre Position in der Rollenliste.
- Eine Pflichtangabe fehlt oder hat das falsche Format. Beispiel: `>role create Text`
- Der Befehl ist 1 Mal je 7 Sekunden möglich. Warte die genannte Zeit ab.

### Einschränkungen

1 Aufruf(e) je 7 Sekunden.

### Beispiele

`>role create Text`

## Befehl role delete

### Beschreibung

Delete a role in the guild

### Funktionsweise

- Präfix: `>role delete <role>`

### Voraussetzungen

- Der Befehl läuft auf einem Server, nicht in Direktnachrichten.

### Benötigte Berechtigungen

- Du: Rollen verwalten
- Bot: Rollen verwalten

### Einrichtung

Keine eigene Einrichtung nötig.

### Bedienung

- `role` (Pflicht)

### Dashboard-Navigationspfad

Kein eigener Bereich im Dashboard.

### Häufige Fehler

- Der Bot meldet fehlende Berechtigungen.
- Der Bot meldet, dass ihm Rechte fehlen.
- Der Bot bittet darum, die Angaben zu prüfen.
- Der Bot nennt eine Wartezeit.

### Problemlösungen

- Du brauchst auf dem Server: Rollen verwalten.
- Gib der Bot-Rolle: Rollen verwalten. Prüfe außerdem ihre Position in der Rollenliste.
- Eine Pflichtangabe fehlt oder hat das falsche Format. Beispiel: `>role delete @Rolle`
- Der Befehl ist 1 Mal je 7 Sekunden möglich. Warte die genannte Zeit ab.

### Einschränkungen

1 Aufruf(e) je 7 Sekunden.

### Beispiele

`>role delete @Rolle`

## Befehl role humans

### Beschreibung

Gives role to all humans in the guild

### Funktionsweise

- Präfix: `>role humans <role>`

### Voraussetzungen

- Der Befehl läuft auf einem Server, nicht in Direktnachrichten.

### Benötigte Berechtigungen

- Du: Administrator, Rollen verwalten
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Keine eigene Einrichtung nötig.

### Bedienung

- `role` (Pflicht)

### Dashboard-Navigationspfad

Kein eigener Bereich im Dashboard.

### Häufige Fehler

- Der Bot meldet fehlende Berechtigungen.
- Der Bot bittet darum, die Angaben zu prüfen.
- Der Bot nennt eine Wartezeit.

### Problemlösungen

- Du brauchst auf dem Server: Administrator, Rollen verwalten.
- Eine Pflichtangabe fehlt oder hat das falsche Format. Beispiel: `>role humans @Rolle`
- Der Befehl ist 1 Mal je 15 Sekunden möglich. Warte die genannte Zeit ab.

### Einschränkungen

1 Aufruf(e) je 15 Sekunden.

### Beispiele

`>role humans @Rolle`

## Befehl role rename

### Beschreibung

Renames a role in the server.

### Funktionsweise

- Präfix: `>role rename <role> <newname>`

### Voraussetzungen

- Der Befehl läuft auf einem Server, nicht in Direktnachrichten.

### Benötigte Berechtigungen

- Du: Administrator, Rollen verwalten
- Bot: Rollen verwalten

### Einrichtung

Keine eigene Einrichtung nötig.

### Bedienung

- `role` (Pflicht)
- `newname` (Pflicht)

### Dashboard-Navigationspfad

Kein eigener Bereich im Dashboard.

### Häufige Fehler

- Der Bot meldet fehlende Berechtigungen.
- Der Bot meldet, dass ihm Rechte fehlen.
- Der Bot bittet darum, die Angaben zu prüfen.
- Der Bot nennt eine Wartezeit.

### Problemlösungen

- Du brauchst auf dem Server: Administrator, Rollen verwalten.
- Gib der Bot-Rolle: Rollen verwalten. Prüfe außerdem ihre Position in der Rollenliste.
- Eine Pflichtangabe fehlt oder hat das falsche Format. Beispiel: `>role rename @Rolle Text`
- Der Befehl ist 1 Mal je 10 Sekunden möglich. Warte die genannte Zeit ab.

### Einschränkungen

1 Aufruf(e) je 10 Sekunden.

### Beispiele

`>role rename @Rolle Text`

## Befehl role temp

### Beschreibung

Give role to member for particular time

### Funktionsweise

- Präfix: `>role temp <role> <time> <user>`

### Voraussetzungen

- Der Befehl läuft auf einem Server, nicht in Direktnachrichten.

### Benötigte Berechtigungen

- Du: Rollen verwalten
- Bot: Rollen verwalten

### Einrichtung

Keine eigene Einrichtung nötig.

### Bedienung

- `role` (Pflicht)
- `time` (Pflicht)
- `user` (Pflicht)

### Dashboard-Navigationspfad

Kein eigener Bereich im Dashboard.

### Häufige Fehler

- Der Bot meldet fehlende Berechtigungen.
- Der Bot meldet, dass ihm Rechte fehlen.
- Der Bot bittet darum, die Angaben zu prüfen.
- Der Bot nennt eine Wartezeit.

### Problemlösungen

- Du brauchst auf dem Server: Rollen verwalten.
- Gib der Bot-Rolle: Rollen verwalten. Prüfe außerdem ihre Position in der Rollenliste.
- Eine Pflichtangabe fehlt oder hat das falsche Format. Beispiel: `>role temp @Rolle Text @Mitglied`
- Der Befehl ist 1 Mal je 7 Sekunden möglich. Warte die genannte Zeit ab.

### Einschränkungen

1 Aufruf(e) je 7 Sekunden.

### Beispiele

`>role temp @Rolle Text @Mitglied`

## Befehl role unverified

### Beschreibung

Gives role to all the unverified members in the guild

### Funktionsweise

- Präfix: `>role unverified <role>`

### Voraussetzungen

- Der Befehl läuft auf einem Server, nicht in Direktnachrichten.

### Benötigte Berechtigungen

- Du: Administrator, Rollen verwalten
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Keine eigene Einrichtung nötig.

### Bedienung

- `role` (Pflicht)

### Dashboard-Navigationspfad

Kein eigener Bereich im Dashboard.

### Häufige Fehler

- Der Bot meldet fehlende Berechtigungen.
- Der Bot bittet darum, die Angaben zu prüfen.
- Der Bot nennt eine Wartezeit.

### Problemlösungen

- Du brauchst auf dem Server: Administrator, Rollen verwalten.
- Eine Pflichtangabe fehlt oder hat das falsche Format. Beispiel: `>role unverified @Rolle`
- Der Befehl ist 1 Mal je 10 Sekunden möglich. Warte die genannte Zeit ab.

### Einschränkungen

1 Aufruf(e) je 10 Sekunden.

### Beispiele

`>role unverified @Rolle`

## Befehl roleicon

### Beschreibung

Changes the icon for the role.

### Funktionsweise

- Präfix: `>roleicon <role> [icon]`

### Voraussetzungen

- Keine besonderen Voraussetzungen im Quellstand.

### Benötigte Berechtigungen

- Du: Administrator
- Bot: Rollen verwalten

### Einrichtung

Keine eigene Einrichtung nötig.

### Bedienung

- `role` (Pflicht)
- `icon` (freiwillig)

### Dashboard-Navigationspfad

Kein eigener Bereich im Dashboard.

### Häufige Fehler

- Der Bot meldet fehlende Berechtigungen.
- Der Bot meldet, dass ihm Rechte fehlen.
- Der Bot bittet darum, die Angaben zu prüfen.
- Der Bot nennt eine Wartezeit.

### Problemlösungen

- Du brauchst auf dem Server: Administrator.
- Gib der Bot-Rolle: Rollen verwalten. Prüfe außerdem ihre Position in der Rollenliste.
- Eine Pflichtangabe fehlt oder hat das falsche Format. Beispiel: `>roleicon @Rolle`
- Der Befehl ist 1 Mal je 3 Sekunden möglich. Warte die genannte Zeit ab.

### Einschränkungen

1 Aufruf(e) je 3 Sekunden.

### Beispiele

`>roleicon @Rolle`

## Befehl slowmode

### Beschreibung

Changes the slowmode

### Funktionsweise

- Präfix: `>slowmode [seconds]`
- Slash: `/slowmode`
- Kurzformen: `>slow`

### Voraussetzungen

- Keine besonderen Voraussetzungen im Quellstand.

### Benötigte Berechtigungen

- Du: Nachrichten verwalten
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Keine eigene Einrichtung nötig.

### Bedienung

- `seconds` (freiwillig): Delay in seconds, 0 turns it off

### Dashboard-Navigationspfad

Kein eigener Bereich im Dashboard.

### Häufige Fehler

- Der Bot meldet fehlende Berechtigungen.
- Der Bot nennt eine Wartezeit.
- Der Slash-Befehl erscheint nicht.

### Problemlösungen

- Du brauchst auf dem Server: Nachrichten verwalten.
- Der Befehl ist 1 Mal je 2 Sekunden möglich. Warte die genannte Zeit ab.
- Discord neu laden, „Anwendungsbefehle verwenden“ prüfen und unter Servereinstellungen → Integrationen nachsehen.

### Einschränkungen

1 Aufruf(e) je 2 Sekunden.

### Beispiele

`>slowmode`

## Befehl snipe

### Beschreibung

Shows the most recently deleted message in the channel.

### Funktionsweise

- Präfix: `>snipe`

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

### Problemlösungen

- Du brauchst auf dem Server: Nachrichten verwalten.

### Einschränkungen

Keine eigene Wartezeit im Befehl hinterlegt.

### Beispiele

`>snipe`

## Befehl unban

### Beschreibung

Unbans a user from the Server

### Funktionsweise

- Präfix: `>unban <member>`
- Slash: `/unban`
- Kurzformen: `>forgive`, `>pardon`

### Voraussetzungen

- Der Befehl läuft auf einem Server, nicht in Direktnachrichten.

### Benötigte Berechtigungen

- Du: Mitglieder bannen
- Bot: Mitglieder bannen

### Einrichtung

Keine eigene Einrichtung nötig.

### Bedienung

- `user` (Pflicht): The user
- `reason` (freiwillig): Reason

### Dashboard-Navigationspfad

Kein eigener Bereich im Dashboard.

### Häufige Fehler

- Der Bot meldet fehlende Berechtigungen.
- Der Bot meldet, dass ihm Rechte fehlen.
- Der Bot bittet darum, die Angaben zu prüfen.
- Der Bot nennt eine Wartezeit.
- Der Slash-Befehl erscheint nicht.

### Problemlösungen

- Du brauchst auf dem Server: Mitglieder bannen.
- Gib der Bot-Rolle: Mitglieder bannen. Prüfe außerdem ihre Position in der Rollenliste.
- Eine Pflichtangabe fehlt oder hat das falsche Format. Beispiel: `>unban @Mitglied`
- Der Befehl ist 1 Mal je 10 Sekunden möglich. Warte die genannte Zeit ab.
- Discord neu laden, „Anwendungsbefehle verwenden“ prüfen und unter Servereinstellungen → Integrationen nachsehen.

### Einschränkungen

1 Aufruf(e) je 10 Sekunden.

### Beispiele

`>unban @Mitglied`

## Befehl unbanall

### Beschreibung

Unbans Everyone In The Guild!

### Funktionsweise

- Präfix: `>unbanall Unbanall`
- Slash: `/unbanall`
- Kurzformen: `>massunban`

### Voraussetzungen

- Der Befehl läuft auf einem Server, nicht in Direktnachrichten.

### Benötigte Berechtigungen

- Du: Mitglieder bannen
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

- Du brauchst auf dem Server: Mitglieder bannen.
- Der Befehl ist 1 Mal je 30 Sekunden möglich. Warte die genannte Zeit ab.
- Discord neu laden, „Anwendungsbefehle verwenden“ prüfen und unter Servereinstellungen → Integrationen nachsehen.

### Einschränkungen

1 Aufruf(e) je 30 Sekunden.

### Beispiele

`>unbanall`

## Befehl unhide

### Beschreibung

Unhides a channel for the default role (@everyone).

### Funktionsweise

- Präfix: `>unhide [channel]`
- Slash: `/unhide`
- Kurzformen: `>unhidechannel`

### Voraussetzungen

- Keine besonderen Voraussetzungen im Quellstand.

### Benötigte Berechtigungen

- Du: Kanäle verwalten
- Bot: Kanäle verwalten

### Einrichtung

Keine eigene Einrichtung nötig.

### Bedienung

- `channel` (freiwillig): The channel

### Dashboard-Navigationspfad

Kein eigener Bereich im Dashboard.

### Häufige Fehler

- Der Bot meldet fehlende Berechtigungen.
- Der Bot meldet, dass ihm Rechte fehlen.
- Der Slash-Befehl erscheint nicht.

### Problemlösungen

- Du brauchst auf dem Server: Kanäle verwalten.
- Gib der Bot-Rolle: Kanäle verwalten. Prüfe außerdem ihre Position in der Rollenliste.
- Discord neu laden, „Anwendungsbefehle verwenden“ prüfen und unter Servereinstellungen → Integrationen nachsehen.

### Einschränkungen

Keine eigene Wartezeit im Befehl hinterlegt.

### Beispiele

`>unhide`

## Befehl unhideall

### Beschreibung

Unhides all the channels in the server.

### Funktionsweise

- Präfix: `>unhideall`
- Slash: `/unhideall`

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
- Der Bot nennt eine Wartezeit.
- Der Slash-Befehl erscheint nicht.

### Problemlösungen

- Du brauchst auf dem Server: Administrator.
- Der Befehl ist 1 Mal je 15 Sekunden möglich. Warte die genannte Zeit ab.
- Discord neu laden, „Anwendungsbefehle verwenden“ prüfen und unter Servereinstellungen → Integrationen nachsehen.

### Einschränkungen

1 Aufruf(e) je 15 Sekunden.

### Beispiele

`>unhideall`

## Befehl unjail

### Beschreibung

Release a member from jail.

### Funktionsweise

- Präfix: `>unjail <member>`

### Voraussetzungen

- Keine besonderen Voraussetzungen im Quellstand.
- Der Bereich „Jail“ ist eingeschaltet.

### Benötigte Berechtigungen

- Du: Rollen verwalten
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Den Bereich richtest du unter Dashboard → Server auswählen → Sicherheit → Mehr → Jail ein.

### Bedienung

- `member` (Pflicht)

### Dashboard-Navigationspfad

Dashboard → Server auswählen → Sicherheit → Mehr → Jail

### Häufige Fehler

- Der Bot meldet fehlende Berechtigungen.
- Der Bot bittet darum, die Angaben zu prüfen.

### Problemlösungen

- Du brauchst auf dem Server: Rollen verwalten.
- Eine Pflichtangabe fehlt oder hat das falsche Format. Beispiel: `>unjail @Mitglied`

### Einschränkungen

Keine eigene Wartezeit im Befehl hinterlegt.

### Beispiele

`>unjail @Mitglied`

## Befehl unlock

### Beschreibung

Unlocks a channel to allow sending messages.

### Funktionsweise

- Präfix: `>unlock <channel>`
- Slash: `/unlock`
- Kurzformen: `>unlockchannel`

### Voraussetzungen

- Keine besonderen Voraussetzungen im Quellstand.

### Benötigte Berechtigungen

- Du: Rollen verwalten
- Bot: Rollen verwalten

### Einrichtung

Keine eigene Einrichtung nötig.

### Bedienung

- `channel` (freiwillig): The channel

### Dashboard-Navigationspfad

Kein eigener Bereich im Dashboard.

### Häufige Fehler

- Der Bot meldet fehlende Berechtigungen.
- Der Bot meldet, dass ihm Rechte fehlen.
- Der Slash-Befehl erscheint nicht.

### Problemlösungen

- Du brauchst auf dem Server: Rollen verwalten.
- Gib der Bot-Rolle: Rollen verwalten. Prüfe außerdem ihre Position in der Rollenliste.
- Discord neu laden, „Anwendungsbefehle verwenden“ prüfen und unter Servereinstellungen → Integrationen nachsehen.

### Einschränkungen

Keine eigene Wartezeit im Befehl hinterlegt.

### Beispiele

`>unlock`

## Befehl unlockall

### Beschreibung

Unlocks all channels in the Guild.

### Funktionsweise

- Präfix: `>unlockall`
- Slash: `/unlockall`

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
- Der Bot nennt eine Wartezeit.
- Der Slash-Befehl erscheint nicht.

### Problemlösungen

- Du brauchst auf dem Server: Administrator.
- Der Befehl ist 1 Mal je 15 Sekunden möglich. Warte die genannte Zeit ab.
- Discord neu laden, „Anwendungsbefehle verwenden“ prüfen und unter Servereinstellungen → Integrationen nachsehen.

### Einschränkungen

1 Aufruf(e) je 15 Sekunden.

### Beispiele

`>unlockall`

## Befehl unmute

### Beschreibung

Unmutes a user from the Server

### Funktionsweise

- Präfix: `>unmute <member>`
- Slash: `/unmute`
- Kurzformen: `>untimeout`

### Voraussetzungen

- Der Befehl läuft auf einem Server, nicht in Direktnachrichten.

### Benötigte Berechtigungen

- Du: Mitglieder im Timeout
- Bot: Mitglieder im Timeout

### Einrichtung

Keine eigene Einrichtung nötig.

### Bedienung

- `user` (Pflicht): The user

### Dashboard-Navigationspfad

Kein eigener Bereich im Dashboard.

### Häufige Fehler

- Der Bot meldet fehlende Berechtigungen.
- Der Bot meldet, dass ihm Rechte fehlen.
- Der Bot bittet darum, die Angaben zu prüfen.
- Der Bot nennt eine Wartezeit.
- Der Slash-Befehl erscheint nicht.

### Problemlösungen

- Du brauchst auf dem Server: Mitglieder im Timeout.
- Gib der Bot-Rolle: Mitglieder im Timeout. Prüfe außerdem ihre Position in der Rollenliste.
- Eine Pflichtangabe fehlt oder hat das falsche Format. Beispiel: `>unmute @Mitglied`
- Der Befehl ist 1 Mal je 10 Sekunden möglich. Warte die genannte Zeit ab.
- Discord neu laden, „Anwendungsbefehle verwenden“ prüfen und unter Servereinstellungen → Integrationen nachsehen.

### Einschränkungen

1 Aufruf(e) je 10 Sekunden.

### Beispiele

`>unmute @Mitglied`

## Befehl unslowmode

### Beschreibung

Disables slowmode

### Funktionsweise

- Präfix: `>unslowmode`
- Slash: `/unslowmode`
- Kurzformen: `>unslow`

### Voraussetzungen

- Keine besonderen Voraussetzungen im Quellstand.

### Benötigte Berechtigungen

- Du: Nachrichten verwalten
- Bot: Nachrichten verwalten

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

- Du brauchst auf dem Server: Nachrichten verwalten.
- Gib der Bot-Rolle: Nachrichten verwalten. Prüfe außerdem ihre Position in der Rollenliste.
- Der Befehl ist 1 Mal je 2 Sekunden möglich. Warte die genannte Zeit ab.
- Discord neu laden, „Anwendungsbefehle verwenden“ prüfen und unter Servereinstellungen → Integrationen nachsehen.

### Einschränkungen

1 Aufruf(e) je 2 Sekunden.

### Beispiele

`>unslowmode`

## Befehl warn

### Beschreibung

Warn a user in the server

### Funktionsweise

- Präfix: `>warn <user> [reason]`
- Slash: `/warn`
- Kurzformen: `>warnuser`

### Voraussetzungen

- Der Befehl läuft auf einem Server, nicht in Direktnachrichten.

### Benötigte Berechtigungen

- Du: Mitglieder im Timeout
- Bot: Nachrichten verwalten

### Einrichtung

Keine eigene Einrichtung nötig.

### Bedienung

- `user` (Pflicht): The user
- `reason` (freiwillig): Reason

### Dashboard-Navigationspfad

Kein eigener Bereich im Dashboard.

### Häufige Fehler

- Der Bot meldet fehlende Berechtigungen.
- Der Bot meldet, dass ihm Rechte fehlen.
- Der Bot bittet darum, die Angaben zu prüfen.
- Der Bot nennt eine Wartezeit.
- Der Slash-Befehl erscheint nicht.

### Problemlösungen

- Du brauchst auf dem Server: Mitglieder im Timeout.
- Gib der Bot-Rolle: Nachrichten verwalten. Prüfe außerdem ihre Position in der Rollenliste.
- Eine Pflichtangabe fehlt oder hat das falsche Format. Beispiel: `>warn @Mitglied`
- Der Befehl ist 1 Mal je 10 Sekunden möglich. Warte die genannte Zeit ab.
- Discord neu laden, „Anwendungsbefehle verwenden“ prüfen und unter Servereinstellungen → Integrationen nachsehen.

### Einschränkungen

1 Aufruf(e) je 10 Sekunden.

### Beispiele

`>warn @Mitglied`

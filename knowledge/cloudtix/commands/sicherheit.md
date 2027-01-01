<!-- Erzeugt von tools/knowledge/build.py. Nicht von Hand ändern. -->

# Befehle: Schutz

## Befehl antinuke

### Beschreibung

Enables/Disables Anti-Nuke Module in the server

### Funktionsweise

- Präfix: `>antinuke [option]`
- Slash: `/antinuke`
- Kurzformen: `>anti`, `>antiwizz`

### Voraussetzungen

- Der Befehl läuft auf einem Server, nicht in Direktnachrichten.
- Der Bereich „Anti-Nuke“ ist eingeschaltet.

### Benötigte Berechtigungen

- Du: Administrator
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Den Bereich richtest du unter Dashboard → Server auswählen → Sicherheit → Anti-Nuke ein.

### Bedienung

- `option` (freiwillig): Choose an action

### Dashboard-Navigationspfad

Dashboard → Server auswählen → Sicherheit → Anti-Nuke

### Häufige Fehler

- Der Bot meldet fehlende Berechtigungen.
- Der Bot nennt eine Wartezeit.
- Der Slash-Befehl erscheint nicht.

### Problemlösungen

- Du brauchst auf dem Server: Administrator.
- Der Befehl ist 1 Mal je 4 Sekunden möglich. Warte die genannte Zeit ab.
- Discord neu laden, „Anwendungsbefehle verwenden“ prüfen und unter Servereinstellungen → Integrationen nachsehen.

### Einschränkungen

1 Aufruf(e) je 4 Sekunden.

### Beispiele

`>antinuke`

## Befehl automod

### Beschreibung

Configure automatic moderation and inspect its current settings.

### Funktionsweise

- Präfix: `>automod`

### Voraussetzungen

- Keine besonderen Voraussetzungen im Quellstand.
- Der Bereich „AutoMod“ ist eingeschaltet.

### Benötigte Berechtigungen

- Du: keine besondere Discord-Berechtigung im Befehl hinterlegt
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Den Bereich richtest du unter Dashboard → Server auswählen → Sicherheit → AutoMod ein.

### Bedienung

Ohne weitere Angaben aufrufen.

Unterbefehle: `automod config`, `automod disable`, `automod enable`, `automod ignore`, `automod logging`, `automod punishment`, `automod unignore`

### Dashboard-Navigationspfad

Dashboard → Server auswählen → Sicherheit → AutoMod

### Häufige Fehler

- Der Bot nennt eine Wartezeit.

### Problemlösungen

- Der Befehl ist 1 Mal je 4 Sekunden möglich. Warte die genannte Zeit ab.

### Einschränkungen

1 Aufruf(e) je 4 Sekunden.

### Beispiele

`>automod`

## Befehl automod config

### Beschreibung

View Automod settings.

### Funktionsweise

- Präfix: `>automod config`
- Kurzformen: `>automod settings`, `>automod show`, `>automod view`

### Voraussetzungen

- Der Befehl läuft auf einem Server, nicht in Direktnachrichten.
- Der Bereich „AutoMod“ ist eingeschaltet.

### Benötigte Berechtigungen

- Du: Administrator
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Den Bereich richtest du unter Dashboard → Server auswählen → Sicherheit → AutoMod ein.

### Bedienung

Ohne weitere Angaben aufrufen.

### Dashboard-Navigationspfad

Dashboard → Server auswählen → Sicherheit → AutoMod

### Häufige Fehler

- Der Bot meldet fehlende Berechtigungen.
- Der Bot nennt eine Wartezeit.

### Problemlösungen

- Du brauchst auf dem Server: Administrator.
- Der Befehl ist 1 Mal je 5 Sekunden möglich. Warte die genannte Zeit ab.

### Einschränkungen

1 Aufruf(e) je 5 Sekunden.

### Beispiele

`>automod config`

## Befehl automod disable

### Beschreibung

Disable Automod in the server.

### Funktionsweise

- Präfix: `>automod disable`

### Voraussetzungen

- Der Befehl läuft auf einem Server, nicht in Direktnachrichten.
- Der Bereich „AutoMod“ ist eingeschaltet.

### Benötigte Berechtigungen

- Du: Administrator
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Den Bereich richtest du unter Dashboard → Server auswählen → Sicherheit → AutoMod ein.

### Bedienung

Ohne weitere Angaben aufrufen.

### Dashboard-Navigationspfad

Dashboard → Server auswählen → Sicherheit → AutoMod

### Häufige Fehler

- Der Bot meldet fehlende Berechtigungen.
- Der Bot nennt eine Wartezeit.

### Problemlösungen

- Du brauchst auf dem Server: Administrator.
- Der Befehl ist 1 Mal je 5 Sekunden möglich. Warte die genannte Zeit ab.

### Einschränkungen

1 Aufruf(e) je 5 Sekunden.

### Beispiele

`>automod disable`

## Befehl automod enable

### Beschreibung

Enable Automod on the server.

### Funktionsweise

- Präfix: `>automod enable`

### Voraussetzungen

- Der Befehl läuft auf einem Server, nicht in Direktnachrichten.
- Der Bereich „AutoMod“ ist eingeschaltet.

### Benötigte Berechtigungen

- Du: Administrator
- Bot: Server verwalten

### Einrichtung

Den Bereich richtest du unter Dashboard → Server auswählen → Sicherheit → AutoMod ein.

### Bedienung

Ohne weitere Angaben aufrufen.

### Dashboard-Navigationspfad

Dashboard → Server auswählen → Sicherheit → AutoMod

### Häufige Fehler

- Der Bot meldet fehlende Berechtigungen.
- Der Bot meldet, dass ihm Rechte fehlen.
- Der Bot nennt eine Wartezeit.

### Problemlösungen

- Du brauchst auf dem Server: Administrator.
- Gib der Bot-Rolle: Server verwalten. Prüfe außerdem ihre Position in der Rollenliste.
- Der Befehl ist 1 Mal je 5 Sekunden möglich. Warte die genannte Zeit ab.

### Einschränkungen

1 Aufruf(e) je 5 Sekunden.

### Beispiele

`>automod enable`

## Befehl automod ignore

### Beschreibung

Manage whitelisted roles and channels for Automod.

### Funktionsweise

- Präfix: `>automod ignore`
- Kurzformen: `>automod exempt`, `>automod whitelist`, `>automod wl`

### Voraussetzungen

- Keine besonderen Voraussetzungen im Quellstand.
- Der Bereich „AutoMod“ ist eingeschaltet.

### Benötigte Berechtigungen

- Du: keine besondere Discord-Berechtigung im Befehl hinterlegt
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Den Bereich richtest du unter Dashboard → Server auswählen → Sicherheit → AutoMod ein.

### Bedienung

Ohne weitere Angaben aufrufen.

Unterbefehle: `automod ignore channel`, `automod ignore reset`, `automod ignore role`, `automod ignore show`

### Dashboard-Navigationspfad

Dashboard → Server auswählen → Sicherheit → AutoMod

### Häufige Fehler

- Der Bot nennt eine Wartezeit.

### Problemlösungen

- Der Befehl ist 1 Mal je 4 Sekunden möglich. Warte die genannte Zeit ab.

### Einschränkungen

1 Aufruf(e) je 4 Sekunden.

### Beispiele

`>automod ignore`

## Befehl automod ignore channel

### Beschreibung

Add a channel to the whitelist.

### Funktionsweise

- Präfix: `>automod ignore channel <channel>`

### Voraussetzungen

- Der Befehl läuft auf einem Server, nicht in Direktnachrichten.
- Der Bereich „AutoMod“ ist eingeschaltet.

### Benötigte Berechtigungen

- Du: Administrator
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Den Bereich richtest du unter Dashboard → Server auswählen → Sicherheit → AutoMod ein.

### Bedienung

- `channel` (Pflicht)

### Dashboard-Navigationspfad

Dashboard → Server auswählen → Sicherheit → AutoMod

### Häufige Fehler

- Der Bot meldet fehlende Berechtigungen.
- Der Bot bittet darum, die Angaben zu prüfen.
- Der Bot nennt eine Wartezeit.

### Problemlösungen

- Du brauchst auf dem Server: Administrator.
- Eine Pflichtangabe fehlt oder hat das falsche Format. Beispiel: `>automod ignore channel #kanal`
- Der Befehl ist 1 Mal je 5 Sekunden möglich. Warte die genannte Zeit ab.

### Einschränkungen

1 Aufruf(e) je 5 Sekunden.

### Beispiele

`>automod ignore channel #kanal`

## Befehl automod ignore reset

### Beschreibung

Reset the whitelist.

### Funktionsweise

- Präfix: `>automod ignore reset`

### Voraussetzungen

- Der Befehl läuft auf einem Server, nicht in Direktnachrichten.
- Der Bereich „AutoMod“ ist eingeschaltet.

### Benötigte Berechtigungen

- Du: Administrator
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Den Bereich richtest du unter Dashboard → Server auswählen → Sicherheit → AutoMod ein.

### Bedienung

Ohne weitere Angaben aufrufen.

### Dashboard-Navigationspfad

Dashboard → Server auswählen → Sicherheit → AutoMod

### Häufige Fehler

- Der Bot meldet fehlende Berechtigungen.
- Der Bot nennt eine Wartezeit.

### Problemlösungen

- Du brauchst auf dem Server: Administrator.
- Der Befehl ist 1 Mal je 5 Sekunden möglich. Warte die genannte Zeit ab.

### Einschränkungen

1 Aufruf(e) je 5 Sekunden.

### Beispiele

`>automod ignore reset`

## Befehl automod ignore role

### Beschreibung

Add a role to the whitelist.

### Funktionsweise

- Präfix: `>automod ignore role <role>`

### Voraussetzungen

- Der Befehl läuft auf einem Server, nicht in Direktnachrichten.
- Der Bereich „AutoMod“ ist eingeschaltet.

### Benötigte Berechtigungen

- Du: Administrator
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Den Bereich richtest du unter Dashboard → Server auswählen → Sicherheit → AutoMod ein.

### Bedienung

- `role` (Pflicht)

### Dashboard-Navigationspfad

Dashboard → Server auswählen → Sicherheit → AutoMod

### Häufige Fehler

- Der Bot meldet fehlende Berechtigungen.
- Der Bot bittet darum, die Angaben zu prüfen.
- Der Bot nennt eine Wartezeit.

### Problemlösungen

- Du brauchst auf dem Server: Administrator.
- Eine Pflichtangabe fehlt oder hat das falsche Format. Beispiel: `>automod ignore role @Rolle`
- Der Befehl ist 1 Mal je 5 Sekunden möglich. Warte die genannte Zeit ab.

### Einschränkungen

1 Aufruf(e) je 5 Sekunden.

### Beispiele

`>automod ignore role @Rolle`

## Befehl automod ignore show

### Beschreibung

Show the whitelisted roles and channels.

### Funktionsweise

- Präfix: `>automod ignore show`
- Kurzformen: `>automod ignore config`, `>automod ignore list`, `>automod ignore view`

### Voraussetzungen

- Der Befehl läuft auf einem Server, nicht in Direktnachrichten.
- Der Bereich „AutoMod“ ist eingeschaltet.

### Benötigte Berechtigungen

- Du: Administrator
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Den Bereich richtest du unter Dashboard → Server auswählen → Sicherheit → AutoMod ein.

### Bedienung

Ohne weitere Angaben aufrufen.

### Dashboard-Navigationspfad

Dashboard → Server auswählen → Sicherheit → AutoMod

### Häufige Fehler

- Der Bot meldet fehlende Berechtigungen.
- Der Bot nennt eine Wartezeit.

### Problemlösungen

- Du brauchst auf dem Server: Administrator.
- Der Befehl ist 1 Mal je 5 Sekunden möglich. Warte die genannte Zeit ab.

### Einschränkungen

1 Aufruf(e) je 5 Sekunden.

### Beispiele

`>automod ignore show`

## Befehl automod logging

### Beschreibung

Set the logging channel for Automod events.

### Funktionsweise

- Präfix: `>automod logging <channel>`

### Voraussetzungen

- Der Befehl läuft auf einem Server, nicht in Direktnachrichten.
- Der Bereich „AutoMod“ ist eingeschaltet.

### Benötigte Berechtigungen

- Du: Administrator
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Den Bereich richtest du unter Dashboard → Server auswählen → Sicherheit → AutoMod ein.

### Bedienung

- `channel` (Pflicht)

### Dashboard-Navigationspfad

Dashboard → Server auswählen → Sicherheit → AutoMod

### Häufige Fehler

- Der Bot meldet fehlende Berechtigungen.
- Der Bot bittet darum, die Angaben zu prüfen.
- Der Bot nennt eine Wartezeit.

### Problemlösungen

- Du brauchst auf dem Server: Administrator.
- Eine Pflichtangabe fehlt oder hat das falsche Format. Beispiel: `>automod logging #kanal`
- Der Befehl ist 1 Mal je 5 Sekunden möglich. Warte die genannte Zeit ab.

### Einschränkungen

1 Aufruf(e) je 5 Sekunden.

### Beispiele

`>automod logging #kanal`

## Befehl automod punishment

### Beschreibung

Set the punishment for automod events.

### Funktionsweise

- Präfix: `>automod punishment`
- Kurzformen: `>automod punish`

### Voraussetzungen

- Der Befehl läuft auf einem Server, nicht in Direktnachrichten.
- Der Bereich „AutoMod“ ist eingeschaltet.

### Benötigte Berechtigungen

- Du: Administrator
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Den Bereich richtest du unter Dashboard → Server auswählen → Sicherheit → AutoMod ein.

### Bedienung

Ohne weitere Angaben aufrufen.

### Dashboard-Navigationspfad

Dashboard → Server auswählen → Sicherheit → AutoMod

### Häufige Fehler

- Der Bot meldet fehlende Berechtigungen.
- Der Bot nennt eine Wartezeit.

### Problemlösungen

- Du brauchst auf dem Server: Administrator.
- Der Befehl ist 1 Mal je 5 Sekunden möglich. Warte die genannte Zeit ab.

### Einschränkungen

1 Aufruf(e) je 5 Sekunden.

### Beispiele

`>automod punishment`

## Befehl automod unignore

### Beschreibung

Remove channels and roles from the whitelist.

### Funktionsweise

- Präfix: `>automod unignore`
- Kurzformen: `>automod unwhitelist`, `>automod unwl`

### Voraussetzungen

- Keine besonderen Voraussetzungen im Quellstand.
- Der Bereich „AutoMod“ ist eingeschaltet.

### Benötigte Berechtigungen

- Du: keine besondere Discord-Berechtigung im Befehl hinterlegt
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Den Bereich richtest du unter Dashboard → Server auswählen → Sicherheit → AutoMod ein.

### Bedienung

Ohne weitere Angaben aufrufen.

Unterbefehle: `automod unignore channel`, `automod unignore role`

### Dashboard-Navigationspfad

Dashboard → Server auswählen → Sicherheit → AutoMod

### Häufige Fehler

- Der Bot nennt eine Wartezeit.

### Problemlösungen

- Der Befehl ist 1 Mal je 5 Sekunden möglich. Warte die genannte Zeit ab.

### Einschränkungen

1 Aufruf(e) je 5 Sekunden.

### Beispiele

`>automod unignore`

## Befehl automod unignore channel

### Beschreibung

Remove a channel from the whitelist.

### Funktionsweise

- Präfix: `>automod unignore channel <channel>`

### Voraussetzungen

- Der Befehl läuft auf einem Server, nicht in Direktnachrichten.
- Der Bereich „AutoMod“ ist eingeschaltet.

### Benötigte Berechtigungen

- Du: Administrator
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Den Bereich richtest du unter Dashboard → Server auswählen → Sicherheit → AutoMod ein.

### Bedienung

- `channel` (Pflicht)

### Dashboard-Navigationspfad

Dashboard → Server auswählen → Sicherheit → AutoMod

### Häufige Fehler

- Der Bot meldet fehlende Berechtigungen.
- Der Bot bittet darum, die Angaben zu prüfen.
- Der Bot nennt eine Wartezeit.

### Problemlösungen

- Du brauchst auf dem Server: Administrator.
- Eine Pflichtangabe fehlt oder hat das falsche Format. Beispiel: `>automod unignore channel #kanal`
- Der Befehl ist 1 Mal je 5 Sekunden möglich. Warte die genannte Zeit ab.

### Einschränkungen

1 Aufruf(e) je 5 Sekunden.

### Beispiele

`>automod unignore channel #kanal`

## Befehl automod unignore role

### Beschreibung

Remove a role from the whitelist.

### Funktionsweise

- Präfix: `>automod unignore role <role>`

### Voraussetzungen

- Der Befehl läuft auf einem Server, nicht in Direktnachrichten.
- Der Bereich „AutoMod“ ist eingeschaltet.

### Benötigte Berechtigungen

- Du: Administrator
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Den Bereich richtest du unter Dashboard → Server auswählen → Sicherheit → AutoMod ein.

### Bedienung

- `role` (Pflicht)

### Dashboard-Navigationspfad

Dashboard → Server auswählen → Sicherheit → AutoMod

### Häufige Fehler

- Der Bot meldet fehlende Berechtigungen.
- Der Bot bittet darum, die Angaben zu prüfen.
- Der Bot nennt eine Wartezeit.

### Problemlösungen

- Du brauchst auf dem Server: Administrator.
- Eine Pflichtangabe fehlt oder hat das falsche Format. Beispiel: `>automod unignore role @Rolle`
- Der Befehl ist 1 Mal je 5 Sekunden möglich. Warte die genannte Zeit ab.

### Einschränkungen

1 Aufruf(e) je 5 Sekunden.

### Beispiele

`>automod unignore role @Rolle`

## Befehl blacklistword

### Beschreibung

Manage the server word filter.

### Funktionsweise

- Präfix: `>blacklistword`
- Kurzformen: `>blword`

### Voraussetzungen

- Keine besonderen Voraussetzungen im Quellstand.

### Benötigte Berechtigungen

- Du: keine besondere Discord-Berechtigung im Befehl hinterlegt
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Keine eigene Einrichtung nötig.

### Bedienung

Ohne weitere Angaben aufrufen.

Unterbefehle: `blacklistword add`, `blacklistword bypass`, `blacklistword config`, `blacklistword remove`, `blacklistword reset`

### Dashboard-Navigationspfad

Kein eigener Bereich im Dashboard.

### Häufige Fehler

- Der Bot nennt eine Wartezeit.

### Problemlösungen

- Der Befehl ist 1 Mal je 3 Sekunden möglich. Warte die genannte Zeit ab.

### Einschränkungen

1 Aufruf(e) je 3 Sekunden.

### Beispiele

`>blacklistword`

## Befehl blacklistword add

### Beschreibung

Add a blocked word to this server filter.

### Funktionsweise

- Präfix: `>blacklistword add <word>`

### Voraussetzungen

- Keine besonderen Voraussetzungen im Quellstand.

### Benötigte Berechtigungen

- Du: Administrator
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Keine eigene Einrichtung nötig.

### Bedienung

- `word` (Pflicht)

### Dashboard-Navigationspfad

Kein eigener Bereich im Dashboard.

### Häufige Fehler

- Der Bot meldet fehlende Berechtigungen.
- Der Bot bittet darum, die Angaben zu prüfen.
- Der Bot nennt eine Wartezeit.

### Problemlösungen

- Du brauchst auf dem Server: Administrator.
- Eine Pflichtangabe fehlt oder hat das falsche Format. Beispiel: `>blacklistword add Text`
- Der Befehl ist 1 Mal je 5 Sekunden möglich. Warte die genannte Zeit ab.

### Einschränkungen

1 Aufruf(e) je 5 Sekunden.

### Beispiele

`>blacklistword add Text`

## Befehl blacklistword bypass

### Beschreibung

Manage word-filter exceptions.

### Funktionsweise

- Präfix: `>blacklistword bypass`

### Voraussetzungen

- Keine besonderen Voraussetzungen im Quellstand.

### Benötigte Berechtigungen

- Du: Administrator
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Keine eigene Einrichtung nötig.

### Bedienung

Ohne weitere Angaben aufrufen.

Unterbefehle: `blacklistword bypass add`, `blacklistword bypass list`, `blacklistword bypass remove`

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

`>blacklistword bypass`

## Befehl blacklistword bypass add

### Beschreibung

Add a word-filter exception.

### Funktionsweise

- Präfix: `>blacklistword bypass add <target>`

### Voraussetzungen

- Keine besonderen Voraussetzungen im Quellstand.

### Benötigte Berechtigungen

- Du: Administrator
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Keine eigene Einrichtung nötig.

### Bedienung

- `target` (Pflicht)

### Dashboard-Navigationspfad

Kein eigener Bereich im Dashboard.

### Häufige Fehler

- Der Bot meldet fehlende Berechtigungen.
- Der Bot bittet darum, die Angaben zu prüfen.
- Der Bot nennt eine Wartezeit.

### Problemlösungen

- Du brauchst auf dem Server: Administrator.
- Eine Pflichtangabe fehlt oder hat das falsche Format. Beispiel: `>blacklistword bypass add Text`
- Der Befehl ist 1 Mal je 5 Sekunden möglich. Warte die genannte Zeit ab.

### Einschränkungen

1 Aufruf(e) je 5 Sekunden.

### Beispiele

`>blacklistword bypass add Text`

## Befehl blacklistword bypass list

### Beschreibung

List word-filter exceptions.

### Funktionsweise

- Präfix: `>blacklistword bypass list`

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

`>blacklistword bypass list`

## Befehl blacklistword bypass remove

### Beschreibung

Remove a word-filter exception.

### Funktionsweise

- Präfix: `>blacklistword bypass remove <target>`

### Voraussetzungen

- Keine besonderen Voraussetzungen im Quellstand.

### Benötigte Berechtigungen

- Du: Administrator
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Keine eigene Einrichtung nötig.

### Bedienung

- `target` (Pflicht)

### Dashboard-Navigationspfad

Kein eigener Bereich im Dashboard.

### Häufige Fehler

- Der Bot meldet fehlende Berechtigungen.
- Der Bot bittet darum, die Angaben zu prüfen.
- Der Bot nennt eine Wartezeit.

### Problemlösungen

- Du brauchst auf dem Server: Administrator.
- Eine Pflichtangabe fehlt oder hat das falsche Format. Beispiel: `>blacklistword bypass remove Text`
- Der Befehl ist 1 Mal je 5 Sekunden möglich. Warte die genannte Zeit ab.

### Einschränkungen

1 Aufruf(e) je 5 Sekunden.

### Beispiele

`>blacklistword bypass remove Text`

## Befehl blacklistword config

### Beschreibung

Show the blocked-word configuration.

### Funktionsweise

- Präfix: `>blacklistword config`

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

`>blacklistword config`

## Befehl blacklistword remove

### Beschreibung

Remove a blocked word.

### Funktionsweise

- Präfix: `>blacklistword remove <word>`

### Voraussetzungen

- Keine besonderen Voraussetzungen im Quellstand.

### Benötigte Berechtigungen

- Du: Administrator
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Keine eigene Einrichtung nötig.

### Bedienung

- `word` (Pflicht)

### Dashboard-Navigationspfad

Kein eigener Bereich im Dashboard.

### Häufige Fehler

- Der Bot meldet fehlende Berechtigungen.
- Der Bot bittet darum, die Angaben zu prüfen.
- Der Bot nennt eine Wartezeit.

### Problemlösungen

- Du brauchst auf dem Server: Administrator.
- Eine Pflichtangabe fehlt oder hat das falsche Format. Beispiel: `>blacklistword remove Text`
- Der Befehl ist 1 Mal je 5 Sekunden möglich. Warte die genannte Zeit ab.

### Einschränkungen

1 Aufruf(e) je 5 Sekunden.

### Beispiele

`>blacklistword remove Text`

## Befehl blacklistword reset

### Beschreibung

Clear the blocked-word list.

### Funktionsweise

- Präfix: `>blacklistword reset`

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

`>blacklistword reset`

## Befehl emergency

### Beschreibung

Configure the server emergency system.

### Funktionsweise

- Präfix: `>emergency`
- Kurzformen: `>emg`

### Voraussetzungen

- Der Befehl läuft auf einem Server, nicht in Direktnachrichten.
- Der Bereich „Notfall“ ist eingeschaltet.

### Benötigte Berechtigungen

- Du: keine besondere Discord-Berechtigung im Befehl hinterlegt
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Den Bereich richtest du unter Dashboard → Server auswählen → Sicherheit → Mehr → Notfall ein.

### Bedienung

Ohne weitere Angaben aufrufen.

Unterbefehle: `emergency authorise`, `emergency disable`, `emergency enable`, `emergency role`

### Dashboard-Navigationspfad

Dashboard → Server auswählen → Sicherheit → Mehr → Notfall

### Häufige Fehler

- Der Bot nennt eine Wartezeit.

### Problemlösungen

- Der Befehl ist 1 Mal je 4 Sekunden möglich. Warte die genannte Zeit ab.

### Einschränkungen

1 Aufruf(e) je 4 Sekunden.

### Beispiele

`>emergency`

## Befehl emergency authorise

### Beschreibung

Manage members authorised to trigger emergency actions.

### Funktionsweise

- Präfix: `>emergency authorise`
- Kurzformen: `>emergency ath`

### Voraussetzungen

- Der Befehl läuft auf einem Server, nicht in Direktnachrichten.
- Der Bereich „Notfall“ ist eingeschaltet.

### Benötigte Berechtigungen

- Du: keine besondere Discord-Berechtigung im Befehl hinterlegt
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Den Bereich richtest du unter Dashboard → Server auswählen → Sicherheit → Mehr → Notfall ein.

### Bedienung

Ohne weitere Angaben aufrufen.

Unterbefehle: `emergency authorise add`, `emergency authorise list`, `emergency authorise remove`

### Dashboard-Navigationspfad

Dashboard → Server auswählen → Sicherheit → Mehr → Notfall

### Häufige Fehler

- Der Bot reagiert nicht.

### Problemlösungen

- Präfix prüfen und dem Bot im Kanal „Kanal ansehen“ und „Nachrichten senden“ erlauben.

### Einschränkungen

Keine eigene Wartezeit im Befehl hinterlegt.

### Beispiele

`>emergency authorise`

## Befehl emergency authorise add

### Beschreibung

Authorise a member for emergency actions.

### Funktionsweise

- Präfix: `>emergency authorise add <member>`

### Voraussetzungen

- Der Befehl läuft auf einem Server, nicht in Direktnachrichten.
- Der Bereich „Notfall“ ist eingeschaltet.

### Benötigte Berechtigungen

- Du: keine besondere Discord-Berechtigung im Befehl hinterlegt
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Den Bereich richtest du unter Dashboard → Server auswählen → Sicherheit → Mehr → Notfall ein.

### Bedienung

- `member` (Pflicht)

### Dashboard-Navigationspfad

Dashboard → Server auswählen → Sicherheit → Mehr → Notfall

### Häufige Fehler

- Der Bot bittet darum, die Angaben zu prüfen.

### Problemlösungen

- Eine Pflichtangabe fehlt oder hat das falsche Format. Beispiel: `>emergency authorise add @Mitglied`

### Einschränkungen

Keine eigene Wartezeit im Befehl hinterlegt.

### Beispiele

`>emergency authorise add @Mitglied`

## Befehl emergency authorise list

### Beschreibung

List authorised emergency members.

### Funktionsweise

- Präfix: `>emergency authorise list`
- Kurzformen: `>emergency authorise view`

### Voraussetzungen

- Der Befehl läuft auf einem Server, nicht in Direktnachrichten.
- Der Bereich „Notfall“ ist eingeschaltet.

### Benötigte Berechtigungen

- Du: keine besondere Discord-Berechtigung im Befehl hinterlegt
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Den Bereich richtest du unter Dashboard → Server auswählen → Sicherheit → Mehr → Notfall ein.

### Bedienung

Ohne weitere Angaben aufrufen.

### Dashboard-Navigationspfad

Dashboard → Server auswählen → Sicherheit → Mehr → Notfall

### Häufige Fehler

- Der Bot reagiert nicht.

### Problemlösungen

- Präfix prüfen und dem Bot im Kanal „Kanal ansehen“ und „Nachrichten senden“ erlauben.

### Einschränkungen

Keine eigene Wartezeit im Befehl hinterlegt.

### Beispiele

`>emergency authorise list`

## Befehl emergency authorise remove

### Beschreibung

Remove a member emergency authorisation.

### Funktionsweise

- Präfix: `>emergency authorise remove <member>`

### Voraussetzungen

- Der Befehl läuft auf einem Server, nicht in Direktnachrichten.
- Der Bereich „Notfall“ ist eingeschaltet.

### Benötigte Berechtigungen

- Du: keine besondere Discord-Berechtigung im Befehl hinterlegt
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Den Bereich richtest du unter Dashboard → Server auswählen → Sicherheit → Mehr → Notfall ein.

### Bedienung

- `member` (Pflicht)

### Dashboard-Navigationspfad

Dashboard → Server auswählen → Sicherheit → Mehr → Notfall

### Häufige Fehler

- Der Bot bittet darum, die Angaben zu prüfen.

### Problemlösungen

- Eine Pflichtangabe fehlt oder hat das falsche Format. Beispiel: `>emergency authorise remove @Mitglied`

### Einschränkungen

Keine eigene Wartezeit im Befehl hinterlegt.

### Beispiele

`>emergency authorise remove @Mitglied`

## Befehl emergency disable

### Beschreibung

Disable the emergency system.

### Funktionsweise

- Präfix: `>emergency disable`

### Voraussetzungen

- Der Befehl läuft auf einem Server, nicht in Direktnachrichten.
- Der Bereich „Notfall“ ist eingeschaltet.

### Benötigte Berechtigungen

- Du: keine besondere Discord-Berechtigung im Befehl hinterlegt
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Den Bereich richtest du unter Dashboard → Server auswählen → Sicherheit → Mehr → Notfall ein.

### Bedienung

Ohne weitere Angaben aufrufen.

### Dashboard-Navigationspfad

Dashboard → Server auswählen → Sicherheit → Mehr → Notfall

### Häufige Fehler

- Der Bot nennt eine Wartezeit.

### Problemlösungen

- Der Befehl ist 1 Mal je 4 Sekunden möglich. Warte die genannte Zeit ab.

### Einschränkungen

1 Aufruf(e) je 4 Sekunden.

### Beispiele

`>emergency disable`

## Befehl emergency enable

### Beschreibung

Enable the configured emergency system.

### Funktionsweise

- Präfix: `>emergency enable`

### Voraussetzungen

- Der Befehl läuft auf einem Server, nicht in Direktnachrichten.
- Der Bereich „Notfall“ ist eingeschaltet.

### Benötigte Berechtigungen

- Du: keine besondere Discord-Berechtigung im Befehl hinterlegt
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Den Bereich richtest du unter Dashboard → Server auswählen → Sicherheit → Mehr → Notfall ein.

### Bedienung

Ohne weitere Angaben aufrufen.

### Dashboard-Navigationspfad

Dashboard → Server auswählen → Sicherheit → Mehr → Notfall

### Häufige Fehler

- Der Bot nennt eine Wartezeit.

### Problemlösungen

- Der Befehl ist 1 Mal je 4 Sekunden möglich. Warte die genannte Zeit ab.

### Einschränkungen

1 Aufruf(e) je 4 Sekunden.

### Beispiele

`>emergency enable`

## Befehl emergency role

### Beschreibung

Manage emergency access roles.

### Funktionsweise

- Präfix: `>emergency role`

### Voraussetzungen

- Der Befehl läuft auf einem Server, nicht in Direktnachrichten.
- Der Bereich „Notfall“ ist eingeschaltet.

### Benötigte Berechtigungen

- Du: keine besondere Discord-Berechtigung im Befehl hinterlegt
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Den Bereich richtest du unter Dashboard → Server auswählen → Sicherheit → Mehr → Notfall ein.

### Bedienung

Ohne weitere Angaben aufrufen.

Unterbefehle: `emergency role add`, `emergency role list`, `emergency role remove`

### Dashboard-Navigationspfad

Dashboard → Server auswählen → Sicherheit → Mehr → Notfall

### Häufige Fehler

- Der Bot reagiert nicht.

### Problemlösungen

- Präfix prüfen und dem Bot im Kanal „Kanal ansehen“ und „Nachrichten senden“ erlauben.

### Einschränkungen

Keine eigene Wartezeit im Befehl hinterlegt.

### Beispiele

`>emergency role`

## Befehl emergency role add

### Beschreibung

Add an emergency access role.

### Funktionsweise

- Präfix: `>emergency role add <role>`

### Voraussetzungen

- Der Befehl läuft auf einem Server, nicht in Direktnachrichten.
- Der Bereich „Notfall“ ist eingeschaltet.

### Benötigte Berechtigungen

- Du: keine besondere Discord-Berechtigung im Befehl hinterlegt
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Den Bereich richtest du unter Dashboard → Server auswählen → Sicherheit → Mehr → Notfall ein.

### Bedienung

- `role` (Pflicht)

### Dashboard-Navigationspfad

Dashboard → Server auswählen → Sicherheit → Mehr → Notfall

### Häufige Fehler

- Der Bot bittet darum, die Angaben zu prüfen.

### Problemlösungen

- Eine Pflichtangabe fehlt oder hat das falsche Format. Beispiel: `>emergency role add @Rolle`

### Einschränkungen

Keine eigene Wartezeit im Befehl hinterlegt.

### Beispiele

`>emergency role add @Rolle`

## Befehl emergency role list

### Beschreibung

List emergency access roles.

### Funktionsweise

- Präfix: `>emergency role list`
- Kurzformen: `>emergency role view`

### Voraussetzungen

- Der Befehl läuft auf einem Server, nicht in Direktnachrichten.
- Der Bereich „Notfall“ ist eingeschaltet.

### Benötigte Berechtigungen

- Du: keine besondere Discord-Berechtigung im Befehl hinterlegt
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Den Bereich richtest du unter Dashboard → Server auswählen → Sicherheit → Mehr → Notfall ein.

### Bedienung

Ohne weitere Angaben aufrufen.

### Dashboard-Navigationspfad

Dashboard → Server auswählen → Sicherheit → Mehr → Notfall

### Häufige Fehler

- Der Bot reagiert nicht.

### Problemlösungen

- Präfix prüfen und dem Bot im Kanal „Kanal ansehen“ und „Nachrichten senden“ erlauben.

### Einschränkungen

Keine eigene Wartezeit im Befehl hinterlegt.

### Beispiele

`>emergency role list`

## Befehl emergency role remove

### Beschreibung

Remove an emergency access role.

### Funktionsweise

- Präfix: `>emergency role remove <role>`

### Voraussetzungen

- Der Befehl läuft auf einem Server, nicht in Direktnachrichten.
- Der Bereich „Notfall“ ist eingeschaltet.

### Benötigte Berechtigungen

- Du: keine besondere Discord-Berechtigung im Befehl hinterlegt
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Den Bereich richtest du unter Dashboard → Server auswählen → Sicherheit → Mehr → Notfall ein.

### Bedienung

- `role` (Pflicht)

### Dashboard-Navigationspfad

Dashboard → Server auswählen → Sicherheit → Mehr → Notfall

### Häufige Fehler

- Der Bot bittet darum, die Angaben zu prüfen.

### Problemlösungen

- Eine Pflichtangabe fehlt oder hat das falsche Format. Beispiel: `>emergency role remove @Rolle`

### Einschränkungen

Keine eigene Wartezeit im Befehl hinterlegt.

### Beispiele

`>emergency role remove @Rolle`

## Befehl emergencyrestore

### Beschreibung

Restore settings saved before the emergency restrictions.

### Funktionsweise

- Präfix: `>emergencyrestore`
- Kurzformen: `>emgrestore`

### Voraussetzungen

- Der Befehl läuft auf einem Server, nicht in Direktnachrichten.
- Der Bereich „Notfall“ ist eingeschaltet.

### Benötigte Berechtigungen

- Du: keine besondere Discord-Berechtigung im Befehl hinterlegt
- Bot: Rollen verwalten

### Einrichtung

Den Bereich richtest du unter Dashboard → Server auswählen → Sicherheit → Mehr → Notfall ein.

### Bedienung

Ohne weitere Angaben aufrufen.

### Dashboard-Navigationspfad

Dashboard → Server auswählen → Sicherheit → Mehr → Notfall

### Häufige Fehler

- Der Bot meldet, dass ihm Rechte fehlen.
- Der Bot nennt eine Wartezeit.

### Problemlösungen

- Gib der Bot-Rolle: Rollen verwalten. Prüfe außerdem ihre Position in der Rollenliste.
- Der Befehl ist 1 Mal je 30 Sekunden möglich. Warte die genannte Zeit ab.

### Einschränkungen

1 Aufruf(e) je 30 Sekunden.

### Beispiele

`>emergencyrestore`

## Befehl emergencysituation

### Beschreibung

Activate the configured emergency restrictions.

### Funktionsweise

- Präfix: `>emergencysituation`
- Kurzformen: `>emgs`

### Voraussetzungen

- Der Befehl läuft auf einem Server, nicht in Direktnachrichten.
- Der Bereich „Notfall“ ist eingeschaltet.

### Benötigte Berechtigungen

- Du: keine besondere Discord-Berechtigung im Befehl hinterlegt
- Bot: Rollen verwalten

### Einrichtung

Den Bereich richtest du unter Dashboard → Server auswählen → Sicherheit → Mehr → Notfall ein.

### Bedienung

Ohne weitere Angaben aufrufen.

### Dashboard-Navigationspfad

Dashboard → Server auswählen → Sicherheit → Mehr → Notfall

### Häufige Fehler

- Der Bot meldet, dass ihm Rechte fehlen.
- Der Bot nennt eine Wartezeit.

### Problemlösungen

- Gib der Bot-Rolle: Rollen verwalten. Prüfe außerdem ihre Position in der Rollenliste.
- Der Befehl ist 1 Mal je 40 Sekunden möglich. Warte die genannte Zeit ab.

### Einschränkungen

1 Aufruf(e) je 40 Sekunden.

### Beispiele

`>emergencysituation`

## Befehl filter

### Beschreibung

Configure content filtering for this server.

### Funktionsweise

- Präfix: `>filter`

### Voraussetzungen

- Keine besonderen Voraussetzungen im Quellstand.

### Benötigte Berechtigungen

- Du: keine besondere Discord-Berechtigung im Befehl hinterlegt
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Keine eigene Einrichtung nötig.

### Bedienung

Ohne weitere Angaben aufrufen.

Unterbefehle: `filter disable`, `filter enable`

### Dashboard-Navigationspfad

Kein eigener Bereich im Dashboard.

### Häufige Fehler

- Der Bot nennt eine Wartezeit.

### Problemlösungen

- Der Befehl ist 1 Mal je 3 Sekunden möglich. Warte die genannte Zeit ab.

### Einschränkungen

1 Aufruf(e) je 3 Sekunden.

### Beispiele

`>filter`

## Befehl filter disable

### Beschreibung

Disable the current filter.

### Funktionsweise

- Präfix: `>filter disable`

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

`>filter disable`

## Befehl filter enable

### Beschreibung

Enable a filter.

### Funktionsweise

- Präfix: `>filter enable`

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

`>filter enable`

## Befehl nightmode

### Beschreibung

Manages Nightmode feature

### Funktionsweise

- Präfix: `>nightmode`

### Voraussetzungen

- Der Befehl läuft auf einem Server, nicht in Direktnachrichten.
- Der Bereich „Nachtmodus“ ist eingeschaltet.

### Benötigte Berechtigungen

- Du: keine besondere Discord-Berechtigung im Befehl hinterlegt
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Den Bereich richtest du unter Dashboard → Server auswählen → Sicherheit → Mehr → Nachtmodus ein.

### Bedienung

Ohne weitere Angaben aufrufen.

Unterbefehle: `nightmode disable`, `nightmode enable`

### Dashboard-Navigationspfad

Dashboard → Server auswählen → Sicherheit → Mehr → Nachtmodus

### Häufige Fehler

- Der Bot nennt eine Wartezeit.

### Problemlösungen

- Der Befehl ist 1 Mal je 10 Sekunden möglich. Warte die genannte Zeit ab.

### Einschränkungen

1 Aufruf(e) je 10 Sekunden.

### Beispiele

`>nightmode`

## Befehl nightmode disable

### Beschreibung

Disable nightmode

### Funktionsweise

- Präfix: `>nightmode disable`

### Voraussetzungen

- Der Befehl läuft auf einem Server, nicht in Direktnachrichten.
- Der Bereich „Nachtmodus“ ist eingeschaltet.

### Benötigte Berechtigungen

- Du: Administrator
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Den Bereich richtest du unter Dashboard → Server auswählen → Sicherheit → Mehr → Nachtmodus ein.

### Bedienung

Ohne weitere Angaben aufrufen.

### Dashboard-Navigationspfad

Dashboard → Server auswählen → Sicherheit → Mehr → Nachtmodus

### Häufige Fehler

- Der Bot meldet fehlende Berechtigungen.
- Der Bot nennt eine Wartezeit.

### Problemlösungen

- Du brauchst auf dem Server: Administrator.
- Der Befehl ist 1 Mal je 10 Sekunden möglich. Warte die genannte Zeit ab.

### Einschränkungen

1 Aufruf(e) je 10 Sekunden.

### Beispiele

`>nightmode disable`

## Befehl nightmode enable

### Beschreibung

Enable nightmode

### Funktionsweise

- Präfix: `>nightmode enable`

### Voraussetzungen

- Der Befehl läuft auf einem Server, nicht in Direktnachrichten.
- Der Bereich „Nachtmodus“ ist eingeschaltet.

### Benötigte Berechtigungen

- Du: Administrator
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Den Bereich richtest du unter Dashboard → Server auswählen → Sicherheit → Mehr → Nachtmodus ein.

### Bedienung

Ohne weitere Angaben aufrufen.

### Dashboard-Navigationspfad

Dashboard → Server auswählen → Sicherheit → Mehr → Nachtmodus

### Häufige Fehler

- Der Bot meldet fehlende Berechtigungen.
- Der Bot nennt eine Wartezeit.

### Problemlösungen

- Du brauchst auf dem Server: Administrator.
- Der Befehl ist 1 Mal je 10 Sekunden möglich. Warte die genannte Zeit ab.

### Einschränkungen

1 Aufruf(e) je 10 Sekunden.

### Beispiele

`>nightmode enable`

## Befehl unwhitelist

### Beschreibung

Unwhitelist a user from antinuke

### Funktionsweise

- Präfix: `>unwhitelist [member]`
- Kurzformen: `>unwl`

### Voraussetzungen

- Der Befehl läuft auf einem Server, nicht in Direktnachrichten.

### Benötigte Berechtigungen

- Du: Administrator
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Keine eigene Einrichtung nötig.

### Bedienung

- `member` (freiwillig)

### Dashboard-Navigationspfad

Kein eigener Bereich im Dashboard.

### Häufige Fehler

- Der Bot meldet fehlende Berechtigungen.
- Der Bot nennt eine Wartezeit.

### Problemlösungen

- Du brauchst auf dem Server: Administrator.
- Der Befehl ist 1 Mal je 10 Sekunden möglich. Warte die genannte Zeit ab.

### Einschränkungen

1 Aufruf(e) je 10 Sekunden.

### Beispiele

`>unwhitelist`

## Befehl verification

### Beschreibung

Advanced verification system management.

### Funktionsweise

- Präfix: `>verification`

### Voraussetzungen

- Keine besonderen Voraussetzungen im Quellstand.
- Der Bereich „Verifizierung“ ist eingeschaltet.

### Benötigte Berechtigungen

- Du: keine besondere Discord-Berechtigung im Befehl hinterlegt
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Den Bereich richtest du unter Dashboard → Server auswählen → Sicherheit → Verifizierung ein.

### Bedienung

Ohne weitere Angaben aufrufen.

Unterbefehle: `verification disable`, `verification enable`, `verification fix`, `verification logs`, `verification reset`, `verification status`, `verification verify`

### Dashboard-Navigationspfad

Dashboard → Server auswählen → Sicherheit → Verifizierung

### Häufige Fehler

- Der Bot reagiert nicht.

### Problemlösungen

- Präfix prüfen und dem Bot im Kanal „Kanal ansehen“ und „Nachrichten senden“ erlauben.

### Einschränkungen

Keine eigene Wartezeit im Befehl hinterlegt.

### Beispiele

`>verification`

## Befehl verification disable

### Beschreibung

Disable the verification system and reset all channel permissions.

### Funktionsweise

- Präfix: `>verification disable`

### Voraussetzungen

- Keine besonderen Voraussetzungen im Quellstand.
- Der Bereich „Verifizierung“ ist eingeschaltet.

### Benötigte Berechtigungen

- Du: keine besondere Discord-Berechtigung im Befehl hinterlegt
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Den Bereich richtest du unter Dashboard → Server auswählen → Sicherheit → Verifizierung ein.

### Bedienung

Ohne weitere Angaben aufrufen.

### Dashboard-Navigationspfad

Dashboard → Server auswählen → Sicherheit → Verifizierung

### Häufige Fehler

- Der Bot reagiert nicht.

### Problemlösungen

- Präfix prüfen und dem Bot im Kanal „Kanal ansehen“ und „Nachrichten senden“ erlauben.

### Einschränkungen

Keine eigene Wartezeit im Befehl hinterlegt.

### Beispiele

`>verification disable`

## Befehl verification enable

### Beschreibung

Enable the verification system.

### Funktionsweise

- Präfix: `>verification enable`

### Voraussetzungen

- Keine besonderen Voraussetzungen im Quellstand.
- Der Bereich „Verifizierung“ ist eingeschaltet.

### Benötigte Berechtigungen

- Du: keine besondere Discord-Berechtigung im Befehl hinterlegt
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Den Bereich richtest du unter Dashboard → Server auswählen → Sicherheit → Verifizierung ein.

### Bedienung

Ohne weitere Angaben aufrufen.

### Dashboard-Navigationspfad

Dashboard → Server auswählen → Sicherheit → Verifizierung

### Häufige Fehler

- Der Bot reagiert nicht.

### Problemlösungen

- Präfix prüfen und dem Bot im Kanal „Kanal ansehen“ und „Nachrichten senden“ erlauben.

### Einschränkungen

Keine eigene Wartezeit im Befehl hinterlegt.

### Beispiele

`>verification enable`

## Befehl verification fix

### Beschreibung

Auto-fix channel permissions for verification system.

### Funktionsweise

- Präfix: `>verification fix`

### Voraussetzungen

- Keine besonderen Voraussetzungen im Quellstand.
- Der Bereich „Verifizierung“ ist eingeschaltet.

### Benötigte Berechtigungen

- Du: keine besondere Discord-Berechtigung im Befehl hinterlegt
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Den Bereich richtest du unter Dashboard → Server auswählen → Sicherheit → Verifizierung ein.

### Bedienung

Ohne weitere Angaben aufrufen.

### Dashboard-Navigationspfad

Dashboard → Server auswählen → Sicherheit → Verifizierung

### Häufige Fehler

- Der Bot reagiert nicht.

### Problemlösungen

- Präfix prüfen und dem Bot im Kanal „Kanal ansehen“ und „Nachrichten senden“ erlauben.

### Einschränkungen

Keine eigene Wartezeit im Befehl hinterlegt.

### Beispiele

`>verification fix`

## Befehl verification logs

### Beschreibung

View recent verification logs.

### Funktionsweise

- Präfix: `>verification logs [limit=10]`

### Voraussetzungen

- Keine besonderen Voraussetzungen im Quellstand.
- Der Bereich „Verifizierung“ ist eingeschaltet.

### Benötigte Berechtigungen

- Du: keine besondere Discord-Berechtigung im Befehl hinterlegt
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Den Bereich richtest du unter Dashboard → Server auswählen → Sicherheit → Verifizierung ein.

### Bedienung

- `limit` (freiwillig)

### Dashboard-Navigationspfad

Dashboard → Server auswählen → Sicherheit → Verifizierung

### Häufige Fehler

- Der Bot reagiert nicht.

### Problemlösungen

- Präfix prüfen und dem Bot im Kanal „Kanal ansehen“ und „Nachrichten senden“ erlauben.

### Einschränkungen

Keine eigene Wartezeit im Befehl hinterlegt.

### Beispiele

`>verification logs`

## Befehl verification reset

### Beschreibung

Reset all channel permissions (remove verification restrictions).

### Funktionsweise

- Präfix: `>verification reset`

### Voraussetzungen

- Keine besonderen Voraussetzungen im Quellstand.
- Der Bereich „Verifizierung“ ist eingeschaltet.

### Benötigte Berechtigungen

- Du: keine besondere Discord-Berechtigung im Befehl hinterlegt
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Den Bereich richtest du unter Dashboard → Server auswählen → Sicherheit → Verifizierung ein.

### Bedienung

Ohne weitere Angaben aufrufen.

### Dashboard-Navigationspfad

Dashboard → Server auswählen → Sicherheit → Verifizierung

### Häufige Fehler

- Der Bot reagiert nicht.

### Problemlösungen

- Präfix prüfen und dem Bot im Kanal „Kanal ansehen“ und „Nachrichten senden“ erlauben.

### Einschränkungen

Keine eigene Wartezeit im Befehl hinterlegt.

### Beispiele

`>verification reset`

## Befehl verification status

### Beschreibung

Check verification system status and analytics.

### Funktionsweise

- Präfix: `>verification status`

### Voraussetzungen

- Keine besonderen Voraussetzungen im Quellstand.
- Der Bereich „Verifizierung“ ist eingeschaltet.

### Benötigte Berechtigungen

- Du: keine besondere Discord-Berechtigung im Befehl hinterlegt
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Den Bereich richtest du unter Dashboard → Server auswählen → Sicherheit → Verifizierung ein.

### Bedienung

Ohne weitere Angaben aufrufen.

### Dashboard-Navigationspfad

Dashboard → Server auswählen → Sicherheit → Verifizierung

### Häufige Fehler

- Der Bot reagiert nicht.

### Problemlösungen

- Präfix prüfen und dem Bot im Kanal „Kanal ansehen“ und „Nachrichten senden“ erlauben.

### Einschränkungen

Keine eigene Wartezeit im Befehl hinterlegt.

### Beispiele

`>verification status`

## Befehl verification verify

### Beschreibung

Manually verify a user (Admin only).

### Funktionsweise

- Präfix: `>verification verify <user>`

### Voraussetzungen

- Keine besonderen Voraussetzungen im Quellstand.
- Der Bereich „Verifizierung“ ist eingeschaltet.

### Benötigte Berechtigungen

- Du: keine besondere Discord-Berechtigung im Befehl hinterlegt
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Den Bereich richtest du unter Dashboard → Server auswählen → Sicherheit → Verifizierung ein.

### Bedienung

- `user` (Pflicht)

### Dashboard-Navigationspfad

Dashboard → Server auswählen → Sicherheit → Verifizierung

### Häufige Fehler

- Der Bot bittet darum, die Angaben zu prüfen.

### Problemlösungen

- Eine Pflichtangabe fehlt oder hat das falsche Format. Beispiel: `>verification verify @Mitglied`

### Einschränkungen

Keine eigene Wartezeit im Befehl hinterlegt.

### Beispiele

`>verification verify @Mitglied`

## Befehl whitelist

### Beschreibung

Whitelists a user from antinuke for a specific action.

### Funktionsweise

- Präfix: `>whitelist [member]`
- Kurzformen: `>wl`

### Voraussetzungen

- Der Befehl läuft auf einem Server, nicht in Direktnachrichten.

### Benötigte Berechtigungen

- Du: Administrator
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Keine eigene Einrichtung nötig.

### Bedienung

- `member` (freiwillig)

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

`>whitelist`

## Befehl whitelisted

### Beschreibung

Shows the list of whitelisted users.

### Funktionsweise

- Präfix: `>whitelisted`
- Kurzformen: `>wlist`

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

### Problemlösungen

- Du brauchst auf dem Server: Administrator.
- Der Befehl ist 1 Mal je 5 Sekunden möglich. Warte die genannte Zeit ab.

### Einschränkungen

1 Aufruf(e) je 5 Sekunden.

### Beispiele

`>whitelisted`

## Befehl whitelistreset

### Beschreibung

Resets the whitelisted users.

### Funktionsweise

- Präfix: `>whitelistreset`
- Kurzformen: `>wlreset`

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

### Problemlösungen

- Du brauchst auf dem Server: Administrator.
- Der Befehl ist 1 Mal je 10 Sekunden möglich. Warte die genannte Zeit ab.

### Einschränkungen

1 Aufruf(e) je 10 Sekunden.

### Beispiele

`>whitelistreset`

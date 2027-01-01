<!-- Erzeugt von tools/knowledge/build.py. Nicht von Hand ändern. -->

# Befehle: Sprache

## Befehl j2creset

### Beschreibung

Reset join-to-create settings.

### Funktionsweise

- Präfix: `>j2creset`

### Voraussetzungen

- Keine besonderen Voraussetzungen im Quellstand.
- Der Bereich „Temporäre Sprachkanäle“ ist eingeschaltet.

### Benötigte Berechtigungen

- Du: Administrator
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Den Bereich richtest du unter Dashboard → Server auswählen → Support & Team → Mehr → Temporäre Sprachkanäle ein.

### Bedienung

Ohne weitere Angaben aufrufen.

### Dashboard-Navigationspfad

Dashboard → Server auswählen → Support & Team → Mehr → Temporäre Sprachkanäle

### Häufige Fehler

- Der Bot meldet fehlende Berechtigungen.

### Problemlösungen

- Du brauchst auf dem Server: Administrator.

### Einschränkungen

Keine eigene Wartezeit im Befehl hinterlegt.

### Beispiele

`>j2creset`

## Befehl j2csetup

### Beschreibung

Configure the join-to-create voice channel.

### Funktionsweise

- Präfix: `>j2csetup`

### Voraussetzungen

- Keine besonderen Voraussetzungen im Quellstand.
- Der Bereich „Temporäre Sprachkanäle“ ist eingeschaltet.

### Benötigte Berechtigungen

- Du: Administrator
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Den Bereich richtest du unter Dashboard → Server auswählen → Support & Team → Mehr → Temporäre Sprachkanäle ein.

### Bedienung

Ohne weitere Angaben aufrufen.

### Dashboard-Navigationspfad

Dashboard → Server auswählen → Support & Team → Mehr → Temporäre Sprachkanäle

### Häufige Fehler

- Der Bot meldet fehlende Berechtigungen.

### Problemlösungen

- Du brauchst auf dem Server: Administrator.

### Einschränkungen

Keine eigene Wartezeit im Befehl hinterlegt.

### Beispiele

`>j2csetup`

## Befehl vcrole

### Beschreibung

Voice role setup

### Funktionsweise

- Präfix: `>vcrole`

### Voraussetzungen

- Keine besonderen Voraussetzungen im Quellstand.
- Der Bereich „Sprach-Rolle“ ist eingeschaltet.

### Benötigte Berechtigungen

- Du: Administrator
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Den Bereich richtest du unter Dashboard → Server auswählen → Support & Team → Mehr → Sprach-Rolle ein.

### Bedienung

Ohne weitere Angaben aufrufen.

Unterbefehle: `vcrole add`, `vcrole config`, `vcrole remove`, `vcrole toggle`

### Dashboard-Navigationspfad

Dashboard → Server auswählen → Support & Team → Mehr → Sprach-Rolle

### Häufige Fehler

- Der Bot meldet fehlende Berechtigungen.

### Problemlösungen

- Du brauchst auf dem Server: Administrator.

### Einschränkungen

Keine eigene Wartezeit im Befehl hinterlegt.

### Beispiele

`>vcrole`

## Befehl vcrole add

### Beschreibung

Add a role that voice members receive

### Funktionsweise

- Präfix: `>vcrole add <role>`

### Voraussetzungen

- Keine besonderen Voraussetzungen im Quellstand.
- Der Bereich „Sprach-Rolle“ ist eingeschaltet.

### Benötigte Berechtigungen

- Du: Administrator
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Den Bereich richtest du unter Dashboard → Server auswählen → Support & Team → Mehr → Sprach-Rolle ein.

### Bedienung

- `role` (Pflicht)

### Dashboard-Navigationspfad

Dashboard → Server auswählen → Support & Team → Mehr → Sprach-Rolle

### Häufige Fehler

- Der Bot meldet fehlende Berechtigungen.
- Der Bot bittet darum, die Angaben zu prüfen.

### Problemlösungen

- Du brauchst auf dem Server: Administrator.
- Eine Pflichtangabe fehlt oder hat das falsche Format. Beispiel: `>vcrole add @Rolle`

### Einschränkungen

Keine eigene Wartezeit im Befehl hinterlegt.

### Beispiele

`>vcrole add @Rolle`

## Befehl vcrole config

### Beschreibung

Show the setup

### Funktionsweise

- Präfix: `>vcrole config`
- Kurzformen: `>vcrole show`, `>vcrole view`

### Voraussetzungen

- Keine besonderen Voraussetzungen im Quellstand.
- Der Bereich „Sprach-Rolle“ ist eingeschaltet.

### Benötigte Berechtigungen

- Du: Administrator
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Den Bereich richtest du unter Dashboard → Server auswählen → Support & Team → Mehr → Sprach-Rolle ein.

### Bedienung

Ohne weitere Angaben aufrufen.

### Dashboard-Navigationspfad

Dashboard → Server auswählen → Support & Team → Mehr → Sprach-Rolle

### Häufige Fehler

- Der Bot meldet fehlende Berechtigungen.

### Problemlösungen

- Du brauchst auf dem Server: Administrator.

### Einschränkungen

Keine eigene Wartezeit im Befehl hinterlegt.

### Beispiele

`>vcrole config`

## Befehl vcrole remove

### Beschreibung

Remove a voice role

### Funktionsweise

- Präfix: `>vcrole remove <role>`
- Kurzformen: `>vcrole reset`

### Voraussetzungen

- Keine besonderen Voraussetzungen im Quellstand.
- Der Bereich „Sprach-Rolle“ ist eingeschaltet.

### Benötigte Berechtigungen

- Du: Administrator
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Den Bereich richtest du unter Dashboard → Server auswählen → Support & Team → Mehr → Sprach-Rolle ein.

### Bedienung

- `role` (Pflicht)

### Dashboard-Navigationspfad

Dashboard → Server auswählen → Support & Team → Mehr → Sprach-Rolle

### Häufige Fehler

- Der Bot meldet fehlende Berechtigungen.
- Der Bot bittet darum, die Angaben zu prüfen.

### Problemlösungen

- Du brauchst auf dem Server: Administrator.
- Eine Pflichtangabe fehlt oder hat das falsche Format. Beispiel: `>vcrole remove @Rolle`

### Einschränkungen

Keine eigene Wartezeit im Befehl hinterlegt.

### Beispiele

`>vcrole remove @Rolle`

## Befehl vcrole toggle

### Beschreibung

Switch voice roles on or off

### Funktionsweise

- Präfix: `>vcrole toggle [mode]`

### Voraussetzungen

- Keine besonderen Voraussetzungen im Quellstand.
- Der Bereich „Sprach-Rolle“ ist eingeschaltet.

### Benötigte Berechtigungen

- Du: Administrator
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Den Bereich richtest du unter Dashboard → Server auswählen → Support & Team → Mehr → Sprach-Rolle ein.

### Bedienung

- `mode` (freiwillig)

### Dashboard-Navigationspfad

Dashboard → Server auswählen → Support & Team → Mehr → Sprach-Rolle

### Häufige Fehler

- Der Bot meldet fehlende Berechtigungen.

### Problemlösungen

- Du brauchst auf dem Server: Administrator.

### Einschränkungen

Keine eigene Wartezeit im Befehl hinterlegt.

### Beispiele

`>vcrole toggle`

## Befehl voice

### Beschreibung

Manage voice channels using the available subcommands.

### Funktionsweise

- Präfix: `>voice`
- Kurzformen: `>vc`

### Voraussetzungen

- Keine besonderen Voraussetzungen im Quellstand.

### Benötigte Berechtigungen

- Du: keine besondere Discord-Berechtigung im Befehl hinterlegt
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Keine eigene Einrichtung nötig.

### Bedienung

Ohne weitere Angaben aufrufen.

Unterbefehle: `voice deafen`, `voice deafenall`, `voice kick`, `voice kickall`, `voice lock`, `voice move`, `voice moveall`, `voice mute`, `voice muteall`, `voice private`, `voice pull`, `voice pullall`, `voice undeafen`, `voice undeafenall`, `voice unlock`, `voice unmute`, `voice unmuteall`, `voice unprivate`

### Dashboard-Navigationspfad

Kein eigener Bereich im Dashboard.

### Häufige Fehler

- Der Bot reagiert nicht.

### Problemlösungen

- Präfix prüfen und dem Bot im Kanal „Kanal ansehen“ und „Nachrichten senden“ erlauben.

### Einschränkungen

Keine eigene Wartezeit im Befehl hinterlegt.

### Beispiele

`>voice`

## Befehl voice deafen

### Beschreibung

Deafen a user in a voice channel.

### Funktionsweise

- Präfix: `>voice deafen <member>`

### Voraussetzungen

- Keine besonderen Voraussetzungen im Quellstand.

### Benötigte Berechtigungen

- Du: Ein- und Ausgabe von Mitgliedern deaktivieren
- Bot: Ein- und Ausgabe von Mitgliedern deaktivieren

### Einrichtung

Keine eigene Einrichtung nötig.

### Bedienung

- `member` (Pflicht)

### Dashboard-Navigationspfad

Kein eigener Bereich im Dashboard.

### Häufige Fehler

- Der Bot meldet fehlende Berechtigungen.
- Der Bot meldet, dass ihm Rechte fehlen.
- Der Bot bittet darum, die Angaben zu prüfen.
- Der Bot nennt eine Wartezeit.

### Problemlösungen

- Du brauchst auf dem Server: Ein- und Ausgabe von Mitgliedern deaktivieren.
- Gib der Bot-Rolle: Ein- und Ausgabe von Mitgliedern deaktivieren. Prüfe außerdem ihre Position in der Rollenliste.
- Eine Pflichtangabe fehlt oder hat das falsche Format. Beispiel: `>voice deafen @Mitglied`
- Der Befehl ist 1 Mal je 10 Sekunden möglich. Warte die genannte Zeit ab.

### Einschränkungen

1 Aufruf(e) je 10 Sekunden.

### Beispiele

`>voice deafen @Mitglied`

## Befehl voice deafenall

### Beschreibung

Deafen all Ussr in a voice channel.

### Funktionsweise

- Präfix: `>voice deafenall`

### Voraussetzungen

- Keine besonderen Voraussetzungen im Quellstand.

### Benötigte Berechtigungen

- Du: Administrator
- Bot: Ein- und Ausgabe von Mitgliedern deaktivieren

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

### Problemlösungen

- Du brauchst auf dem Server: Administrator.
- Gib der Bot-Rolle: Ein- und Ausgabe von Mitgliedern deaktivieren. Prüfe außerdem ihre Position in der Rollenliste.
- Der Befehl ist 1 Mal je 10 Sekunden möglich. Warte die genannte Zeit ab.

### Einschränkungen

1 Aufruf(e) je 10 Sekunden.

### Beispiele

`>voice deafenall`

## Befehl voice kick

### Beschreibung

Removes a user from the voice channel.

### Funktionsweise

- Präfix: `>voice kick <member>`

### Voraussetzungen

- Keine besonderen Voraussetzungen im Quellstand.

### Benötigte Berechtigungen

- Du: Administrator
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
- Der Bot nennt eine Wartezeit.

### Problemlösungen

- Du brauchst auf dem Server: Administrator.
- Eine Pflichtangabe fehlt oder hat das falsche Format. Beispiel: `>voice kick @Mitglied`
- Der Befehl ist 1 Mal je 10 Sekunden möglich. Warte die genannte Zeit ab.

### Einschränkungen

1 Aufruf(e) je 10 Sekunden.

### Beispiele

`>voice kick @Mitglied`

## Befehl voice kickall

### Beschreibung

Disconnect all members from the voice channel.

### Funktionsweise

- Präfix: `>voice kickall voice kick all`

### Voraussetzungen

- Keine besonderen Voraussetzungen im Quellstand.

### Benötigte Berechtigungen

- Du: Administrator
- Bot: Mitglieder verschieben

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

### Problemlösungen

- Du brauchst auf dem Server: Administrator.
- Gib der Bot-Rolle: Mitglieder verschieben. Prüfe außerdem ihre Position in der Rollenliste.
- Der Befehl ist 1 Mal je 10 Sekunden möglich. Warte die genannte Zeit ab.

### Einschränkungen

1 Aufruf(e) je 10 Sekunden.

### Beispiele

`>voice kickall`

## Befehl voice lock

### Beschreibung

Locks the voice channel so no one can join.

### Funktionsweise

- Präfix: `>voice lock`

### Voraussetzungen

- Keine besonderen Voraussetzungen im Quellstand.

### Benötigte Berechtigungen

- Du: Rollen verwalten
- Bot: Rollen verwalten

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

### Problemlösungen

- Du brauchst auf dem Server: Rollen verwalten.
- Gib der Bot-Rolle: Rollen verwalten. Prüfe außerdem ihre Position in der Rollenliste.
- Der Befehl ist 1 Mal je 10 Sekunden möglich. Warte die genannte Zeit ab.

### Einschränkungen

1 Aufruf(e) je 10 Sekunden.

### Beispiele

`>voice lock`

## Befehl voice move

### Beschreibung

Move a member from one voice channel to another.

### Funktionsweise

- Präfix: `>voice move <member> <channel>`

### Voraussetzungen

- Keine besonderen Voraussetzungen im Quellstand.

### Benötigte Berechtigungen

- Du: Administrator
- Bot: Mitglieder verschieben

### Einrichtung

Keine eigene Einrichtung nötig.

### Bedienung

- `member` (Pflicht)
- `channel` (Pflicht)

### Dashboard-Navigationspfad

Kein eigener Bereich im Dashboard.

### Häufige Fehler

- Der Bot meldet fehlende Berechtigungen.
- Der Bot meldet, dass ihm Rechte fehlen.
- Der Bot bittet darum, die Angaben zu prüfen.
- Der Bot nennt eine Wartezeit.

### Problemlösungen

- Du brauchst auf dem Server: Administrator.
- Gib der Bot-Rolle: Mitglieder verschieben. Prüfe außerdem ihre Position in der Rollenliste.
- Eine Pflichtangabe fehlt oder hat das falsche Format. Beispiel: `>voice move @Mitglied Sprachkanal`
- Der Befehl ist 1 Mal je 10 Sekunden möglich. Warte die genannte Zeit ab.

### Einschränkungen

1 Aufruf(e) je 10 Sekunden.

### Beispiele

`>voice move @Mitglied Sprachkanal`

## Befehl voice moveall

### Beschreibung

Move all members from the voice channel to the specified voice channel.

### Funktionsweise

- Präfix: `>voice moveall <voice channel>`

### Voraussetzungen

- Keine besonderen Voraussetzungen im Quellstand.

### Benötigte Berechtigungen

- Du: Administrator
- Bot: Mitglieder verschieben

### Einrichtung

Keine eigene Einrichtung nötig.

### Bedienung

- `channel` (Pflicht)

### Dashboard-Navigationspfad

Kein eigener Bereich im Dashboard.

### Häufige Fehler

- Der Bot meldet fehlende Berechtigungen.
- Der Bot meldet, dass ihm Rechte fehlen.
- Der Bot bittet darum, die Angaben zu prüfen.
- Der Bot nennt eine Wartezeit.

### Problemlösungen

- Du brauchst auf dem Server: Administrator.
- Gib der Bot-Rolle: Mitglieder verschieben. Prüfe außerdem ihre Position in der Rollenliste.
- Eine Pflichtangabe fehlt oder hat das falsche Format. Beispiel: `>voice moveall Sprachkanal`
- Der Befehl ist 1 Mal je 10 Sekunden möglich. Warte die genannte Zeit ab.

### Einschränkungen

1 Aufruf(e) je 10 Sekunden.

### Beispiele

`>voice moveall Sprachkanal`

## Befehl voice mute

### Beschreibung

mute a member in voice channel .

### Funktionsweise

- Präfix: `>voice mute <member>`

### Voraussetzungen

- Keine besonderen Voraussetzungen im Quellstand.

### Benötigte Berechtigungen

- Du: Mitglieder stummschalten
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

- Du brauchst auf dem Server: Mitglieder stummschalten.
- Der Befehl ist 1 Mal je 10 Sekunden möglich. Warte die genannte Zeit ab.

### Einschränkungen

1 Aufruf(e) je 10 Sekunden.

### Beispiele

`>voice mute`

## Befehl voice muteall

### Beschreibung

Mute all members in a voice channel.

### Funktionsweise

- Präfix: `>voice muteall`

### Voraussetzungen

- Keine besonderen Voraussetzungen im Quellstand.

### Benötigte Berechtigungen

- Du: Administrator
- Bot: Mitglieder stummschalten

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

### Problemlösungen

- Du brauchst auf dem Server: Administrator.
- Gib der Bot-Rolle: Mitglieder stummschalten. Prüfe außerdem ihre Position in der Rollenliste.
- Der Befehl ist 1 Mal je 10 Sekunden möglich. Warte die genannte Zeit ab.

### Einschränkungen

1 Aufruf(e) je 10 Sekunden.

### Beispiele

`>voice muteall`

## Befehl voice private

### Beschreibung

Makes the voice channel private.

### Funktionsweise

- Präfix: `>voice private`

### Voraussetzungen

- Keine besonderen Voraussetzungen im Quellstand.

### Benötigte Berechtigungen

- Du: Rollen verwalten
- Bot: Rollen verwalten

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

### Problemlösungen

- Du brauchst auf dem Server: Rollen verwalten.
- Gib der Bot-Rolle: Rollen verwalten. Prüfe außerdem ihre Position in der Rollenliste.
- Der Befehl ist 1 Mal je 10 Sekunden möglich. Warte die genannte Zeit ab.

### Einschränkungen

1 Aufruf(e) je 10 Sekunden.

### Beispiele

`>voice private`

## Befehl voice pull

### Beschreibung

Pull a member from one voice channel to yours.

### Funktionsweise

- Präfix: `>voice pull <member>`

### Voraussetzungen

- Keine besonderen Voraussetzungen im Quellstand.

### Benötigte Berechtigungen

- Du: Administrator
- Bot: Mitglieder verschieben

### Einrichtung

Keine eigene Einrichtung nötig.

### Bedienung

- `member` (Pflicht)

### Dashboard-Navigationspfad

Kein eigener Bereich im Dashboard.

### Häufige Fehler

- Der Bot meldet fehlende Berechtigungen.
- Der Bot meldet, dass ihm Rechte fehlen.
- Der Bot bittet darum, die Angaben zu prüfen.
- Der Bot nennt eine Wartezeit.

### Problemlösungen

- Du brauchst auf dem Server: Administrator.
- Gib der Bot-Rolle: Mitglieder verschieben. Prüfe außerdem ihre Position in der Rollenliste.
- Eine Pflichtangabe fehlt oder hat das falsche Format. Beispiel: `>voice pull @Mitglied`
- Der Befehl ist 1 Mal je 10 Sekunden möglich. Warte die genannte Zeit ab.

### Einschränkungen

1 Aufruf(e) je 10 Sekunden.

### Beispiele

`>voice pull @Mitglied`

## Befehl voice pullall

### Beschreibung

Move all members of ALL voice channels to a specified voice channel.

### Funktionsweise

- Präfix: `>voice pullall <channel>`

### Voraussetzungen

- Keine besonderen Voraussetzungen im Quellstand.

### Benötigte Berechtigungen

- Du: Administrator
- Bot: Mitglieder verschieben

### Einrichtung

Keine eigene Einrichtung nötig.

### Bedienung

- `channel` (Pflicht)

### Dashboard-Navigationspfad

Kein eigener Bereich im Dashboard.

### Häufige Fehler

- Der Bot meldet fehlende Berechtigungen.
- Der Bot meldet, dass ihm Rechte fehlen.
- Der Bot bittet darum, die Angaben zu prüfen.
- Der Bot nennt eine Wartezeit.

### Problemlösungen

- Du brauchst auf dem Server: Administrator.
- Gib der Bot-Rolle: Mitglieder verschieben. Prüfe außerdem ihre Position in der Rollenliste.
- Eine Pflichtangabe fehlt oder hat das falsche Format. Beispiel: `>voice pullall Sprachkanal`
- Der Befehl ist 1 Mal je 10 Sekunden möglich. Warte die genannte Zeit ab.

### Einschränkungen

1 Aufruf(e) je 10 Sekunden.

### Beispiele

`>voice pullall Sprachkanal`

## Befehl voice undeafen

### Beschreibung

Undeafen a User in a voice channel .

### Funktionsweise

- Präfix: `>voice undeafen <member>`

### Voraussetzungen

- Keine besonderen Voraussetzungen im Quellstand.

### Benötigte Berechtigungen

- Du: Ein- und Ausgabe von Mitgliedern deaktivieren
- Bot: Ein- und Ausgabe von Mitgliedern deaktivieren

### Einrichtung

Keine eigene Einrichtung nötig.

### Bedienung

- `member` (Pflicht)

### Dashboard-Navigationspfad

Kein eigener Bereich im Dashboard.

### Häufige Fehler

- Der Bot meldet fehlende Berechtigungen.
- Der Bot meldet, dass ihm Rechte fehlen.
- Der Bot bittet darum, die Angaben zu prüfen.
- Der Bot nennt eine Wartezeit.

### Problemlösungen

- Du brauchst auf dem Server: Ein- und Ausgabe von Mitgliedern deaktivieren.
- Gib der Bot-Rolle: Ein- und Ausgabe von Mitgliedern deaktivieren. Prüfe außerdem ihre Position in der Rollenliste.
- Eine Pflichtangabe fehlt oder hat das falsche Format. Beispiel: `>voice undeafen @Mitglied`
- Der Befehl ist 1 Mal je 10 Sekunden möglich. Warte die genannte Zeit ab.

### Einschränkungen

1 Aufruf(e) je 10 Sekunden.

### Beispiele

`>voice undeafen @Mitglied`

## Befehl voice undeafenall

### Beschreibung

undeafen all member in a voice channel .

### Funktionsweise

- Präfix: `>voice undeafenall`

### Voraussetzungen

- Keine besonderen Voraussetzungen im Quellstand.

### Benötigte Berechtigungen

- Du: Administrator
- Bot: Ein- und Ausgabe von Mitgliedern deaktivieren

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

### Problemlösungen

- Du brauchst auf dem Server: Administrator.
- Gib der Bot-Rolle: Ein- und Ausgabe von Mitgliedern deaktivieren. Prüfe außerdem ihre Position in der Rollenliste.
- Der Befehl ist 1 Mal je 10 Sekunden möglich. Warte die genannte Zeit ab.

### Einschränkungen

1 Aufruf(e) je 10 Sekunden.

### Beispiele

`>voice undeafenall`

## Befehl voice unlock

### Beschreibung

Unlocks the voice channel so anyone can join.

### Funktionsweise

- Präfix: `>voice unlock`

### Voraussetzungen

- Keine besonderen Voraussetzungen im Quellstand.

### Benötigte Berechtigungen

- Du: Rollen verwalten
- Bot: Rollen verwalten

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

### Problemlösungen

- Du brauchst auf dem Server: Rollen verwalten.
- Gib der Bot-Rolle: Rollen verwalten. Prüfe außerdem ihre Position in der Rollenliste.
- Der Befehl ist 1 Mal je 10 Sekunden möglich. Warte die genannte Zeit ab.

### Einschränkungen

1 Aufruf(e) je 10 Sekunden.

### Beispiele

`>voice unlock`

## Befehl voice unmute

### Beschreibung

Unmute a member in the voice channel.

### Funktionsweise

- Präfix: `>voice unmute <member>`

### Voraussetzungen

- Keine besonderen Voraussetzungen im Quellstand.

### Benötigte Berechtigungen

- Du: Mitglieder stummschalten
- Bot: Mitglieder stummschalten

### Einrichtung

Keine eigene Einrichtung nötig.

### Bedienung

- `member` (Pflicht)

### Dashboard-Navigationspfad

Kein eigener Bereich im Dashboard.

### Häufige Fehler

- Der Bot meldet fehlende Berechtigungen.
- Der Bot meldet, dass ihm Rechte fehlen.
- Der Bot bittet darum, die Angaben zu prüfen.
- Der Bot nennt eine Wartezeit.

### Problemlösungen

- Du brauchst auf dem Server: Mitglieder stummschalten.
- Gib der Bot-Rolle: Mitglieder stummschalten. Prüfe außerdem ihre Position in der Rollenliste.
- Eine Pflichtangabe fehlt oder hat das falsche Format. Beispiel: `>voice unmute @Mitglied`
- Der Befehl ist 1 Mal je 10 Sekunden möglich. Warte die genannte Zeit ab.

### Einschränkungen

1 Aufruf(e) je 10 Sekunden.

### Beispiele

`>voice unmute @Mitglied`

## Befehl voice unmuteall

### Beschreibung

Unmute all members in a voice channel.

### Funktionsweise

- Präfix: `>voice unmuteall`

### Voraussetzungen

- Keine besonderen Voraussetzungen im Quellstand.

### Benötigte Berechtigungen

- Du: Administrator
- Bot: Mitglieder stummschalten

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

### Problemlösungen

- Du brauchst auf dem Server: Administrator.
- Gib der Bot-Rolle: Mitglieder stummschalten. Prüfe außerdem ihre Position in der Rollenliste.
- Der Befehl ist 1 Mal je 10 Sekunden möglich. Warte die genannte Zeit ab.

### Einschränkungen

1 Aufruf(e) je 10 Sekunden.

### Beispiele

`>voice unmuteall`

## Befehl voice unprivate

### Beschreibung

Makes the voice channel public.

### Funktionsweise

- Präfix: `>voice unprivate`

### Voraussetzungen

- Keine besonderen Voraussetzungen im Quellstand.

### Benötigte Berechtigungen

- Du: Rollen verwalten
- Bot: Rollen verwalten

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

### Problemlösungen

- Du brauchst auf dem Server: Rollen verwalten.
- Gib der Bot-Rolle: Rollen verwalten. Prüfe außerdem ihre Position in der Rollenliste.
- Der Befehl ist 1 Mal je 10 Sekunden möglich. Warte die genannte Zeit ab.

### Einschränkungen

1 Aufruf(e) je 10 Sekunden.

### Beispiele

`>voice unprivate`

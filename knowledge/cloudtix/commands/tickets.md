<!-- Erzeugt von tools/knowledge/build.py. Nicht von Hand ändern. -->

# Befehle: Tickets

## Befehl dmstaff

### Beschreibung

Send the configured staff message through the bot.

### Funktionsweise

- Präfix: `>dmstaff <member> <message>`

### Voraussetzungen

- Keine besonderen Voraussetzungen im Quellstand.

### Benötigte Berechtigungen

- Du: keine besondere Discord-Berechtigung im Befehl hinterlegt
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Keine eigene Einrichtung nötig.

### Bedienung

- `member` (Pflicht)
- `message` (Pflicht)

### Dashboard-Navigationspfad

Kein eigener Bereich im Dashboard.

### Häufige Fehler

- Der Bot bittet darum, die Angaben zu prüfen.

### Problemlösungen

- Eine Pflichtangabe fehlt oder hat das falsche Format. Beispiel: `>dmstaff @Mitglied Text`

### Einschränkungen

Keine eigene Wartezeit im Befehl hinterlegt.

### Beispiele

`>dmstaff @Mitglied Text`

## Befehl sleep

### Beschreibung

Legt dieses Ticket still -- keine Benachrichtigungen mehr

### Funktionsweise

- Präfix: `>sleep`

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

### Problemlösungen

- Der Befehl ist 1 Mal je 5 Sekunden möglich. Warte die genannte Zeit ab.

### Einschränkungen

1 Aufruf(e) je 5 Sekunden.

### Beispiele

`>sleep`

## Befehl ticket

### Beschreibung

Main command group for the ticket system.

### Funktionsweise

- Präfix: `>ticket`

### Voraussetzungen

- Der Befehl läuft auf einem Server, nicht in Direktnachrichten.
- Der Bereich „Tickets“ ist eingeschaltet.

### Benötigte Berechtigungen

- Du: keine besondere Discord-Berechtigung im Befehl hinterlegt
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Den Bereich richtest du unter Dashboard → Server auswählen → Support & Team → Tickets ein.

### Bedienung

Ohne weitere Angaben aufrufen.

Unterbefehle: `ticket claim`, `ticket close`, `ticket create`, `ticket lock`, `ticket unlock`

### Dashboard-Navigationspfad

Dashboard → Server auswählen → Support & Team → Tickets

### Häufige Fehler

- Der Bot reagiert nicht.

### Problemlösungen

- Präfix prüfen und dem Bot im Kanal „Kanal ansehen“ und „Nachrichten senden“ erlauben.

### Einschränkungen

Keine eigene Wartezeit im Befehl hinterlegt.

### Beispiele

`>ticket`

## Befehl ticket claim

### Beschreibung

Claim the ticket to notify others that you are handling it.

### Funktionsweise

- Präfix: `>ticket claim`
- Slash: `/ticket claim`

### Voraussetzungen

- Der Befehl läuft auf einem Server, nicht in Direktnachrichten.
- Der Bereich „Tickets“ ist eingeschaltet.

### Benötigte Berechtigungen

- Du: Kanäle verwalten
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Den Bereich richtest du unter Dashboard → Server auswählen → Support & Team → Tickets ein.

### Bedienung

Ohne weitere Angaben aufrufen.

### Dashboard-Navigationspfad

Dashboard → Server auswählen → Support & Team → Tickets

### Häufige Fehler

- Der Bot meldet fehlende Berechtigungen.
- Der Slash-Befehl erscheint nicht.

### Problemlösungen

- Du brauchst auf dem Server: Kanäle verwalten.
- Discord neu laden, „Anwendungsbefehle verwenden“ prüfen und unter Servereinstellungen → Integrationen nachsehen.

### Einschränkungen

Keine eigene Wartezeit im Befehl hinterlegt.

### Beispiele

`>ticket claim`

## Befehl ticket close

### Beschreibung

Close the current ticket channel.

### Funktionsweise

- Präfix: `>ticket close`
- Slash: `/ticket close`

### Voraussetzungen

- Der Befehl läuft auf einem Server, nicht in Direktnachrichten.
- Der Bereich „Tickets“ ist eingeschaltet.

### Benötigte Berechtigungen

- Du: Kanäle verwalten
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Den Bereich richtest du unter Dashboard → Server auswählen → Support & Team → Tickets ein.

### Bedienung

Ohne weitere Angaben aufrufen.

### Dashboard-Navigationspfad

Dashboard → Server auswählen → Support & Team → Tickets

### Häufige Fehler

- Der Bot meldet fehlende Berechtigungen.
- Der Slash-Befehl erscheint nicht.

### Problemlösungen

- Du brauchst auf dem Server: Kanäle verwalten.
- Discord neu laden, „Anwendungsbefehle verwenden“ prüfen und unter Servereinstellungen → Integrationen nachsehen.

### Einschränkungen

Keine eigene Wartezeit im Befehl hinterlegt.

### Beispiele

`>ticket close`

## Befehl ticket create

### Beschreibung

Open a ticket for yourself or another member.

### Funktionsweise

- Präfix: `>ticket create <category_id> [member]`
- Slash: `/ticket create`

### Voraussetzungen

- Der Befehl läuft auf einem Server, nicht in Direktnachrichten.
- Der Bereich „Tickets“ ist eingeschaltet.

### Benötigte Berechtigungen

- Du: keine besondere Discord-Berechtigung im Befehl hinterlegt
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Den Bereich richtest du unter Dashboard → Server auswählen → Support & Team → Tickets ein.

### Bedienung

- `category_id` (Pflicht): The ticket category
- `member` (freiwillig): Open the ticket for this member

### Dashboard-Navigationspfad

Dashboard → Server auswählen → Support & Team → Tickets

### Häufige Fehler

- Der Bot bittet darum, die Angaben zu prüfen.
- Der Slash-Befehl erscheint nicht.

### Problemlösungen

- Eine Pflichtangabe fehlt oder hat das falsche Format. Beispiel: `>ticket create 5`
- Discord neu laden, „Anwendungsbefehle verwenden“ prüfen und unter Servereinstellungen → Integrationen nachsehen.

### Einschränkungen

Keine eigene Wartezeit im Befehl hinterlegt.

### Beispiele

`>ticket create 5`

## Befehl ticket lock

### Beschreibung

Lock the ticket, preventing the user from sending messages.

### Funktionsweise

- Präfix: `>ticket lock`
- Slash: `/ticket lock`

### Voraussetzungen

- Der Befehl läuft auf einem Server, nicht in Direktnachrichten.
- Der Bereich „Tickets“ ist eingeschaltet.

### Benötigte Berechtigungen

- Du: Kanäle verwalten
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Den Bereich richtest du unter Dashboard → Server auswählen → Support & Team → Tickets ein.

### Bedienung

Ohne weitere Angaben aufrufen.

### Dashboard-Navigationspfad

Dashboard → Server auswählen → Support & Team → Tickets

### Häufige Fehler

- Der Bot meldet fehlende Berechtigungen.
- Der Slash-Befehl erscheint nicht.

### Problemlösungen

- Du brauchst auf dem Server: Kanäle verwalten.
- Discord neu laden, „Anwendungsbefehle verwenden“ prüfen und unter Servereinstellungen → Integrationen nachsehen.

### Einschränkungen

Keine eigene Wartezeit im Befehl hinterlegt.

### Beispiele

`>ticket lock`

## Befehl ticket unlock

### Beschreibung

Unlock the ticket, allowing the user to send messages again.

### Funktionsweise

- Präfix: `>ticket unlock`
- Slash: `/ticket unlock`

### Voraussetzungen

- Der Befehl läuft auf einem Server, nicht in Direktnachrichten.
- Der Bereich „Tickets“ ist eingeschaltet.

### Benötigte Berechtigungen

- Du: Kanäle verwalten
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Den Bereich richtest du unter Dashboard → Server auswählen → Support & Team → Tickets ein.

### Bedienung

Ohne weitere Angaben aufrufen.

### Dashboard-Navigationspfad

Dashboard → Server auswählen → Support & Team → Tickets

### Häufige Fehler

- Der Bot meldet fehlende Berechtigungen.
- Der Slash-Befehl erscheint nicht.

### Problemlösungen

- Du brauchst auf dem Server: Kanäle verwalten.
- Discord neu laden, „Anwendungsbefehle verwenden“ prüfen und unter Servereinstellungen → Integrationen nachsehen.

### Einschränkungen

Keine eigene Wartezeit im Befehl hinterlegt.

### Beispiele

`>ticket unlock`

## Befehl wake

### Beschreibung

Benachrichtigungen in diesem Ticket wieder einschalten

### Funktionsweise

- Präfix: `>wake`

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

### Problemlösungen

- Der Befehl ist 1 Mal je 5 Sekunden möglich. Warte die genannte Zeit ab.

### Einschränkungen

1 Aufruf(e) je 5 Sekunden.

### Beispiele

`>wake`

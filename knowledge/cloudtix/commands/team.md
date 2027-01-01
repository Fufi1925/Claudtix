<!-- Erzeugt von tools/knowledge/build.py. Nicht von Hand ändern. -->

# Befehle: Team

## Befehl downrank

### Beschreibung

Jemanden zurückstufen: alte Rolle runter, neue drauf.

### Funktionsweise

- Slash: `/downrank`

### Voraussetzungen

- Keine besonderen Voraussetzungen im Quellstand.
- Der Bereich „Team-Update“ ist eingeschaltet.

### Benötigte Berechtigungen

- Du: keine besondere Discord-Berechtigung im Befehl hinterlegt
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Den Bereich richtest du unter Dashboard → Server auswählen → Support & Team → Mehr → Team-Update ein.

### Bedienung

- `user` (Pflicht): Wer zurückgestuft wird
- `alte_rolle` (Pflicht): Die Rolle, die entfernt wird
- `neue_rolle` (freiwillig): Die Rolle, die er stattdessen bekommt (optional)
- `grund` (freiwillig): Warum
- `unterschrift2` (freiwillig): Weitere Unterschrift (optional)
- `unterschrift3` (freiwillig): Weitere Unterschrift (optional)
- `unterschrift4` (freiwillig): Weitere Unterschrift (optional)
- `unterschrift5` (freiwillig): Weitere Unterschrift (optional)

### Dashboard-Navigationspfad

Dashboard → Server auswählen → Support & Team → Mehr → Team-Update

### Häufige Fehler

- Der Bot bittet darum, die Angaben zu prüfen.
- Der Slash-Befehl erscheint nicht.

### Problemlösungen

- Eine Pflichtangabe fehlt oder hat das falsche Format. Beispiel: `/downrank user:Wert alte_rolle:Wert`
- Discord neu laden, „Anwendungsbefehle verwenden“ prüfen und unter Servereinstellungen → Integrationen nachsehen.

### Einschränkungen

Keine eigene Wartezeit im Befehl hinterlegt.

### Beispiele

`/downrank user:Wert alte_rolle:Wert`

## Befehl teamanfang

### Beschreibung

Jemanden neu ins Team aufnehmen.

### Funktionsweise

- Slash: `/teamanfang`

### Voraussetzungen

- Keine besonderen Voraussetzungen im Quellstand.
- Der Bereich „Team-Update“ ist eingeschaltet.

### Benötigte Berechtigungen

- Du: keine besondere Discord-Berechtigung im Befehl hinterlegt
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Den Bereich richtest du unter Dashboard → Server auswählen → Support & Team → Mehr → Team-Update ein.

### Bedienung

- `user` (Pflicht): Wer ins Team kommt
- `rolle` (Pflicht): Die Rolle, die er bekommt
- `grund` (freiwillig): Warum
- `unterschrift2` (freiwillig): Weitere Unterschrift (optional)
- `unterschrift3` (freiwillig): Weitere Unterschrift (optional)
- `unterschrift4` (freiwillig): Weitere Unterschrift (optional)
- `unterschrift5` (freiwillig): Weitere Unterschrift (optional)

### Dashboard-Navigationspfad

Dashboard → Server auswählen → Support & Team → Mehr → Team-Update

### Häufige Fehler

- Der Bot bittet darum, die Angaben zu prüfen.
- Der Slash-Befehl erscheint nicht.

### Problemlösungen

- Eine Pflichtangabe fehlt oder hat das falsche Format. Beispiel: `/teamanfang user:Wert rolle:Wert`
- Discord neu laden, „Anwendungsbefehle verwenden“ prüfen und unter Servereinstellungen → Integrationen nachsehen.

### Einschränkungen

Keine eigene Wartezeit im Befehl hinterlegt.

### Beispiele

`/teamanfang user:Wert rolle:Wert`

## Befehl teamkick

### Beschreibung

Jemanden aus dem Team nehmen: alle Teamrollen runter.

### Funktionsweise

- Slash: `/teamkick`

### Voraussetzungen

- Keine besonderen Voraussetzungen im Quellstand.
- Der Bereich „Team-Update“ ist eingeschaltet.

### Benötigte Berechtigungen

- Du: keine besondere Discord-Berechtigung im Befehl hinterlegt
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Den Bereich richtest du unter Dashboard → Server auswählen → Support & Team → Mehr → Team-Update ein.

### Bedienung

- `user` (Pflicht): Wer das Team verlässt
- `grund` (freiwillig): Warum
- `unterschrift2` (freiwillig): Weitere Unterschrift (optional)
- `unterschrift3` (freiwillig): Weitere Unterschrift (optional)
- `unterschrift4` (freiwillig): Weitere Unterschrift (optional)
- `unterschrift5` (freiwillig): Weitere Unterschrift (optional)

### Dashboard-Navigationspfad

Dashboard → Server auswählen → Support & Team → Mehr → Team-Update

### Häufige Fehler

- Der Bot bittet darum, die Angaben zu prüfen.
- Der Slash-Befehl erscheint nicht.

### Problemlösungen

- Eine Pflichtangabe fehlt oder hat das falsche Format. Beispiel: `/teamkick user:Wert`
- Discord neu laden, „Anwendungsbefehle verwenden“ prüfen und unter Servereinstellungen → Integrationen nachsehen.

### Einschränkungen

Keine eigene Wartezeit im Befehl hinterlegt.

### Beispiele

`/teamkick user:Wert`

## Befehl teamwarn

### Beschreibung

Ein Teammitglied verwarnen — mit Akte und optionaler Folge.

### Funktionsweise

- Slash: `/teamwarn`

### Voraussetzungen

- Keine besonderen Voraussetzungen im Quellstand.
- Der Bereich „Team-Update“ ist eingeschaltet.

### Benötigte Berechtigungen

- Du: keine besondere Discord-Berechtigung im Befehl hinterlegt
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Den Bereich richtest du unter Dashboard → Server auswählen → Support & Team → Mehr → Team-Update ein.

### Bedienung

- `user` (Pflicht): Wer verwarnt wird
- `grund` (freiwillig): Warum
- `unterschrift2` (freiwillig): Weitere Unterschrift (optional)
- `unterschrift3` (freiwillig): Weitere Unterschrift (optional)
- `unterschrift4` (freiwillig): Weitere Unterschrift (optional)
- `unterschrift5` (freiwillig): Weitere Unterschrift (optional)

### Dashboard-Navigationspfad

Dashboard → Server auswählen → Support & Team → Mehr → Team-Update

### Häufige Fehler

- Der Bot bittet darum, die Angaben zu prüfen.
- Der Slash-Befehl erscheint nicht.

### Problemlösungen

- Eine Pflichtangabe fehlt oder hat das falsche Format. Beispiel: `/teamwarn user:Wert`
- Discord neu laden, „Anwendungsbefehle verwenden“ prüfen und unter Servereinstellungen → Integrationen nachsehen.

### Einschränkungen

Keine eigene Wartezeit im Befehl hinterlegt.

### Beispiele

`/teamwarn user:Wert`

## Befehl uprank

### Beschreibung

Jemanden im Team befördern: neue Rolle drauf, alte runter.

### Funktionsweise

- Slash: `/uprank`

### Voraussetzungen

- Keine besonderen Voraussetzungen im Quellstand.
- Der Bereich „Team-Update“ ist eingeschaltet.

### Benötigte Berechtigungen

- Du: keine besondere Discord-Berechtigung im Befehl hinterlegt
- Bot: Kanal ansehen und Nachrichten senden

### Einrichtung

Den Bereich richtest du unter Dashboard → Server auswählen → Support & Team → Mehr → Team-Update ein.

### Bedienung

- `user` (Pflicht): Wer befördert wird
- `neue_rolle` (Pflicht): Die Rolle, die er bekommt
- `alte_rolle` (freiwillig): Die Rolle, die entfernt wird (optional)
- `grund` (freiwillig): Warum
- `unterschrift2` (freiwillig): Weitere Unterschrift (optional)
- `unterschrift3` (freiwillig): Weitere Unterschrift (optional)
- `unterschrift4` (freiwillig): Weitere Unterschrift (optional)
- `unterschrift5` (freiwillig): Weitere Unterschrift (optional)

### Dashboard-Navigationspfad

Dashboard → Server auswählen → Support & Team → Mehr → Team-Update

### Häufige Fehler

- Der Bot bittet darum, die Angaben zu prüfen.
- Der Slash-Befehl erscheint nicht.

### Problemlösungen

- Eine Pflichtangabe fehlt oder hat das falsche Format. Beispiel: `/uprank user:Wert neue_rolle:Wert`
- Discord neu laden, „Anwendungsbefehle verwenden“ prüfen und unter Servereinstellungen → Integrationen nachsehen.

### Einschränkungen

Keine eigene Wartezeit im Befehl hinterlegt.

### Beispiele

`/uprank user:Wert neue_rolle:Wert`

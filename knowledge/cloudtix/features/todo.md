<!-- Erzeugt von tools/knowledge/build.py. Nicht von Hand ändern. -->

# To-do

## To-do

### Beschreibung

Wähle den Aufgabenkanal und lege fest, wer Aufgaben verwalten darf.

### Funktionsweise

Aufgaben werden als Karte in einen Kanal gesendet und dort als erledigt markiert.

Erstelle Aufgaben für Abteilungen mit /todo. Stelle Kanal, Embed-Farbe, eigene Aufgabenkarte und automatisches Löschen ein. Ersteller-Rollen dürfen nur Aufgaben für ihre zugeordneten Abteilungen erstellen. Die Abteilung, der Ersteller oder Mitglieder mit Server verwalten können Aufgaben erledigen.

### Voraussetzungen

- CloudTIX ist auf dem Server.
- Du hast Zugriff auf das Dashboard dieses Servers, etwa über „Server verwalten“ oder eine Freigabe.

### Benötigte Berechtigungen

Der Bot nutzt je nach Einstellung diese Discord-Rechte:
- Kanal ansehen
- Nachrichten senden
- Links einbetten
- Nachrichten verwalten

„Administrator“ deckt alle ab. Die Rollenposition zählt trotzdem.

### Einrichtung

1. Support & Team → Mehr → To-do öffnen.
2. Aufgabenkanal wählen und festlegen, wer Aufgaben erstellen darf.
3. Speichern.
4. Mit /todo eine Aufgabe erstellen.

### Bedienung

Zugehörige Befehle: `todo`

### Dashboard-Navigationspfad

Dashboard → Server auswählen → Support & Team → Mehr → To-do

### Häufige Fehler

- Der Bot schreibt nicht in den gewählten Kanal.
- To-do reagiert überhaupt nicht.

### Problemlösungen

- **Der Bot schreibt nicht in den gewählten Kanal.** Öffne die Kanaleinstellungen → Berechtigungen und prüfe für die Bot-Rolle „Kanal ansehen“, „Nachrichten senden“ und „Links einbetten“. Ein rotes X bei einer anderen Rolle des Bots oder in der Kategorie kann das Senden verhindern. Wähle den Kanal danach im Dashboard erneut aus und speichere.
- **To-do reagiert überhaupt nicht.** Prüfe im Dashboard, ob der Bereich eingeschaltet und gespeichert ist. Ein ausgeschalteter Bereich ignoriert Knöpfe, Befehle und Ereignisse.

### Einschränkungen

Im Quellstand ist keine besondere Grenze dokumentiert.

### Beispiele

- /todo

## To-do: Aufgaben

### Anleitung

Im Tab **To-do** verteilst du Aufgaben und verschickst sie als Karte in einen Kanal.

<!-- Erzeugt von tools/knowledge/build.py. Nicht von Hand ändern. -->

# Temporäre Sprachkanäle

## Temporäre Sprachkanäle

### Beschreibung

Eigene Sprachkanäle auf Knopfdruck.

### Funktionsweise

Wer den Lobby-Kanal betritt, bekommt automatisch einen eigenen Sprachkanal. Er verschwindet, sobald er leer ist.

### Voraussetzungen

- CloudTIX ist auf dem Server.
- Du hast Zugriff auf das Dashboard dieses Servers, etwa über „Server verwalten“ oder eine Freigabe.

### Benötigte Berechtigungen

Der Bot nutzt je nach Einstellung diese Discord-Rechte:
- Kanal ansehen
- Nachrichten senden
- Links einbetten
- Kanäle verwalten
- Mitglieder verschieben

„Administrator“ deckt alle ab. Die Rollenposition zählt trotzdem.

### Einrichtung

1. Support & Team → Mehr → Temporäre Sprachkanäle öffnen.
2. Lobby-Kanal, Kategorie und Textkanal für das Bedienfeld wählen.
3. Name und Platzgrenze festlegen.
4. Speichern und das Bedienfeld senden.

### Bedienung

Zugehörige Befehle: `j2creset`, `j2csetup`

### Dashboard-Navigationspfad

Dashboard → Server auswählen → Support & Team → Mehr → Temporäre Sprachkanäle

### Häufige Fehler

- Es entsteht kein eigener Kanal.
- Temporäre Sprachkanäle reagiert überhaupt nicht.

### Problemlösungen

- **Es entsteht kein eigener Kanal.** Der Bot braucht „Kanäle verwalten“, „Mitglieder verschieben“ und „Verbinden“ in der Kategorie.
- **Temporäre Sprachkanäle reagiert überhaupt nicht.** Prüfe im Dashboard, ob der Bereich eingeschaltet und gespeichert ist. Ein ausgeschalteter Bereich ignoriert Knöpfe, Befehle und Ereignisse.

### Einschränkungen

- Platzgrenze 0 bis 99, 0 heißt unbegrenzt.

### Beispiele

- Support & Team → Mehr → Temporäre Sprachkanäle öffnen.

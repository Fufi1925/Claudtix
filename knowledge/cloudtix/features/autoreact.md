<!-- Erzeugt von tools/knowledge/build.py. Nicht von Hand ändern. -->

# Auto-Reaktion

## Auto-Reaktion

### Beschreibung

Wähle die Wörter, auf die der Bot mit einem Emoji reagiert.

### Funktionsweise

Der Bot reagiert mit Emojis, wenn eine Nachricht genau dem Auslöser entspricht. Groß- und Kleinschreibung spielt keine Rolle.

### Voraussetzungen

- CloudTIX ist auf dem Server.
- Du hast Zugriff auf das Dashboard dieses Servers, etwa über „Server verwalten“ oder eine Freigabe.

### Benötigte Berechtigungen

Für die Ansicht reicht der Zugriff auf das Dashboard.

### Einrichtung

1. Community → Mehr → Auto-Reaktion öffnen.
2. Auslösendes Wort und Emojis eintragen.
3. Speichern.

### Bedienung

Zugehörige Befehle: `react`, `react add`, `react list`, `react remove`, `react reset`

### Dashboard-Navigationspfad

Dashboard → Server auswählen → Community → Mehr → Auto-Reaktion

### Häufige Fehler

- Der Bot reagiert nicht.
- Auto-Reaktion reagiert überhaupt nicht.

### Problemlösungen

- **Der Bot reagiert nicht.** Die gesamte Nachricht muss dem Auslöser entsprechen, nicht nur ein Teil. Der Bot braucht „Reaktionen hinzufügen“ und „Nachrichtenverlauf anzeigen“.
- **Auto-Reaktion reagiert überhaupt nicht.** Prüfe im Dashboard, ob der Bereich eingeschaltet und gespeichert ist. Ein ausgeschalteter Bereich ignoriert Knöpfe, Befehle und Ereignisse.

### Einschränkungen

- Bis zu zehn Auslöser mit je bis zu zehn Emojis.

### Beispiele

- Auslöser „hallo“ mit 👋

<!-- Erzeugt von tools/knowledge/build.py. Nicht von Hand ändern. -->

# Auto-Rolle

## Auto-Rolle

### Beschreibung

Wähle die Rollen, die neue Mitglieder beim Beitritt erhalten.

### Funktionsweise

Jedes neue Mitglied bekommt beim Beitritt automatisch die gewählten Rollen. Für Menschen und Bots gibt es getrennte Listen.

### Voraussetzungen

- CloudTIX ist auf dem Server.
- Du hast Zugriff auf das Dashboard dieses Servers, etwa über „Server verwalten“ oder eine Freigabe.

### Benötigte Berechtigungen

Der Bot nutzt je nach Einstellung diese Discord-Rechte:
- Kanal ansehen
- Nachrichten senden
- Links einbetten

„Administrator“ deckt alle ab. Die Rollenposition zählt trotzdem.

### Einrichtung

1. Community → Mehr → Auto-Rolle öffnen.
2. Rollen für Mitglieder und bei Bedarf für Bots auswählen.
3. Speichern.

### Bedienung

Zugehörige Befehle: `autorole`, `autorole bots`, `autorole bots add`, `autorole bots remove`, `autorole config`, `autorole humans`, `autorole humans add`, `autorole humans remove`, `autorole reset`, `autorole reset all`, `autorole reset bots`, `autorole reset humans`

### Dashboard-Navigationspfad

Dashboard → Server auswählen → Community → Mehr → Auto-Rolle

### Häufige Fehler

- Die Rolle wird nicht vergeben oder entfernt.
- Neue Mitglieder bekommen die Rolle erst später.
- Auto-Rolle reagiert überhaupt nicht.

### Problemlösungen

- **Die Rolle wird nicht vergeben oder entfernt.** Öffne in Discord Servereinstellungen → Rollen und ziehe die Bot-Rolle über die Rolle, die der Bot vergeben soll. Prüfe außerdem, ob der Bot „Rollen verwalten“ hat. Rollen, die zu einer Integration gehören, kann niemand vergeben.
- **Neue Mitglieder bekommen die Rolle erst später.** Verlangt dein Server eine Regel-Zustimmung, vergibt Discord Rollen erst nach der Zustimmung.
- **Auto-Rolle reagiert überhaupt nicht.** Prüfe im Dashboard, ob der Bereich eingeschaltet und gespeichert ist. Ein ausgeschalteter Bereich ignoriert Knöpfe, Befehle und Ereignisse.

### Einschränkungen

- Höchstens 10 Rollen je Liste.

### Beispiele

- Community → Mehr → Auto-Rolle öffnen.

## Auto-Rolle: Felder und Grenzwerte

### Felder

- `bots`: vorhandene Rollen
- `humans`: vorhandene Rollen

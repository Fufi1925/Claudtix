<!-- Erzeugt von tools/knowledge/build.py. Nicht von Hand ändern. -->

# Reaktions-Rollen

## Reaktions-Rollen

### Beschreibung

Verknüpfe Emojis mit Rollen, die Mitglieder selbst auswählen können.

### Funktionsweise

Wer auf eine bestimmte Nachricht mit dem eingestellten Emoji reagiert, bekommt die passende Rolle. Der Bot setzt die Reaktion selbst auf die Nachricht.

### Voraussetzungen

- CloudTIX ist auf dem Server.
- Du hast Zugriff auf das Dashboard dieses Servers, etwa über „Server verwalten“ oder eine Freigabe.

### Benötigte Berechtigungen

Der Bot nutzt je nach Einstellung diese Discord-Rechte:
- Kanal ansehen
- Nachrichten senden
- Links einbetten
- Rollen verwalten
- Reaktionen hinzufügen

„Administrator“ deckt alle ab. Die Rollenposition zählt trotzdem.

### Einrichtung

1. In Discord den Entwicklermodus einschalten: Benutzereinstellungen → Erweitert → Entwicklermodus.
2. Rechtsklick auf die Nachricht und „Nachrichten-ID kopieren“.
3. Im Dashboard Community → Mehr → Reaktions-Rollen öffnen.
4. Kanal, Nachrichten-ID, Emoji und Rolle eintragen und hinzufügen.

### Bedienung

Zugehörige Befehle: `createrr`, `dmrr`

### Dashboard-Navigationspfad

Dashboard → Server auswählen → Community → Mehr → Reaktions-Rollen

### Häufige Fehler

- Die Rolle wird nicht vergeben oder entfernt.
- Das Emoji wird nicht angenommen.
- Reaktionen haben plötzlich keine Wirkung mehr.
- Reaktions-Rollen reagiert überhaupt nicht.

### Problemlösungen

- **Die Rolle wird nicht vergeben oder entfernt.** Öffne in Discord Servereinstellungen → Rollen und ziehe die Bot-Rolle über die Rolle, die der Bot vergeben soll. Prüfe außerdem, ob der Bot „Rollen verwalten“ hat. Rollen, die zu einer Integration gehören, kann niemand vergeben.
- **Das Emoji wird nicht angenommen.** Eigene Server-Emojis funktionieren nur von Servern, auf denen der Bot ist.
- **Reaktionen haben plötzlich keine Wirkung mehr.** „Alles überprüfen“ findet gelöschte Nachrichten, fehlende Rollen und entfernte Reaktionen und trägt fehlende Reaktionen nach.
- **Reaktions-Rollen reagiert überhaupt nicht.** Prüfe im Dashboard, ob der Bereich eingeschaltet und gespeichert ist. Ein ausgeschalteter Bereich ignoriert Knöpfe, Befehle und Ereignisse.

### Einschränkungen

Im Quellstand ist keine besondere Grenze dokumentiert.

### Beispiele

- 🎮 auf der Regelnachricht vergibt die Rolle Gamer.

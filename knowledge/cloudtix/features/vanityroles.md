<!-- Erzeugt von tools/knowledge/build.py. Nicht von Hand ändern. -->

# Vanity-Rollen

## Vanity-Rollen

### Beschreibung

Vergib eine Rolle, wenn Mitglieder deinen Server in ihrem Status erwähnen.

### Funktionsweise

Mitglieder, die einen bestimmten Text in ihrem Discord-Status haben, bekommen eine Rolle. Entfernen sie den Text, geht die Rolle wieder weg.

### Voraussetzungen

- CloudTIX ist auf dem Server.
- Du hast Zugriff auf das Dashboard dieses Servers, etwa über „Server verwalten“ oder eine Freigabe.

### Benötigte Berechtigungen

Der Bot nutzt je nach Einstellung diese Discord-Rechte:
- Kanal ansehen
- Nachrichten senden
- Links einbetten
- Rollen verwalten

„Administrator“ deckt alle ab. Die Rollenposition zählt trotzdem.

### Einrichtung

1. Community → Mehr → Vanity-Rollen öffnen.
2. Text im Status und Rolle eintragen.
3. Optional einen Protokoll-Kanal wählen und anlegen.
4. „Abgleichen“ drücken, wenn Mitglieder den Text schon vorher im Status hatten.

### Bedienung

Zugehörige Befehle: `vanity`, `vanity add`, `vanity remove`, `vanity sync`

### Dashboard-Navigationspfad

Dashboard → Server auswählen → Community → Mehr → Vanity-Rollen

### Häufige Fehler

- Die Rolle wird nicht vergeben oder entfernt.
- Jemand hat den Text im Status, bekommt aber keine Rolle.
- Vanity-Rollen reagiert überhaupt nicht.

### Problemlösungen

- **Die Rolle wird nicht vergeben oder entfernt.** Öffne in Discord Servereinstellungen → Rollen und ziehe die Bot-Rolle über die Rolle, die der Bot vergeben soll. Prüfe außerdem, ob der Bot „Rollen verwalten“ hat. Rollen, die zu einer Integration gehören, kann niemand vergeben.
- **Jemand hat den Text im Status, bekommt aber keine Rolle.** Der Bot sieht nur Änderungen. Drücke „Abgleichen“. Offline-Mitglieder haben für den Bot keinen sichtbaren Status.
- **Vanity-Rollen reagiert überhaupt nicht.** Prüfe im Dashboard, ob der Bereich eingeschaltet und gespeichert ist. Ein ausgeschalteter Bereich ignoriert Knöpfe, Befehle und Ereignisse.

### Einschränkungen

Im Quellstand ist keine besondere Grenze dokumentiert.

### Beispiele

- Text „discord.gg/deinserver“ vergibt die Rolle Unterstützer.

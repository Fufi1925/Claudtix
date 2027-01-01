<!-- Erzeugt von tools/knowledge/build.py. Nicht von Hand ändern. -->

# Sprach-Rolle

## Sprach-Rolle

### Beschreibung

Rollen vergeben, solange jemand im Sprachkanal ist.

### Funktionsweise

Wer in einem Sprachkanal sitzt, bekommt eine Rolle und verliert sie beim Verlassen wieder.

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

1. Support & Team → Mehr → Sprach-Rolle öffnen.
2. Rollen wählen und bei Bedarf auf einzelne Kanäle begrenzen.
3. Einschalten und speichern.

### Bedienung

Zugehörige Befehle: `vcrole`, `vcrole add`, `vcrole config`, `vcrole remove`, `vcrole toggle`

### Dashboard-Navigationspfad

Dashboard → Server auswählen → Support & Team → Mehr → Sprach-Rolle

### Häufige Fehler

- Die Rolle wird nicht vergeben oder entfernt.
- Sprach-Rolle reagiert überhaupt nicht.

### Problemlösungen

- **Die Rolle wird nicht vergeben oder entfernt.** Öffne in Discord Servereinstellungen → Rollen und ziehe die Bot-Rolle über die Rolle, die der Bot vergeben soll. Prüfe außerdem, ob der Bot „Rollen verwalten“ hat. Rollen, die zu einer Integration gehören, kann niemand vergeben.
- **Sprach-Rolle reagiert überhaupt nicht.** Prüfe im Dashboard, ob der Bereich eingeschaltet und gespeichert ist. Ein ausgeschalteter Bereich ignoriert Knöpfe, Befehle und Ereignisse.

### Einschränkungen

Im Quellstand ist keine besondere Grenze dokumentiert.

### Beispiele

- Support & Team → Mehr → Sprach-Rolle öffnen.

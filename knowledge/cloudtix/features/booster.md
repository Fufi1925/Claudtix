<!-- Erzeugt von tools/knowledge/build.py. Nicht von Hand ändern. -->

# Booster

## Booster

> **Prüfbedürftig:** Der Quellcode hat sich seit der letzten Prüfung geändert.

### Beschreibung

Lege fest, wie du Mitglieder für Server-Boosts belohnst.

### Funktionsweise

Boostet jemand den Server, sendet der Bot eine Ankündigung und vergibt auf Wunsch Rollen.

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

1. Community → Mehr → Booster öffnen.
2. Kanal und Nachricht festlegen.
3. Optional Belohnungs-Rollen wählen und speichern.
4. Mit „Vorschau senden“ prüfen.

### Bedienung

Zugehörige Befehle: `boost`, `boost autodel`, `boost channel`, `boost channel add`, `boost channel remove`, `boost config`, `boost embed`, `boost image`, `boost message`, `boost ping`, `boost reset`, `boost test`, `boost thumbnail`, `boostrole`, `boostrole add`, `boostrole config`, `boostrole remove`, `boostrole reset`

### Dashboard-Navigationspfad

Dashboard → Server auswählen → Community → Mehr → Booster

### Häufige Fehler

- Die Rolle wird nicht vergeben oder entfernt.
- Der Bot schreibt nicht in den gewählten Kanal.
- Booster reagiert überhaupt nicht.

### Problemlösungen

- **Die Rolle wird nicht vergeben oder entfernt.** Öffne in Discord Servereinstellungen → Rollen und ziehe die Bot-Rolle über die Rolle, die der Bot vergeben soll. Prüfe außerdem, ob der Bot „Rollen verwalten“ hat. Rollen, die zu einer Integration gehören, kann niemand vergeben.
- **Der Bot schreibt nicht in den gewählten Kanal.** Öffne die Kanaleinstellungen → Berechtigungen und prüfe für die Bot-Rolle „Kanal ansehen“, „Nachrichten senden“ und „Links einbetten“. Ein rotes X bei einer anderen Rolle des Bots oder in der Kategorie kann das Senden verhindern. Wähle den Kanal danach im Dashboard erneut aus und speichere.
- **Booster reagiert überhaupt nicht.** Prüfe im Dashboard, ob der Bereich eingeschaltet und gespeichert ist. Ein ausgeschalteter Bereich ignoriert Knöpfe, Befehle und Ereignisse.

### Einschränkungen

Im Quellstand ist keine besondere Grenze dokumentiert.

### Beispiele

- Community → Mehr → Booster öffnen.

<!-- Erzeugt von tools/knowledge/build.py. Nicht von Hand ändern. -->

# Jail

## Jail

### Beschreibung

Beschränke den Serverzugriff einzelner Mitglieder vorübergehend.

### Funktionsweise

Wer eingesperrt wird, verliert alle Rollen und sieht nur noch den Jail-Kanal. Das lässt sich im Gegensatz zu einem Bann rückgängig machen.

### Voraussetzungen

- CloudTIX ist auf dem Server.
- Du hast Zugriff auf das Dashboard dieses Servers, etwa über „Server verwalten“ oder eine Freigabe.

### Benötigte Berechtigungen

Der Bot nutzt je nach Einstellung diese Discord-Rechte:
- Kanal ansehen
- Nachrichten senden
- Links einbetten
- Rollen verwalten
- Kanäle verwalten

„Administrator“ deckt alle ab. Die Rollenposition zählt trotzdem.

### Einrichtung

1. Sicherheit → Mehr → Jail öffnen.
2. „Automatisch einrichten“ wählen oder Jail-Rolle und Jail-Kanal selbst auswählen.
3. Mod-Rolle festlegen, die einsperren darf.
4. Optional einen Protokoll-Kanal wählen und speichern.

### Bedienung

Zugehörige Befehle: `jail`, `jailhistory`, `unjail`

### Dashboard-Navigationspfad

Dashboard → Server auswählen → Sicherheit → Mehr → Jail

### Häufige Fehler

- Eingesperrte sehen noch andere Kanäle.
- Die Rolle wird nicht vergeben oder entfernt.
- Jail reagiert überhaupt nicht.

### Problemlösungen

- **Eingesperrte sehen noch andere Kanäle.** Die Jail-Rolle muss in jedem Kanal gesperrt sein. „Automatisch einrichten“ erledigt das für alle Kanäle. Neue Kanäle danach erneut prüfen.
- **Die Rolle wird nicht vergeben oder entfernt.** Öffne in Discord Servereinstellungen → Rollen und ziehe die Bot-Rolle über die Rolle, die der Bot vergeben soll. Prüfe außerdem, ob der Bot „Rollen verwalten“ hat. Rollen, die zu einer Integration gehören, kann niemand vergeben.
- **Jail reagiert überhaupt nicht.** Prüfe im Dashboard, ob der Bereich eingeschaltet und gespeichert ist. Ein ausgeschalteter Bereich ignoriert Knöpfe, Befehle und Ereignisse.

### Einschränkungen

Im Quellstand ist keine besondere Grenze dokumentiert.

### Beispiele

- >jail @Mitglied Grund

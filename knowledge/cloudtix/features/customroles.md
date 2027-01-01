<!-- Erzeugt von tools/knowledge/build.py. Nicht von Hand ändern. -->

# Eigene Rollen

## Eigene Rollen

### Beschreibung

Erstelle Befehle zum Vergeben und Entfernen von Rollen.

### Funktionsweise

Du legst einen eigenen Befehl an, der einem Mitglied eine bestimmte Rolle gibt oder nimmt.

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

1. Community → Mehr → Eigene Rollen öffnen.
2. Befehlsname und Rolle wählen und „Anlegen“.
3. Unter „Wer darf das benutzen?“ die berechtigte Rolle festlegen.

### Bedienung

Zugehörige Befehle: `setup`, `setup create`, `setup delete`, `setup list`, `setup reqrole`, `setup reset`

### Dashboard-Navigationspfad

Dashboard → Server auswählen → Community → Mehr → Eigene Rollen

### Häufige Fehler

- Die Rolle wird nicht vergeben oder entfernt.
- Teammitglieder können den Befehl nicht benutzen.
- Eigene Rollen reagiert überhaupt nicht.

### Problemlösungen

- **Die Rolle wird nicht vergeben oder entfernt.** Öffne in Discord Servereinstellungen → Rollen und ziehe die Bot-Rolle über die Rolle, die der Bot vergeben soll. Prüfe außerdem, ob der Bot „Rollen verwalten“ hat. Rollen, die zu einer Integration gehören, kann niemand vergeben.
- **Teammitglieder können den Befehl nicht benutzen.** Ohne berechtigte Rolle dürfen nur Admins und der Serverinhaber die Befehle nutzen.
- **Eigene Rollen reagiert überhaupt nicht.** Prüfe im Dashboard, ob der Bereich eingeschaltet und gespeichert ist. Ein ausgeschalteter Bereich ignoriert Knöpfe, Befehle und Ereignisse.

### Einschränkungen

- Namen aus Kleinbuchstaben, Zahlen, - und _. Vorhandene Befehlsnamen werden abgelehnt.

### Beispiele

- Community → Mehr → Eigene Rollen öffnen.

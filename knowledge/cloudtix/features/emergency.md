<!-- Erzeugt von tools/knowledge/build.py. Nicht von Hand ändern. -->

# Notfall

## Notfall

### Beschreibung

Bereite Schutzmaßnahmen vor, die du bei einem Angriff aktivieren kannst.

### Funktionsweise

Der Notfallmodus entzieht gefährliche Rechte vorübergehend in einem Schritt. Der vorherige Stand wird gespeichert und lässt sich wiederherstellen.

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

1. Sicherheit → Mehr → Notfall öffnen.
2. Unter „Berechtigte Konten“ festlegen, wer den Notfall auslösen darf.
3. Im Ernstfall „Notfallmodus aktivieren“ und bestätigen.
4. Danach die Rechte wiederherstellen.

### Bedienung

Zugehörige Befehle: `emergency`, `emergency authorise`, `emergency authorise add`, `emergency authorise list`, `emergency authorise remove`, `emergency disable`, `emergency enable`, `emergency role`, `emergency role add`, `emergency role list`, `emergency role remove`, `emergencyrestore`, `emergencysituation`

### Dashboard-Navigationspfad

Dashboard → Server auswählen → Sicherheit → Mehr → Notfall

### Häufige Fehler

- Die Rolle wird nicht vergeben oder entfernt.
- Notfall reagiert überhaupt nicht.

### Problemlösungen

- **Die Rolle wird nicht vergeben oder entfernt.** Öffne in Discord Servereinstellungen → Rollen und ziehe die Bot-Rolle über die Rolle, die der Bot vergeben soll. Prüfe außerdem, ob der Bot „Rollen verwalten“ hat. Rollen, die zu einer Integration gehören, kann niemand vergeben.
- **Notfall reagiert überhaupt nicht.** Prüfe im Dashboard, ob der Bereich eingeschaltet und gespeichert ist. Ein ausgeschalteter Bereich ignoriert Knöpfe, Befehle und Ereignisse.

### Einschränkungen

- Rollen über der Bot-Rolle kann der Bot nicht ändern.

### Beispiele

- Sicherheit → Mehr → Notfall öffnen.

## Notfall: Notfall, Jail und mehr

### Anleitung

- **Notfall** sperrt den Server in einem Schritt und nimmt die Sperre später zurück.
- **Jail** isoliert ein Mitglied, statt es zu entfernen, siehe unten.
- **Nachtmodus** schließt Kanäle zu festen Zeiten.
- **Einsprüche** nimmt Beschwerden gegen Strafen entgegen.

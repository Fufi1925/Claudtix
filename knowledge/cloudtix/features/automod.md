<!-- Erzeugt von tools/knowledge/build.py. Nicht von Hand ändern. -->

# AutoMod

## AutoMod

> **Prüfbedürftig:** Der Quellcode hat sich seit der letzten Prüfung geändert.

### Beschreibung

Wähle die Filter und lege fest, wie der Bot auf Verstöße reagiert.

### Funktionsweise

AutoMod prüft neue Nachrichten gegen eingeschaltete Regeln: Spam, Großschreibung, Links, Einladungen, Massen-Erwähnungen und Emoji-Fluten. Jede Regel hat eigene Grenzwerte und eine eigene Aktion.

Im AutoMod-Bereich richtest du die angebotenen Moderationsfilter und Ausnahmen ein. Prüfe Aktivierung, Grenzwerte und Aktionen, bevor du speicherst. Teste Regeln anschließend mit Rücksicht auf deine Community.

### Voraussetzungen

- CloudTIX ist auf dem Server.
- Du hast Zugriff auf das Dashboard dieses Servers, etwa über „Server verwalten“ oder eine Freigabe.

### Benötigte Berechtigungen

Der Bot nutzt je nach Einstellung diese Discord-Rechte:
- Kanal ansehen
- Nachrichten senden
- Links einbetten
- Kanäle verwalten
- Mitglieder bannen
- Mitglieder kicken
- Mitglieder im Timeout
- Nachrichten verwalten

„Administrator“ deckt alle ab. Die Rollenposition zählt trotzdem.

### Einrichtung

1. Sicherheit → AutoMod öffnen und „AutoMod aktivieren“.
2. Die gewünschten Regeln einzeln einschalten.
3. In jeder Regel Grenzwerte und Aktion wählen: Nachricht löschen, Verwarnen, Timeout, Kicken oder Bannen.
4. Unter Ausnahmen Rollen und Kanäle festlegen, die nicht geprüft werden.
5. Speichern und mit einem normalen Mitgliedskonto testen.

### Bedienung

Zugehörige Befehle: `automod`, `automod config`, `automod disable`, `automod enable`, `automod ignore`, `automod ignore channel`, `automod ignore reset`, `automod ignore role`, `automod ignore show`, `automod logging`, `automod punishment`, `automod unignore`, `automod unignore channel`, `automod unignore role`

### Dashboard-Navigationspfad

Dashboard → Server auswählen → Sicherheit → AutoMod

### Häufige Fehler

- AutoMod reagiert bei mir nicht.
- AutoMod löscht normale Nachrichten.
- Der Bot löscht nicht oder gibt keinen Timeout.
- AutoMod reagiert überhaupt nicht.

### Problemlösungen

- **AutoMod reagiert bei mir nicht.** Serverinhaber und Mitglieder mit „Administrator“ oder „Nachrichten verwalten“ sind automatisch ausgenommen. Teste mit einem normalen Konto.
- **AutoMod löscht normale Nachrichten.** Lockere die Grenzwerte der Regel oder nimm den Kanal oder die Rolle aus.
- **Der Bot löscht nicht oder gibt keinen Timeout.** Der Bot braucht „Nachrichten verwalten“ und für Strafen „Mitglieder im Timeout“, „Mitglieder kicken“ oder „Mitglieder bannen“. Seine Rolle muss über der des Mitglieds stehen.
- **AutoMod reagiert überhaupt nicht.** Prüfe im Dashboard, ob der Bereich eingeschaltet und gespeichert ist. Ein ausgeschalteter Bereich ignoriert Knöpfe, Befehle und Ereignisse.

### Einschränkungen

- Timeout bis zu 7 Tage.
- Zeitfenster von 2 bis 120 Sekunden.

### Beispiele

- Links nur im Kanal #werbung erlauben: Link-Regel einschalten und #werbung als Ausnahme setzen.

## AutoMod: Automod

> **Prüfbedürftig:** Der Quellcode hat sich seit der letzten Prüfung geändert.

### Anleitung

Filter gegen Spam, Großschreibung, Links, Einladungen, Massen-Erwähnungen und Emoji-Fluten. Jeder Filter hat eigene Einstellungen und Ausnahmen.

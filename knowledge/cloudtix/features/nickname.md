<!-- Erzeugt von tools/knowledge/build.py. Nicht von Hand ändern. -->

# Discord-Nickname

## Discord-Nickname

> **Prüfbedürftig:** Der Quellcode hat sich seit der letzten Prüfung geändert.

### Beschreibung

Lege für jede Rolle einen Zusatz vor oder nach dem Namen fest.

### Funktionsweise

Rollen geben den Aufbau des Spitznamens vor, etwa einen Zusatz vor oder nach dem Namen. Haben Mitglieder mehrere passende Rollen, gewinnt die höchste.

Nickname-Regeln: Rolle und Prefix/Suffix hinzufügen und speichern. Die höchste passende aktivierte Rolle gewinnt; @everyone kann als Grundregel dienen. Übernahme in Discord zeigt den Hintergrundfortschritt mit geändert, unverändert, blockiert und fehlgeschlagen. Erneut anwenden startet neu; Übernahme stoppen hält den Auftrag an. Der Editor bleibt bedienbar. Der Bot benötigt Nicknames verwalten oder Administrator und eine höhere Rolle als die betroffene Person. Discord schützt den tatsächlichen Serverinhaber auch vor Administrator-Bots. Gespeicherte Regeln sind nicht automatisch bereits angewendete Nicknames.

### Voraussetzungen

- CloudTIX ist auf dem Server.
- Du hast Zugriff auf das Dashboard dieses Servers, etwa über „Server verwalten“ oder eine Freigabe.

### Benötigte Berechtigungen

Der Bot nutzt je nach Einstellung diese Discord-Rechte:
- Kanal ansehen
- Nachrichten senden
- Links einbetten
- Mitglieder bannen
- Mitglieder kicken
- Mitglieder im Timeout
- Nachrichten verwalten
- Nicknames verwalten

„Administrator“ deckt alle ab. Die Rollenposition zählt trotzdem.

### Einrichtung

1. Community → Mehr → Discord-Nickname öffnen.
2. Rolle wählen und Zusatz davor oder dahinter eintragen.
3. Speichern.
4. Den Fortschritt unter „Übernahme in Discord“ prüfen.

### Bedienung

Die Bedienung erfolgt im Dashboard.

### Dashboard-Navigationspfad

Dashboard → Server auswählen → Community → Mehr → Discord-Nickname

### Häufige Fehler

- Einzelne Mitglieder werden nicht umbenannt.
- Discord-Nickname reagiert überhaupt nicht.

### Problemlösungen

- **Einzelne Mitglieder werden nicht umbenannt.** Den Serverinhaber und Personen mit gleicher oder höherer Rolle als der Bot kann Discord nicht umbenennen lassen. Der Bot braucht „Nicknames verwalten“.
- **Discord-Nickname reagiert überhaupt nicht.** Prüfe im Dashboard, ob der Bereich eingeschaltet und gespeichert ist. Ein ausgeschalteter Bereich ignoriert Knöpfe, Befehle und Ereignisse.

### Einschränkungen

Im Quellstand ist keine besondere Grenze dokumentiert.

### Beispiele

- Rolle Moderator mit Zusatz „[MOD] “ vor dem Namen.

## Discord-Nickname: Nicknames nach Rolle

> **Prüfbedürftig:** Der Quellcode hat sich seit der letzten Prüfung geändert.

### Anleitung

Unter **Community → Mehr → Discord-Nickname** gibst du Rollen einen festen Aufbau für Spitznamen. Der Bot gleicht bestehende Mitglieder im Hintergrund ab. Serverinhaber und Personen mit gleicher oder höherer Rolle als der Bot kann Discord nicht umbenennen lassen.

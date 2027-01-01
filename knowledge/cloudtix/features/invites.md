<!-- Erzeugt von tools/knowledge/build.py. Nicht von Hand ändern. -->

# Einladungen

## Einladungen

### Beschreibung

Sieh, wer neue Mitglieder eingeladen hat und wie viele geblieben sind.

### Funktionsweise

Die Bestenliste zeigt, wer wie viele Mitglieder eingeladen hat und wie viele geblieben sind.

### Voraussetzungen

- CloudTIX ist auf dem Server.
- Du hast Zugriff auf das Dashboard dieses Servers, etwa über „Server verwalten“ oder eine Freigabe.

### Benötigte Berechtigungen

Der Bot nutzt je nach Einstellung diese Discord-Rechte:
- Kanal ansehen
- Nachrichten senden
- Links einbetten
- Server verwalten

„Administrator“ deckt alle ab. Die Rollenposition zählt trotzdem.

### Einrichtung

1. Allgemein → Mehr → Einladungen öffnen.

### Bedienung

Zugehörige Befehle: `addinvites`, `invitelogging`, `invites`, `invitesleaderboard`, `resetinvites`, `setinvites`

### Dashboard-Navigationspfad

Dashboard → Server auswählen → Allgemein → Mehr → Einladungen

### Häufige Fehler

- Einladungen werden nicht gezählt.
- Einladungen reagiert überhaupt nicht.

### Problemlösungen

- **Einladungen werden nicht gezählt.** Der Bot braucht „Server verwalten“, um Einladungen zu lesen. Beitritte über eine persönliche Server-URL gehören zu keiner Person.
- **Einladungen reagiert überhaupt nicht.** Prüfe im Dashboard, ob der Bereich eingeschaltet und gespeichert ist. Ein ausgeschalteter Bereich ignoriert Knöpfe, Befehle und Ereignisse.

### Einschränkungen

Im Quellstand ist keine besondere Grenze dokumentiert.

### Beispiele

- >invites @Mitglied

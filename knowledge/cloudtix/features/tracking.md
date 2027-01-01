<!-- Erzeugt von tools/knowledge/build.py. Nicht von Hand ändern. -->

# Einladungs-Log

## Einladungs-Log

### Beschreibung

Wähle den Kanal für neue Einladungen und Beitritte.

### Funktionsweise

Der Bot meldet im gewählten Kanal, wer mit wessen Einladung beigetreten ist.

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

1. Allgemein → Mehr → Einladungs-Log öffnen.
2. Kanal wählen und speichern.

### Bedienung

Zugehörige Befehle: `addinvites`, `invitelogging`, `invites`, `invitesleaderboard`, `resetinvites`, `setinvites`

### Dashboard-Navigationspfad

Dashboard → Server auswählen → Allgemein → Mehr → Einladungs-Log

### Häufige Fehler

- Der Bot schreibt nicht in den gewählten Kanal.
- Der Einladende ist unbekannt.
- Einladungs-Log reagiert überhaupt nicht.

### Problemlösungen

- **Der Bot schreibt nicht in den gewählten Kanal.** Öffne die Kanaleinstellungen → Berechtigungen und prüfe für die Bot-Rolle „Kanal ansehen“, „Nachrichten senden“ und „Links einbetten“. Ein rotes X bei einer anderen Rolle des Bots oder in der Kategorie kann das Senden verhindern. Wähle den Kanal danach im Dashboard erneut aus und speichere.
- **Der Einladende ist unbekannt.** Der Bot braucht „Server verwalten“, um Einladungen zu vergleichen.
- **Einladungs-Log reagiert überhaupt nicht.** Prüfe im Dashboard, ob der Bereich eingeschaltet und gespeichert ist. Ein ausgeschalteter Bereich ignoriert Knöpfe, Befehle und Ereignisse.

### Einschränkungen

Im Quellstand ist keine besondere Grenze dokumentiert.

### Beispiele

- Allgemein → Mehr → Einladungs-Log öffnen.

## Einladungs-Log: Felder und Grenzwerte

### Felder

- `channel`: vorhandener Kanal

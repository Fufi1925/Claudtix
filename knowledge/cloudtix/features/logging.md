<!-- Erzeugt von tools/knowledge/build.py. Nicht von Hand ändern. -->

# Protokolle

## Protokolle

### Beschreibung

Wähle die Ereignisse und die Kanäle für deine Protokolle.

### Funktionsweise

Der Bot schreibt Ereignisse wie gelöschte Nachrichten, Beitritte, Moderation und Kanaländerungen in die gewählten Protokollkanäle.

Im Logging-Bereich wählst du die angebotenen Ereignisse und Zielkanäle für Protokolle. Achte auf die Kanalberechtigungen und prüfe, welche Informationen für deine Community sinnvoll sind. Aktiviere Moderation und wähle einen Logkanal für Kick, Bann, Entbannung, Timeout/Mute, Unmute, serverseitiges Voice-Mute/Deafen und Verwarnungen aus Botbefehlen oder Dashboard. Die Components-v2-Einträge zeigen Nutzer, Moderator, Grund, Zeitpunkt und gegebenenfalls Dauer/Ende. Für manuelle Kicks und die Zuordnung externer Aktionen braucht CloudTIX Audit-Log einsehen. Eigene Botaktionen werden erst nach Discord-Bestätigung geloggt, unabhängig davon, ob die DM zugestellt wird. Audit-/Gateway-/HTTP-Dopplungen werden zeitlich abgeglichen. Eigene Mikrofon-Stummschaltung zählt nicht als Moderation. Detailfelder bleiben im vorhandenen Logexport enthalten.

### Voraussetzungen

- CloudTIX ist auf dem Server.
- Du hast Zugriff auf das Dashboard dieses Servers, etwa über „Server verwalten“ oder eine Freigabe.

### Benötigte Berechtigungen

Der Bot nutzt je nach Einstellung diese Discord-Rechte:
- Kanal ansehen
- Nachrichten senden
- Links einbetten
- Kanäle verwalten
- Mitglieder im Timeout
- Nachrichten verwalten
- Audit-Log einsehen

„Administrator“ deckt alle ab. Die Rollenposition zählt trotzdem.

### Einrichtung

1. Statistik & Logs → Protokolle öffnen.
2. Eine Voreinstellung wählen oder einzelne Arten einschalten.
3. Je Bereich einen Kanal wählen.
4. Speichern und den Kanal testen.

### Bedienung

Zugehörige Befehle: `log`, `log config`, `log export`, `log ignore`, `log reset`, `log search`, `log setup`, `log status`, `log test`, `log toggle`

### Dashboard-Navigationspfad

Dashboard → Server auswählen → Statistik & Logs → Protokolle

### Häufige Fehler

- Im Protokoll fehlt, wer etwas getan hat.
- Im Protokoll landet nichts.
- Der Bot schreibt nicht in den gewählten Kanal.
- Protokolle reagiert überhaupt nicht.

### Problemlösungen

- **Im Protokoll fehlt, wer etwas getan hat.** Der Bot braucht „Audit-Log einsehen“.
- **Im Protokoll landet nichts.** Prüfe, ob für den Bereich ein Kanal gewählt ist und die Änderung gespeichert wurde.
- **Der Bot schreibt nicht in den gewählten Kanal.** Öffne die Kanaleinstellungen → Berechtigungen und prüfe für die Bot-Rolle „Kanal ansehen“, „Nachrichten senden“ und „Links einbetten“. Ein rotes X bei einer anderen Rolle des Bots oder in der Kategorie kann das Senden verhindern. Wähle den Kanal danach im Dashboard erneut aus und speichere.
- **Protokolle reagiert überhaupt nicht.** Prüfe im Dashboard, ob der Bereich eingeschaltet und gespeichert ist. Ein ausgeschalteter Bereich ignoriert Knöpfe, Befehle und Ereignisse.

### Einschränkungen

Im Quellstand ist keine besondere Grenze dokumentiert.

### Beispiele

- Statistik & Logs → Protokolle öffnen.

## Protokolle: Protokolle

### Anleitung

Unter **Statistik & Logs → Protokolle** legst du je Bereich einen Kanal fest: Nachrichten, Beitritt und Austritt, Moderation, Sprachkanäle, Kanäle, Rollen, Emojis, Reaktionen und Server. Erfasst werden auch Aktionen, die jemand direkt in Discord ausführt.

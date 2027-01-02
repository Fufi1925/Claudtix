<!-- Erzeugt von tools/knowledge/build.py. Nicht von Hand ändern. -->

# Einladungs-Log

## Einladungs-Log

> **Prüfbedürftig:** Der Quellcode hat sich seit der letzten Prüfung geändert.

### Beschreibung

CloudTIX zeigt bei jedem Beitritt, wer das neue Mitglied eingeladen hat.

### Funktionsweise

Der Bot vergleicht bei jedem Beitritt die Einladungen und meldet im gewählten Kanal, wer eingeladen hat. Ist die Einladung nicht eindeutig, steht dort „Nicht zugeordnet“.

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
2. Unter „Nachricht“ einen Kanal wählen.
3. Text und Banner anpassen und speichern.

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
- **Der Einladende ist unbekannt.** Der Bot braucht „Server verwalten“, um Einladungen zu vergleichen. Kurz nach einem Neustart oder bei mehreren gleichzeitigen Beitritten ist die Einladung ebenfalls nicht eindeutig.
- **Einladungs-Log reagiert überhaupt nicht.** Prüfe im Dashboard, ob der Bereich eingeschaltet und gespeichert ist. Ein ausgeschalteter Bereich ignoriert Knöpfe, Befehle und Ereignisse.

### Einschränkungen

- Eigener Banner bis 3 MB.

### Beispiele

- >invitelogging #kanal

## Einladungs-Log: Einladungs-Log

> **Prüfbedürftig:** Der Quellcode hat sich seit der letzten Prüfung geändert.

### Anleitung

CloudTIX vergleicht bei jedem Beitritt die Einladungen und meldet, wer eingeladen hat.

1. **Dashboard → Einladungs-Log** öffnen, unter **Nachricht** einen Kanal wählen und speichern.
2. Unter **Übersicht** stehen Beitritte, erkannte Einladungen und die Rangliste.

| Anzeige | Bedeutung |
|---|---|
| Einladung erkannt | Genau eine Einladung wurde benutzt |
| Server-URL | Beitritt über die persönliche Adresse des Servers |
| Nicht zugeordnet | Mehrere Einladungen gleichzeitig oder Beitritt kurz nach einem Neustart. CloudTIX rät nicht. |

- **Netto** zählt Mitglieder ohne Ausgetretene, Wiederholungen und markierte Konten.
- Wer vor der Aktualisierung des Bots beigetreten ist, wird beim Verlassen nicht abgezogen.
- **Erweiterte Einstellungen:** Austritte melden, Bots ausblenden, Mindestalter für Konten.

> [!IMPORTANT]
> Der Bot braucht **Server verwalten**, sonst zeigt Discord ihm keine Einladungen.

## Einladungs-Log: Banner der Nachrichten

> **Prüfbedürftig:** Der Quellcode hat sich seit der letzten Prüfung geändert.

### Anleitung

Booster und Einladungs-Log bieten dieselbe Auswahl:

| Auswahl | Ergebnis |
|---|---|
| **CloudTIX-Banner** | Offizieller Banner, Standard bei neuer Einrichtung |
| **Eigener Banner** | Dein Bild: PNG, JPEG, GIF oder WebP bis 3 MB, mindestens 300 × 60 Pixel |
| **Kein Banner** | Nur deine Nachricht |

Nachrichten, die schon vorher eingerichtet waren, bleiben ohne Banner. **Auf Standard zurücksetzen** löscht dein Bild. Ist der Banner unter **Server-Premium** ausgeschaltet, erscheint der CloudTIX-Banner auch hier nicht.

## Einladungs-Log: Felder und Grenzwerte

> **Prüfbedürftig:** Der Quellcode hat sich seit der letzten Prüfung geändert.

### Felder

- `autodel`: Zahl von 0 bis 86400
- `banner`: Auswahl aus cloudtix, custom, none
- `banner_url`: öffentliche https-Adresse
- `channel`: vorhandener Kanal
- `color`: eigener Aufbau, im Dashboard bearbeiten
- `embed`: Schalter an oder aus
- `enabled`: Schalter an oder aus
- `footer`: eigener Aufbau, im Dashboard bearbeiten
- `image`: eigener Aufbau, im Dashboard bearbeiten
- `leave_enabled`: Schalter an oder aus
- `leave_message`: eigener Aufbau, im Dashboard bearbeiten
- `log_bots`: Schalter an oder aus
- `log_unknown`: Schalter an oder aus
- `message`: eigener Aufbau, im Dashboard bearbeiten
- `min_account_days`: Zahl von 0 bis 365
- `ping`: Schalter an oder aus
- `ping_role`: eigener Aufbau, im Dashboard bearbeiten
- `thumbnail`: eigener Aufbau, im Dashboard bearbeiten
- `title`: eigener Aufbau, im Dashboard bearbeiten

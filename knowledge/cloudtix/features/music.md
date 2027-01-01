<!-- Erzeugt von tools/knowledge/build.py. Nicht von Hand ändern. -->

# Musik

## Musik

> **Prüfbedürftig:** Der Quellcode hat sich seit der letzten Prüfung geändert.

### Beschreibung

Wähle den Musikkanal und verwalte Wiedergabe und Playlists.

### Funktionsweise

Der Bot spielt Musik von YouTube und SoundCloud. Bei Spotify-Links liest er Titel und Interpret und sucht eine passende Aufnahme.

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
- Verbinden

„Administrator“ deckt alle ab. Die Rollenposition zählt trotzdem.

### Einrichtung

1. Einen Sprachkanal betreten.
2. >play und den Titel schreiben.
3. Im Dashboard unter Support & Team → Musik Stammkanal, Bibliothek und Autostart einstellen.

### Bedienung

Zugehörige Befehle: `autoplay`, `clearqueue`, `disconnect`, `join`, `loop`, `nowplaying`, `pause`, `play`, `queue`, `replay`, `resume`, `search`, `seek`, `shuffle`, `skip`, `stop`, `volume`

### Dashboard-Navigationspfad

Dashboard → Server auswählen → Support & Team → Musik

### Häufige Fehler

- Der Bot ist im Kanal, aber es kommt kein Ton.
- Ein Titel lässt sich nicht abspielen.
- Musik reagiert überhaupt nicht.

### Problemlösungen

- **Der Bot ist im Kanal, aber es kommt kein Ton.** Prüfe „Verbinden“ und „Sprechen“, teste einen anderen Titel und ob der Bot auf dem Server stummgeschaltet ist. Bleibt es still, ist der Musikserver möglicherweise gestört.
- **Ein Titel lässt sich nicht abspielen.** Er ist gesperrt, entfernt oder nur als Vorschau verfügbar. Der Bot sucht dann eine andere Aufnahme oder sagt Bescheid.
- **Musik reagiert überhaupt nicht.** Prüfe im Dashboard, ob der Bereich eingeschaltet und gespeichert ist. Ein ausgeschalteter Bereich ignoriert Knöpfe, Befehle und Ereignisse.

### Einschränkungen

- Pro Server spielt der Hauptbot in einem Sprachkanal.

### Beispiele

- >play Firework
- >skip
- >queue

## Musik: Musik

> **Prüfbedürftig:** Der Quellcode hat sich seit der letzten Prüfung geändert.

### Anleitung

Spiele Musik im Sprachkanal, mit Player, Warteschlange und gespeicherten Playlists.

## Musik: Loslegen

> **Prüfbedürftig:** Der Quellcode hat sich seit der letzten Prüfung geändert.

### Anleitung

```text
>play Firework
>pause   >resume   >skip   >stop
>queue   >disconnect
```

`>` ist der Standard-Präfix. Hat dein Server einen anderen, nimm diesen.

Den Player steuerst du auch über Knöpfe: Pause, Überspringen, Schleife, Zufall, Autoplay sowie Vor- und Zurückspulen. Im Dashboard verwaltest du Bibliothek, Stammkanal und Autostart.

## Musik: Quellen

> **Prüfbedürftig:** Der Quellcode hat sich seit der letzten Prüfung geändert.

### Anleitung

| Quelle | Hinweis |
|---|---|
| YouTube | Titel, Links und Playlists |
| SoundCloud | Titel und Links |
| Spotify | Der Bot liest Titel und Interpret und sucht eine passende Aufnahme. Gespielt wird nicht direkt von Spotify |

Manche Titel sind gesperrt, entfernt oder nur als Vorschau verfügbar. Dann sucht der Bot nach einer anderen Aufnahme oder sagt Bescheid.

## Musik: Zusätzliche Musikbots

> **Prüfbedürftig:** Der Quellcode hat sich seit der letzten Prüfung geändert.

### Anleitung

Reicht ein Bot nicht, können Owner bis zu **zehn weitere** hinzufügen.

1. Im [Discord Developer Portal](https://discord.com/developers/applications) eine Anwendung erstellen und **Message Content Intent** einschalten.
2. Unter **Admin → Bot & Automationen → Musikbots** den Token eintragen.
3. **Bot einladen** wählen.

Diese Bots hören auf `?play`, `?skip` und so weiter. Pro Sprachkanal arbeitet genau ein Bot, belegte Bots werden nicht abgezogen.

## Musik: Kein Ton?

> **Prüfbedürftig:** Der Quellcode hat sich seit der letzten Prüfung geändert.

### Anleitung

1. Hat der Bot **Verbinden** und **Sprechen** im Kanal?
2. Funktioniert ein anderer Titel?
3.

## Musik: Felder und Grenzwerte

> **Prüfbedürftig:** Der Quellcode hat sich seit der letzten Prüfung geändert.

### Felder

- `ai_music`: Schalter an oder aus
- `autostart`: Schalter an oder aus
- `autostart_playlist`: Zahl von 1 bis 2147483647
- `channel`: vorhandener Kanal
- `idle_seconds`: Zahl von 30 bis 3600
- `progress`: Schalter an oder aus
- `stay_forever`: Schalter an oder aus
- `volume`: Zahl von 1 bis 100

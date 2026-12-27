<p align="center"><img src="../assets/banner/musik.svg" alt="Musik" width="100%"></p>

# Musik

Spiele Musik im Sprachkanal, mit Player, Warteschlange und gespeicherten Playlists.

## Loslegen

```text
>play Firework
>pause   >resume   >skip   >stop
>queue   >disconnect
```

`>` ist der Standard-Präfix. Hat dein Server einen anderen, nimm diesen.

Den Player steuerst du auch über Knöpfe: Pause, Überspringen, Schleife, Zufall, Autoplay sowie Vor- und Zurückspulen. Im Dashboard verwaltest du Bibliothek, Stammkanal und Autostart.

## Quellen

| Quelle | Hinweis |
|---|---|
| YouTube | Titel, Links und Playlists |
| SoundCloud | Titel und Links |
| Spotify | Der Bot liest Titel und Interpret und sucht eine passende Aufnahme. Gespielt wird nicht direkt von Spotify |

Manche Titel sind gesperrt, entfernt oder nur als Vorschau verfügbar. Dann sucht der Bot nach einer anderen Aufnahme oder sagt Bescheid.

## Zusätzliche Musikbots

Reicht ein Bot nicht, können Owner bis zu **zehn weitere** hinzufügen.

1. Im [Discord Developer Portal](https://discord.com/developers/applications) eine Anwendung erstellen und **Message Content Intent** einschalten.
2. Unter **Admin → Bot & Automationen → Musikbots** den Token eintragen.
3. **Bot einladen** wählen.

Diese Bots hören auf `?play`, `?skip` und so weiter. Pro Sprachkanal arbeitet genau ein Bot, belegte Bots werden nicht abgezogen.

## Kein Ton?

1. Hat der Bot **Verbinden** und **Sprechen** im Kanal?
2. Funktioniert ein anderer Titel?
3. Läuft der [Musikserver](../INFYNIX_LAVALINK_SETUP.md)?

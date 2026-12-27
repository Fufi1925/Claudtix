<p align="center"><img src="../../docs/assets/banner/musik.svg" alt="Musik" width="100%"></p>

# SoundCloud-AAC für Lavalink 4.2.2

SoundCloud liefert Titel inzwischen auch als AAC in fragmentiertem MP4. Das mitgelieferte Lavaplayer 2.2.6 kennt dieses Format noch nicht. Dieser Ordner rüstet es nach.

## Bauen und prüfen

Du brauchst Python 3, `patch`, einen Java-17-Compiler und für die Prüfung FFmpeg.

```bash
python lavalink/soundcloud-aac/build.py Lavalink.jar Lavalink-soundcloud-aac.jar --verify
```

Als Eingabe dient die unveränderte `Lavalink.jar` des offiziellen Release 4.2.2. Das Skript prüft alle Prüfsummen, ändert nur die SoundCloud-Klassen und schreibt eine neue Datei.

## Auf Infynix einsetzen

1. Die neue Datei hochladen und ihre Prüfsumme vergleichen.
2. Musikserver stoppen und die alte `Lavalink.jar` sichern.
3. Die neue Datei als `Lavalink.jar` einsetzen und starten.

Zum Zurückwechseln setzt du die gesicherte Datei wieder ein.

## Grenzen

Verschlüsselte Titel und nicht unterstützte Formate werden übersprungen.

## Herkunft und Lizenz

Die Änderung basiert auf [Lavaplayer PR #202](https://github.com/lavalink-devs/lavaplayer/pull/202) und steht unter [Apache 2.0](LICENSE). CloudTIX hat relative Segmentpfade, die Prüfung der Server und den Umgang mit einzelnen Treffern ergänzt.

# SoundCloud-AAC für Lavalink 4.2.2

SoundCloud liefert unverschlüsselte HLS-Titel mit AAC in fragmentiertem MP4.
Der in Lavalink 4.2.2 enthaltene Lavaplayer 2.2.6 kennt dieses Format noch
nicht. Der Backport liest das Initialisierungssegment und dekodiert die
folgenden AAC-Segmente. Er fügt keine Anmeldeparameter an signierte URLs des
SoundCloud-CDN an. Die Suche und die Liste der Likes überspringen Treffer mit
nicht unterstütztem Format. Verschlüsselte Streams werden abgewiesen. Die
bestehende Einstellung zum Filtern von Vorschauen gilt weiter.

Die Änderung basiert auf [Lavaplayer PR #202](https://github.com/lavalink-devs/lavaplayer/pull/202).
Sie steht unter [Apache 2.0](LICENSE) und ergänzt dort die Auflösung relativer Segmentpfade, die Prüfung der
CDN-Hostnamen und die Behandlung einzelner Treffer. Das ist ein von CloudTIX
gebauter Backport. [Lavaplayer Issue #204](https://github.com/lavalink-devs/lavaplayer/issues/204)
beschreibt denselben Fehler. [SoundCloud dokumentiert die Formatumstellung](https://developers.soundcloud.com/blog/api-streaming-urls).

## Bauen und prüfen

Benötigt werden Python 3, `patch` und ein Java-17-kompatibler Compiler. `--verify`
braucht außerdem FFmpeg für einen lokalen Test mit einem synthetischen AAC-Ton.
Den Prüfmodus vor dem Wechsel der Produktionsdatei ausführen.

```sh
python lavalink/soundcloud-aac/build.py Lavalink.jar Lavalink-soundcloud-aac.jar --verify
```

Als Eingabe dient die unveränderte glibc-Datei `Lavalink.jar` aus dem offiziellen
Release 4.2.2. Das Skript prüft den SHA-256-Wert der Eingabe und aller
verwendeten upstream-Quellen. Es schreibt eine neue Datei und ändert darin
nur die betroffenen SoundCloud-Klassen in Lavaplayer 2.2.6.

Auf Infynix die erzeugte Datei separat hochladen und ihre Prüfsumme abgleichen.
Den Musikserver stoppen und die bisherige `Lavalink.jar` für den Rückwechsel
sichern. Die geprüfte Datei als `Lavalink.jar` aktivieren und den Musikserver
starten. Die ursprüngliche Datei kann am selben Pfad wieder eingesetzt werden.
Bot-Konfiguration, Plugin-Passwörter und YouTube-OAuth sind für diesen Wechsel
nicht erforderlich.

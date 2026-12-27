<p align="center"><img src="../docs/assets/banner/lavalink.svg" alt="Lavalink" width="100%"></p>

# Lavalink

Lavalink spielt die Musik ab. Der Bot steuert ihn nur.

## Welche Variante passt?

| | Eigener Server | Im Bot-Container |
|---|---|---|
| Empfohlen für | Dauerbetrieb | Tests und kleine Installationen |
| Profil | `external` | `private` |
| Aufwand | Zweiter Infynix-Server | Einschalten genügt |
| Anleitung | [Musikserver einrichten](../docs/INFYNIX_LAVALINK_SETUP.md) | [Abschnitt dort](../docs/INFYNIX_LAVALINK_SETUP.md#musikserver-im-bot-container) |

Fällt der Musikserver aus, laufen alle anderen Funktionen weiter.

## Konfiguration

`application.yml` in diesem Ordner ist die Vorlage für einen eigenen Server. Das Passwort kommt aus `LAVALINK_SERVER_PASSWORD` und gehört nicht in die Datei.

Zusätzliche [Musikbots](../docs/funktionen/musik.md#zusätzliche-musikbots) nutzen denselben Server. Dafür ist keine zweite Konfiguration nötig.

## „This video requires login“

YouTube lehnt den Zugriff ohne Anmeldung ab. Beim Musikserver im Bot-Container kannst du dich freiwillig anmelden:

1. `CLOUDTIX_YOUTUBE_AUTHORIZE=1` setzen und neu starten.
2. Die angezeigte Google-Adresse öffnen und den Code eingeben.
3. Nach der Bestätigung noch einmal starten und den Wert auf `0` setzen.

Nutze dafür kein Hauptkonto und teile den Code nicht. Gesperrte oder entfernte Videos macht die Anmeldung nicht verfügbar.

## SoundCloud

SoundCloud liefert manche Titel in einem Format, das Lavalink 4.2.2 nicht kennt. Eine geprüfte Anpassung liegt unter [soundcloud-aac](soundcloud-aac/README.md).

## Spotify

Öffentliche Links funktionieren ohne Spotify-Zugang. Der Bot liest Titel und Interpret und sucht eine passende Aufnahme.

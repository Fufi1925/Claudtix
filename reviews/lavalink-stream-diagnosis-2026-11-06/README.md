# Eigener Lavalink: echter Stream-Abruf statt bloßer Titelsuche

Ausgangsstand des Bots: `4361a29e`. Der YouTube-Link wird damit als genau das
angeforderte Video erkannt, die Wiedergabe scheitert weiterhin. Keine weitere
Bot-Startdatei wurde für diese Diagnose erzeugt. Keine Konfiguration auf dem
Infynix-Host verändert.

## Tatsächlich am eigenen Infynix-Node geprüft

Authentifizierte Abfrage von `/v4/info`: Lavalink 4.2.2, einziges Plugin
`youtube-plugin` mit Version `b33460b38ad13b5cd07da75e46444397cf0ea2df`.
Spotify ist nicht in den registrierten Source-Managern vorhanden.

Echte Audioabrufe über den offiziellen Plugin-Endpunkt `/youtube/stream/`:

| Titel-ID | Client | Ergebnis |
| --- | --- | --- |
| `QGJuMBdaqIw` – offizielles Firework-Video | automatisch | HTTP 500, ScriptExtractionException |
| `QGJuMBdaqIw` | TVHTML5 | HTTP 500, ScriptExtractionException |
| `M51-spaR4qk` – Albumversion | TVHTML5 | HTTP 500, ScriptExtractionException |

Alle drei Antworten nennen denselben konkreten Fehler:

```text
Must find sig function from script:
/s/player/a5c2aafe/player_embed.vflset/de_DE/base.js
```

Das belegt einen Fehler im lokalen YouTube-Signaturparser. Die vorher bereits
bestätigte OAuth-Erneuerung und die erfolgreiche Metadatensuche reichen für
diesen Schritt nicht aus. Es wurden keine Audio-Bytes empfangen und kein Ton
in Discord gesendet.

## Cipher-Dienst separat geprüft

Der von der offiziellen youtube-source-Dokumentation unterstützte Dienst
`https://cipher.kikkia.dev/` beantwortet `/get_sts` für genau die angegebene
Player-Skript-URL mit HTTP 200 und `sts=20760`. Auch `/resolve_url` wurde mit
dieser Skript-URL und einer ausdrücklich synthetischen Signatur getestet:
HTTP 200 und eine aufgelöste synthetische URL. Dieser zweite Test ist kein
Nachweis für echte Audioausgabe. Kein Google-Token und kein privates
Lavalink-Passwort wurde an den Cipher-Dienst übergeben.

Für den nächsten Test am eigenen Node muss der Betreiber `remoteCipher` unter
dem bestehenden `plugins.youtube` ergänzen und den Musikserver neu starten.
Die Lavalink-API bietet keinen Dateieditor für seine `application.yml`.
Der Nutzer wurde um diese Änderung gebeten; eine Bestätigung liegt bei
Erstellung dieses Berichts nicht vor. Daher gibt es noch keinen erfolgreichen
Stream-Abruf nach dieser Änderung und keine bestätigte Discord-Wiedergabe.

## Spotify-Plugin: geprüfte Kompatibilität und Grenze

LavaSrc 4.8.3 aus dem offiziellen Maven-Repository heruntergeladen und seinen
SHA256 gegen die veröffentlichte Prüfsumme geprüft:
`4ec389bdae64fd381ee62fcdb902e15d9402823b1ad0b982bd5633619a07c1b3`.

Lavalink 4.2.2 tatsächlich lokal mit beiden vorinstallierten Plugins gestartet.
Die authentifizierte `/v4/info`-Antwort nennt `lavasrc-plugin` 4.8.3 sowie den
oben genannten YouTube-Snapshot und registriert `spotify` und `youtube`.
Lokaler Test: synthetisches Passwort, OAuth deaktiviert, keine echten
Discord-Zugangsdaten; Java-Prozess anschließend beendet.

Ein zusätzlicher nativer Spotify-Link-Test ohne Spotify-App-Zugang scheiterte
im lokalen Test an `Network is unreachable` beim Abruf des anonymen Spotify-
Secrets. Daraus wird weder funktionierende Spotify-Wiedergabe noch ein
nachgewiesener Zugangsdatenfehler auf dem Infynix-Host abgeleitet. Für `spsearch`
verlangt die offizielle LavaSrc-Konfiguration Client-ID und Client-Secret einer
Spotify-App. LavaSrc liest Spotify-Metadaten und ordnet eine Audioquelle zu;
es ersetzt keinen funktionierenden YouTube-Stream.

Ein beabsichtigter direkter Vergleichsabruf bei den früheren öffentlichen
Lavalink-Diensten wurde durch den automatischen Freigabecheck blockiert und
nicht ausgeführt. Alle hier als live bezeichneten Lavalink-Tests beziehen sich
auf den eigenen Infynix-Node. Die Cipher-Tests verwenden öffentliche
Player-Skript-Daten beziehungsweise synthetische Signaturen.

## Offizielle Quellen

- [youtube-source: Remote Cipher](https://github.com/lavalink-devs/youtube-source#using-a-remote-cipher-server)
- [yt-cipher: Dienst und Selbsthosting](https://github.com/kikkia/yt-cipher)
- [LavaSrc 4.8.3: Installation und Spotify-Konfiguration](https://github.com/topi314/LavaSrc/tree/4.8.3#lavalink-usage)

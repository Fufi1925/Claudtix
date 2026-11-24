# Musikbot auf Infynix reparieren

Im vorliegenden Log startet Lavalink 4.2.2 und akzeptiert die Wavelink-Verbindung. Die Störung tritt danach beim Laden des Audiostreams auf. Die Meldung zur Anmeldung stammt vom Bot und ersetzt nicht die detaillierte Lavalink-Ausnahme beim konkreten Wiedergabeversuch.

1. Widerrufe den im Log sichtbaren YouTube-Refresh-Token beim verbundenen Google-Konto. Setze außerdem ein neues Lavalink-Passwort. Trage es auf dem Musikserver als `LAVALINK_SERVER_PASSWORD` und beim Bot als `LAVALINK_PASSWORD` ein. Falls dein Infynix-Panel auf dem Musikserver keine eigenen Variablen unterstützt, ersetze den Passwort-Platzhalter privat in der Datei. Bei `LAVALINK_FALLBACK_NODES` aktualisiere das Passwort nur für Einträge, die denselben Node verwenden.
2. Sichere die alte `application.yml` privat. Lade `application.infynix.yml` als `/home/container/application.yml` auf den **Musikserver** hoch. Lass dort Port 40277 aktiv, sofern das weiterhin die zugewiesene Portnummer ist. Die Vorlage aktiviert SoundCloud als zweite Quelle und unterdrückt die Debug-Ausgabe, die den Token enthielt. Sie verwendet den im Log erfolgreich geladenen YouTube-Snapshot. Entferne doppelte ältere YouTube-Plugin-JARs aus dem Plugin-Ordner, falls du welche manuell hochgeladen hast.
3. Starte den Musikserver und warte auf `Lavalink is ready to accept connections`. Lade auf dem **Botserver** die aktualisierte `start.py` hoch und starte auch ihn neu. Ob die Anmeldung beim Musikserver klappt, siehst du an `Connection successfully established from Wavelink`.
4. Teste im Sprachkanal mit deinem üblichen `play`-Befehl zuerst einen direkt abspielbaren Audio-Link, den du verwenden darfst. Teste dann einen SoundCloud-Link und anschließend einen öffentlichen YouTube-Titel. Lass jeden Titel einige Sekunden spielen. Suche und Warteschlange allein bestätigen noch keine Audioausgabe.
5. Falls nur YouTube scheitert, sind die ersten Fehlerzeilen von Lavalink **direkt nach dem Abspielversuch** entscheidend. Im Bot-Log wird jetzt zwischen `login_required`, `rate_limit` und erkannten `cipher_failure`-Meldungen unterschieden. Entferne Zugangsdaten und signierte URLs vor dem Teilen. Falls du bewusst eine autorisierte Anmeldung verwendest, setze nach dem Widerruf einen neu erstellten Token privat über `LAVALINK_YOUTUBE_REFRESH_TOKEN` und aktiviere `LAVALINK_YOUTUBE_OAUTH_ENABLED=true`. Ein erfolgreicher Token-Refresh beim Start garantiert keine Wiedergabe.

Die Vorlage ist für den separaten Infynix-Musikserver. Der Bot-Fix betrifft die Wiedergabe und die vorübergehende Sperre bei HTTP 429. Für den dadurch sichtbaren YouTube- oder SoundCloud-Anbieterfehler bleibt ein Live-Test erforderlich.

## Wenn ein Titel gefunden wird, aber beide Quellen scheitern

`AllClientsFailedException` mit `Video unavailable` und einzelnen
Anmeldefehlern bedeutet, dass Lavalink für diese Video-ID keinen Stream
bekommen hat. Bei einer Titelsuche prüft der Bot einmalig ein anderes
YouTube-Video mit passendem Titel, Künstler und Länge. Der normale
SoundCloud-Fallback bleibt verfügbar. Ein direkt eingegebener YouTube-Link
löst keine Suche nach einem weiteren YouTube-Video aus.

`Did not detect any supported formats` kommt aus dem SoundCloud-Decoder
von LavaPlayer. Der Wortlaut ist im [Upstream-Issue 204](https://github.com/lavalink-devs/lavaplayer/issues/204)
dokumentiert. In LavaPlayer 2.2.7 ist die betroffene Formatauswahl gegenüber
2.2.6 unverändert. Die aktivierte SoundCloud-Suche allein behebt diesen
Fehler daher nicht. Ein direkter HTTP-Audio-Link eignet sich als unabhängiger
Test der Discord-Audioausgabe.

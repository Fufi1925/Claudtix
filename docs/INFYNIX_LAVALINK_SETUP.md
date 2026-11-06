# CloudTIX: separater Lavalink bei Infynix

Stand der Quellenprüfung: 05.11.2026. Branch `kostenlos`; Ausgangsstand
`99425e144c9ef9f2bd837e4db074f7bf2a4588d6`, lokaler Sicherungsbranch
`backup/kostenlos-before-infynix-lavalink-2026-11-05`.

## Was geändert wurde

Bisher konnten zeitlich abgelaufene Verbindungsversuche weiterlaufen. Eine
Gesundheitsprüfung konnte für jeden ausgefallenen Node den gesamten Pool erneut
verbinden. Zusätzlich konnte die Wavelink-3.5.2-Empfangsaufgabe bei CLOSE/ERROR
enden, ohne den Node-Status zu korrigieren. Das reproduziert der lokale
Protokolltest; der Supervisor prüft deshalb auch Socket und Empfangsaufgabe.
Play, Auswahlmenü, Join und Dashboard hatten getrennte Voice-Joins.
Externe HTTP-Ports wurden selbst bei `LAVALINK_SECURE=false` abgelehnt. Der
Startup-Standard wählte öffentliche Server; alternativ konnte automatisch eine
lokale Java-Laufzeit starten. Das war keine verlässliche eigene Serveranbindung.

Jetzt gibt es einen Supervisor, pro Node einen begrenzten Versuch, 15 Sekunden
Handshake-Budget einschließlich API-Probe und Ready-Bestätigung, zusätzlich
höchstens drei Sekunden für den Abbruch eines alten WebSockets, Transport-Timeout
10 Sekunden/Connect 5 Sekunden, einen nativen Wavelink-Wiederholungsversuch ohne
Retry-Schleife und Backoff mit Jitter (5/10/20/40 Sekunden; nach fünf Fehlschlägen
300 Sekunden Pause). Falsches Passwort und fehlende v4-API sperren weitere
Supervisor-Versuche bis zum Neustart mit korrigierten Werten. Es werden keine
Passwörter, Spotify-Tokens oder Endpunkt-URLs protokolliert.

Alle Voice-Joins verwenden dasselbe Schloss pro Guild, bestehende Support-Voice-
Clients bleiben geschützt. Session-Resuming bleibt zuerst aktiv (60 Sekunden
serverseitig). Nach 12 Sekunden darf ein **selbst konfigurierter** verbundener
Ersatznode übernehmen. Ein neuer Serverprozess benötigt gegebenenfalls einen
neuen Voice-Player; Queue, Titel, Position, Pause und Lautstärke werden innerhalb
des laufenden Bots erhalten. Eine Unterbrechung ist möglich. Nicht erfolgreich
wiederhergestellte Queues bleiben im Bot-Speicher bis zur nächsten Node-Verbindung;
das ist keine dauerhafte Speicherung über einen Bot-Neustart.

Die Prefix-Befehle bleiben erhalten (`>play`, `>skip`, `>stop`, `>pause`,
`>resume`, `>disconnect`, usw.; individuell eingestellte Prefixe gelten weiterhin).
Es werden keine bestehenden Slash-Befehle entfernt oder neue `/play` erfunden.

## 1. Separaten Server anlegen

1. In Infynix einen **zweiten** Server mit der Lavalink-Vorlage erstellen.
   Der Main-Bot bleibt auf seinem Python-Server. Keine Panel-Datei überschreiben.
2. Im Startlog und bei der Image-/Egg-Auswahl prüfen: **Lavalink v4**,
   Java mindestens **17**, passend zum Egg. Aktuell geprüfte offizielle Releases:
   Lavalink **4.2.2**, LavaSrc **4.8.3**, Wavelink **3.5.2** (Python >=3.10;
   discord.py >=2.7). Das sind Referenzstände, keine Behauptung über dein Egg.
   Das Bot-Requirement verlangt Wavelink >=3.5.2,<4; Switch-Node-API seit 3.5.
3. Im Bereich **Network/Netzwerk** die öffentliche Adresse und den zugewiesenen
   Port ablesen. SFTP-Port und Python-API-Port sind dafür ungeeignet.
4. In Startup/Einstellungen das Lavalink-Serverpasswort ermitteln oder neu setzen.
   Empfohlen: mindestens 32 zufällige Zeichen. Genau denselben Wert beim Bot
   eintragen. Keine Passwörter an GitHub oder in den Chat senden.
5. Prüfen, ob das Egg diesen Port als HTTP/WS oder HTTPS/WSS bereitstellt.
   Eine Domain allein bedeutet nicht TLS. Bei TLS muss das Zertifikat zur Domain
   passen und öffentlich vertrauenswürdig sein. Zertifikatsprüfung bleibt aktiv.
6. Falls bearbeitbar: `server.address: 0.0.0.0`, `server.port` = zugewiesener Port,
   `lavalink.server.password` = passendes Passwort. Nur die vom Egg vorgesehenen
   Variablen/Dateien benutzen; Egg kann application.yml beim Start neu erzeugen.
7. Firewall/Allocation muss eingehendes TCP vom Main-Bot erlauben; Lavalink braucht
   ausgehendes HTTPS zu seinen erlaubten Audioquellen und die Discord-Voice-
   Verbindung. Main-Bot braucht ausgehendes TCP zum Lavalink-Port. Keine fremden
   öffentlichen Nodes als vermeintliche Backups einsetzen.

## 2. Beim Main-Bot eintragen

In dessen bestehender `.env` (oder den bestehenden Startup-Umgebungsvariablen):

```dotenv
CLOUDTIX_LAVALINK_PROFILE=external
CLOUDTIX_LOCAL_LAVALINK=false
LAVALINK_HOST=DEINE_LAVALINK_ADRESSE
LAVALINK_PORT=DEIN_LAVALINK_PORT
LAVALINK_PASSWORD=DEIN_LAVALINK_PASSWORT
LAVALINK_SECURE=false
LAVALINK_NODE_ID=infynix-primary
```

`false` ist hier ein Beispiel für einen **HTTP/WS**-Port. Bei **HTTPS/WSS** `true`.
HOST kann eine nackte Domain oder HTTP(S)-Origin ohne Pfad/Zugangsdaten sein.
Scheme und SECURE müssen übereinstimmen; doppelte Ports dürfen sich nicht
widersprechen. Bei unverschlüsseltem HTTP wird das Passwort unverschlüsselt
übertragen: nach Möglichkeit TLS oder ein privates Netz des Hosters einsetzen.
Es wird niemals stillschweigend auf HTTP gewechselt.

Leerer HOST startet weder einen öffentlichen noch einen lokalen Ersatzserver.
Das alte `legacy`-Profil behält nur die direkte Node-Track-Verarbeitung für eine
bewusst vorhandene kompatible Konfiguration; es enthält keine Standardhosts mehr.
Für diesen separaten Server **external** verwenden. Alte explizite lokale
Installationen können ausdrücklich `CLOUDTIX_LAVALINK_PROFILE=private` und
`CLOUDTIX_LOCAL_LAVALINK=true` verwenden. `external` startet auch bei einem alten
LOCAL=true keinen zweiten Musikserver. Die lokale Variante ist
hier nicht vorgesehen. `LAVALINK_ALLOW_INSECURE_PRIVATE` ist nicht mehr erforderlich.

Optionaler **eigener** Backup-Server, auf einer einzigen .env-Zeile:

```dotenv
LAVALINK_FALLBACK_NODES='[{"id":"own-backup","host":"backup.example.com","port":443,"password":"REPLACE_WITH_OWN_PASSWORD","secure":true}]'
```

Maximal drei Ersatznodes; IDs und Adressen müssen eindeutig sein. Jeder hat sein
eigenes Passwort, das niemals an andere Nodes weitergereicht wird.

## 3. Spotify und Audioquellen

**Spotify-Premium ist nicht erforderlich.** Spotify liefert Metadaten; die
Wiedergabe muss von einer konfigurierten zulässigen Audioquelle kommen. Ein
Spotify-Track oder eine Vorschau ist kein vollständiger Spotify-Audiostream.
YouTube kann auf Rechenzentrums-IP-Adressen eine Anmeldung verlangen. Mehr RAM,
ein größeres JAR oder Spotify-Zugangsdaten beheben diese Quellsperre nicht.
Keine Login-Sperren umgehen und keine fremden Cookies/Tokens verwenden.

Ohne App-Zugangsdaten bleibt die bestehende öffentliche Embed-Auflösung für
Spotify-Links verfügbar. Sie kann gekürzt sein und ist keine Garantie für jede
öffentliche Playlist oder vollständige Pagination. Keine privaten Listen abrufen.

Optional für offizielle Suche und paginierte Metadaten:

```dotenv
SPOTIFY_CLIENT_ID=DEINE_SPOTIFY_APP_ID
SPOTIFY_CLIENT_SECRET=DEIN_SPOTIFY_APP_SECRET
```

Diese **App**-Werte stammen aus dem Spotify Developer Dashboard. Es wird der
Client-Credentials-Grant ohne persönliche User-Scopes verwendet. Verfügbarkeit,
Entwicklerzugang und aktuelle Spotify-App-Beschränkungen gelten weiterhin. Keine
Pflicht zu einem kostenpflichtigen Dienst eingeführt. Ohne zugängliche Spotify-
App bleiben öffentliche Link-Auflösung und die direkte Lavalink-Suche nutzbar.

Bei gesetzten Werten wird vor einer Textsuche zuerst Spotify abgefragt und dann
eine passende vollständige Aufnahme über Lavalink gesucht. Fällt die optionale
Spotify-Suche aus, darf die normale Audio-Suche weiterlaufen. Bei expliziten
Spotify-Links werden ungültige App-Zugänge, fehlende Freigabe, leere Listen und
429 verständlich unterschieden. Reihenfolge bleibt erhalten, Album-/Playlist-
Seiten werden begrenzt nachgeladen. Tokens nur im RAM, fünfminütiger
Metadaten-/Suchcache mit jeweils maximal 128 Einträgen; keine Token-Datenbank.

### LavaSrc im Egg prüfen

LavaSrc ist **optional**. Der Bot besitzt einen eigenen offiziellen Metadaten-
Fallback und verlangt daher keine ungeprüfte Plugin-Installation. Vor Installation
`/v4/info` prüfen: Version, `plugins`, `sourceManagers` und Startlog. Die aktuellen
Upstream-Dokumente nennen für LavaSrc 4.x Lavalink >=4. Plugin und Audioquellen
müssen zusätzlich mit der konkreten Lavalink-/Lavaplayer-Version des Eggs passen.
Nach Installation Startlog auf fehlende Klassen/Abhängigkeiten prüfen.

Falls Egg und Betreiber eigene Plugins erlauben, nur die passende freigegebene
Release-Version aus dem offiziellen Projekt installieren. Beispiel für den
**zusätzlichen Abschnitt**, keinesfalls eine komplette Egg-Konfiguration:

```yaml
lavalink:
  plugins:
    - dependency: "com.github.topi314.lavasrc:lavasrc-plugin:4.8.3"
      repository: "https://maven.lavalink.dev/releases"
      snapshot: false
plugins:
  lavasrc:
    sources:
      spotify: true
    spotify:
      clientId: "${SPOTIFY_CLIENT_ID}"
      clientSecret: "${SPOTIFY_CLIENT_SECRET}"
```

Abschnitte mit vorhandenen Werten zusammenführen, keine doppelten YAML-Schlüssel.
Mirroring-Provider müssen bewusst zu den **installierten und erlaubten** Quellen
passen; es gibt keinen universellen funktionierenden Gratis-Provider. LavaSrc
allein umgeht keine Quell-Anmeldung. Bei `external` erfolgt Spotify-Metadaten-
Auflösung im Bot; direkt über den Node nur bei ausdrücklich gewähltem `legacy`
und vorhandener funktionierender Spotify-Quelle. Die Probe bestätigt Plugin-
Metadaten, ersetzt keinen echten Lade-/Audiotest.

## 4. Ressourcen und Limits

```dotenv
MUSIC_SEARCH_CONCURRENCY=2
MUSIC_MAX_PLAYLIST_TRACKS=200
MUSIC_MAX_QUEUE_TRACKS=500
MUSIC_MAX_STREAMS_PER_NODE=0
```

Grenzen: Suche 1–8, Playlist 1–1000, Queue 1–2000, Streams 0–200 (0 = keine feste
Zusatzgrenze). Gleichzeitige Player-Neuanlagen reservieren Slots atomar pro Node.
Spotify-Audioauflösung ist pro Guild geordnet und läuft nur schrittweise statt
für tausende Titel parallel. Ein Fehler darf keine Playlist durchrattern lassen.
Stop/Clear invalidieren laufende Loader; vorhandene Queues anderer Guilds bleiben
unangetastet. Ein Dashboard-Playliststart prüft höchstens die ersten zehn Kandidaten innerhalb
von 45 Sekunden. Erst ein bestätigter Start ersetzt die bisherige Warteschlange.
Spotify- und gespeicherte Playlist-Imports haben 180 Sekunden Zeitbudget. Bei langsamen Quellen
können deshalb weniger als das konfigurierte Titellimit geladen werden.

Beim Egg sollte `lavalink.server.playerUpdateInterval` bei den üblichen fünf
Sekunden bleiben: der Bot bestätigt Wiedergabe anhand tatsächlicher
Positionsmeldungen innerhalb von zwölf Sekunden.

2 GB RAM, 0,35 vCores und 20 GB Disk sagen nichts über eine garantierte Zahl an
Streams. Keinen zweiten Audio-Prozess im Main-Bot starten. Wenn das Egg JVM-
Optionen erlaubt: beispielsweise `-Xms128m -Xmx768m`, übrigen Container-Speicher
für JVM/native Bibliotheken lassen und messen. Nicht den gesamten RAM als Heap
setzen. Die vorhandenen Wavelink-Stats warnen ab 85 % reservierbarem Heap oder
80 % gemeldeter Lavalink-CPU; maximal alle fünf Minuten. Mehrere Nodes: die
Wavelink-3.5.2-Stats-Nachricht nennt keinen Node, daher ausdrücklich
`node=unattributed`, statt falsche Zuordnung. CPU-Werte nicht als präzise
Messung der Infynix-cgroup-Grenze interpretieren.

## 5. Verifizieren und starten

1. Lavalink starten und seinen wirklichen Versions-/Java-/Plugin-Stand ablesen.
2. Im Main-Projekt mit den gesetzten Variablen ausführen:
   `python tools/lavalink_check.py`. Das prüft v4-REST/Authentifizierung/TLS mit
   festen Timeouts und gibt nur gefilterte Metadaten aus. Kein Discord-Login.
3. Die neue bereitgestellte Main-`start.py` nach `/home/container/start.py`
   hochladen, `MAIN_FILE=start.py` beibehalten und den Main-Bot neu starten.
   Die alte gepinnte Datei lädt diese Änderungen nicht durch bloßen Neustart.
   Bestehende `.env`, Sicherheitssecrets, Datenbanken und TLS-Dateien erhalten.
4. Log: `event=node_connected node=infynix-primary`. Dann in einem eigenen
   Test-Voice-Kanal: `>play <Titel>`, Pause/Resume, Skip, Queue, Stop/Disconnect;
   danach einen öffentlichen Spotify-Track, ein Album und eine Playlist testen.
5. Node stoppen/neu starten: übrige Bot-Funktionen müssen verfügbar bleiben,
   Queue darf nicht titelweise durchlaufen. Optional den selbst konfigurierten
   Backup-Node und voneinander getrennte Guild-Queues prüfen.

Fehler: `wrong_password` → Passwörter vergleichen; `v4_api_missing` → Version,
Port, Reverse-Proxy-Pfad prüfen; `tls_mismatch`/TLS-Exception → Scheme/Port/
Zertifikat; `TimeoutError`/Connector → Allocation/Firewall/Erreichbarkeit.
`sourceManagers` ohne geeignete Quellen kann trotz erfolgreicher Node-Verbindung
keinen Ton liefern. Keine Geheimnisse aus Logs oder Dateien veröffentlichen.

## Quellen und Abnahmegrenze

Am 05.11.2026 per HTTPS abgerufen: [Lavalink Voraussetzungen](https://github.com/lavalink-devs/Lavalink#requirements),
[Lavalink Release 4.2.2](https://github.com/lavalink-devs/Lavalink/releases/tag/4.2.2),
[LavaSrc Installation und Mirroring](https://github.com/topi314/LavaSrc#lavalink-usage),
[LavaSrc Release 4.8.3](https://github.com/topi314/LavaSrc/releases/tag/4.8.3),
[Wavelink PyPI](https://pypi.org/project/wavelink/),
[Spotify Client Credentials](https://developer.spotify.com/documentation/web-api/tutorials/client-credentials-flow).
Die installierten Wavelink-3.5.2-Signaturen und Reconnect-/Switch-Node-
Implementierungen wurden zusätzlich geprüft. Ein hängen gebliebenes Ready nach
einem nativen Reconnect erhält ebenfalls ein Zeitlimit. Die dünne Runtime-Adapterklasse
kapselt die Wavelink-internen `_connect`/Websocket-Cleanup-Aufrufe; bei einem
Bibliothekswechsel müssen die Mock-/lokalen Protokolltests erneut laufen.

**Bei Erstellung dieser Anleitung noch nicht live verifiziert:** konkrete Infynix-Egg-/Java-/Lavalink-Version,
Plugin-Installierbarkeit, Host/Port/Passwort/TLS, Netzfreigaben, Spotify-App-Zugriff
und echte Discord-Audioausgabe. Ohne diese Angaben wurden keine Infynix-Panel-
Änderungen und keine echten Discord-/Spotify-/Lavalink-Audiotests durchgeführt.

## Ergänzung: YouTube-Videolinks am 05.11.2026

Inzwischen wurden am eigenen Infynix-Node Lavalink 4.2.2 und der offizielle
YouTube-Snapshot `b33460b38ad13b5cd07da75e46444397cf0ea2df` über authentifizierte,
lesende REST-Abfragen bestätigt. Dieser Snapshot enthält die offizielle
[TV-Client-Korrektur](https://github.com/lavalink-devs/youtube-source/commit/b33460b38ad13b5cd07da75e46444397cf0ea2df)
für „The page needs to be reloaded“. Er ist kein stabiles Release.
Der Node meldet eine erfolgreiche Erneuerung seines YouTube-Zugriffstokens.
Eine erneute Anmeldung behebt daher nicht automatisch jeden Ladefehler.

Der direkte Aufruf eines öffentlichen Videolinks scheiterte weiterhin bei den
Metadaten; `ytsearch:` mit exakt seiner Video-ID lieferte dasselbe Video.
Der gemeinsame Suchhelfer versucht deshalb bei einem Ladefehler oder leerem
Ergebnis eines einzelnen YouTube-Videolinks genau eine solche zusätzliche Suche
auf demselben Node. Er akzeptiert ausschließlich dieselbe Video-ID von YouTube.
Eine andere Aufnahme oder Albumversion ersetzt den Link nicht. Playlistlinks
und HTTP-/Authentifizierungsfehler verwenden diese Wiederholung nicht.
Beide Versuche teilen sich das bisherige zwölfsekündige Suchlimit.

Dafür die neue Main-`start.py` hochladen und den Main-Bot neu starten. Bestehende
Musikserver-Konfiguration und Anmeldung beibehalten. Die Änderung betrifft die
Metadatenauflösung; die eigentliche Audiowiedergabe bleibt den normalen
Zugriffs- und Verfügbarkeitsprüfungen des Nodes unterworfen. Echte
Discord-Audioausgabe und Spotify-App-Zugriff sind damit noch nicht bestätigt.
Die getestete SoundCloud-Ersatzsuche scheiterte ebenfalls; sie ist keine
nachgewiesen funktionierende Alternative.

## Ergänzung: echter Streamtest am 06.11.2026

Der anschließende authentifizierte Abruf von `/youtube/stream/QGJuMBdaqIw`
am eigenen Infynix-Node ergab HTTP 500 mit
`ScriptExtractionException: Must find sig function` für den YouTube-Player
`a5c2aafe`. Derselbe Fehler tritt bei gezielter Auswahl von TVHTML5 und bei der
Albumversion auf. Das ist ein nachgewiesener Fehler des Signaturparsers.

Für diesen Fehler unterstützt das vorhandene YouTube-Plugin einen
[Remote-Cipher-Dienst](https://github.com/lavalink-devs/youtube-source#using-a-remote-cipher-server).
Im **bestehenden** `plugins.youtube`-Block kann ergänzt werden:

```yaml
remoteCipher:
  url: "https://cipher.kikkia.dev/"
  userAgent: "CloudTIX"
```

`remoteCipher` steht auf derselben Ebene wie `oauth` und `clients`. Den übrigen
Inhalt einschließlich der eigenen Anmeldung beibehalten und den Musikserver
neu starten. Das ist ein separater Cipher-Dienst, kein weiteres Plugin-JAR.
Er erhält Player-/Stream-URLs und Signaturparameter; der Google-Refresh-Token
wird von der Plugin-Implementierung nicht als Cipher-Anmeldedaten übertragen.
Alternativ lässt sich [yt-cipher selbst hosten](https://github.com/kikkia/yt-cipher#hosting-yourself)
und seine eigene URL verwenden.

Der öffentliche Cipher-Dienst hat für die betroffene Player-Skript-URL bereits
den Timestamp sowie eine synthetische Signatur erfolgreich verarbeitet.
Ein erfolgreicher Audioabruf **vom eigenen Lavalink nach der Änderung** steht
noch aus; die Konfiguration konnte über die API nicht verändert werden.
Für diese Konfigurationsergänzung ist keine weitere Main-Startdatei nötig.

Für native Spotify-Unterstützung auf dem Musikserver kann zusätzlich
`com.github.topi314.lavasrc:lavasrc-plugin:4.8.3` aus dem offiziellen
Release-Maven-Repository installiert und `plugins.lavasrc.sources.spotify`
aktiviert werden. Beide Plugins wurden zusammen mit Lavalink 4.2.2 lokal
gestartet und die registrierten Quellen bestätigt. Für `spsearch` verlangt
LavaSrc Spotify-App-Client-ID und -Client-Secret. Der Bot hat außerdem seine
separate Spotify-Metadatenauflösung; allein das Installieren des Plugins
schaltet diesen Bot-Pfad nicht um. Eine funktionierende Audioquelle bleibt
auch für Spotify-Metadaten erforderlich.

Vollständige Testgrenzen und bereinigte Ergebnisse:
`reviews/lavalink-stream-diagnosis-2026-11-06/`.

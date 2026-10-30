# Musikserver für CloudTIX auf Infynix

Der aktuelle persönliche Infynix-Starter startet einen privaten Lavalink direkt
im vorhandenen Bot-Container. Ein zusätzlicher Hosting-Anbieter und manuell
eingetragene Lavalink-Zugangsdaten sind dafür nicht erforderlich.

## Automatische lokale Einrichtung

1. Bot stoppen und die aktuelle persönliche Datei als `/home/container/start.py`
   einsetzen. `MAIN FILE` bleibt `start.py`.
2. Bot starten. Wenn kein eigener `LAVALINK_HOST` eingerichtet ist, lädt der
   Starter einmalig rund 160 MB offizieller, SHA256-geprüfter Java-/Lavalink-
   und Plugin-Pakete. Voraussetzungen: der vorhandene Infynix-Alpine-Container
   mit x86_64, seine bereits installierte native Laufzeit und ausreichend
   freier Serverplatz für Download und Entpacken.
3. Im Log erscheint nach erfolgreicher Einrichtung:
   `[Musik] Privater Lavalink bereit: nur Loopback ...`.
   Nach dem Discord-Login bestätigt der Bot die tatsächliche Node-Verbindung.
4. Zunächst einen Titelnamen, YouTube- oder SoundCloud-Link verwenden.

Der Musikserver bindet ausschließlich an `127.0.0.1` auf einem intern gewählten
Port. Dafür muss kein öffentlicher Port im Panel freigegeben werden. Der
Starter erzeugt ein zufälliges Passwort und speichert es privat unter
`.lavalink-runtime/private.json` (Modus 0600). Der Bot erhält dieselben Werte
nur in seiner Laufzeitumgebung. Das vorhandene `.env` wird nicht überschrieben.
Java erhält weder Discord-Token noch Datenbank- oder Dashboard-Secrets.

Der Java-Heap ist auf 384 MiB begrenzt; die gesamte Java-Prozessbelegung kann
darüber liegen. Der Musikprozess endet mit dem Bot. Pakete werden beim nächsten
Start geprüft und wiederverwendet. Ein fehlgeschlagener Musikstart stoppt
API, Support-Warteraum und übrige Bot-Funktionen nicht.

Vorhandene eigene Lavalink-Hosts bleiben unverändert aktiv. Ausschließlich
exakt bekannte, inzwischen entfernte öffentliche Standardknoten mit ihrem
alten Standardpasswort werden durch den privaten lokalen Dienst ersetzt;
sie werden nicht kontaktiert. Ein bewusster Verzicht bleibt möglich:
`CLOUDTIX_LOCAL_LAVALINK=false` beim Bot setzen.

## YouTube verlangt eine Anmeldung

`This video requires login` bedeutet, dass YouTube den nicht angemeldeten
Zugriff auf diesem Server ablehnt. Ein verbundener Lavalink-Knoten allein
bedeutet nicht, dass ein Titel als Audio verfügbar ist. Eine größere Installation,
Spotify-Premium oder neue Spotify-Variablen beseitigen diese Sperre nicht.

Der Bot meidet eine so gesperrte YouTube-Quelle auf demselben Knoten 15 Minuten
lang und sucht nach einer anderen vollständigen Aufnahme. SoundCloud-Vorschauen
werden auf dem lokalen Knoten ausgefiltert. Nicht jeder Titel ist anderswo
vollständig frei verfügbar: die offizielle SoundCloud-Version von „Firework“
lieferte im öffentlichen Gegencheck nur eine 30-Sekunden-Vorschau.

Der Starter unterstützt die offizielle YouTube-Device-Anmeldung **optional**.
Ohne eine bewusste Aktivierung wird keine Anmeldung begonnen:

1. In der privaten Projektdatei `.env` auf Infynix `CLOUDTIX_YOUTUBE_AUTHORIZE=1`
   ergänzen und den Bot neu starten.
2. Das private Panel-Terminal zeigt eine offizielle Google-Adresse und einen
   Gerätecode. Diese Adresse selbst im Browser öffnen, den Code eingeben und
   die von Google angezeigte Kontofreigabe prüfen. Google-Passwörter, Tokens und
   Gerätecodes weder im Discord-Chat noch hier veröffentlichen.
3. Nach „YouTube-Anmeldung privat gespeichert“ den Bot einmal neu starten.
   Der vorhandene Zugang wird anschließend wiederverwendet. Die Variable kann
   auf `0` gesetzt werden. Keine Spotify- oder Google-Entwickler-App nötig.

Der YouTube-Zugang wird nur unter `.lavalink-runtime/youtube-auth.json` mit
Dateirechten `0600` gespeichert und nur dem lokalen Java-Musikprozess übergeben.
Im generierten YAML steht ein Umgebungsplatzhalter. Der Refresh-Token wird
nicht in das Panel-Terminal weitergereicht und gehört weder in Git noch in
geteilte Startdateien. Die privaten Lavalink-Logs können während der Einrichtung
Auth-Daten enthalten und dürfen nicht veröffentlicht werden. Die Freigabe kann
im Google-Konto widerrufen werden. Ein ungültiger oder widerrufener Zugang wird
nicht durch wiederholte automatische Neuanmeldungen ersetzt.

Die Anmeldung garantiert keine Freigabe von gesperrten, entfernten oder regional
nicht verfügbaren Videos. Ein vollständiger Login- und Discord-Sprachtest mit
einem echten Konto wurde aus der Arbeitsumgebung nicht durchgeführt.

## Bereits vorhandener eigener Musikserver

Beim Bot auf Infynix, **nicht bei Vercel**, die tatsächlichen Angaben des
eigenen Lavalink-Anbieters eintragen:

```dotenv
LAVALINK_HOST=https://DEINE-LAVALINK-DOMAIN
LAVALINK_PASSWORD=DAS_TATSAECHLICHE_PRIVATE_SERVERPASSWORT
LAVALINK_SECURE=true
LAVALINK_PORT=
```

Die Adresse ist ein Lavalink-v4-Endpunkt. Sie ist weder die Discord-Bot-ID
noch die Infynix-SFTP-Adresse oder die Dashboard-Adresse. Das Passwort muss
auf Client und Server übereinstimmen und mindestens 16 Zeichen haben.
Ein zufälliges neues Passwort nur beim Bot einzutragen ändert das Passwort
des entfernten Servers nicht.

Wenn der Host bereits einen Port enthält, `LAVALINK_PORT` leer lassen oder
denselben Port verwenden. Ein anderer separater Port wird ausdrücklich als
Konfigurationsfehler angezeigt. Externe Verbindungen benötigen HTTPS.
Unverschlüsseltes HTTP ist nur für ausdrücklich freigegebene lokale Adressen
erlaubt; der automatische Starter richtet dies für seinen Loopback-Dienst ein.

## Spotify-Links ohne eigene Zugangsdaten

Öffentliche Spotify-Titel, Alben und Playlists werden über die öffentlich
angezeigten Embed-Titelinformationen gelesen. Dafür sind kein Spotify-Konto,
Spotify Premium, SPOTIFY_CLIENT_ID, SPOTIFY_CLIENT_SECRET oder Cookies nötig.
Der Bot verwendet keine fremden fest eingebauten Zugangsdaten.

Beim Abspielen sucht der lokale Lavalink passende vollständige Audioquellen
über YouTube Music, YouTube und SoundCloud. Titel, Interpret und Dauer werden
verglichen, um falsche Treffer, kurze Vorschauclips und unerwünschte Cover- oder
Live-Versionen zu vermeiden. Spotify-Audio wird nicht direkt heruntergeladen.

Die erste passende Aufnahme startet sofort; die übrigen Titel werden geordnet
im Hintergrund geladen. Bereits laufende Musik und vorhandene Warteschlangen
bleiben erhalten. Pro Liste erscheinen eine Ladebestätigung und ein Ergebnis
mit geladenen beziehungsweise nicht verfügbaren Titeln. Es gibt keine Reaktion
für jeden einzelnen Titel. Gleichzeitige öffentliche Metadatenabfragen werden
zusammengefasst und fünf Minuten zwischengespeichert; Limits werden respektiert.

Ein Suchtreffer ist noch kein erfolgreich gestarteter Audiostream. Der Bot
wartet auf das Lavalink-Startsignal und fängt Startfehler sowie festhängende
Tracks ab. Bei einem Fehler wird derselbe Titel auf einer anderen Audioquelle
versucht. Scheitern die begrenzten Versuche, hält die Liste an, statt sämtliche
Titel zu überspringen. Ausgefallene Suchdienste werden als Dienstfehler gemeldet,
nicht als „keine Treffer“. Das Musikpanel wird erst nach bestätigtem Start
angezeigt und bei späteren Titeln als dieselbe Nachricht aktualisiert.

Das Dashboard kann öffentliche Spotify-Titelinformationen auch ohne verbundenen
Musikserver importieren. Die Audioauflösung erfolgt erst beim Abspielen.

Private, entfernte oder für Gäste nicht verfügbare Spotify-Listen können ohne
Anmeldung nicht gelesen werden. Spotify kann öffentliche Embed-Listen kürzen;
übernommen werden nur die dort sichtbaren Titel, maximal 200. Der Bot behauptet
keine vollständige Übernahme einer nicht vollständig veröffentlichten Liste.
Auch die Verfügbarkeit entsprechender Audioaufnahmen hängt vom Anbieter ab.
Vorhandene optionale Spotify-Variablen für LavaSrc bleiben unberührt; dieser
öffentliche Import benötigt sie nicht. Es ist kein größeres Lavalink-Paket und
kein zusätzlicher Token- oder Browserdienst nötig.

## Status und Fehlersuche

- **Nicht eingerichtet:** Kein Host und noch kein lokaler Server. Aktuellen
  Infynix-Starter installieren oder einen eigenen Endpunkt konfigurieren.
- **Konfiguration ungültig:** Das Dashboard nennt die betroffenen Variablen,
  beispielsweise ein unzulässiges Passwort oder widersprüchliche Ports;
  geheime Werte werden nicht angezeigt.
- **Lokale Einrichtung fehlgeschlagen:** Start-Log, freien Serverplatz und
  gegebenenfalls `.lavalink-runtime/console.log` prüfen. Private Logs und die
  Passwortdatei nicht öffentlich hochladen.
- **Verbindung unterbrochen:** Tatsächliche Node-Erreichbarkeit prüfen.
  `DISCONNECTED` und `CONNECTING` zählen nicht als `CONNECTED`. Der vorhandene
  Failover verwendet laufende Verbindungsversuche wieder.

Öffentliche Ersatzknoten oder bekannte Standardpasswörter werden nicht
verwendet. Auch ein eigener Lavalink beseitigt keine Limits der Musikanbieter
oder Discord. Ein lokaler Start allein ist kein Nachweis für eine erfolgreiche
Wiedergabe in einem echten Discord-Sprachkanal.

Die portable Laufzeit wurde mit Lavalink 4.2.2, Temurin-JRE 21.0.13,
youtube-plugin 1.18.2 und LavaSrc 4.8.3 in Alpine geprüft: tatsächlicher
HTTP-Status, erzwungene Authentifizierung, WebSocket-Ready, Bindung nur an
Loopback und Beendigung des Prozesses. Keine echten Discord-Nachrichten
oder Sprachverbindungen wurden erzeugt.

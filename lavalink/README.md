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

## Spotify-Links

Spotify ist unabhängig von der Lavalink-Verbindung. Ein verbundener Node
garantiert weder Zugriff auf Spotify-Playlists noch die Verfügbarkeit eines
bestimmten YouTube-Titels.

Für Spotify-Auflösung im lokalen Node eine eigene Spotify-Entwickleranwendung
verwenden und beim Bot die zugehörigen Variablen hinterlegen:

```dotenv
SPOTIFY_CLIENT_ID=DEINE_SPOTIFY_CLIENT_ID
SPOTIFY_CLIENT_SECRET=DEIN_SPOTIFY_CLIENT_SECRET
```

Nach dem Neustart aktiviert der Starter den Spotify-Teil des LavaSrc-Plugins.
Spotify-Berechtigungen, API-Kontingente und die Freigabe einzelner Playlists
gelten weiterhin. Ohne diese Angaben antwortet der Bot auf Spotify-Links mit
einer eigenen Einrichtungsnachricht und bietet Titelnamen, YouTube oder
SoundCloud als Alternative an. Spotify-Audio wird durch eine verfügbare
Audioquelle aufgelöst; es wird nicht direkt von Spotify gestreamt.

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

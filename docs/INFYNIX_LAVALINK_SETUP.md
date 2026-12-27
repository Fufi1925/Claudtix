<p align="center"><img src="assets/banner/lavalink.svg" alt="Lavalink" width="100%"></p>

# Eigener Musikserver auf Infynix

Musik braucht Lavalink. Am zuverlässigsten läuft er auf einem eigenen, zweiten Infynix-Server.

## 1. Server anlegen

1. In Infynix einen zweiten Server mit der Lavalink-Vorlage erstellen.
2. Prüfen: **Lavalink 4** und **Java 17** oder neuer.
3. Unter **Netzwerk** Adresse und Port notieren. SFTP- und Bot-Port sind hier falsch.
4. Ein Passwort mit mindestens 32 zufälligen Zeichen setzen.
5. Klären, ob der Port HTTP oder HTTPS spricht. Eine Domain allein bedeutet kein HTTPS.

## 2. Beim Bot eintragen

```dotenv
CLOUDTIX_LAVALINK_PROFILE=external
CLOUDTIX_LOCAL_LAVALINK=false
LAVALINK_HOST=deine-lavalink-adresse
LAVALINK_PORT=dein-port
LAVALINK_PASSWORD=dein-passwort
LAVALINK_SECURE=false
LAVALINK_NODE_ID=infynix-primary
```

Setze `LAVALINK_SECURE=true`, wenn der Port HTTPS spricht. Ohne HTTPS geht das Passwort unverschlüsselt über die Leitung, nutze also wenn möglich HTTPS oder ein privates Netz.

Ohne `LAVALINK_HOST` verbindet sich der Bot nicht mit fremden öffentlichen Servern.

### Ersatzserver

Bis zu drei eigene Ersatzserver sind möglich, alles in einer Zeile:

```dotenv
LAVALINK_FALLBACK_NODES='[{"id":"backup","host":"backup.example.com","port":443,"password":"EIGENES_PASSWORT","secure":true}]'
```

## 3. Verbindung prüfen

```bash
python tools/lavalink_check.py
```

Danach den Bot neu starten. Im Log steht `event=node_connected node=infynix-primary`. Teste anschließend in einem Sprachkanal `>play`, Pause, Überspringen und Stopp.

| Meldung | Lösung |
|---|---|
| `wrong_password` | Passwort auf beiden Seiten vergleichen |
| `v4_api_missing` | Version, Port und Adresse prüfen |
| `tls_mismatch` | `LAVALINK_SECURE` passt nicht zum Port |
| `TimeoutError` | Port-Freigabe und Firewall prüfen |

Nach falschem Passwort oder falscher Version versucht der Bot es erst nach einem Neustart wieder.

## Grenzen einstellen

| Variable | Standard | Bedeutung |
|---|---|---|
| `MUSIC_SEARCH_CONCURRENCY` | 2 | Gleichzeitige Suchen |
| `MUSIC_MAX_PLAYLIST_TRACKS` | 200 | Titel pro Playlist |
| `MUSIC_MAX_QUEUE_TRACKS` | 500 | Titel in der Warteschlange |
| `MUSIC_MAX_STREAMS_PER_NODE` | 0 | Streams pro Server, 0 heißt ohne feste Grenze |

Gib Java nicht den gesamten Arbeitsspeicher. Bei 2 GB sind zum Beispiel `-Xms128m -Xmx768m` ein guter Anfang.

## Musikserver im Bot-Container

Ohne eigenen Server kann der Starter einen privaten Lavalink direkt neben dem Bot einrichten:

```dotenv
CLOUDTIX_LAVALINK_PROFILE=private
CLOUDTIX_LOCAL_LAVALINK=true
```

Er lädt einmalig etwa 160 MB geprüfter Pakete und ist nur innerhalb des Containers erreichbar. Mehr dazu in der [Lavalink-Übersicht](../lavalink/README.md).

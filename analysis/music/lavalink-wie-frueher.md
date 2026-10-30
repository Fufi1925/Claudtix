# Frühere externe Lavalink-Anbindung wiederherstellen

Stand: 30. Oktober 2026. Vergleichsstand des früheren Musikbackends: `f382b36c`.
Der Betreiber hat die beiden konkreten externen Dienste nach Benennung der Ziele
und der übertragenen Daten ausdrücklich freigegeben.

## Verhalten

Der Infynix-Starter wählt wieder die früher verwendeten externen TLS-Knoten
`https://lavalinkv4.serenetia.com` und `https://lavalink.serenetia.com`.
Deren Betreiber veröffentlicht die öffentliche Dienstkonfiguration unter
https://github.com/AjieDev/Free-Lavalink/blob/master/README.md.
Private Betreiberpasswörter werden diesen öffentlichen Fallbacks nicht übergeben.
Ein abweichender eigener Host bleibt erhalten.

Spotify-Links gehen direkt an Lavalink. Die native Playlist wird in ihrer
Reihenfolge eingereiht und der Track direkt mit Wavelink abgespielt.
Die zwischenzeitlich eingeführte lokale Spotify-Metadatensuche,
Audioquellen-Zuordnung, Fortschrittswartezeit und Google-Anmeldung sind in diesem
Profil nicht aktiv. Es wird kein lokaler Java-Musikserver gestartet.
Eigene Spotify-Variablen und Spotify Premium sind nicht nötig.

Das vorhandene Paneldesign und die Custom-Emojis bleiben bestehen. Der Schutz
gegen das Durchrattern einer gesamten Playlist bei einem Ladefehler bleibt
bestehen: eine Fehlermeldung, übrige Warteschlange erhalten. Das private lokale
Profil bleibt für eine bewusste spätere Auswahl verfügbar.

## Tatsächlich geprüft

- Beide genannten TLS-Dienste: authentifizierte `/v4/info`-Abfrage erfolgreich;
  beide melden native Spotify- und YouTube-Quellen.
- Suche nach Katy Perry – Firework: jeweils 20 Treffer.
- Die vom Nutzer genannte öffentliche Spotify-Playlist: jeweils 20 Titel als
  native Lavalink-Playlist; keine eigene Spotify-Anmeldung.
- WebSocket-Aufbau auf beiden Diensten mit synthetischer Testidentität:
  `ready`, Wiedergabeauftrag für Musiksuche und Spotify-Titel jeweils HTTP 200
  und `TrackStartEvent`; anschließend Testplayer jeweils mit HTTP 204 entfernt.
- Dabei wurden keine echte Discord-Identität, Bot-Tokens oder
  Discord-Sprachverbindungsdaten verwendet. Ohne echte Sprachverbindung blieb
  die Position 0: dies ist kein Nachweis für hörbaren Ton im Discord-Kanal.
- Neun neue Offline-Regressionsfälle: exakte Zielauswahl, kein Weiterreichen
  privater Passwörter, eigener Host, kein lokaler Prozess, direktes Play,
  unveränderte Spotify-URL, gespeicherte Titel, Dashboard-Import und Erhalt der
  Warteschlange nach Fehlern.
- Zusätzlich vorhandene Regressionen für Konfiguration, Wiedergabefehler,
  Spotify-Metadaten, Musik-Dashboard, Beitritt und Panel-Emojis erfolgreich.
- Hosting-Regressionsprüfungen für privaten Lavalink, Quellupdate und persönlichen
  Sicherheitsstarter in einer temporären Quellkopie mit synthetischen Werten.
  Der Git-Verlauf wurde dabei ausschließlich lesend für historische Fixtures
  eingebunden; die Offline-Prüfungen sperren externe DNS-/Socket-Ziele.

## Installation und Grenzen

Die persönliche Infynix-`start.py` aktualisiert ausschließlich bekannte
Quellstände und bewahrt bestehende Daten, TLS-Identität und private Schlüssel.
Die Änderung gehört auf `kostenlos`; `main` bleibt unverändert.
Ein Upload auf Infynix und eine echte Discord-Wiedergabe wurden aus dieser
Arbeitsumgebung nicht durchgeführt. Verfügbarkeit und Quellen der externen
öffentlichen Musikdienste hängen weiterhin von deren Betreibern ab.

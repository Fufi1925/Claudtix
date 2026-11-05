# YouTube-Videolinks: exakte Metadatenauflösung

Ausgangspunkt: Main `3dc79ed79fbbcb08ba83103e7b0841880da82402`.
Der Nutzer erhält beim direkten öffentlichen Firework-Videolink einen
`LavalinkLoadException`. Der eigene Node ist verbunden, der offizielle
YouTube-Snapshot ist installiert und die OAuth-Erneuerung wird bestätigt.

Der gemeinsame Suchhelfer versucht nach einem leeren Ergebnis oder
`LavalinkLoadException` eines einzelnen YouTube-Videolinks einmal
`ytsearch:<Video-ID>` auf demselben Node. Nur ein YouTube-Treffer mit derselben
ID wird angenommen. Ein anderer Song oder eine Albumversion wird nicht
eingesetzt. Playlists bleiben erhalten. HTTP-Authentifizierungsfehler und
Rate-Limits lösen keine solche Wiederholung aus. Beide Abfragen teilen sich
den bestehenden Timeout und Parallelitätsplatz; Cache-Einträge werden weiterhin
für jeden Aufrufer unabhängig kopiert.

## Tatsächlich geprüft

- 167 Backend-Tests und 27 Untertests erfolgreich, einschließlich 13 neuer
  Tests für Linkerkennung, Fehlerpfade, ID-Treue, Playlist-Erhalt, Zeitlimit,
  HTTP-Fehler und Cache-Isolation. Vorhandene Warnungen: audioop-Abkündigung
  und eine Escape-Sequenz in einem bestehenden Testtext.
- 25 Hosting-Tests und drei Untertests erfolgreich: Quellenpaket, Grenzen,
  Integritätsprüfung und Erhalt synthetischer privater Dateien.
- Am eigenen Infynix-Node die neue Suchfunktion mit echtem Wavelink 3.5.2 und
  ausschließlich lesenden REST-Abfragen ausgeführt: zwei Metadaten-GETs,
  danach genau ein Treffer für `QGJuMBdaqIw`, „Katy Perry - Firework (Official
  Music Video)“, 234 Sekunden. Keine Suche-Mockdaten im Live-Nachweis.
  Für diesen REST-Test enthielt der Node-Header nur Authentifizierung und
  Client-Namen; kein Discord-Login, Websocket oder Player wurde geöffnet.
- `live-metadata.json` enthält nur gefilterte Versions- und Titeldaten.
  Passwörter, OAuth-Tokens und kodierte Tracks sind nicht enthalten.

Der Starter akzeptiert zusätzlich den tatsächlich zuletzt ausgelieferten
Quellstand `3dc79ed7`. Auf dem Main-Host muss die neue `start.py` hochgeladen
werden; ein Neustart mit der alten eingebetteten Datei reicht nicht.

## Abnahmegrenze

Keine echte Discord-Audioausgabe ausgelöst oder bestätigt. Der Fehler beim
Auflösen dieses Links ist im Live-Metadatentest behoben; die anschließende
Wiedergabe muss der Nutzer in Discord testen. Spotify-App-Zugriff und eine
funktionierende SoundCloud-Ersatzquelle wurden damit nicht nachgewiesen.
Keine Einstellungen oder Dateien auf dem Musikserver verändert.

# CloudTIX · Grauer Hintergrund

89 einmalige Motive: 80 aus den hochgeladenen emoji.gg-Packs, einschließlich der
nachgereichten Mitglieder-, Welt-, WWW- und Bewertungsdateien.
Neun eigene mit imagegen erzeugte Motive ergänzen KI, Ticket, Counting,
Begrüßung, anonymen Chat, Join to Create, eigene Rollen, CloudTIX und Neu.
Bestehende Grafiken werden für Logging, Giveaway, Verifizierung und Navigation
weiterverwendet; dafür sind keine zusätzlichen Uploads nötig.

- Graue, abgerundete Hintergründe; neutrale Symbolteile in Hellgrau.
- Vorhandene Farbfamilien bleiben erhalten: Grün, Gelb/Orange, Rot und Blau.
- Verbindung gut/mittel/schlecht, Stummschaltung, rote/gelbe Warnung und die
  fünf Bewertungsstufen bleiben unterschiedliche Motive.
- Doppelte Varianten für Mikrofon, Link, Krone, Mitglieder usw. sind einer
  gemeinsamen Datei zugeordnet. `design.json` dokumentiert jede Zuordnung.
- 128 × 128 Pixel, transparente Außenbereiche, unter Discords 256-KB-Grenze.
- Der gelieferte Discord-GIF hatte nur ein Bild und wird als PNG angeboten.

## Quellen und Gestaltung

`originals/` enthält die 107 verschiedenen ursprünglichen Dateinamen aus den
vom Nutzer gelieferten ZIPs. Die Originalmotive stammen aus emoji.gg-Packs;
die Bereitstellung hier macht keine Aussage über deren Lizenzbedingungen.
`sheets/` enthält die mit imagegen bearbeiteten Motive vor dem Dateiexport.
Die Bildbearbeitung erfolgte mit imagegen; der Export zerlegt die Bögen in
einzelne Dateien und erzeugt die Discord-Thumbnails.

```bash
python scripts/package_cloudtix_neutral_emojis.py
```

Die Ergänzung lässt sich separat aus dem gespeicherten 3×3-Quellbogen exportieren:

```bash
python scripts/package_cloudtix_help_emojis.py
```

`help-completion.json` hält die neun Motive und die zusätzlichen Zuordnungen
fest. Auch der normale Export übernimmt diese Ergänzung, statt sie zu entfernen.

Der Export erzeugt Manifest, Hash-Namen, Dashboard-Vorschauen und Download-ZIP.
Er erfordert Pillow und ImageMagick; zur Bot-Laufzeit werden nur die fertigen
Dateien benötigt.

## Discord-Upload

Der Bot lädt die neue Sammlung beim Start mit seinem `TOKEN` hoch, sofern
`CLOUDTIX_EMOJI_SYNC=true` gesetzt ist (Standard). Frühere deaktivierte Packs
bleiben durch `retirement.json` gesperrt. Die neuen `neutral_*`-Schlüssel und
Hash-Namen sind davon unabhängig.

Für einen direkten Upload aus dieser Umgebung, nachdem `TOKEN` sicher in den
Umgebungseinstellungen hinterlegt wurde:

```bash
/workspace/.toolchains/oskar-bot/bot-venv/bin/python scripts/sync_cloudtix_application_emojis.py
```

Der Uploader prüft zuerst die zum Token gehörende Application und bestätigt
die fertigen Uploads mit einer neuen Discord-Abfrage. Zugangsdaten werden weder
als Argumente übergeben noch ausgegeben. IDs stammen ausschließlich von Discord;
bis zum Upload benutzen Bot-Nachrichten Unicode-Fallbacks und das Dashboard
zeigt die Vorschauen mit dem Hinweis auf den noch fehlenden Upload.

Unterbrechungen beim Upload werden nach dem Start im Hintergrund wiederholt.
Der Panel-Abgleich aktualisiert anschließend registrierte und in den
Feature-Datenbanken gespeicherte Bot-Panels. Details und Grenzen stehen in
`docs/panel-emoji-updates.md` im Repository.

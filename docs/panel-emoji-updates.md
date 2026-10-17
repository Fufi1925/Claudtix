# Custom-Emojis in Hilfe und Panels

Die aktive CloudTIX-Neutral-Sammlung enthält 90 Motive. Neun neue Grafiken
ergänzen KI, Tickets, Counting, Begrüßung, anonymen Chat, Join to Create,
eigene Rollen, CloudTIX-Wolke und Neu-Markierung. Andere fehlende Zuordnungen
verwenden bereits vorhandene Motive, etwa Audit für Logging, Party für Giveaway,
Verified für Verifizierung, Website für Dashboard und Home für die Startseite.

Der gespeicherte imagegen-Quellbogen liegt unter
`bot/assets/emojis/cloudtix/neutral/sheets/help-completion.png`. Mit
`python scripts/package_cloudtix_help_emojis.py` werden die vollständigen
Kacheln ausgeschnitten und als 128×128-PNGs exportiert. Das Skript aktualisiert
Hashes, Discord-Namen, Manifest, Dashboard-Vorschauen und Download-ZIP.
`package_cloudtix_neutral_emojis.py` erhält die Ergänzungen ebenfalls.

## Upload beim Deploy

Das vom Nutzer bereitgestellte GitHub-Motiv wurde unverändert als
`neutral/neutral_github.png` ergänzt (212×212 Pixel, einschließlich Transparenz
und Leuchteffekt). Es ist im Dashboard nach **GitHub**, **git** oder **octocat**
suchbar und erhält nach dem Upload seinen echten Discord-Code. Im Sticky-Editor
werden Discord und GitHub bei den Emoji-Vorschlägen bevorzugt. Die Ergänzung
steht zusätzlich in `neutral/user-uploads.json`, damit eine Neuerstellung des
Neutral-Pakets sie erhält. Die Konstanten `GITHUB` und `CATALOG_GITHUB` sowie
der semantische Schlüssel `github` verwenden das neue Motiv.
Dashboard-Katalog, lokale Vorschau und Download-ZIP enthalten dieselben Bytes.
Es wurde hier kein Upload mit einem produktiven Bot-Token ausgeführt.

Der Hauptbot verwendet seinen bereits vorhandenen `TOKEN`. Vor Cog-Imports
werden die eigene Discord-Application und deren Application-Emojis abgefragt.
Fehlende aktive Motive werden automatisch hochgeladen. Sie erscheinen dadurch
bei dieser Anwendung im Developer Portal; es sind keine Server-Emoji-Slots
und kein manuell eingetragener Emoji-Code nötig. Echte IDs und Animated-Flags
stammen aus Discord. `CLOUDTIX_EMOJI_SYNC=true` ist der Standard; ein ausdrücklich
gesetztes `false` deaktiviert Uploads weiterhin.

Bei Rate-Limits oder Netzproblemen startet der Bot mit verfügbaren Motiven
beziehungsweise Unicode-Fallbacks. Der Hintergrunddienst versucht die fehlenden
Uploads erneut, übernimmt neue IDs und passt native importierte Konstanten an.
Bereits bestätigte IDs gehen bei einem vorübergehenden Wiederholungsfehler nicht
verloren. Die Sammlung des Status-Bots übernimmt die neun Motive durch dessen
vorhandenen eigenen Emoji-Abgleich ebenfalls in seine eigene Application.

Es werden durch diese Ergänzung keine fremden oder vorhandenen Emojis gelöscht.
Ein eventuell bereits eingerichteter historischer Retirement-Plan bleibt separat.

## Laufende und vorhandene Panels

`utils.panel_emojis` normalisiert bekannte CloudTIX-Symbole beim Senden und
Bearbeiten von Components-V2-Panels und Embeds. Das gilt für Kanalnachrichten,
Interaktionsantworten und Followups einschließlich Nachrichten mit Dateien.
Dropdown- und Button-Emoji-Felder erhalten echte Emoji-Objekte; Hilfe-Kategorien
werden über eine gemeinsame semantische Zuordnung aufgelöst. Texte, URLs,
Select-Werte, Rollen und Button-IDs werden nicht neu aufgebaut.

Eine lokale SQLite-Registry `db/panel_emoji_refs.db` merkt sich ausschließlich
Kanal-, Server- und Nachrichten-IDs. Neue öffentliche beziehungsweise dauerhafte
Bot-Panels werden automatisch registriert. Ephemere Interaktionsantworten werden
beim Senden normalisiert, aber nicht als dauerhaft bearbeitbare Panels gespeichert.

Bestehende Referenzen werden aus den Feature-Datenbanken nur lesend übernommen,
wenn passende Nachrichten- und Kanal-ID-Spalten vorhanden sind. Ergänzend
werden pro Designrevision die neuesten 50 Nachrichten in bereits konfigurierten
Feature-Kanälen nach eigenen älteren Panels durchsucht; gespeichert werden auch
dabei nur deren IDs. Es wird kein vollständiger Gesprächsverlauf archiviert.

Der Dienst bearbeitet pro Runde höchstens 100 gespeicherte Panels und entdeckt
höchstens 20 konfigurierte Kanäle. Große Installationen werden schrittweise
aktualisiert. Neue Nachrichten verwenden die Motive sofort, sobald deren Upload
bestätigt ist. Raw-Discord-Edits erhalten die Callback-Verknüpfungen bestehender
Views; es werden keine Panels gelöscht, neu gepostet oder fremde Nachrichten
verändert. Nur bekannte historische CloudTIX-Namen/IDs und passende führende
Feature-Symbole werden ersetzt. Externe Custom-Emojis und Codeblöcke bleiben
erhalten. Erwähnungen sind beim nachträglichen Aktualisieren ausgeschaltet.

Nicht erreichbare Panels werden mit Wartezeit erneut versucht. Gelöschte oder
fremde Referenzen gelten für die aktuelle Emoji-Version als erledigt. Lehnt
Discord ein Update wegen Größen- oder Komponentenlimits ab, bleibt die originale
Nachricht erhalten und die Meldung erscheint im Bot-Log.

Historische Hilfemenüs außerhalb der begrenzten Kanalsuche ohne gespeicherte
Nachrichtenreferenz können nicht automatisch gefunden werden. Ein neu geöffnetes
Hilfe-Menü nutzt die aktuelle Sammlung. Der Emoji-Abgleich stellt keine nach
einem Bot-Neustart abgelaufenen, zuvor nicht persistent registrierten
Interaktions-Callbacks wieder her.

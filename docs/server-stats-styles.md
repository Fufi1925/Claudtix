# Eigene Texte und Emojis für Server-Statistiken

Im Dashboard unter **Server Stats** bietet jede Statistik-Karte einen Bereich
**Eigener Text & Emoji · Premium**. Premium-Server können den Namen bearbeiten,
ein normales Emoji eingeben oder aus den Vorschlägen auswählen und das Emoji
auch ganz entfernen. Die Vorschau verwendet die aktuelle Zählerzahl. Mit
**Speichern** wird der bereits verwaltete Sprachkanal umbenannt; seine ID und die
automatische Aktualisierung bleiben erhalten. **Zurücksetzen** stellt den
Standard in der unter Setup gewählten Bot-Sprache wieder her.

Discord unterstützt Custom-Emoji-Bilder und Animationen nicht in Kanalnamen.
Deshalb nimmt dieser Editor Unicode-Emojis an und lehnt Discord-Emoji-Codes ab.
Eigene Texte werden weder übersetzt noch als Formatvorlage ausgewertet. Die
Anpassung steht auch für die bereits freigegebenen globalen Zähler zur Verfügung;
deren Beschränkung auf den Main-Support-Server bleibt bestehen.

Die API prüft Premium unabhängig vom Dashboard. Ohne Premium sind nur das
Zurücksetzen und die ohnehin verfügbaren Standards erlaubt. Der Bot prüft das
Premium-Recht beim Kanalabgleich erneut. Bei Ablauf verwendet er die Standardnamen;
gespeicherte Anpassungen bleiben für eine spätere Verlängerung erhalten.
Die Anpassungen liegen serverbezogen in `server_stats_styles` in der bestehenden
Statistik-Datenbank. Die Migration verändert keine bisherigen Kanal-IDs.

## Geprüft

- Acht isolierte Python-Tests mit temporärer SQLite-Datenbank und simuliertem
  Discord: Speicherung, Teiländerungen, Servertrennung, Unicode-Prüfung,
  Premium-Umgehungsversuche, lokale/globale Grenzen, Kanalumbenennung,
  Ablauf/Verlängerung, Zurücksetzen, Sprachwahl und Aktualisierung nach Neustart.
- Bestehender Server-Stats-Test mit isolierten Imports: Speicherung, Zählung und
  Dashboard-Verkabelung erfolgreich.
- 92 bestehende Dashboard-Tests, TypeScript-Prüfung und Produktions-Build erfolgreich.
- Browserprüfung der echten Server-Stats-Seite auf Deutsch und Englisch:
  Entwurf, Speichern/erneutes Öffnen, Emoji entfernen, abgelaufenes Premium und
  Zurücksetzen. Desktop und Mobilansicht ohne Überlauf oder JavaScript-Fehler.

Browserprüfung wiederholen:

```sh
AUDIT_STATS_STYLES=1 AUDIT_STRICT=1 AUDIT_ROUTES='["server-stats"]' node tools/audit_monochrome_tabs.cjs
AUDIT_LANGUAGE=de AUDIT_STATS_STYLES=1 AUDIT_STRICT=1 AUDIT_ROUTES='["server-stats"]' node tools/audit_monochrome_tabs.cjs
```

Die Browserprüfung verwendet lokale API-Fixtures; sie erstellt oder verändert
keine echten Discord-Kanäle.

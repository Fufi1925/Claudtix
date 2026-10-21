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

## Statistikkanäle in Kategorien

Bestehende Standard- und Rollen-Zähler können in Discord in eine beliebige
Kategorie verschoben werden. Der Bot behält Kanal-ID, Kategorie und Position
bei; seine Aktualisierung bearbeitet ausschließlich den Namen. Verschieben,
Synchronisieren der Kanalrechte und Rollen-Berechtigungsänderungen lösen nun
wie Mitgliederänderungen einen gebündelten Abgleich aus. Änderungen des
Online-Status werden ebenfalls berücksichtigt. Eigene Namensaktualisierungen
lösen keine Aktualisierungsschleife aus.

Wichtig für Bots ohne Administrator: Ein Discord-Sprachkanal darf nur bearbeitet
werden, wenn der Bot auch „Verbinden“ hat. Die allgemeine Sperre für Mitglieder
hatte zuvor auch den Bot ausgesperrt. Neue Statistikkanäle erhalten deshalb eine
Ausnahme für das Bot-Mitglied mit Kanal sehen, Verbinden und Kanäle verwalten.
Bei vorhandenen Kanälen ergänzt der Bot diese drei Rechte nur in seinem eigenen
Overwrite, sofern er Berechtigungen verwalten darf. Die Kategorie-Rechte und
Ausnahmen anderer Mitglieder oder Rollen werden nicht verändert.

Falls Discord die Reparatur verweigert, bleibt der Kanal gespeichert. Andere
Zähler werden weiter aktualisiert. Das Dashboard zeigt einen übersetzten Hinweis
auf die fehlenden Kategorie-/Kanalrechte. Sobald die nötigen Rechte wieder
erlaubt sind, löst die Berechtigungsänderung einen neuen Abgleich aus. Discords
Limits für Kanalumbenennungen gelten weiterhin.

Geprüft: 19 isolierte Python-Tests insgesamt, einschließlich echter
Discord-Guild-/VoiceChannel-Objekte zur Berechtigungsberechnung, mit simulierten
HTTP-Aufrufen. Abgedeckt sind Kategorie und Position, gesperrtes Verbinden,
gezielte Bot-Ausnahme, neue Kanäle, Standard-/Premium-Zähler, fortgesetzte
Aktualisierung bei Berechtigungsfehlern, fehlgeschlagenes Entfernen und
Ereignisfilter gegen Aktualisierungsschleifen. Zusätzlich sind der bestehende
Server-Stats-Test und die sechs Dashboard-Sprachtests erfolgreich. Es wurden
keine echten Discord-Kanäle für diese Tests verändert.

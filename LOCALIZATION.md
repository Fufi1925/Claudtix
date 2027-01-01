# Übersetzungen

CloudTIX spricht Deutsch und Englisch. Alle Übersetzungen liegen an einer Stelle: `locales/`. Bot und Website bekommen daraus erzeugte Dateien.

## Aufbau

| Datei | Inhalt | Zeilenform |
|---|---|---|
| `locales/messages.json` | Texte des Bots | `[Ausgangstext, Englisch, Deutsch]` |
| `locales/website.json` | Texte der Website und Meldungen der Schnittstelle, deren Ausgangstext korrigiert wurde oder englisch ist | `[Ausgangstext, Englisch, Deutsch]` |
| `locales/phrases.json` | Feste Wortpaare der Website | `[Deutsch, Englisch]` |
| `locales/patterns.json` | Website-Texte mit eingesetzten Werten | `[Deutsch, Englisch]` |
| `locales/ignore.json` | Texte, die bewusst nicht übersetzt werden: KI-Anweisungen, Kennungen, SQL | `Text` |
| `bot/utils/dm_translations.json` | Direktnachrichten | `{"de", "en", "localized"}` |

Der Schlüssel ist der Ausgangstext im Code. Ein eigener Schlüsselname entfällt, deshalb kann nie ein Schlüssel statt eines Textes erscheinen.

Erzeugt werden `bot/utils/guild_translations.json` und `dashboard/lib/i18n/website-copy.json`. Diese beiden nie von Hand ändern.

## Neuer Text

1. **Neuer Code nennt beide Sprachen selbst.** Website: `copy("Gespeichert.", "Saved.")` oder `{ de, en }`. Bot: `tr("Gespeichert.", "Saved.")`, je nach Datei.
2. **Steht nur eine Sprache im Code**, gehört eine Zeile nach `locales/`. Was nur auf der Website erscheint, kommt nach `phrases.json`, Bot-Texte nach `messages.json`.
3. Erzeugen und prüfen:

```bash
python3 tools/localization.py build
```

```bash
python3 tools/localization.py check
```

Ein Text, der weder zweisprachig im Code steht noch im Katalog, lässt die Prüfung fehlschlagen. `python3 tools/localization.py missing` listet solche Texte auf.

Vorhandene Ausgangstexte korrigierst du im Katalog, nicht im Code. So erkennt der Bot auch bereits gesendete Nachrichten wieder.

## Dynamische Texte

- Eingesetzte Werte heißen `{0}`, `{1}` im Bot und `{1}`, `{2}` auf der Website. Platzhalter mit Namen wie `{user}` oder `{server_name}` bleiben unverändert.
- Beide Sprachen enthalten genau dieselben Platzhalter. Die Reihenfolge darf abweichen.
- Ganze Sätze übersetzen, nie Satzteile zusammensetzen. Mehr als Platzhalter und ein kurzes Wort wie `{0} von {1}` ist nötig. Solche Kurzformen gelten nur für Werte mit höchstens drei Wörtern.
- Einzahl und Mehrzahl ausschreiben: `count === 1 ? "1 Mitglied" : `${count} Mitglieder``.
- Datum, Uhrzeit und Zahlen nicht selbst zusammensetzen. Auf der Website `Intl` mit `websiteLocale()`, in Discord `<t:…>`.
- Selbst geschriebene Servertexte werden nie übersetzt. Im Bot `dm_i18n.preserve(view)`, auf der Website `data-no-translate`. Eigene Slash-Befehle setzen `auto_locale_strings=False`.

## Welche Sprache gilt

| Ort | Reihenfolge |
|---|---|
| Nachrichten auf einem Server | Serversprache aus der Einrichtung, sonst Englisch |
| Direktnachrichten zu einem Server, etwa Verwarnungen | Serversprache, sonst Englisch |
| Übrige Direktnachrichten | Auswahl des Nutzers über `Language`, sonst Englisch |
| Beschreibungen der Slash-Befehle | Sprache der Discord-App, Deutsch oder Englisch |
| Website und Dashboard | `?lang` in der Adresse, gespeicherte Auswahl, Cookie, sonst Englisch |

Die Serversprache liegt in `guild_setup` und wird in `bot/utils/guild_locale.py` zwischengespeichert. Speichern aktualisiert den Zwischenspeicher sofort. Fehlt eine Übersetzung, erscheint der Ausgangstext.

## Begriffe

| Nicht verwenden | Deutsch | Englisch |
|---|---|---|
| Gilde, guild | Server | server |
| Benutzer, User | Nutzer | user |
| Member | Mitglied | member |
| Channel | Kanal, Sprachkanal | channel, voice channel |
| Knopf | Button | button |
| posten, gepostet | senden, gesendet | send, sent |
| Log | Protokoll | log |
| Whitelist | Ausnahmeliste | exception list |
| Blacklist | Sperrliste | blocklist |
| Cooldown | Wartezeit | cooldown |
| Leaderboard, Bestenliste | Rangliste | leaderboard |
| Giveaway | Gewinnspiel | giveaway |
| Queue | Warteschlange | queue |
| Owner | Inhaber | owner |
| Incident | Vorfall | incident |
| Custom Command | Eigener Befehl | custom command |
| mute | stummschalten | mute |
| ban, unban | bannen, entbannen | ban, unban |
| kick | vom Server entfernen, als Befehlsname kicken | kick |
| warn | verwarnen, Verwarnung | warn, warning |

Unverändert bleiben CloudTIX, Cloudy, Claudex, AutoMod, Anti-Nuke, Premium, Level-System, Join to Create, Slowmode, Softban und Timeout. Discord-Berechtigungen heißen wie in Discord, im Deutschen in Anführungszeichen: „Nachrichten verwalten“.

## Stil

**Deutsch.** Du statt Sie. Ganze, kurze Sätze. Ergebnis zuerst. „Auslassungspunkte“ mit Leerzeichen: `Wird geladen …`. Anführungszeichen „so“.

**Englisch.** Britische Schreibweise: colour, authorise, cancelled. Kurze Sätze im Präsens. Auslassungspunkte ohne Leerzeichen: `Loading…`. Anführungszeichen “so”.

**Beide.** Was ist passiert, was kann man tun. Keine Ausrufe ohne Anlass, keine Floskeln, keine zusätzlichen Emojis, keine Gedankenstriche als Satzbau.

| Schlecht | Gut |
|---|---|
| Mitglied links | Mitglied hat den Server verlassen |
| Mitglied verbunden | Mitglied ist dem Server beigetreten |
| Kanal bewegt | Kanal wurde verschoben |
| Rolle entfernt von Mitglied | Rolle wurde dem Mitglied entzogen |
| Ticket geschlossen erfolgreich | Ticket wurde erfolgreich geschlossen |
| Etwas ging falsch | Ein Fehler ist aufgetreten |
| Einstellungen gerettet | Einstellungen wurden gespeichert |
| Settings saved successful | Settings saved successfully |
| Member has leave | Member left the server |
| Could not load. Please retry it again. | Could not load. Try again. |

## Prüfungen

`tools/localization.py check` meldet:

- fehlende und leere Übersetzungen
- unterschiedliche Platzhalter und offene Fettschrift
- doppelte Schlüssel und ungültige Zeilen
- förmliche Anrede und Begriffe aus der Spalte „Nicht verwenden“
- deutschen Text in der englischen Spalte und umgekehrt
- veraltete erzeugte Dateien

`tools/localization.py files` prüft nur die Sprachdateien und braucht kein Node.js. Dieser Teil läuft vor jeder Infynix-Auslieferung, die vollständige Prüfung im GitHub-Ablauf „Tests“. Die zugehörigen Tests sind `bot/tests/test_localization.py` und `dashboard/tests/website-language.test.cjs`.

Die Prüfung erkennt Regeln, keinen guten Stil. Neue Texte vor dem Einchecken in beiden Sprachen lesen.

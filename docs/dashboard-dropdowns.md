# Eigene Dropdowns und Discord-Reihenfolge

## Bedienung

Alle sichtbaren Auswahlfelder im Dashboard verwenden eigene Listen oder
Popups, einschließlich Admin-, Tester-, Team-, Support-, Vorlagen- und
Coins-Bereichen. Lange `WebsiteSelect`-Listen bieten automatisch eine Suche;
die Zeitzonenauswahl im Support-Warteraum bietet verfügbare IANA-Zeitzonen.

Pfeiltasten bewegen die Auswahl, Enter bestätigt, Escape schließt und Tab
setzt die Navigation fort. Deaktivierte Einträge und Gruppen bleiben gesperrt.
Mehrfachauswahl bleibt geöffnet. Formulare, `selectedOptions`, erforderliche
Felder und Zurücksetzen funktionieren über ein unsichtbares Formularfeld;
dieses öffnet keine Browser- oder Betriebssystem-Auswahlliste.

Menüs liegen über den Karten und bleiben auf kleinen Bildschirmen im sichtbaren
Bereich. Eigene Untermenüs, etwa im Emoji-Picker, schließen ihr übergeordnetes
Popup beim Anklicken nicht. Hell- und Dunkelmodus nutzen die vorhandene Palette.

## Kanäle und Rollen

- Rollen: höchste Rolle zuerst, `@everyone` zuletzt, bei gleicher Position
  der Discord-Vorrang anhand der ungerundeten ID.
- Kanäle: zuerst Kanäle ohne Kategorie, anschließend Kategorien in ihrer
  Discord-Reihenfolge und die zugehörigen Text-/Foren- und Sprachkanäle in der
  Reihenfolge von Discord. Text und Sprache haben getrennte Positionsbereiche.
- Eine gefilterte Liste, etwa nur Sprachkanäle, behält diese relative Reihenfolge.
- Fehlende Rechte werden angezeigt oder sperren einen Eintrag; sie verschieben
  ihn nicht mehr nach vorne oder hinten. Namen werden nicht alphabetisch sortiert.
- Angezeigte Auswahl-Chips folgen ebenfalls der Discord-Reihenfolge, ohne die
  gespeicherte Auswahl oder frei einstellbare Teamlisten-Ebenen umzusortieren.

`bot/utils/discord_choices.py` liefert die gemeinsame Reihenfolge. Der allgemeine
Kanal-Endpunkt enthält zusätzlich Kategorie-, Positions- und Ordnungsdaten.
Musik, Support-Warteraum, Teamliste, Team-Update, Aktivitäts-Check, Sticky,
Honeypot, Server-Statistiken, Logs und weitere Auswahlquellen verwenden dieselbe
Sortierung. `dashboard/lib/discord-order.ts` sortiert auch explizit an die
gemeinsamen Picker übergebene Optionen, sofern Positionsdaten vorhanden sind;
ohne Metadaten bleibt die bereits vom Endpunkt gelieferte Reihenfolge erhalten.

Die gemeinsamen Kanal-/Rollen-Picker bündeln anfängliche Anfragen. Beim Öffnen
wird neu gelesen, ohne die bisherigen Namen während des Ladens auszublenden.
Explizit vom Modul gelieferte Optionen werden beim Aktualisieren dieses Moduls
erneuert. Das ist keine kontinuierliche Discord-Gateway-Verbindung im Browser.

## Neue Auswahlfelder entwickeln

`WebsiteSelect` akzeptiert bestehende `option`-/`optgroup`-Kinder und die üblichen
Select-Props. Für Kanäle und Rollen bevorzugt `ChannelPicker`, `RolePicker` oder
die jeweilige Mehrfachauswahl verwenden. Native `select`- und `datalist`-Elemente
in Dashboard-Komponenten werden durch ESLint abgewiesen. Die versteckte
Formularimplementierung in `components/ui/website-select.tsx` bleibt ausgenommen.

Bestehende Feldstile berücksichtigen `[data-website-select-trigger]`.
Layout-Regeln für den äußeren Kasten können `[data-website-select]` ansprechen.
`PopoverLayer` speichert seine Elternbeziehung, damit verschachtelte Portale als
Teil ihres übergeordneten Menüs behandelt werden.

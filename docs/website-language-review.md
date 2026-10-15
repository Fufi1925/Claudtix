# Website: Deutsch und Englisch

Die Sprachwahl oben auf der Website gilt für Homepage, Dashboard, Admin-Bereich,
Anmeldung und die Web-Schritte der Discord-Verifizierung.

## Übersetzungen pflegen

- Kurze neue Schlüssel können in `dashboard/lib/i18n/translations.ts` liegen.
- Bestehende deutsche UI-Phrasen werden in den JSON-Batches unter
  `tools/i18n_work/` übersetzt. Die Website-Durchsicht ergänzt die Batches
  `batch_036_website_review.json` und `batch_037_live_support_and_fragments.json`.
- Texte mit Laufzeitwerten gehören nach `dynamic_pairs.json`. Die nummerierten
  Platzhalter müssen in beiden Sprachen erhalten bleiben.
- Anschließend `python tools/build_dom_translations.py` ausführen. Die erzeugte
  `dom-translations.ts` nicht von Hand bearbeiten.
- `python tools/find_missing_translations.py` erstellt eine Kandidatenliste.
  Groß- und Kleinschreibung sowie weitere deutsche Signalwörter werden erkannt.
  Die Liste enthält auch technische Selektoren, Eigennamen und separat bereits
  zweisprachig implementierte Texte. Sie verlangt eine inhaltliche Durchsicht;
  ihre Länge ist keine Zahl tatsächlich unübersetzter Bildschirmtexte.

## Funktionsnamen und Suche

`dashboard/lib/i18n/navigation.ts` enthält kontextbezogene Bezeichnungen für
Tabs. Beispielsweise heißt Abschied auf Englisch **Goodbye**. Die Voice-Gruppe
heißt **Sprachkanäle / Voice**; Sicherheitschecks werden nicht als Verb übersetzt.
Die Seitenleisten, Tab-Kopfzeilen und globale Suche verwenden diese Namen.
Suchindizes berücksichtigen beide Sprachen und behalten die vorhandenen
Suchbegriffe und Routen bei. Auch der Support-Warteraum ist global auffindbar.

## Dynamische Bereiche

Der Support-Warteraum rendert seine UI-Texte direkt mit React über
`useWebsiteText`. Darunter fallen Einrichtung, Wochentage, Öffnungszeiten,
Audioimport, Berechtigungshinweise, Speichern, Wartezeiten und die deutschen
Verbindungsdiagnosen aus dem Bot. Die Benutzer-, Rollen-, Kanal- und Dateinamen
innerhalb dieses Bereichs werden unverändert angezeigt. Zahlen und Zeiten im
Warteraum sowie in Statistik-, Bot-Einstellungs- und Coin-Ansichten verwenden
die gewählte Website-Sprache.

Die Anmeldung und Dashboard-Ladeanzeigen berücksichtigen die Sprachwahl direkt.
Nach dem Anmelden werden Cookie und lokaler Sprachwert aus derselben gültigen
Kontopräferenz gesetzt, damit das nächste Dokument konsistent startet.

Die Verify-Sicherheitsseite übernimmt die Sprache aus dem expliziten Link oder
Website-Cookie. Eine eigene Sprachwahl aktualisiert Aufgabenbeschriftungen,
Fehlertexte, verbleibende Versuche und das Turnstile-Widget. Sie ändert weder
Aufgaben noch Antworten oder serverseitige Sicherheitsregeln. Ein Sprachwechsel
setzt den Browser-Nachweis zurück, sodass ein altes Widget-Ergebnis nicht als
neue Bestätigung angezeigt wird.

## Inhalte und Prüfung

Bearbeitbare Discord-Nachrichtenvorlagen, Vorschauinhalte, Eigennamen und
Nutzereingaben bleiben in ihrer eingegebenen Sprache. Die ausdrücklich englischen
Discord-Standardnachrichten und animierten Banner sind davon unabhängig.

Für diese Überarbeitung werden Produktionsbuild, TypeScript-Prüfung,
Generatorlauf und statische Quelltext-/Phrasendurchsicht durchgeführt. Es wurden
keine automatisierten Tests ergänzt oder ausgeführt. Echte Discord-OAuth-Sitzungen,
Turnstile-Prüfungen und eine angemeldete Live-Dashboard-Sitzung wurden hier nicht
ausgeführt.

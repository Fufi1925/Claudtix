<p align="center"><img src="../assets/banner/seo.svg" alt="SEO &amp; Vorschauen" width="100%"></p>

# SEO & Vorschauen

## Suchmaschinen

- Öffentliche Seiten haben eigenen Titel, Beschreibung, Canonical und Vorschaubild.
- Deutsch erreicht man über `?lang=de`, Englisch ist der Standard. Beide verweisen aufeinander.
- `/sitemap.xml` und `/robots.txt` entstehen automatisch.
- Dashboard, Konto, Anmeldung und Verifizierung tragen `noindex`.
- Strukturierte Daten beschreiben nur Tatsächliches, also keine erfundenen Bewertungen oder Preise.

Eine bestimmte Platzierung kann niemand garantieren.

### Google Search Console

1. Property `https://cloudtix.vercel.app` anlegen.
2. Mit der HTML-Datei oder `GOOGLE_SITE_VERIFICATION` bestätigen.
3. Sitemap `https://cloudtix.vercel.app/sitemap.xml` einreichen.

## Funktionsseiten

`/features` und die Unterseiten zu Tickets, Moderation, Team und Musik erklären Einrichtung, Rechte und Grenzen. Neue Seiten brauchen Text in beiden Sprachen und einen Eintrag im Seitenkatalog.

## Vorschauen in Discord

Teilt jemand einen Link, zeigt Discord eine Karte mit Bild, Text und Knöpfen. Text, Emojis und Knöpfe stehen in `dashboard/lib/link-preview-cards.ts`, Titel und Beschreibung für Suchmaschinen in `dashboard/lib/link-previews.ts`.

- Vorschauen enthalten nur öffentliche Texte und allgemeine Bot-Zahlen.
- Jede Karte hat eigenen englischen Text und Emojis aus dem Paket „mono“.
- Zahlen stehen nur auf Karten, deren Seite eigene Werte hat. Fehlt ein Wert, entfällt die Zeile.
- Auch geschützte Seiten zeigen Fremden nur diese öffentliche Karte.
- Die Daten dürfen höchstens 3.000 Byte groß sein.

Jede Seite hat ein animiertes Bild für Discord und ein Standbild für andere Dienste. Die Funktionsseiten nutzen das Bild der Startseite. So änderst du ein Bild:

1. Texte, Motive und Farben in `tools/link_preview_banners.json` anpassen.
2. `node tools/build_link_preview_banners.cjs home` ausführen, statt `home` den `slug` der Seite. Das braucht Playwright, ffmpeg, gifsicle und die Schrift Inter.
3. `LINK_PREVIEW_VERSION` in `dashboard/lib/link-previews.ts` erhöhen.

Eine neue Seite braucht einen Eintrag in der Bildliste, in `link-previews.ts` und in `link-preview-cards.ts`. Alle Bilder zusammen bleiben unter 55 MB.

Discord speichert Vorschauen zwischen. Eine Änderung erscheint deshalb oft verspätet.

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

Teilt jemand einen Link, zeigt Discord eine Karte mit Bild, Text und Knöpfen. Alles dafür steht in `dashboard/lib/link-previews.ts`.

- Vorschauen enthalten nur öffentliche Texte und allgemeine Bot-Zahlen.
- Auch geschützte Seiten zeigen Fremden nur diese öffentliche Karte.
- Die Daten dürfen höchstens 3.000 Byte groß sein.

Discord speichert Vorschauen zwischen. Eine Änderung erscheint deshalb oft verspätet.

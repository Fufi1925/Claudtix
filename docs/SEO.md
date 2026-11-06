# CloudTIX: Google-SEO und Veröffentlichung

Stand: 6. November 2026. Zielbegriffe: **CloudTIX**, **CloudTIX Bot** und passende
Discord-Bot-Suchanfragen. Eine bestimmte Google-Platzierung ist kein technisch
garantierbares Ergebnis. Allgemeine Anfragen wie „Discord Bot“ sind wesentlich
breiter als die eigene Marke.

## Umgesetzt

- Sichtbarer Markenname und „Discord-Bot“ in der Hauptüberschrift der Homepage,
  konkrete Beschreibung von Tickets, Moderation, Musik und Teamverwaltung.
- Eigene öffentliche Anleitungen unter `/features`, `/features/tickets`,
  `/features/moderation`, `/features/team` und `/features/music`: tatsächliche
  Funktionen, Einrichtungsschritte, Berechtigungen und Grenzen statt wiederholter
  Keyword-Texte. Musik erklärt ausdrücklich die Auflösung von Spotify-Metadaten
  zu verfügbaren Audioquellen, ohne direktes Spotify-Streaming zu behaupten.
- Homepage-Karten, Übersichtsseite, verwandte Anleitungen und Footer verlinken
  die Funktionsseiten. Inhalte sind bereits im serverseitigen HTML vorhanden.
- Öffentliche Seiten haben englische Metadaten für die englische Ansicht und
  deutsche Metadaten für `?lang=de`. Deutsche und englische Versionen verweisen
  mit `hreflang` aufeinander; `x-default` zeigt zur englischen Version.
  Cookies bleiben eine persönliche Spracheinstellung. Explizite Sprach-URLs
  haben Vorrang. Der Sprachwechsel lädt öffentliche Seiten passend neu;
  Dashboard-Zustand und private Abläufe bleiben davon ausgenommen.
- Jede Sprachfassung hat einen eigenen Canonical. Tracking-Parameter und
  Anker gelangen nicht in Canonical-URLs. Die Sitemap enthält beide Fassungen,
  öffentliche Teamprofile nur einmal und keine erfundenen Änderungsdaten.
- Strukturierte Daten für Organization, WebSite, Service, WebPage und echte
  Breadcrumbs, einschließlich „CloudTIX Bot“ als alternativem Markennamen.
  Keine erfundenen Bewertungen, Rezensionen oder Preise. Keine Zusage eines
  Software-App-Richergebnisses oder FAQ-Richergebnisses.
- Authentifizierte Bereiche bleiben geschützt und `noindex`. Vercel-Vorschauen
  bekommen ebenfalls `noindex`; die Produktionsseite bleibt indexierbar.
- Vorhandene öffentliche Vorschaubilder werden wiederverwendet. Keine neuen
  Bilder, Screenshots oder HTML-Vorschaupakete wurden angelegt.

## Recherche und Plugin-Entscheidung

Die Quellen unten wurden am 6. November 2026 tatsächlich per HTTPS abgerufen.
Die Muster von Dyno, Carl-bot und MEE6 wurden anhand ihrer ausgelieferten
Seitentitel/Beschreibungen untersucht. Daraus lässt sich ihr Marken- und
Funktionsbezug beobachten, **keine bestimmte Google-Platzierung oder Ursache
für geschäftlichen Erfolg**. CloudTIX kopiert keine Texte dieser Anbieter.

- [Google SEO Starter Guide](https://developers.google.com/search/docs/fundamentals/seo-starter-guide):
  hilfreiche Inhalte, verständliche Seitentitel und crawlbare Links.
  Google verwendet das `keywords`-Meta-Tag nicht; Keyword-Stuffing hilft nicht.
- [Google: Title Links](https://developers.google.com/search/docs/appearance/title-link):
  Titel sollen die tatsächlichen Inhalte beschreiben und dieselbe Sprache nutzen.
- [Google: Sprachfassungen](https://developers.google.com/search/docs/specialty/international/localized-versions):
  eigene URLs, vollständige gegenseitige Sprachverweise und Canonicals.
- [Google: Canonicals](https://developers.google.com/search/docs/crawling-indexing/consolidate-duplicate-urls),
  [Sitemaps](https://developers.google.com/search/docs/crawling-indexing/sitemaps/overview),
  [JavaScript SEO](https://developers.google.com/search/docs/crawling-indexing/javascript/javascript-seo-basics).
- [Google: Site Names](https://developers.google.com/search/docs/appearance/site-names):
  WebSite-Daten mit einem konsistenten Namen und optionalem Alternativnamen.
- [Google: Software Apps](https://developers.google.com/search/docs/appearance/structured-data/software-app):
  Das App-Richergebnis verlangt unter anderem echte Bewertungs-/Rezensionsdaten.
  Diese werden für CloudTIX nicht erfunden. Service-Daten sind eine sachliche
  Beschreibung und keine Garantie für ein Google-Richergebnis.
- [Google: Einstellung von FAQ-Richergebnissen](https://developers.google.com/search/updates#removing-faq-rich-result):
  Ankündigung vom 8. Mai 2026, keine Anzeige mehr seit 7. Mai 2026. Die frühere
  Empfehlung zu FAQ-Markup wird deshalb nicht als aktueller SEO-Hebel verwendet.
- [Next.js: Metadata](https://nextjs.org/docs/app/getting-started/metadata-and-og-images)
  und [next-seo: aktuelle Dokumentation](https://github.com/garmeeh/next-seo):
  Für normale Meta-Tags empfiehlt auch next-seo die eingebauten Next.js-Metadaten.
  Das npm-Register meldete `next-seo` 7.3.0. Kein zusätzliches Paket nötig.
- [next-sitemap](https://github.com/iamvishnusankar/next-sitemap), npm 4.2.3:
  nicht zusätzlich installiert, weil bereits native Next.js-Sitemap/Robots-Routen
  bestehen und jetzt die Sprachfassungen einschließen.
- Beobachtete öffentliche Titel:
  [Dyno](https://dyno.gg/) „Dyno - Bot for Discord“;
  [Carl-bot](https://carl.gg/) „Carl-bot Dashboard“;
  [MEE6](https://mee6.xyz/) „Discord Bot | MEE6“.
  Sichtbares Prinzip: Marke, Discord-Bezug und konkrete Funktionen klar benennen.

Für spätere Messungen wurden **Windsor.ai** (unter anderem Google Search Console)
und **Ahrefs** (Keywords, Konkurrenz, Backlinks, Rankings) über die Plugin-Suche
gefunden und vorgeschlagen. Bei Umsetzung waren sie nicht verbunden; es werden
keine angeblichen Search-Console- oder Ahrefs-Daten ausgewiesen. Diese Dienste
sind für die technische SEO-Umsetzung nicht erforderlich.

Eine öffentliche Google-Suchanfrage wurde ausgeführt, lieferte in der verfügbaren
Antwort jedoch keine verlässlich auswertbare Ergebnisliste. Eine ergänzende
Bing-Suche nach „Cloudtix bot“ zeigte die Discord App Directory; das ist keine
Google-Rangmessung. Keine aktuellen Google-Rankings werden daraus behauptet.

## Einmalige Aufgabe im Google-Konto

1. [Google Search Console](https://search.google.com/search-console) öffnen und
   die URL-Präfix-Property **`https://cloudtix.vercel.app/`** wählen oder anlegen.
2. Falls sie noch nicht bestätigt ist: HTML-Tag-Verifizierung auswählen.
   Die Website unterstützt bereits `GOOGLE_SITE_VERIFICATION` als serverseitige
   Vercel-Variable. Nur den Wert aus `content="…"` eintragen und neu deployen.
   Eine DNS-Domain-Property für `vercel.app` lässt sich ohne Kontrolle über die
   übergeordnete DNS-Zone nicht bestätigen. Eine eigene Domain ist hierfür optional.
3. Unter Sitemaps **`https://cloudtix.vercel.app/sitemap.xml`** einreichen.
4. Über URL-Prüfung die Homepage und die Funktionsübersicht kontrollieren und
   gegebenenfalls Indexierung beantragen. Das ist eine Anfrage, keine Garantie.
5. Danach im Leistungsbericht Suchanfragen, Impressionen, Klicks und Positionen
   für CloudTIX, CloudTIX Bot und konkrete Funktionsbegriffe beobachten.

Ohne Zugriff auf das bestätigte Google-Konto kann die Agentin keine
Eigentumsbestätigung oder Sitemap-Einreichung behaupten. Ein unverifizierter
Sitemap-Ping und künstliche Backlinks ersetzen das nicht. Echte Verweise etwa
vom offiziellen Discord-App-Eintrag oder anderen eigenen Profilen können auf die
kanonische Homepage zeigen; fremde Profile wurden nicht verändert.

## Reproduzierbare Prüfungen

- `cd dashboard && node --test tests/public-seo.test.cjs tests/website-language.test.cjs tests/security-boundaries.test.cjs tests/middleware-private-tls.test.cjs`
- `dashboard/node_modules/.bin/tsc --project dashboard/tsconfig.json --noEmit --incremental false`
- `node tools/check_public_seo.cjs /tmp/cloudtix-seo-proof.json`
  verwendet die echten öffentlichen Routen, das Root-Layout und die Middleware
  mit einem ausschließlich lokalen synthetischen Backend. Ohne Screenshots,
  HTML-Exporte, Produktionssitzungen oder Änderungen echter Serverdaten.

Der Commit-Text nennt nur tatsächlich erfolgreich abgeschlossene Prüfungen.
Live-Prüfungen nach Veröffentlichung kontrollieren zusätzlich HTTP-Antworten,
Sprach-Metadaten, Sitemap, Robots und den Schutz privater URLs.

Prüfergebnis vor dem Push: **19 Node-Tests bestanden**, TypeScript ohne Fehler.
Der Browserlauf prüfte **14 öffentliche Sprachfassungen ohne JavaScript** sowie
Googlebot-Inhaltsgleichheit, Sprachwechsel mit aktualisierten Metadaten,
Canonicals/hreflang, Sitemap/Robots, unbekannte Funktionspfade (404), private
Anmeldeweiterleitung mit `noindex`, Header-Validierung und Desktop-Überlauf.
Keine unerwarteten Browserfehler; ausschließlich synthetisches lokales Backend.

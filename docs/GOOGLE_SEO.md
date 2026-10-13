# Google SEO für CloudTIX

## Technische Einrichtung

Die öffentliche Domain kommt aus dem vorhandenen `websiteOrigin()`-Helper.
In Produktion ist aktuell `https://cloudtix.up.railway.app` hinterlegt. Sitemap,
Canonical-Links, strukturierte Daten und Vorschau-URLs verwenden dieselbe
Origin wie die vorhandene Website-Konfiguration. Es wurde keine neue Domain
oder Weiterleitung erfunden und keine OAuth-Konfiguration geändert.

- Die Homepage hat einen konkreten Titel und eine Beschreibung für Discord-Bot,
  Tickets, Moderation und Community-Funktionen.
- Öffentliche Hauptseiten haben serverseitige Metadaten mit Canonical-URL,
  Open Graph, Vorschaubild und Google-Indexierungsregeln. Dokumentation und
  Befehlsübersicht erhalten diese über ein Server-Layout; ihre vorhandene
  Browser-Oberfläche bleibt erhalten.
- `/sitemap.xml` enthält die öffentlichen Seiten aus dem bestehenden
  Seitenkatalog und die ausdrücklich öffentlichen Teamprofile. Dashboard,
  Konto, Anmeldung, Bewerbungen und private Ideenbereiche sind ausgeschlossen.
  Änderungen werden stündlich neu berücksichtigt. Es werden keine künstlichen
  Änderungsdaten bei jedem Abruf erzeugt.
- `/robots.txt` verweist auf die Sitemap und erlaubt das Rendern der Website
  einschließlich CSS, JavaScript und ausgewählter öffentlicher API-Daten.
  Sonstige API-Pfade sind nicht für das Crawling vorgesehen.
- Konto-, Dashboard-, Login-, Verifizierungs-, Transkript-, private Ideen- und
  interne Seiten erhalten `noindex` und `nofollow`. Zusätzlich setzt die
  HTTP-Konfiguration `X-Robots-Tag` für diese Routen und API-Antworten. Andere
  unbekannte Seiten sind standardmäßig nicht indexierbar, bis sie eigene
  öffentliche Metadaten erhalten. Der Zugriffsschutz bleibt weiterhin die
  vorhandene Anmeldung und Rechteprüfung.
- Private HTML-Seiten sind in robots.txt nicht pauschal gesperrt, damit Google
  die `noindex`-Kennzeichnung tatsächlich lesen und früher indexierte URLs
  entfernen kann. Bilder für öffentliche Link-Vorschauen bleiben abrufbar.
- Öffentliche Seiten erhalten JSON-LD für `Organization` und `WebSite`, auf
  Unterseiten zusätzlich `BreadcrumbList`. Verwendet werden nur echte öffentliche
  Beschreibungen und das Markenlogo. Keine erfundenen Bewertungen, Preise,
  Auszeichnungen oder Kontodaten. Der JSON-Inhalt wird gegen einen vorzeitigen
  Script-Abschluss durch HTML-Zeichen abgesichert.
- Der lesende Root-Endpunkt der öffentlichen Befehlsübersicht ist nun auch ohne
  Discord-Anmeldung erreichbar. Dadurch können Besucher und Google die vorhandene
  Suche/Befehlsliste laden. Nur `GET /api/bot/commands/` beziehungsweise der
  Root ohne abschließenden Slash ist freigegeben; Schreibmethoden und zusätzliche
  Unterpfade werden nicht freigegeben.

## Google Search Console

Die Codeänderung erstellt keine Google-Property und reicht keine Sitemap bei
Google ein. Dafür ist der Zugriff auf die Search Console des Website-Inhabers
erforderlich. In dieser Sitzung steht kein Search-Console-Zugriff bereit.

Nach Veröffentlichung:

1. [Google Search Console](https://search.google.com/search-console/welcome)
   öffnen und die URL-Präfix-Property `https://cloudtix.up.railway.app/`
   auswählen oder hinzufügen. Bei einer eigenen Domain die tatsächliche
   konfigurierte Origin verwenden.
2. Die Inhaberschaft bestätigen. Die vorhandene Datei
   `/google7f739ae7367c3e3f.html` bleibt unverändert verfügbar. Sie hilft nur,
   wenn Google für dieses Konto genau diese Datei verlangt; ihre bloße Existenz
   beweist keine abgeschlossene Bestätigung.
3. Alternativ den öffentlichen `content`-Wert des von Google angezeigten
   HTML-Tags als `GOOGLE_SITE_VERIFICATION` in der Deployment-Umgebung setzen
   und neu veröffentlichen. Das Projekt erzeugt daraus das Meta-Tag
   `google-site-verification`. Kein Google-API-Key und kein Login-Token nötig.
4. Unter **Sitemaps** `sitemap.xml` einreichen.
5. Unter **URL-Prüfung** die Homepage und die wichtigsten öffentlichen Seiten
   prüfen und die Indexierung beantragen. Danach Seitenindexierung und Leistung
   in der Search Console verfolgen.

Bei einem Domainwechsel erst Deployment-Origin, DNS und bestehende Discord-
Redirects konsistent umstellen. Nicht nur die Canonical-Adresse auf eine
abweichende Domain ändern. Es gibt keine künstlichen `hreflang`-URLs: Deutsch
und Englisch verwenden derzeit dieselben URLs mit einer Spracheinstellung.

Es wurde kein Analytics-Script, kein Google-Tracking und keine neue Cookie-
Anforderung eingebaut. Google entscheidet nach Veröffentlichung selbst über
Aufnahme, Darstellung und Platzierung.

## Durchgeführte Prüfungen

Produktionsbuild mit TypeScript und ESLint erfolgreich; vorhandene Hinweise
zu Bildern und Hooks bleiben. Generierte robots.txt, XML-Sitemap und
HTTP-Header-Konfiguration wurden als Build-Artefakte durchgesehen. Die Sitemap
enthält in der Standardkonfiguration 14 öffentliche URLs und keine
Dashboard-/Konto-URLs. `git diff --check` erfolgreich. Keine Tests hinzugefügt
oder ausgeführt; kein Browser-, Google-Crawling- oder Livetest. Die
Search-Console-Property, Bestätigung und Einreichung sind nicht erfolgt.

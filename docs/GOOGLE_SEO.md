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

### Google-Sicherheitsmeldung „Irreführende Seiten“

Diese Einstufung wird durch Safe Browsing beziehungsweise die Search Console
verwaltet. Sitemap, Canonical-URLs und `noindex` heben eine Sicherheitsmeldung
nicht auf. Wenn Google unter Beispiel-URLs „Nicht zutreffend“ zeigt, muss die
betroffene gesamte Property einschließlich öffentlich erreichbarer Unterseiten,
Downloads und Weiterleitungen geprüft werden. Eine Umbenennung der Domain,
versteckte Inhalte für Google oder eine pauschale Behauptung „Fehlalarm“ ersetzt
die Bereinigung nicht.

Bei der Quelltext-Durchsicht wurden die Anmeldewege zur offiziellen
Discord-OAuth-Anmeldung und die lokalen Rückkehrziele betrachtet. In den
betrachteten Login-Seiten wurde keine Abfrage des Discord-Passworts gefunden;
das ist keine vollständige Prüfung des veröffentlichten Systems. Ein unklarer
Datenschutzhinweis wurde korrigiert: freigegebene Discord-Daten werden auch
serverseitig gespeichert und liegen nicht nur im Sitzungs-Cookie. Die
Anmeldeseite erklärt nun vor dem Button den eigenständigen Dienst, das
Discord-Ziel, die Datenfreigaben und den berechtigten Administrationszugriff.
Diese Transparenzkorrektur ist keine bestätigte Ursache oder Aufhebung der
Google-Meldung.

Die Live-Prüfung der bestätigten Domain `https://cloudtix.up.railway.app/` und
des öffentlichen Google-Status war in dieser Codex-Umgebung mit Proxy-HTTP 403
blockiert. Die benötigten Hosts wurden in einem Umgebungskonfigurationsentwurf
ergänzt, ohne die bisherigen Netzwerkziele zu entfernen. Erst nach Übernahme
dieser Freigabe kann die Live-Prüfung fortgesetzt werden. Die Anmeldung am
Google-Konto und die Search-Console-Property wurden nicht verändert.

Nach einer abgeschlossenen Prüfung und gegebenenfalls Bereinigung:

1. Änderungen veröffentlichen und die tatsächlich ausgelieferten Seiten
   einschließlich Weiterleitungen und eingebundener Ressourcen erneut prüfen.
2. In Search Console unter **Sicherheitsprobleme → Überprüfung anfordern**
   konkret die geprüften Bereiche und tatsächlich vorgenommenen Änderungen
   beschreiben. Nicht behaupten, alle schädlichen Inhalte seien entfernt,
   wenn die Ursache noch unbekannt ist.
3. Googles Entscheidung abwarten. Die Meldung kann nicht im Website-Code
   direkt zurückgesetzt werden.

### Technische SEO-Prüfung

Produktionsbuild mit TypeScript und ESLint erfolgreich; vorhandene Hinweise
zu Bildern und Hooks bleiben. Generierte robots.txt, XML-Sitemap und
HTTP-Header-Konfiguration wurden als Build-Artefakte durchgesehen. Die Sitemap
enthält in der Standardkonfiguration 14 öffentliche URLs und keine
Dashboard-/Konto-URLs. `git diff --check` erfolgreich. Keine Tests hinzugefügt
oder ausgeführt; kein Browser-, Google-Crawling- oder Livetest. Die
Search-Console-Property, Bestätigung und Einreichung sind nicht erfolgt.

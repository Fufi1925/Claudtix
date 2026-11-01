# Neue Homepage als getrennte Vorschau

## Ziel und Umfang

Die beiden bereitgestellten Bildschirmvideos dienen als Gestaltungsreferenz:
Schwarz-Weiß, große Typografie, beim Scrollen wechselnde Handyansichten,
Texteinblendungen und der Vergleich verteilter Tools mit einem gemeinsamen
Dashboard. Die Inhalte und Bilder gehören zu CloudTIX.

Die neue öffentliche Route lautet ausschließlich `/new-homepage`. Die Dateien
der bisherigen Startseite, das Root-Layout, die Navigation, das Dashboard und
die API bleiben unverändert. Die Vorschau wird nicht in die Navigation oder
Sitemap aufgenommen und erhält `noindex, nofollow`.

## Enthaltene Bereiche

- Hero mit CloudTIX-Logo, schwebenden Funktionshinweisen und echten Links zum
  Einladen des Bots und zum Dashboard.
- Vier per Scrollen oder Kapitelknopf wechselnde Handyansichten: Übersicht,
  Module einrichten, Team/Schichten und Support-Warteraum.
- Interaktive, ausdrücklich als Beispieldaten gekennzeichnete Vorschau:
  Modulschalter, lokale Speicherbestätigung und Übernahme eines Supportfalls.
  Diese Aktionen senden keine Schreibanfragen an einen echten Server.
- Scrollabhängige Texteinblendung, Tool-Vergleich, Funktionskarten, Cloudy,
  Einrichtungsschritte, Premium-Verweis, FAQ und Abschlussbereich.
- Live-Zahlen erst bei Annäherung an den Zahlenbereich über den bestehenden
  Website-Proxy; bei Fehlern keine erfundenen Ersatzwerte.
- Deutsch und Englisch über die vorhandene Sprachauswahl. Eigene dunkle
  Schwarz-Weiß-Fläche unabhängig vom Website-Theme. Kleine Touch-Geräte
  berücksichtigen reduzierte Bewegung; bestehende Desktop-Bewegungsregeln
  bleiben erhalten. Animationen pausieren bei verstecktem Browser-Tab.

## Ausgeführte Prüfungen

- Produktions-Build mit Next.js/webpack erfolgreich, einschließlich TypeScript.
- React-/Next-Core-Web-Vitals-Prüfung der neuen TSX-Dateien ohne Fehler.
  Absichtlich vorhandene lokale GIF-/Icon-Bilder wurden von der reinen
  `no-img-element`-Empfehlung ausgenommen; keine Regeln der bestehenden
  Website wurden verändert.
- Bestehender Sprach-Regressionscheck erfolgreich.
- Zusätzlich den final gebauten Stand geprüft: dunkle Vorschau auch bei hellem
  Website-Theme, reduzierte Bewegung auf Touch-Geräten, Desktop-Bewegungsregel
  und Bedienung der Demo-Schalter/Speicherbestätigung mit Tab, Leertaste und Enter.
- Chromium-Browserprüfung bei 1440 × 1000, 390 × 844, 360 × 740 und
  768 × 1024 auf Deutsch sowie 390 × 844 auf Englisch erfolgreich.
- Alle vier Kapitel, Schalter, lokale Speicherbestätigung, Support-Übernahme,
  Vergleich und FAQ bedient. Kein seitliches Überlaufen und keine
  JavaScript-Fehler. Rückkehr zur bisherigen Homepage geprüft.
- Zahlen fließen durch den echten lokalen Next-Proxy zu einem isolierten
  HTTP-Testbackend und zurück in die Anzeige. Laden erst in Sichtnähe und
  nur einmal. Dafür ausschließlich synthetische Schlüssel und Beispieldaten;
  keine produktiven Discord-, Datenbank- oder Serverzugänge verwendet.

Die Screenshots und ausführlichen Browserergebnisse liegen im lokalen
Ausgabeordner `output/new-homepage`. Eine echte Internet-Ladezeit unter
50 Millisekunden wird durch diese lokalen Prüfungen nicht behauptet.

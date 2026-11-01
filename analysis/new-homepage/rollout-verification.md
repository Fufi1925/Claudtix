# Neue Homepage als reguläre Startseite

Die Vorschau ersetzt auf ausdrücklichen Nutzerwunsch die bisherige Startseite unter `/`.
`/new-homepage` leitet dauerhaft mit HTTP 308 auf `/` weiter. Die bestehenden
öffentlichen SEO-Metadaten und Navigationsziele features/setup/premium/faq/cloudy bleiben erreichbar.

## Änderungen

- Mobile Einstiegsansicht: Navigation und vollständiger großer CloudTIX-Schriftzug;
  der Einführungstext beginnt erst unter dem ersten Bildschirm.
- Mobile Handyvorschau ohne fixierte Scrollstrecke. Vier beschriftete Kapitel
  wechseln direkt per Knopf, ohne die Seite zu verschieben. Vorschauhöhe 837 Pixel
  in den geprüften mobilen Größen. Desktop-Scrollstrecke ebenfalls verkürzt.
- Der Tool-Vergleich startet nach 550 ms automatisch, wenn seine Mitte die
  mittleren 20 Prozent des Bildschirms erreicht. Eine bewusste manuelle Auswahl
  bleibt erhalten. Unsichtbare Browser-Tabs lösen keine Wiedergabe aus.
- Echte API-Zahlen zählen beim ersten Sichtbarwerden in 650 ms hoch. Kein Neustart
  beim Zurückscrollen, keine erfundenen Ersatzwerte. Reduzierte Touch-Bewegung
  zeigt sofort den Endwert; Screenreader erhalten den fertigen Wert.

## Tatsächliche Prüfungen

- TypeScript ohne Fehler, React/Next-Lint ohne Fehler, Produktionsbuild erfolgreich.
  Vorhandene lokale Bild-Tags bleiben von der reinen no-img-element-Empfehlung ausgenommen.
- Chromium auf 320x568, 360x740, 390x844, 430x932, 768x1024 und 1440x1000.
  Deutsch und Englisch; zusätzlich reduzierte Bewegung auf 390x844.
- Vollständiger Schriftzug innerhalb des ersten mobilen Viewports gemessen.
  Kapitelwechsel nach Abschluss des nativen Sichtbarkeitsscrollens ohne Seitenbewegung.
- Vergleich vor der Bildschirmmitte inaktiv, in der Mitte automatisch aktiv,
  manuelle Auswahl nach erneutem Scrollen erhalten.
- Zahlen über echten lokalen Next-BFF mit isoliertem HTTP-Testbackend geladen:
  vor Sichtbarkeit 0, Zwischenwert während Animation, Endwert 137, keine Wiederholung.
- HTTP 200 für `/`, HTTP 308 auf `/` für die alte Testroute.
  Keine JavaScript-Fehler und kein horizontales Überlaufen in allen sieben Fällen.
- git diff --check erfolgreich. Keine Abhängigkeiten oder Produktionsschlüssel geändert.

Browserprotokoll und Screenshots: lokaler Ausgabeordner `output/homepage-rollout`.
Diese Prüfungen behaupten keine garantierte Internet-Ladezeit.

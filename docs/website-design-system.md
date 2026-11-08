# Einheitliche Website-Gestaltung

Die 20 Regeln aus der Nutzerreferenz gelten für neue Website- und
Dashboard-Oberflächen. Die gemeinsamen Grundlagen stehen in
`dashboard/app/design-system.css`, öffentliche Seiten in
`components/public-design-refinement.css`, die Dashboard-Schalen einschließlich des monochromen Serverbereichs in
`components/dashboard/design-refinement.css`.

Fachliche Zustände, echte Premium-/Beta-Grenzen, Eingaben und Discord-Vorschauen
bleiben erkennbar. Der gespeicherte weiße/orange Kontoakzent bleibt erhalten.
Die warme Akzentfarbe der öffentlichen Seiten markiert wichtige Aktionen;
Warnungen und Fehler behalten ihre eigenen Bedeutungen.

| Regel | Umsetzung |
| --- | --- |
| 1. Füll-Badges entfernen | Allgemeines Hero-Werbebadge, nummerierte Kapitelplaketten und wiederholter Modulticker entfernt. Fachliche Zustandskennzeichnungen bleiben. |
| 2. Doppelte Labels vermeiden | Der gemeinsame Dashboard-Kopf erzeugt kein pauschales „Dein Workspace“ mehr. Das Modulverzeichnis in den Docs ist eine lesbare Liste statt einer Ansammlung von Pillen. |
| 3. Keine zufällige Kursivschrift | Metrikbeschreibungen, Formularhinweise und vorhandene UI-Kursivklassen in Textabsätzen sind aufrecht. Nutzereigene Texte bleiben erhalten. |
| 4. Monospace gezielt verwenden | Formular-/Tabellenüberschriften, Footer und öffentliche Abschnittslabels verwenden die UI-Schrift. Code, Befehle und IDs bleiben fachlich unterscheidbar. |
| 5. Designsystem verwenden | Gemeinsame Farb-, Abstands-, Radius- und Bewegungsvariablen; Button, Card und Input verwenden diese Grundlagen; bewusst gesetzte Komponentenfarben und Varianten bleiben möglich. |
| 6. Produkt zeigen | Die Homepage zeigt direkt eine bedienbare Dashboard-Ansicht mit echten gemeinsamen UI-Komponenten und ausdrücklich gekennzeichneten lokalen Beispieldaten. |
| 7. Hauptfunktion vergrößern | Die Dashboard-Ansicht belegt bis zu 1080 Pixel Breite. Übersicht, Tickets und Musik lassen sich direkt ausprobieren. |
| 8. Durch Abstand gruppieren | Einheitliche Abstände zwischen Kopf, Inhalt, Feldern und Kennzahlen. Zusammengehörende Einstellungen stehen innerhalb einer ruhigen Karte. |
| 9. Konkrete Überschriften | Homepage, Docs, Befehle, Premium, Team, Bewerbung und Status benennen ihre Inhalte statt allgemeiner Werbesätze. |
| 10. Hauptaktion betonen | Kontrastreiche Primäraktion, zurückhaltende Nebenaktion. Bestehende echte Speichern-Handler bleiben im Dashboard-Kopf. |
| 11. Eine Akzentfarbe | Warmer Akzent für öffentliche Hauptaktionen, aktive Demo-Tabs und Fokus. Im Dashboard gilt weiterhin die Kontoauswahl. |
| 12. Einheitliche Icons | Lucide-Symbole mit gemeinsamer Strichstärke; Navigations- und Metriksymbole haben feste Größen. Eigene CloudTIX-Motive werden nicht ausgetauscht. |
| 13. Dekoration reduzieren | Schwebende Hero-Plaketten, Orbits, Metrik-Glows, Mausverfolgung und dekorative Statuskurve entfernt. Wolken und vorhandene Cloudy-Funktionen bleiben dezent. |
| 14. Verschachtelte Radien | Außenradius und Innenabstand definieren den Innenradius; im Produktfenster 20 − 8 = 12 Pixel. |
| 15. Textkontrast erhöhen | Gemeinsame Sekundärtexte und Hinweise erhalten eigene dunkle/helle Tokens. Kein Verlauf bis ins Dunkelgrau in Hauptüberschriften. |
| 16. Überschriften passend umbrechen | `text-wrap: balance`, sinnvolle Textbreiten und responsive Größen. Untrennbare lange Inhalte dürfen umbrechen. |
| 17. Optisch ausrichten | Titel und Aktion oben bündig; feste Iconkästen, kontrollierte Abstände und gleich hohe Aktionsflächen. |
| 18. Tabellenziffern | Tabellen, Uhrzeiten, numerische Eingaben und Kennzahlen verwenden `tabular-nums`. |
| 19. Ladezustände | Gemeinsame, layoutfüllende Skeletons für Website, Dashboard und Serverbereiche; ein übersetztes Statuslabel. Live-Zahlen kennzeichnen den Ladevorgang ausdrücklich. |
| 20. Nützliche Rückmeldung animieren | Schalter, laufende Speicherung, bestätigtes Speichern und Nachladen verwenden die gemeinsame kurze Rückmeldung. Fehler löschen keinen Entwurf und erzeugen keine Erfolgsanzeige. |

## Prüfen

`tools/check_design_refinement.cjs` kompiliert die echten Styles einschließlich
Hellmodus- und Bewegungs-PostCSS und prüft die tatsächlichen React-Komponenten
in Chromium. Backend-Antworten und Speichervorgänge sind ausschließlich
synthetisch. Die Prüfung erstellt JSON-Ergebnisse, keine Bilder und keine
HTML-Exporte. Sie deckt Produktbedienung per Maus und Tastatur, DE/EN,
Speichern/Fehler, Kontoakzente, erhaltene Discord-Vorschautexte, Kontrast der Hauptaktionen und mehrere Fensterbreiten ab.

Die Team-/Rechtsseiten verwenden im Browserlauf ihre echten gemeinsamen
Überschriften mit Testinhalten; dabei werden keine privaten Teamdaten geladen.
Der geschützte Produktions-Dashboardzugang wird dadurch nicht als live geprüft
ausgegeben. TypeScript und bestehende Sprach-/SEO-Prüfungen ergänzen den Lauf.

# Website: echter Hellmodus und Themenwechsel

Der Schalter mit Sonne und Mond gilt für die öffentliche Website, Anmeldung,
Verifizierung, persönliche und Server-Dashboards, Admin-Bereich sowie Dialoge
und Cloudys Bedienoberflächen. Neue Nutzer starten weiterhin dunkel. Die Auswahl
bleibt unter `dashboard-theme` im Browser gespeichert und wird vor dem ersten
Paint eingelesen; andere geöffnete Tabs übernehmen Änderungen ebenfalls.

## Helle Gestaltung

`dashboard/app/theme-palette.css` definiert eigene helle Farben: ein blassgrauer
Seitenhintergrund, weiße Karten, leicht getönte Eingabefelder, dunkelblaue bis
schiefergraue Schrift, sichtbare Rahmen, dezente Schatten und dunklere lesbare
Statusfarben. Admin-Akzente, Seitenleisten, Auswahlzustände, native Formularfelder,
Scrollbars, Toasts und Diagrammbeschriftungen erhalten passende Farben.

Es gibt keine Farbinvertierung und keinen Filter auf html, Bildern oder Medien.
Bilder, GIFs, Videos, Canvas-Inhalte, Flaggen und Cloudys Gesicht/Kleidung bleiben
in ihren Originalfarben. Weißes Marken-Artwork erhält bei Bedarf eine dunkle
kleine Unterlage. Discord-Nachrichten-, Profil- und Namensvorschauen werden
bewusst mit `data-theme-fixed="dark"` auf einer Discord-Fläche dargestellt, damit
Nutzer ihre echten Nachrichtenfarben und gewählten Namenseffekte beurteilen
können. Der umgebende Editor folgt weiterhin dem gewählten Website-Design.

Ältere Komponenten enthalten viele feste Farben. Der Build-Schritt
`dashboard/postcss/light-theme.cjs` ergänzt dafür echte, an
`html[data-theme="light"]` gebundene CSS-Regeln. Er berücksichtigt die Rolle der
Farbe (Fläche, Schrift, Linie, Schatten, Status), CSS-Variablen, Tailwind-
Deckkraft, Verläufe, Pseudoelemente, Hover/Fokus, Media Queries und CSS Modules.
Die Regeln verwenden eine festgelegte Palette; sie wenden keine Pixel- oder
Laufzeit-Farbfilter an. Originale dunkle Regeln bleiben erhalten. Vektor-Artwork,
Masken und Animations-Keyframes werden nicht umgefärbt. Das explizite
Palettenstylesheet wird nicht erneut durch diese Kompatibilitätsstufe verarbeitet.

Inline-Oberflächen, Toasts und SVG-Diagramme verwenden ergänzend gemeinsame
`--theme-*`-Variablen mit ihren bisherigen dunklen Farben als Fallback. Gespeicherte
Discord-Nachrichten und dynamische Nutzerfarben werden nicht umgeschrieben.
Neue Oberflächen sollten diese gemeinsamen Tokens direkt verwenden.

## Animation

`dashboard/lib/theme.ts` koordiniert alle Schalter. In Browsern mit
View-Transitions-API wird die tatsächlich neu gerenderte Seite als wachsender
Kreis von der oberen rechten Viewport-Ecke eingeblendet, sowohl bei Hell → Dunkel
als auch bei Dunkel → Hell. Der Übergang dauert 680 ms. Scrollposition, Fokus,
Formulare und Dialoge werden nicht durch ein erneutes Mounten ersetzt.

Ein gemeinsamer Busy-Zustand verhindert konkurrierende Umschaltungen. Bei
abgebrochenen Animationen wird das Zielthema trotzdem gesetzt und die Sperre
aufgehoben. Ohne View-Transitions-API gibt es einen 380-ms-Farbkreis mit kurzem
Ausblenden nach dem Themenwechsel. Bei reduzierter Bewegung, ausgeblendetem
Dokument oder fehlender Web-Animations-API erfolgt die Umschaltung direkt.
Browser-Chrome, native Farbschemata und Theme-Schalter bleiben synchron.

## Build und Cache

PostCSS läuft nach Tailwind; für bestehende Komponenten sind dadurch keine
zusätzlichen `light:`-Klassen nötig. Die bereits aufgelösten Versionen von
`postcss-selector-parser` und `postcss-value-parser` sind als direkte
Entwicklungsabhängigkeiten samt Lockfile eingetragen. Der Theme-Compiler meldet sich als
Stylesheet-Abhängigkeit. Zusätzlich führt `next.config.js` ihn und die
PostCSS-Konfiguration in den Webpack-Build-Abhängigkeiten, damit alte CSS-Caches
beim Ändern der Palette nicht erhalten bleiben. Ein vorhandener Cache aus der
Zeit vor dieser Abhängigkeitsregistrierung wurde für den Neuaufbau beiseitegelegt.

## Prüfungen

TypeScript, ESLint für Theme-Steuerung/Schalter/Toasts und JavaScript-Syntax
wurden statisch geprüft. Der PostCSS-Durchlauf über app/components sowie der
Next.js-Produktionsbuild mit deaktiviertem Lint wurden ausgeführt. Die erzeugten
CSS-Regeln wurden einschließlich Tailwind-Text, Dialog-Scrim, Cloudy-Menüs und
Wardrobe statisch durchgesehen. Es wurden keine automatisierten Tests und keine
angemeldete Browser- oder geräteübergreifende visuelle Prüfung ausgeführt.
Die tatsächliche Animation auf echten Browsern ist daher nicht live bestätigt.

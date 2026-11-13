# Nutzer-Dashboard: Gestaltung

## Sicherung und Geltungsbereich

Ausgangsstand: `807cf8b4273d77bdf1efe997158dc5ec4a6a95eb`.
Die Branch `backup/user-dashboard-before-unslop-807cf8b4` sichert diesen Stand
lokal und auf GitHub. Sie enthält auch das bisherige Design.

Die neue Gestaltung gilt für die gesamte Nutzeroberfläche unter `/dashboard`:
Serverauswahl, persönliche Tabs, Serverübersicht und alle Servermodule,
einschließlich verschachtelter Seiten. Der bisher gesondert gestaltete Server
behält seine eigenen Funktionen und Navigation und erhält dieselbe ruhigere
Schrifthierarchie. `/dashboard/admin` und dessen Unterseiten bekommen weder
`ct-user-dashboard` noch `data-user-dashboard`. Öffentliche Seiten ebenfalls nicht.

## Richtung und Befund

- Produkt: Discord-Server mit ihren Modulen und ihrem Team verwalten.
- Charakter: ruhig, präzise, freundlich.
- Welt: eine Serverzentrale mit neutralen Flächen und klaren Zuständen.
- Schwerpunkte: echte Serveraktivität und Modulstatus.
- Signatur: Cloudy als vorhandener Markencharakter.

Im Ausgangsstand konkurrierten sehr große, schwere Überschriften mit den
Formularen. Unterschiedliche Abstände, gesperrte Großbuchstaben, dekorative
Hintergründe, runde Schaltflächen und zusätzliche Begrüßungs-/Werbezeilen
wiederholten sich. Einzelne Moduloberflächen hatten eigene Kartenradien.

## Durchgänge

1. Abstände: 4er-Raster, 24px Karten-/Abschnittsabstände, kompakte Navigation.
2. Flächen: neutrale Graphitstufen und dezente Trennlinien; Hellmodus bleibt nutzbar.
3. Icons: vorhandene Lucide-Icons; dekorative Statistik-Icons entfallen.
4. Texte: Serverübersicht statt Begrüßung, verständliche Benachrichtigungen,
   Serverzahlen statt wiederholtem „Bot aktiv“ und kürzere Gruppenbezeichnungen.
5. Schrift: Überschriften 28–36px/500, lesbarere Beschriftungen und Tabellenzahlen.
6. Layout: Aktivitätsverlauf ist breiter und höher; Modulstrukturen bleiben erhalten.
7. Details: Karten 16px, Bedienelemente 8px, Tastaturfokus und klare Auswahlzustände.
8. Inhalte: echte Serverdaten statt zusätzlicher Skulptur oder Punktdekoration.
9. Bewegung: ruhige Farb-/Zustandswechsel statt springender Karten. Explizit
   gewünschte Cloudy- und Weihnachtsfunktionen sowie Lade-/Speicherfeedback bleiben.

`user-workspace.css` enthält ausschließlich begrenzte Nutzer-Selektoren.
Zusätzliche Regeln in CSS-Modulen sind mit `:global(.ct-user-dashboard)` begrenzt.
Keine Änderung an API-Berechtigungen, Premium-Zugriffen, Discord-Nachrichten
oder Formularaktionen. Neue Labels sind auf Deutsch und Englisch verfügbar.
Keine neue Schrift, Bildgenerierung oder zusätzliche Laufzeitbibliothek.

## Prüfung

`node tools/check_user_dashboard.cjs` startet die tatsächlichen React-Komponenten
in einer isolierten Next-App mit synthetischem Konto und API-Daten. Geprüft
werden Schrift-/Diagrammhierarchie, Sidebar, Suche, Einstellungsänderung und
Speichern, Abmeldeschalter, Englisch, Hellmodus, der gesonderte Serverbereich,
Admin-/Public-Abgrenzung und Navigation/Überlauf auf schmaler Fensterbreite.
Der Test erzeugt keine Bildschirmfotos oder HTML-Exporte und verändert keine
Produktionsdaten. Die vollständige Discord-Anmeldung ist kein Teil dieses Tests.

Die bestehende Route-Inventarprüfung erfasst alle Serverseiten; die bislang
fehlenden Sonderabmeldungen, Case-Menü und Roblox-Nicknames wurden ergänzt.
Weitere Prüfungen: TypeScript und vorhandene Tests zu Sprache, Modulzugriffen,
Dashboard-Einstellungen, Tab-Latenz, Sonderdesign und Weihnachtsschnee.

Gestaltungsmethode: **unslop** von Damir Sokolovsky
([@heydamir](https://x.com/heydamir)), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).
Quelle: <https://github.com/heydamir/unslop/tree/main/skills/unslop>.
Die Regeln werden an CloudTIX und die ausdrücklichen Nutzerwünsche angepasst.

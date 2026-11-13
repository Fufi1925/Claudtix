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


## Individueller Durchgang nach freigegebenem Audit

Erneute Sicherung des bereits vereinheitlichten Stands:
`backup/user-dashboard-before-tab-unslop-9d56333d` auf
`9d56333d5b6f68b82229a0b56e2bba413a648232`, lokal und auf GitHub.
Die ursprüngliche Sicherung bleibt unverändert.
Der [vollständige Ausgangsaudit](user-dashboard-tab-audit.md) enthält alle 75
persönlichen und serverbezogenen Nutzer-Routen samt begründeter Richtung.
Bereits passende, einfache Module behalten ihren Aufbau.

Die neun Durchgänge wurden auf die bestehenden Aufgaben angewendet:

1. Abstände: 24px zwischen Formulargruppen; passende Dichte für Teamrollen,
   Ticketbaum, Support-Einrichtung und Nachrichteneditoren.
2. Farben: gemeinsame Nutzer-Tokens auch in Teamliste und Support-Warteraum;
   Status, Warnungen, Nutzerfarben und Discord-Nachrichten behalten ihre Bedeutung.
3. Icons: einheitliche Spalte in der Sidebar; keine zusätzlichen Statistik-Icons.
4. Texte: eindeutige Roblox-Nicknames und Einrichtung; Befehle erstellen statt
   Command Creator; Befehle und Aktivität statt wiederholtem Team-Update.
5. Schrift: Bedienhilfen 13px, Metadaten ab 12px; besonders Musik, Abmeldungen,
   Serverzähler, Sticky-Editor und Teamliste. Explizit markierte Discord-Vorschauen
   sind von der neuen allgemeinen Kleintextregel ausgenommen.
6. Layout: doppelte H1 direkt über die Seitenkopf-Komposition entfernt; bei
   Server-Premium bleibt der echte Aktualisieren-Handler im Seitenkopf. KI-Chat
   verwendet Kanal-/Wissensformular mit eigener Credit-Spalte, Teamliste einen
   breiteren Editor und separate Vorschau. Ticketbaum und Aufklappgruppen bleiben.
7. Details: kompakter Modulschalter am Seitenkopf; deaktivierte, ladende
   und fehlerhafte Module bleiben gesperrt und haben verständliche Zustände.
   Die API- und Berechtigungslogik bleibt unverändert.
8. Inhalte: bestehende Vorschauen und Daten stehen im Vordergrund; kein Bildexport.
9. Bewegung: Feedback bleibt, die dekorative Speedrun-Pulsierung entfällt.
   Cloudy, Schnee und vom Nutzer ausgewählte Animationen bleiben erhalten.

Die Sidebar nutzt einzeilige Gruppen und ausgerichtete Einträge statt großer
Kurzlink-Kacheln und wiederholter Gruppenbeschreibungen. Mehrere Gruppen können
geöffnet bleiben. Suche auf Deutsch/Englisch, Favoriten, zuletzt geöffnet,
Tastaturbedienung, Ein-/Ausklappen, Rechtefilter und mobile Navigation bleiben.
Nur die exakte Unterseite erhält `aria-current="page"`; Eltern bleiben aufklappbar.
Diese Änderungen gelten auch für die eigene Navigation des Sonderdesigns.

Die funktionale Browserprüfung ist um Suche, Anheften, mehrere offene Gruppen,
eindeutige aktive Unterseite und tatsächliche Modulschreibaufrufe mit anschließender
Inhaltssperre erweitert. Node-Renderprüfungen verwenden eine CSS-Modul-Zuordnung;
der Browser lädt und prüft weiterhin die echten Stylesheets.


Abschließende Prüfung dieses Durchgangs: 75 Routen, davon 74 gerenderte
Oberflächen und die erwartete Einstiegsweiterleitung, außerdem 57 geöffnete
innere Tab-Zustände in Chromium bei 1440 × 1000px. In diesen Zuständen keine
doppelten H1, Seitenüberläufe, unerwarteten JavaScript-Seitenfehler oder fehlenden
lokalen API-Testdaten. In den erfassten Hauptansichten verbleiben Kleintexte
unter 12px ausschließlich innerhalb markierter Discord-Vorschauen.
Der interaktive Next-Browsertest besteht einschließlich der ergänzten Sidebar-
und Modulschalterprüfungen; 43 bestehende Node-Tests, TypeScript und der
Produktionsbuild bestehen. Keine echten OAuth-, Moderations-, Zahlungs- oder
Produktionsschreibvorgänge getestet. Die Zugriffssperre der Owner-Konsole und
asynchron nachgeladene Katalog-/Dialoginhalte sind damit nicht vollständig
funktional abgedeckt. Keine Bilder oder HTML-Dateien erzeugt.


Vor Veröffentlichung zusätzlich korrigiert: Der zustandsführende Modulrahmen
bleibt außerhalb des beim Tabwechsel neu aufgebauten Seitenkopfs. Sein bereits
bestätigter Aktivierungszustand wird dadurch weiterverwendet; ein alter
Server-Startwert kann einen gerade deaktivierten Bereich beim Zurückwechseln
nicht erneut freigeben. Der zusätzliche Browserfall deaktiviert die Verifizierung,
wechselt zu Einstellungen und zurück und prüft den weiterhin ausgeschalteten
Schalter sowie verborgene Inhalte. Dieser Test schlug vor der Korrektur mit
`true !== false` fehl und prüft dieselbe persistente Rahmenanordnung wie die
Produktionsseite. Die Modul-API und ihre Zugriffskontrollen bleiben unverändert.

Nach der Korrektur besteht der erweiterte Navigationstest. Acht betroffene
Ansichten mit acht inneren Zuständen wurden mit dem dauerhaften Modulrahmen
erneut ohne H1-Duplikate, Überlauf oder JS-Seitenfehler geprüft.

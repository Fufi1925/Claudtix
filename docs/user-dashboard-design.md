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
Der erste Durchgang verwendete die vorhandenen Schriften und keine zusätzliche
Laufzeitbibliothek. Die spätere Referenzgestaltung ist unten dokumentiert.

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


## Referenzdurchgang: Schrift, Grafiken und Proportionen

Ausgangsstand `57da3a8e32d5ea62f1deff8d6ff43b0138d2b516` ist zusätzlich unter
`backup/user-dashboard-before-reference-57da3a8e` lokal und auf GitHub gesichert.
Der Nutzer hat eine dunkle Dashboard-Referenz zur weiteren Gestaltung des
vollständigen Nutzer-Dashboards vorgegeben. Übernommen werden typografische
Hierarchie, ruhige Karten, klare Bildbehandlung und der Schwerpunkt auf Diagrammen.
Finanzwerte, fremde Logos und zusätzliche erfundene Datenreihen werden nicht übernommen.

- Produkt: Discord-Server mit tatsächlichen Modulen und Teamdaten verwalten.
- Charakter: ruhig, präzise, freundlich.
- Welt: eine dunkle, verlässliche Serverzentrale mit Graphitflächen.
- Schwerpunkte: lesbare Serverzahlen und der echte Aktivitätsverlauf.
- Signatur: die CloudTIX-Serverkarte und der vorhandene Cloudy-Markencharakter.

Die neun Durchgänge setzen auf dem vollständigen Tab-Audit auf:

1. Abstände: 272px Sidebar, 72px Kopfzeile, 24–28px Gruppen-/Kartenabstände,
   40px Navigationseinträge. Kompakte und ausgeklappte Navigation bleiben erhalten.
2. Farbe: Graphitstufen mit neutralen Kanten; Grün, Blau, Gold und Violett nur für
   reale Datenkategorien. Hellmodus hat eigene passende Werte.
3. Icons: bestehende Lucide-Icons, gleich ausgerichtet; keine neuen Iconpakete.
4. Texte: vorhandene Server-/Modulbegriffe statt Übernahme der Finanzvorlage.
5. Schrift: Geist als variable UI-Schrift, Geist Mono gezielt für Messwerte und
   Metadaten. Seitentitel bis 40px mit Gewicht 450, normale Felder 14px,
   gut lesbare Sekundärtexte. Eigene Discord-Nachrichten bleiben Vorschauen.
6. Layout: breitere Mitgliederkarte mit einer kleinen aus CloudTIX-Material
   aufgebauten Serverkarte; Serverauswahl mit echten, einheitlich zugeschnittenen
   Avataren und größeren Bildabständen. Die Aktivitätskurve führt vor der
   kleineren Aufteilung nach Ereignistyp. Komplexe Modulformulare behalten ihre
   jeweils passende Gliederung und bestehende Funktionen.
7. Details: abgestimmte Karten-/Kontrollradien, tabellarische Zahlen,
   Diagramm auf der eigenen Kartenfläche statt doppeltem schwarzen Rahmen.
8. Bild/Grafik: vorhandenes CloudTIX-Logo und bestehende Serverbilder; keine
   generierten Bilder, Bildpakete, Screenshot- oder HTML-Exporte.
9. Bewegung: bestehendes Daten-/Speicherfeedback und ruhiges Kurvenzeichnen;
   kein zusätzliches Schweben oder Pulsieren. Cloudy und Weihnachten bleiben.

Die neue `user-reference.css` ist ausschließlich auf den Nutzer-Marker begrenzt.
`@font-face` definiert eigene Familiennamen und ersetzt keine globale Website-
oder Admin-Schrift. Es gibt keine externe Schriftanfrage im Browser.
Die geteilte LineChart-Komponente erhält einen ausdrücklich gewählten
`appearance="workspace"`-Modus. Ihre Standardansicht und MultiLineChart-Kurven
behalten ihre bisherigen Darstellungsregeln für andere Oberflächen.
Im Workspace-Modus werden Bézier-Kontrollpunkte zwischen ihren Messwerten
begrenzt; die Kurve zeichnet dadurch keine überschießenden Zwischenextreme.
Fehlende/ungültige Tageswerte bleiben Lücken. Ohne vollständige Messreihe wird
keine zusammenhängende Fläche suggeriert. Es werden keine neuen Zeitreihen
oder API-Schreibvorgänge eingeführt.

Die Kurve lässt sich mit Maus sowie Pfeiltasten, Pos1 und Ende ablesen.
7/30/90-Tage-Auswahl, leere Daten, Fehler und unvollständige Daten behalten ihre
jeweiligen Zustände. Die Ereignistypen erscheinen als beschriftete Anteile mit
exakten Zählwerten; die vorhandenen Befehls- und Modulstatistiken bleiben erhalten.
Der dauerhafte GuildModuleStatus bleibt außerhalb des gekeyten Seitenrahmens.

### Schriftquellen

Unveränderte variable TTF-Dateien aus Google Fonts, lokal unter
`dashboard/public/fonts/workspace/`; je Font ist die vollständige SIL Open Font
License mitgeliefert. Im Browser wurden Familie und erfolgreicher Ladevorgang geprüft.

- Geist: <https://github.com/google/fonts/tree/main/ofl/geist>
- Geist Mono: <https://github.com/google/fonts/tree/main/ofl/geistmono>

Die Gestaltungsmethode bleibt unslop von Damir Sokolovsky (@heydamir), CC BY 4.0.


### Prüfung des Referenzdurchgangs

Alle 75 Nutzer-Routen, davon 74 gerenderte Ansichten und die erwartete
Einstiegsweiterleitung, sowie 57 innere Tab-Zustände erneut mit den echten
Komponenten und synthetischen lokalen API-Daten in Chromium bei 1440 × 1000px
geprüft. Keine H1-Duplikate, horizontalen Seitenüberläufe, fehlenden Testantworten
oder unerwarteten JavaScript-Seitenfehler in diesen Zuständen.
Der erweiterte interaktive Next-Test prüft zusätzlich das tatsächliche Laden
von Geist, die neue Kartenabbildung, Diagramm-Tastatursteuerung, Zeitraumwechsel,
Datenlücken, leere Daten und Fehlerzustände. Alle bestehenden Prüfungen zu
Sidebar, Favoriten, Speichern, Modulstatus beim Tabwechsel, Englisch/Hellmodus,
Sonderdesign und Admin-/Public-Abgrenzung bestehen. 43 vorhandene Node-Tests,
abschließender Produktionsbuild einschließlich TypeScript und `git diff --check`
bestehen. Keine Produktionsschreibvorgänge, echte OAuth-, Zahlungs- oder
Moderationsläufe durchgeführt; eingeschränkte Owner-/Dialog-/Katalogzustände
sind weiterhin nicht vollständig funktional abgedeckt. Keine Bild-/HTML-Exporte.
# Bestätigung beim Ausschalten (14. November 2026)

Die Modulschalter oben in den Nutzer-Dashboard-Tabs fragen vor dem Ausschalten
mit einem eigenen grauen Dialog nach. Anti-Nuke verwendet denselben Dialog
für seinen Hauptschalter und einzelne Schutzbereiche. Erst „Ausschalten“ löst
die bestehende API-Aktion aus. Einschalten bleibt direkt möglich.

Der native modale Dialog zeigt die betroffene Funktion und die Folgen, setzt
den Fokus zunächst auf „Abbrechen“ und hält die Tastatur im Pop-up. Abbrechen,
Schließen, Escape, ein Klick auf den Hintergrund oder ein Routenwechsel
verwerfen die angefragte Änderung. Der Schalter bleibt bis zum erfolgreichen
Speichern im bestätigten Zustand. Gleichzeitige Doppelaufrufe werden gesperrt.
Ein fehlgeschlagener Speicheraufruf zeigt den bestehenden Fehlerhinweis und
schaltet die Funktion nicht in der Oberfläche aus.

Der Bestätigungs-Provider umfasst auch das besondere Server-Dashboard, bleibt
im Admin-Dashboard deaktiviert und verändert keine öffentlichen Seiten. Er
liegt außerhalb der Tab-Frames; `GuildModuleStatus` bleibt weiterhin außerhalb
des mit dem Pfad neu aufgebauten `GuildTabFrame`. Die bestehenden gemeinsamen
`usePanel`-Bestätigungsfragen im Nutzer-Dashboard benutzen ebenfalls den Dialog;
ohne diesen Provider bleibt ihr bisheriges Verhalten bestehen.

Deutsch/Englisch, Hell/Dunkel, begrenzte Höhe und schmale Displays werden
berücksichtigt. Der Dialog liegt in der nativen Modalebene über Sidebar und
anderen Bedienelementen. Es wurden keine Bilder oder HTML-Vorschauen erstellt.

Geprüft: Next.js-Produktionsbuild inklusive TypeScript und der funktionale
Browserlauf `tools/check_user_dashboard.cjs` mit synthetischer API. Nachgewiesen
wurden ausbleibende Schreibaufrufe vor Bestätigung und bei Abbruch, Escape und
Routenwechsel, Fokus und Fokus-Rückgabe, Modulzustand nach Navigation,
Anti-Nuke-Hauptschalter und einzelne Schutzbereiche, direktes Wiedereinschalten,
Fehler beim Speichern, englischer und heller Dialog sowie Handy-Abmessungen.
Keine nativen Browser-Bestätigungen oder Browserfehler in diesem Testlauf.
Die bestehenden Dashboard-Prüfungen einschließlich Backup-Dialog bleiben grün.

## Bedienung im Nutzer-Dashboard vom 20. Dezember 2026

Dieser Durchgang baut auf `e035dfe4` auf. Die gemeinsamen Regeln in
`user-interactions.css` gelten für persönliche Seiten, die Serverauswahl und
die Servermodule im Nutzer-Dashboard. Auch ausgelagerte Menüs und Dialoge
bekommen die Markierung nur im Nutzerkontext. Die öffentliche Website, die
Administration unter `/dashboard/admin` und der Quellcode des Voice-Dashboards
bleiben außerhalb des Auftrags.

### Entscheidungen nach den Apple Human Interface Guidelines

- [Schrift](https://developer.apple.com/design/human-interface-guidelines/typography)
  und [Text](https://developer.apple.com/design/human-interface-guidelines/writing).
  Die lokal geladene Geist-Schrift bleibt erhalten. Der Seitentitel steht
  über einer kurzen Aufgabenbeschreibung. Funktionen, Folgen und Fehlermeldungen
  sind auf Deutsch und Englisch beschriftet. Kanalnamen, Rollen und eigene
  Inhalte bleiben bei einem Sprachwechsel erhalten.
- [Layout](https://developer.apple.com/design/human-interface-guidelines/layout)
  und [Farbe](https://developer.apple.com/design/human-interface-guidelines/color).
  Titel, Hauptaktion, Karten und Felder folgen einer gemeinsamen Hierarchie.
  Graphitflächen im Dunkelmodus und neutrale Flächen im Hellmodus ersetzen
  grün getönte Bereiche. Statusanzeigen, Discord-Vorschauen und die vom
  Server gewählten Farben behalten ihre Bedeutung.
- [Bedienelemente](https://developer.apple.com/design/human-interface-guidelines/buttons)
  und [Auswahl](https://developer.apple.com/design/human-interface-guidelines/pickers).
  Neue Bedienelemente haben mindestens 44 CSS-Pixel hohe Ziele. Kleine Schalter
  lassen sich auch über die zugehörige Beschriftung bedienen. Auswahlfelder,
  Datums- und Zeitangaben, Hilfetexte und Bestätigungen haben eine eigene
  Oberfläche. Verdeckte Formularfelder sorgen weiterhin für die Datenübergabe.
  Die Auswahl einer lokalen Datei und die Sicherheitsabfrage beim Schließen
  eines Tabs mit ungespeicherten Änderungen übernimmt das Betriebssystem
  beziehungsweise der Browser.
- [Bewegung](https://developer.apple.com/design/human-interface-guidelines/motion)
  und [Barrierefreiheit](https://developer.apple.com/design/human-interface-guidelines/accessibility).
  Kurze Übergänge verdeutlichen den Wechsel des Bereichs, das Öffnen eines
  Menüs und das Auslösen einer Aktion. Datenaktualisierungen spielen den
  Seiteneffekt nicht erneut ab. Neue Effekte berücksichtigen reduzierte
  Bewegung. Die bestehende Sonderregel für Cloudy und saisonale Animationen
  bleibt erhalten. Tastaturfokus und Auswahl sind auch ohne Animation erkennbar.
- [Rückmeldungen](https://developer.apple.com/design/human-interface-guidelines/feedback)
  und [Dialoge](https://developer.apple.com/design/human-interface-guidelines/alerts).
  Risikoreiche Aktionen nennen ihre Folge und haben eine eigene
  Bestätigungstaste. Der Fokus liegt zuerst auf „Abbrechen“. Escape oder
  Abbrechen verwerfen die Anfrage. In Formularen führen Eingabefehler
  zum betroffenen Feld. Speichern und Verwerfen sind getrennte Aktionen.

### Wichtige Abläufe

- Im Support-Warteraum stehen Einrichtung, Benachrichtigungen, Öffnungszeiten,
  Audio, Termine und Live-Status nebeneinander oder bei wenig Platz in mehreren
  Zeilen. Entwürfe bleiben beim Wechsel der Abschnitte erhalten. Für einen
  ganzen Tag gelten die Zeiten `00:00` bis `24:00`. Die Audiovorschau lässt
  sich pausieren und spulen. Buchungen behalten ihren eigenen Speichervorgang.
- Ticket-Erinnerungen haben je Empfängergruppe eine Wartezeit und einen
  Mindestabstand. Die Ruhezeit gilt für beide Gruppen. Änderungen werden
  nacheinander übertragen. Bei einem Fehler bleiben spätere Eingaben erhalten.
- Case-Menü, Nicknames, Discord-Kontrolle und Claudex verwenden
  `SettingsFormActions`. Ein Klick auf eine andere interne Tab-Verknüpfung
  führt bei offenen Änderungen zurück zum Formular. „Verwerfen“ stellt die
  zuletzt geladenen Werte lokal wieder her.
- Die Einladungsrangliste nennt den Umfang der angezeigten Daten. Bei einer
  fehlgeschlagenen Aktualisierung bleibt der letzte Stand lesbar.
  Auto-Reaktionen vergleichen die ganze Nachricht. Neue und geänderte
  Auslöser werden wie die Nachricht beim Bot in Kleinschreibung umgewandelt.
  Unveränderte Einträge behalten ihre bisherige Schreibweise.
- In der Dashboard-KI füllen Beispiele nur das Eingabefeld aus. Nach dem
  Senden können berechtigte Nutzer die vorgeschlagenen Änderungen prüfen,
  gemeinsam anwenden oder verwerfen. Für allgemeine Aktionen zeigt der Tab
  die betroffenen Felder und die Werte bekannter Einstellungen an.
  Löschvorgänge erfordern eine weitere Bestätigung. Schlägt die Anfrage
  fehl, bleibt der eingegebene Text erhalten.

### Wiederholbare Prüfungen

`node tools/check_user_dashboard.cjs` startet eine isolierte Next.js-Instanz
mit produktiven Komponenten, künstlichen Daten und Chromium. Der Test benötigt
die Dashboard-Abhängigkeiten, Playwright und Chromium unter `/usr/bin/chromium`.
Er prüft unter anderem die Tastatursteuerung, den mobilen Warteraum,
Speicherfehler, Rollenwahl, ausgefüllte Formulare, das Verwerfen von Änderungen
und die Trennung von Administration und Nutzerbereich. Er erstellt keine
Bilddateien. `python bot/tests/test_dashboard_save_bars.py` prüft zusätzlich
die Zuordnung von Formularen und Navigationsschutz.

Die Tests verwenden keine persönlichen Sitzungen, senden keine Discord-Nachrichten
und belegen keine Live-Auslieferung. Die Apple-Richtlinien dienen als Orientierung
für die Weboberfläche.

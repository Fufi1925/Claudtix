# Serverauswahl, Serverübersicht und To-do

## Anmeldung und Serverauswahl

Der normale Discord-Login von der Homepage oder vom Dashboard zeigt ein
Laderad und nach bestätigter Sitzung kurz einen grünen Haken. Anschließend
öffnet er `/dashboard/guilds`. `/dashboard` leitet ebenfalls
auf diese Auswahl weiter. Explizite Ziele geschützter Seiten bleiben erhalten,
damit beispielsweise die Anmeldung für ein bestimmtes Server-Modul weiter funktioniert.

Nach dem OAuth-Login wird das Ziel als neue Dokumentnavigation geöffnet, damit
Server-Komponenten die aktuelle Sitzung erhalten und keine vor dem Login
vorgeladene Routeransicht verwenden. Die Serverliste teilt ihren Abruf mit den
Zugriffsprüfungen und Cloudy: ein laufender Abruf pro OAuth-Token, erfolgreiche
Antworten für 60 Sekunden im Arbeitsspeicher. Es wird kein Discord-Fehler im
Next.js-Datencache als Serverliste gespeichert. Kurze Rate-Limits,
Transportfehler und Discord-Serverfehler werden höchstens zweimal innerhalb
desselben Abrufs erneut versucht. Lange Rate-Limits und ungültige Anmeldungen
führen zu einem echten Fehlerhinweis. Eine tatsächlich leere Serverliste wird
weiterhin von einem fehlgeschlagenen Abruf unterschieden. Die bestehenden
Zugriffsprüfungen geben bei fehlenden Discord-Daten keine zusätzlichen Rechte.

Bereits im OAuth-Callback wird die eigene Discord-Serverliste vor der
Hintergrundsammlung abgefragt. Diese Vorbereitung wartet höchstens sieben
Sekunden und verweigert die Anmeldung bei einem Fehlschlag nicht. Der Hintergrundsammlung wird eine vorhandene,
vollständige Liste übergeben, damit sie den Guild-Endpunkt nicht noch einmal
parallel abfragt. Bei genau 200 Einträgen wird die Vollständigkeit nicht
unterstellt. Die eigenen Zugriffsprüfungen verwenden weiterhin die frischen,
tokenbezogenen Antworten und keine gespeicherte Admin-Snapshot-Liste.

Während die Sitzung geladen wird oder Discord geöffnet wird, behält der
Anmeldeknopf **Mit Discord fortfahren** und das Discord-Symbol. Daneben erscheint
ein kleines Laderad und nach erfolgreicher Anmeldung ein grüner Haken.
Der grüne Haken erscheint ausschließlich bei
einer angemeldeten Sitzung mit Nutzer-ID und Discord-Token, die nicht widerrufen
ist. Die Bestätigungsseite hat eine vollständig deckende Fläche; Cloudy und
der globale schwebende Design-Schalter erscheinen auf Auth-Seiten nicht.
Kontoeinstellungen für die Darstellung werden gespeichert, aber während der
Bestätigungsanzeige nicht in den laufenden Bildschirm eingespielt. Die neue
Zielseite übernimmt das gespeicherte Farbschema beim ersten Rendern.
Die Hakenanzeige dauert ungefähr eine halbe Sekunde. Ein nötiger Abruf von
Kontoeinstellungen wartet höchstens eine Sekunde. Gesperrter Browser-Speicher
verhindert die Weiterleitung nicht.

Die öffentliche Navigation heißt **Dashboard**, der Admin-Einstieg
**Admin-Dashboard**. Der gesamte Kontobereich unten in der linken Dashboard-
Leiste sowie **Mein Konto** im oberen Kontomenü führen zur vorhandenen Seite
`/konto`. Alte `/account`-Links leiten auf diese weiterhin geschützte Seite um.
Cloudys Rundgang verwendet den korrigierten Konto-Link ebenfalls.

Die gemeinsame schwarze Navigation wird auf öffentlichen Seiten einmal im
Root-Layout gerendert. Im gesamten Dashboard wird sie ausgeblendet. Sie bietet Dashboard, Team, Wachstum, Einstellungen und
Profil, Design-/Sprachwahl und den ebenfalls schwarzen Bot-einladen-Knopf.
Auf dem Handy öffnet ein Hamburger die Hauptziele und die weiteren vorhandenen
Links. Das Dashboard verwendet seine eigene Leiste direkt am oberen Rand.
Dort erscheinen im angemeldeten Zustand Coin-Anzeige und Tagesbonus; Anklicken
des Saldos neben dem Profil öffnet das normale Coin-Popup.
Details stehen in [GROWTH_COINS_NAVIGATION.md](GROWTH_COINS_NAVIGATION.md).

Sprachflaggen werden als Vektorgrafiken gezeichnet, damit sie auch auf Systemen
ohne Flaggen-Emoji-Unterstützung korrekt erscheinen. Dadurch steht vor **DE**
eine deutsche Flagge und kein zweites „DE“. Die Designwahl bleibt bei
gesperrtem Browser-Speicher nutzbar; sie übernimmt dann das aktuelle Dokument-
Farbschema und speichert Änderungen nur, wenn der Browser dies erlaubt.

Kanal-/Rollenmenüs unterscheiden Ladefehler von einer wirklich leeren Liste
und bieten **Erneut laden** an. Fehlgeschlagene oder ungültige Antworten werden
nicht als erfolgreiche leere Listen gecacht. Antworten für einen alten Server
oder ein unmontiertes Menü dürfen die aktuelle Liste nicht mehr überschreiben.
Beim Serverwechsel schließen die Menüs und löschen ihren bisherigen Suchtext.
Die gemeinsame Menü-Ebene begrenzt die Höhe auf den verfügbaren Bildschirm-
bereich und berücksichtigt die Bildschirmtastatur sowie den sichtbaren
Viewport beim Zoomen. Kurze Menüs, die nach oben öffnen, bleiben direkt über
ihrem Auslöser statt mit einem großen Abstand zu erscheinen.

Ist beim Rendern noch keine Liste verfügbar, zeigt die Auswahl einen Ladezustand
und versucht innerhalb eines Fensters von 45 Sekunden alle vier Sekunden eine
neue Server-Renderanfrage. Eine laufende Renderanfrage wird nicht mehrfach
parallel gestartet. Nach erfolgreichem Laden wird das Wiederherstellungsfenster
zurückgesetzt. Bei einem anhaltenden Fehler bleiben „Erneut versuchen“ und
„Discord neu verbinden“ verfügbar; es gibt keine endlose Wiederholung und
keine erfundenen Serverkarten.

Die Auswahl zeigt getrennt:

- **Bot installiert:** Der Klick öffnet die Verwaltung dieses Servers.
- **Bot nicht installiert:** Der Klick öffnet Discords Bot-Einladung mit dem
  ausgewählten Server. Die Serverauswahl ist dort bereits festgelegt.

Die Karten sind auf maximal vier Spalten begrenzt und umbrechen auf schmaleren
Bildschirmen automatisch. Die Suche berücksichtigt Name und ID sowie
Groß-/Kleinschreibung und Akzente.
Premium-Status, Server-Icons und die bisherigen Discord- und delegierten
Dashboard-Zugriffe bleiben erhalten. Ist die Bot-API nicht verfügbar, zeigt die
Seite weiterhin eine Warnung, statt einen unbekannten Installationsstatus als
verlässlich zu behaupten.

## Serverübersicht

Die Übersicht verwendet echte API-Daten: Mitglieder, Kanäle und Kategorien,
Rollen, das Beitrittsdatum des Bot-Mitglieds sowie den Premiumstatus.
Unbekannte Beitrittsdaten werden ausdrücklich als unbekannt dargestellt.

Die Aktivitätskarten verwenden die vorhandene Befehlsstatistik und die
serverbezogenen Einträge des Auditprotokolls. Für 7, 30 und 90 Tage werden
Verlauf, Typenverteilung und die fünf häufigsten Befehle angezeigt. Es handelt
sich um erfasste Befehlsaufrufe und Protokollereignisse, keine vollständige
Messung sämtlicher Discord-Aktivitäten. Audit-Einträge hängen weiterhin vom
vorhandenen Schalter `cross_guild_audit_log` ab. Persönliche Protokolldetails
werden in dieser aggregierten Antwort nicht ausgegeben.

Der Modulstatus berücksichtigt sowohl vorhandene Konfiguration als auch
explizit deaktivierte Modulschalter. Schutz, Community, Support, Team und
Werkzeuge zeigen jeweils den Anteil der eingerichteten, aktivierten Module.
Anti-Nuke wird nur bei aktivem nativen Schutzstatus als eingerichtet gezählt.
Die Übersicht endet nach den Statistik- und Aktivitätskarten, dem Modulstatus,
der Befehlsnutzung und der kompakten Tarif-/Serverinformation. Zusätzliche
Einrichtungsschritte, Verlaufsdiagramme und die lange Modulliste werden hier
nicht angezeigt. „Module verwalten“ öffnet beziehungsweise erweitert die
vorhandene Seitenleiste und fokussiert ihre Bereichssuche, auch auf Handys.
Module sind weiterhin über diese Navigation erreichbar. Konfigurationsübertragung
und Tarifverwaltung bleiben über ihre bisherigen Einstiege erreichbar.

## To-do einrichten

Öffne `/dashboard/guild/<SERVER-ID>/todo`, erreichbar über die Seitenleiste,
Server-Module, globale Suche und Cloudy.

1. Die Statuskarte oben zeigt **To-do aktiviert/deaktiviert**, wie in den
   anderen Modulen. **Aktivieren** beziehungsweise **Deaktivieren** speichert
   den Modulstatus direkt. Einstellungen bleiben beim Deaktivieren erhalten
   und können weiterhin bearbeitet werden. Wähle einen Textkanal, in dem
   CloudTIX Nachrichten senden und Embeds
   einbetten kann.
2. Suche den To-do-Kanal im Dropdown nach Name, `#Name` oder ID. Die Auswahl
   verwendet die bereits geladene Kanalliste und benötigt keinen zweiten
   API-Abruf. Wähle danach eine Embed-Farbe, per Farbauswahl oder Hex-Code.
3. Füge eine **Ersteller-Rolle** hinzu und wähle die Abteilungen, für die
   Mitglieder dieser Rolle Aufgaben erstellen dürfen. Beide Auswahllisten
   können nach Namen und IDs durchsucht werden. Abteilungen werden kompakt
   als auswählbare Rollen und ausgewählte Tags angezeigt, nicht als große
   Checkbox-Liste. Eine bereits anderweitig zugeordnete Ersteller-Rolle wird
   nicht erneut angeboten. Mehrere Zuordnungen
   sind möglich; jede Ersteller-Rolle darf nur einmal vorkommen.
4. Optional: Aktiviere automatisches Löschen erledigter Aufgaben. Wähle eine
   Verzögerung in Minuten oder Stunden, bis zu sieben Tagen; null löscht sofort.
5. Optional: Klicke bei der Aufgabenkarte auf „Nachricht anpassen“. Der Editor
   öffnet sich als Dialog mit Live-Vorschau und separatem Entwurf.
   - **Embed:** Titel, Beschreibung, Bilder, Footer und bis zu 20 eigene Felder.
   - **Components V2:** Verschiebbare Text-, Sektion-, Media-Gallery-, Trenner-,
     Link-Knopf- und Datei-Link-Bausteine. Höchstens 14 Bausteine sind erlaubt.
     Ein Datei-Link ist eine Verknüpfung; es wird keine Datei hochgeladen.
   - Status und Erledigt-Knopf sind Pflichtbestandteile. Im V2-Editor sind sie
     verschiebbar und nicht entfernbar; bei Embeds werden sie ergänzt.
   - Der Variablenbereich kann durchsucht werden. Ein Klick fügt eine Variable
     an der Cursorposition des zuletzt bearbeiteten Textfelds ein. Unterstützt
     werden `{title}`, `{description}`, `{task}`, `{author}`, `{creator}`,
     `{department}`, `{status}`, `{guild}`, `{guild.id}`, `{guild.icon}` und
     `{memberCount}`. Ein Aufgaben-Textplatzhalter bleibt Pflicht.
   - Drei eingebaute Vorlagen liefern Einstiege. Ein Formatwechsel startet mit
     der passenden Standardkarte. Übernehmen ändert den lokalen Entwurf;
     erst das anschließende Speichern sichert ihn. Abbrechen verwirft den
     Editorentwurf. „Auf Standard zurücksetzen“ stellt die normale Karte wieder her.
   Die Vorschau zeigt Beispielwerte und veröffentlicht keine Nachricht.
6. Speichere. Der Modulschalter aktiviert oder pausiert separat den laufenden
   Bot-Teil. Auch im pausierten Zustand kannst du die Einstellungen bearbeiten.

Die API validiert servereigene Kanäle und Rollen, Kanalrechte, Farbe,
Textlängen, Discord-Komponentenzahlen und Zuordnungsgrenzen. Auch die mit
echten Aufgabenwerten ausgefüllte Karte wird vor dem Veröffentlichen geprüft. Erlaubt sind höchstens 25 Ersteller-Rollen
mit jeweils höchstens 25 Abteilungen. `@everyone` und verwaltete Bot-Rollen
werden nicht angeboten oder akzeptiert. Discord-IDs bleiben Strings.

## Aufgaben in Discord

`/todo abteilung:@Support aufgabe:Ticket-Anleitung aktualisieren titel:Support-Dokumentation`

Der Titel ist optional. Ältere `/todo`-Aufrufe ohne Titel funktionieren weiter.

Nur Mitglieder einer passenden Ersteller-Rolle dürfen für die gewählte
Abteilung eine Aufgabe erstellen. Das gilt auch für Serververwalter: Für die
Erstellung muss die Rollen-Zuordnung tatsächlich vorhanden sein.

Die Aufgabenkarte enthält Abteilung und Ersteller sowie einen **Erledigt**-Button.
Erledigen dürfen Mitglieder der Abteilung, der Ersteller und Personen mit
„Server verwalten“. Der Button prüft Server, Aufgabe, Berechtigungen und den
aktuellen Modulschalter bei jedem Klick.

Ohne automatisches Löschen wird die Karte grün, nennt die erledigende Person
und deaktiviert ihren Button. Mit automatischem Löschen werden Karte und
zugehöriger gespeicherter Eintrag sofort oder nach der gewählten Verzögerung
entfernt. Bei Verzögerung wird die Karte zuerst als erledigt markiert und ihr
Button deaktiviert. Der Löschtermin wird gespeichert; der Worker läuft alle
15 Sekunden und setzt nach Neustarts fort. Fehlgeschlagene Löschungen werden
fünf Minuten später erneut versucht. Gleichzeitige Klicks können eine
Aufgabe nur einmal übernehmen. Fehlgeschlagene Discord-Aktualisierungen geben
die Aufgabe für einen erneuten Versuch frei.

Einstellungen und Aufgaben liegen in `db/todo.db`. Ein persistentes `db/`-Volume
ist wie bei den übrigen Modulen erforderlich. Ein persistenter Discord-View
registriert den Button nach einem Neustart erneut, auch für Components-V2-Karten.
Jede neue Aufgabe speichert ihr eigenes Layout und ihre eingesetzten Werte.
Spätere Änderungen an den Vorlagen verändern bestehende Aufgaben nicht. Unterbrochene Abschlüsse
werden freigegeben; ein erneuter Klick bearbeitet dieselbe Karte. Aufgaben
zählen als Nutzerdaten und werden beim normalen Konfigurationsexport sowie
beim Zurücksetzen der Einstellungen nicht mitgelöscht oder mitübertragen.

## Aufgaben aus dem Dashboard senden

Ganz unten steht **Aufgabe in den Kanal senden**:

1. Speichere zuerst deine To-do-Einstellungen und aktiviere das Modul.
2. Trage Titel und Aufgabe ein und wähle eine Abteilung. Die durchsuchbare
   Auswahl zeigt alle nicht verwalteten Serverrollen außer `@everyone`, auch
   wenn noch keine Rollen-Zuordnung eingerichtet ist. Zum Senden muss die
   gewählte Abteilung einer deiner Ersteller-Rollen zugeordnet sein. Fehlt
   diese Einrichtung, führt **Rollen-Zuordnung einrichten** direkt zur
   passenden Karte. Nach dem Ergänzen die Einstellungen speichern.
3. Prüfe den angezeigten Zielkanal und klicke **Senden**.
4. Nach bestätigter Veröffentlichung erscheint eine Erfolgsmeldung und eine
   Verknüpfung zur tatsächlichen Discord-Nachricht. Der Aufgabentext wird geleert.

Es wird die gespeicherte Aufgabenkarte mit echten Werten und dem Erledigt-Knopf
veröffentlicht. Vorschauwerte werden nicht versendet. Während des Sendens sind
konkurrierende Formularaktionen gesperrt. Ungespeicherte Änderungen, ein
pausiertes Modul, ein fehlender Kanal, eine fehlende Abteilung oder ein leerer
Aufgabentext blockieren den Senden-Knopf. Der konkrete Grund erscheint direkt
neben dem Knopf; der Zielkanal bleibt gleichzeitig sichtbar. Die Auswahl allein
erteilt keine neuen Rechte. Nicht zugeordnete Abteilungen können ausgewählt,
aber erst nach gültiger, gespeicherter Zuordnung verwendet werden.

Bei einem fehlgeschlagenen Versand bleibt der Entwurf erhalten. Die Erklärung
steht dauerhaft im Sendeformular und zusätzlich in der Fehlermeldung. Discord-
Ablehnungen unterscheiden fehlende Kanalrechte, einen gelöschten Kanal,
ungültige Emojis und ungültige Kartenbestandteile. Die Bot-Logs enthalten nur
Server-/Kanal-ID sowie HTTP-Status und Discord-Fehlercode, keine Aufgabeninhalte.
Der Erledigt-Knopf verwendet eine grüne Schaltfläche mit Beschriftung ohne
ungültiges Textzeichen als Emoji. Der Renderer prüft außerdem ausgefüllte
Autor-/Fußzeilenlängen, Bildadressen und leere V2-Texte vor dem Versand.
Auch ungültige Farben in älteren gespeicherten Karten und zu viele eigene
Embed-Felder werden verständlich abgefangen. Für Status, Abteilung und
Ersteller werden drei der maximal 25 Discord-Felder reserviert. Der Editor
begrenzt neue eigene Felder weiterhin auf 20.

Der authentifizierte Proxy bindet den Vorgang an das angemeldete Konto. Für
zugewiesene Dashboard-Teamrollen benötigt Veröffentlichen `channels.manage`;
Konfigurieren bleibt bei `settings.edit`. Die tatsächlichen Discord-Rollen des
Erstellers werden vor dem Senden erneut gelesen. Die Ersteller-/Abteilungs-
Zuordnung gilt genauso wie bei `/todo`, auch für Serververwalter. Der angezeigte
Kanal muss noch mit dem gespeicherten Kanal übereinstimmen. Eine zwischenzeitliche
Kanaländerung führt zu einem Hinweis und keinem Versand an ein anderes Ziel.

Beide Wege verwenden denselben Renderer, dieselben Berechtigungsprüfungen und
dieselbe Speicherung. Dashboard-Sendeversuche sind durch UUID, Konto, Server
und Entwurfs-Fingerabdruck gebunden. Doppelklicks und erneute Anfragen mit
identischer Sende-ID erzeugen keine zusätzlichen Aufgaben. Unklare Zustellungen
werden nicht automatisch wiederholt. Bei einem solchen Fehler muss zuerst der
Kanal geprüft werden. Die Sendehistorie zählt wie Aufgaben als Nutzerdaten und
wird bei normalem Konfigurationsexport/-Reset ausgenommen. Veröffentlichen ist
auf zwölf Dashboard-Anfragen pro Minute und Konto begrenzt.

## Rückmeldungen

Erfolgreiches Speichern sowie Aktivieren und Deaktivieren zeigen die vorhandenen
Website-Meldungen oben rechts auf dunkler Fläche mit weißer Schrift,
Statussymbol und Schließen-Knopf. Erfolg erhält ein grünes Häkchen.
Das To-do-Modul und sein Editor verwenden schwarze Flächen mit weißen Texten.
Die Leiste für ungespeicherte Änderungen bietet Verwerfen und Speichern.
Verwerfen stellt den zuletzt geladenen beziehungsweise erfolgreich gespeicherten
Konfigurationsstand wieder her.
Erfolgsmeldungen erscheinen erst nach bestätigter API-Antwort. Fehler werden
weiterhin als Fehler gemeldet; ungespeicherte Eingaben bleiben erhalten.

## Veröffentlichung und Prüfungen

Keine zusätzliche Abhängigkeit ist erforderlich. Der neue `/todo`-Befehl wird
mit dem vorhandenen Bot-Command-Sync veröffentlicht. Die Website benötigt den
aktualisierten Bot/API-Stand, weil das Modul neue `/todo`- und Aktivitätsrouten
verwendet.

Die Umsetzung wurde durch den Dashboard-Produktionsbuild mit Typprüfung und
ESLint sowie eine Python-Syntaxprüfung kontrolliert. Es wurden keine Tests,
Browserprüfungen oder echten Discord-Aufgaben/Moderationsaktionen ausgeführt.
Ein erfolgreicher Build bestätigt keine live ausgeführte Anmeldung oder
Discord-Interaktion.

## Handy-Layout des Dashboards

Die mobile Arbeitsplatzleiste ist kompakter und zeigt den aktuellen Bereich
beziehungsweise Servernamen. Sprache und Design sind weiterhin im globalen
Hamburger-Menü erreichbar. Logo und Coin-Badge passen sich kleinen Breiten an;
auf besonders schmalen Dashboard-Ansichten bleibt das Logo ohne Markentext.

Dashboard- und Admin-Menüs öffnen als eigene Dialogebene über der
Navigation, mit größeren Antippflächen, sicherem Bildschirmrand und eigenem
Bildlauf. Im Querformat kann auch der Profilbereich nach unten gescrollt werden.
Der Fokus liegt beim Öffnen auf Schließen, damit die Bildschirmtastatur nicht
ungefragt aufgeht. Die Suche öffnet die Tastatur erst nach bewusster Auswahl.

Karten, Servergruppen, Einstellungen und Modulstatus passen sich der verfügbaren
Breite an. Eingabefelder im mobilen Workspace nutzen 16px Schrift gegen den
automatischen Eingabe-Zoom auf iPhones. Die Mindesthöhe berücksichtigt die
globale Navigation statt einen zusätzlichen leeren Bildschirmrand zu erzeugen.

Produktionsbuild und statische Durchsicht wurden durchgeführt. Keine Tests oder
Browser-/Geräteprüfungen wurden ausgeführt; die Darstellung auf einem echten
Handy wurde nicht als bestätigt behauptet.

## Serverübersicht: Breite auf Handy und PC

Die Servergruppen verwenden eine explizite Grid-Spalte mit `minmax(0, 1fr)`
und dürfen auf ihre verfügbare Breite schrumpfen. Das Raster ist nicht mehr
auf 1.200px begrenzt. Auf `/dashboard/guilds` nutzt auch der Inhaltscontainer
die volle Arbeitsbereichsbreite; andere Dashboard-Seiten behalten ihr bisheriges
Breitenlimit. Lange Servernamen werden auf zwei Zeilen begrenzt, bleiben aber
vollständig im Titel und im zugänglichen Linknamen erhalten.

Der Fehler wurde in der laufenden lokalen App mit Chromium reproduziert:
Bei 390px Handybreite ragte das Raster bis 1.214px heraus; auf einem PC mit
1.920px belegte es nur 1.200px von verfügbaren 1.576px. Nach der Korrektur
misst das Handy-Raster 362px zwischen den Seitenabständen, die gesamte
Dokumentbreite bleibt 390px. Das PC-Raster nutzt die kompletten 1.576px.

Zusätzlich wurde beim Öffnen des mobilen Menüs ein Fokusfehler gefunden:
Die Sichtbarkeitstransition ließ den Schließen-Knopf beim Fokussieren noch
unsichtbar. Die Öffnung animiert jetzt nur die Position und der Fokus wird
im nächsten Frame gesetzt. Dashboard- und Admin-Menü verwenden denselben Ablauf.

Browserprüfung mit Playwright/Chromium: 320, 360, 390, 430, 768, 1.023, 1.024,
1.440, 1.920 und 2.560px; jeweils volle Rasterbreite, keine horizontale
Dokumentvergrößerung, Suche mit Treffer und ohne Treffer sowie Zurücksetzen.
Mobile Menüs wurden geöffnet und geschlossen, inklusive Fokus auf Schließen.
Auf dem PC wurde zusätzlich die eingeklappte Seitenleiste kontrolliert.
Keine JavaScript-Seitenfehler in diesen Prüfungen. Screenshots wurden von der
laufenden lokalen App bei 390×844 und 1.920×1.080px aufgenommen.

Die Prüfung verwendet ausdrücklich lokale Beispielserver und eine synthetische
Testsitzung. Sie bestätigt das gerenderte Layout, keine produktive Anmeldung,
keine echten Serverrechte und keine Live-Bereitstellung. Die Hilfsdateien,
Zugangsdaten und Fixture-API gehören nicht zur ausgelieferten Anwendung.

## Eine Dashboard-Leiste mit Coins

Die öffentliche Homepage-Leiste samt Abstandshalter entfällt auf `/dashboard`
und sämtlichen Unterseiten einschließlich Servermodulen und Adminbereich.
Die vorhandene Dashboard-Leiste steht oben; die Sidebar beginnt ebenfalls
ohne den bisherigen öffentlichen Header-Abstand. Der anklickbare Coin-Saldo
liegt neben dem Profil. Er öffnet unverändert das vorhandene Coin-Panel.
Provider, Tagesbonus und serverseitige Buchungen werden weiterverwendet.

Auf Handys liegen Sprache und Design in der Dashboard- beziehungsweise
Admin-Seitenleiste. Auf besonders schmalen Bildschirmen weicht die Bereichs-
beschriftung, damit Menü, Benachrichtigungen, Coins und Profil Platz haben.

In der laufenden lokalen App mit Beispieldaten wurden bei 390px und 1.920px
eine einzige Dashboard-Leiste, ihr oberer Rand bei 0px, fehlende öffentliche
Navigation, vollständige Serverrasterbreite und das Öffnen/Schließen des
Coin-Popups kontrolliert. Es gab keine JavaScript-Seitenfehler. Die Prüfung
verwendet eine synthetische Sitzung und bestätigt keine produktive Anmeldung.

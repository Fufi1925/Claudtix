# Serverauswahl, Serverübersicht und To-do

## Anmeldung und Serverauswahl

Der normale Discord-Login von der Homepage oder vom Dashboard führt ohne
zusätzliche Warteanimation zu `/dashboard/guilds`. `/dashboard` leitet ebenfalls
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

1. Wähle einen Textkanal, in dem CloudTIX Nachrichten senden und Embeds
   einbetten kann.
2. Wähle eine Embed-Farbe.
3. Füge eine **Ersteller-Rolle** hinzu und wähle die Abteilungen, für die
   Mitglieder dieser Rolle Aufgaben erstellen dürfen. Mehrere Zuordnungen
   sind möglich; jede Ersteller-Rolle darf nur einmal vorkommen.
4. Optional: Aktiviere automatisches Löschen erledigter Aufgaben.
5. Optional: Gestalte eine eigene Aufgabenkarte mit Titel und Beschreibung.
   `{task}` ist in der Beschreibung Pflicht; `{department}` und `{creator}`
   sind zusätzliche Platzhalter. Die Vorschau veröffentlicht nichts.
6. Speichere. Der Modulschalter aktiviert oder pausiert separat den laufenden
   Bot-Teil. Auch im pausierten Zustand kannst du die Einstellungen bearbeiten.

Die API validiert servereigene Kanäle und Rollen, Kanalrechte, Farbe,
Textlängen und Zuordnungsgrenzen. Erlaubt sind höchstens 25 Ersteller-Rollen
mit jeweils höchstens 25 Abteilungen. `@everyone` und verwaltete Bot-Rollen
werden nicht angeboten oder akzeptiert. Discord-IDs bleiben Strings.

## Aufgaben in Discord

`/todo abteilung:@Support aufgabe:Ticket-Anleitung aktualisieren`

Nur Mitglieder einer passenden Ersteller-Rolle dürfen für die gewählte
Abteilung eine Aufgabe erstellen. Das gilt auch für Serververwalter: Für die
Erstellung muss die Rollen-Zuordnung tatsächlich vorhanden sein.

Die Aufgabenkarte enthält Abteilung und Ersteller sowie einen **Erledigt**-Button.
Erledigen dürfen Mitglieder der Abteilung, der Ersteller und Personen mit
„Server verwalten“. Der Button prüft Server, Aufgabe, Berechtigungen und den
aktuellen Modulschalter bei jedem Klick.

Ohne automatisches Löschen wird die Karte grün, nennt die erledigende Person
und deaktiviert ihren Button. Mit automatischem Löschen werden Karte und
zugehöriger gespeicherter Eintrag entfernt. Gleichzeitige Klicks können eine
Aufgabe nur einmal übernehmen. Fehlgeschlagene Discord-Aktualisierungen geben
die Aufgabe für einen erneuten Versuch frei.

Einstellungen und Aufgaben liegen in `db/todo.db`. Ein persistentes `db/`-Volume
ist wie bei den übrigen Modulen erforderlich. Ein persistenter Discord-View
registriert den Button nach einem Neustart erneut. Unterbrochene Abschlüsse
werden freigegeben; ein erneuter Klick bearbeitet dieselbe Karte. Aufgaben
zählen als Nutzerdaten und werden beim normalen Konfigurationsexport sowie
beim Zurücksetzen der Einstellungen nicht mitgelöscht oder mitübertragen.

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

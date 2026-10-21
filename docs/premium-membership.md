# Premium über Support-Server-Boosts

Neue Kaufanfragen und die bisherigen Euro-/Lifetime-Pakete sind eingestellt.
Die früheren Anfrage-URLs antworten mit HTTP 410; alte offene Anfragen werden
bei der Migration beendet, historische Datensätze bleiben erhalten.
Bestehende Premiumrechte und Servereinstellungen werden nicht zurückgesetzt.

## Angebote und Ablauf

- Ein Boost des Support-Servers: zwei **Kalendermonate** Premium.
- Zwei Boosts: fünf Kalendermonate Premium mit manueller Erst- und Abschlussprüfung.
- Mindesthaltezeit: 28 × 24 Stunden. Bei einem neuen Ein-Boost-Angebot ist der
  von Discord bestätigte Beginn maßgeblich; bestehende, bereits lange gehaltene
  Boosts können zählen. Für zwei Boosts bestätigt das Team den gemeinsamen Beginn.
- Premium gehört weiterhin dem Nutzerkonto mit drei Serverplätzen. Ein entfernter
  Serverplatz hat wie bisher 30 Tage Cooldown; andere Plätze bleiben verwendbar.
- Eine zusammenhängende Booster-Phase wird nur einmal eingelöst. Es gibt keine
  automatische Prämienverlängerung. Neue Einlösungen bei bereits aktivem Premium
  werden abgewiesen, damit niemand ohne zusätzliche Leistung boostet.

Im Premium-Dashboard liest der Nutzer Angebot, Betreiberangaben, Gegenleistung,
Kostenhinweise, Haltefrist und Widerrufsinformationen. Drei Pflichtbestätigungen
sind nicht vorangekreuzt. Die sofortige Freischaltung ist eine **optionale**,
separate Auswahl; ohne sie beginnt die Leistung frühestens nach 14 Tagen.
Die Registrierung ist 21 Tage gültig.

Die Website kassiert kein Geld und kauft keinen Boost im Namen des Nutzers.
Nach Registrierung führt sie zum Support-Server. Kostenpflichtige Boosts/Nitro,
deren tatsächliche Preise und etwaige Verlängerungen werden separat bei Discord
bestätigt. Der Button ist deshalb als verbindliche **Prämieneinlösung** bezeichnet,
nicht als vorgetäuschte Geldzahlung an CloudTIX.

Ein Boost wird über offizielle Mitgliederereignisse und REST-Nachprüfung erkannt.
Zwei Boosts erscheinen unter **Admin → Premium → Boost-Prüfungen**. Berechtigte
Premium-Verwalter bestätigen die tatsächliche Zuordnung samt gemeinsamem Beginn.
Sie müssen beide Boosts während der Haltefrist kontrollieren und nach 28 Tagen
den Abschluss bestätigen. Bis zur Abschlussbestätigung pausiert die Zwei-Boost-
Prämie. Früher Entzug kann dort mit Grund dokumentiert werden.

## Aktivierung nach der Discord-Einrichtung

**Neue Einlösungen starten gesperrt.** Der Nutzer möchte die Discord-
Monetarisierung anschließend selbst einrichten. Der Deployment-Owner kann nach
Einrichtung bzw. Klärung des Modells und Prüfung der Angebotsbedingungen unter
**Admin → Premium → Boost-Einlösung freigeben** beide Bestätigungen setzen und
aktivieren. Andere Teamrollen können die Angebote nicht aktivieren. Die API
prüft dies unabhängig vom Browser. Ein Wechsel der Bedingungen-Version sperrt
neue Einlösungen bis zur erneuten Bestätigung.

Dies dokumentiert die Betreiberbestätigung, ersetzt aber keine Prüfung durch
Discord oder eine rechtliche Einzelfallprüfung. Ein gesetzlicher bzw.
plattformbezogener Konformitätsnachweis wird nicht automatisch behauptet.

## Grenzen der Discord-Daten

Die offizielle Guild-Member-API liefert `premium_since`, **keine aktuelle
Boost-Anzahl pro Person**. Die Boosterliste ist deshalb kein automatischer
Nachweis, dass zwei einzelne Boosts 28 Tage gehalten wurden. Es werden weder
Nutzertoken noch private/self-bot-Endpunkte verwendet.

Ein nachgewiesener Verlust aller Boosts vor Erfüllung der Haltezeit beendet die
Boost-Prämie sofort nach Verarbeitung des Gateway-Ereignisses. Der Runtime-
Premium-Cache wird aktualisiert und die Premiumrolle zur Aktualisierung
vorgemerkt. Andere unabhängig gewährte Premiumrechte bleiben erhalten.
Die Datenquellen bleiben getrennt; eine Boost-Stornierung überschreibt keine
Admin-Freigabe. Nach erfüllter Haltezeit bleibt die Prämie bis zum vereinbarten
Enddatum bestehen. Sie endet dann auch bei der alten Serveroption „Einfrieren“.

Ein API-Ausfall allein führt nicht zum Entzug. Bei einer nachträglich erkannten,
nicht aufklärbaren Überwachungslücke wird die Prämie zur Prüfung ausgesetzt;
es wird kein unbekanntes Entzugsdatum erfunden. Das Team kann belegte Erfüllung
bestätigen oder den Entzug dokumentieren. Abgleiche laufen zusätzlich alle fünf
Minuten. Gateway-Ausfälle und Discord-Limits können die Verarbeitung verzögern.

## Bestätigungen, Widerruf und Datenschutz

Zustimmungen, Zeitpunkte und die vollständigen angebotsspezifischen Texte werden
mit Version unveränderlich je Einlösung gespeichert. Die Bestätigung ist im
Dashboard als JSON herunterladbar. Registrierung, Aktivierung, Entzug, Widerruf,
fällige Abschlussprüfung und Ablauf erzeugen Components-V2-DMs mit einer
Bestätigungsdatei. Eine dauerhafte Outbox versucht fehlgeschlagene DMs erneut;
ein geschlossenes DM-Postfach macht die Rechtsänderung nicht rückgängig.

Der Online-Widerruf ist innerhalb von 14 Tagen ab Registrierung verfügbar.
Gesetzliche Rechte, deren Frist gegebenenfalls später beginnt oder länger dauert,
können über den Betreiberkontakt geltend gemacht werden. Die Zustimmung zum
sofortigen Beginn wird nicht als sofortiger Verzicht auf ein Widerrufsrecht für
diese laufende Dienstleistung ausgegeben. Discord-Abonnements müssen separat
bei Discord verwaltet werden; der Betreiber behauptet keine automatische
Rückerstattung fremder Discord-Zahlungen.

Boost-Einlösungen, Booster-Phasen und Zustellnachweise sind im vorhandenen
Datenschutzauskunfts-/Löschverfahren erfasst und werden bei bestätigter Löschung
entfernt. Die Datensätze werden nicht in Servervorlagen übernommen. Ganze
Datenbanksicherungen behalten sie für Wiederherstellung bei.

## Quellen der Prüfung (21. Oktober 2026)

- [Offizielle Guild-Member-Daten](https://docs.discord.com/developers/resources/guild#guild-member-object)
- [Discord-Vorgaben für monetarisierte Apps](https://support-dev.discord.com/hc/en-us/articles/23810643331735-Premium-Apps-Required-Support-for-Monetizing-Apps)
- [Discord Server Boosting FAQ](https://support.discord.com/hc/en-us/articles/360028038352-Server-Boosting-FAQ)
- [§ 312j BGB – Bestellsituation](https://www.gesetze-im-internet.de/bgb/__312j.html)
- [§ 356 BGB – Widerruf](https://www.gesetze-im-internet.de/bgb/__356.html)
- [§ 327 BGB – digitale Produkte](https://www.gesetze-im-internet.de/bgb/__327.html)

## Technische Prüfung

28 isolierte Boost-Tests mit temporärer Datenbank und simulierten Discord-/HTTP-
Aufrufen: Kalenderlaufzeiten, 28-Tage-Grenze, Entzug, manuelle Prüfungen, unabhängige
Rechte, drei Slots, Mehrfacheinlösung, Parallelregistrierung, optionale Sofort-
freischaltung, Ausfälle, DMs, Startfreigabe, Datenschutz und Datenbank-Backup.
Die 15 bestehenden Slot-/API-Tests sowie die bestehenden Mitgliedschafts-,
Premiumseiten- und Rechteseiten-Prüfungen wurden ebenfalls geprüft. 95 Dashboard-
Tests erfolgreich, darunter Identitätsbindung und Herkunftsprüfung neuer Routen.
Browserprüfung der echten neuen Komponenten auf Deutsch/Englisch mit lokalen
API-Fixtures: Aktivierungssperre, Bedingungen, Weiterleitung, Bestätigungsdatei,
Widerruf, manuelle Erst-/Abschlussprüfung, Desktop/Mobil ohne JavaScript-Fehler
oder horizontalen Überlauf. TypeScript-Prüfung und Next.js-Produktionsbuild
erfolgreich. Kein echter Boost, Kauf, Discord-Kanal oder echte
Nutzer-DM wurde durch Tests ausgelöst.

```sh
.venv/bin/python bot/tests/test_premium_boosts.py
node tools/test_premium_boosts_browser.cjs
```

Von `dashboard/`: `npm test`, `npm run typecheck`, `npm run build`.

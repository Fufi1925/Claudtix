# Kostenlose Verknüpfung von Abmeldung und Schicht

Ausgangsstand: `a00eec320c9aa10ad0e24b264caba30795b777db`.
Der Nutzer hat bestätigt, dass „Abmelden / Wieder da“ gemeint ist, nicht
Discord-Präsenz oder die Website-Anmeldung.

## Verhalten und Daten

- Kostenloser Schalter im Server-Dashboard unter Abmeldung → Konfiguration,
  Deutsch und Englisch. Standardmäßig aus; bei Aktivierung wirken neue
  Abmeldungen auf eine zu diesem Zeitpunkt laufende Schicht.
- Abmelden setzt diese Schicht auf Abwesend. Abwesenheitszeit wird wie eine
  Pause abgezogen. Wieder da führt dieselbe Schicht fort, auch bei Rückmeldung
  durch das berechtigte Dashboard oder bei regulärem Ablauf der Abmeldung.
- Vorherige manuelle Pausen werden nicht beendet. Eine spätere neue manuelle
  Pause und eine neue Schicht nach Beenden der ursprünglichen Schicht bleiben
  erhalten. Ohne vorherige laufende Schicht wird keine neue erzeugt.
- Neue SQLite-Tabellen `absence_shift_jobs` und `shift_absences` werden
  idempotent ergänzt. Abwesenheitsdaten werden zuerst gespeichert; dauerhafte
  Aufträge verknüpfen die separate Schicht-Datenbank. Wiederholungen nach
  einem Ausfall verdoppeln keine Pause. Der bestehende Wartungstakt übernimmt
  offene Aufträge nach einem Neustart, ohne zusätzliche Dauerschleife.
- Direkte Aktionen bearbeiten den betroffenen Eintrag vor der Bestätigung
  und aktualisieren das vorhandene Schichtpanel mit `force=True`. Fremde
  ausstehende Aufträge können diese Aktion nicht hinter ihren Batch schieben.
- Ausgeschaltete Verknüpfung verändert keine neuen Schichten. Bei einem
  späteren Opt-out wird eine bereits durch das Modul begonnene Pause bei der
  Rückkehr weiterhin geschlossen. Ein Schicht-Datenreset entfernt nur die
  zugehörigen Schicht-Verknüpfungen des ausgewählten Servers.
- Keine Premium-Schranke für die neue Einstellung, keine geänderten
  Dashboard-Berechtigungen und keine Veröffentlichung des privaten Grundes.
  Ältere Bot-Versionen können bestehende Dashboard-Einstellungen weiter
  speichern; der neue Schalter zeigt dort den notwendigen Main-Bot-Updatehinweis.

## Tatsächlich geprüft

89 Backend-Tests und zehn Untertests erfolgreich, darunter 17 neue
Integrationsfälle mit zwei isolierten SQLite-Datenbanken. Geprüft wurden
laufende Schichten, manuelle Pausen, neue und beendete Schichten, Ablauf,
Opt-out, Mandantentrennung, Ausfall vor und nach dem Schicht-Commit,
Rückkehr vor Wiederherstellung und ein fremder Auftragsrückstand. Echte
Cog-/API-Methoden bestätigen den Datenübergang vor Antwort beziehungsweise DM.

11 Hosting-Tests erfolgreich. Der Pakettest berücksichtigt jetzt auch
uncommittete Änderungen an bereits versionierten Laufzeitdateien, damit fehlende
Dateien schon vor dem Commit auffallen. Das Startpaket enthält die neue Brücke
und alle sechs bisher nicht paketierten, jetzt geänderten Abmelde-/Schichtmodule.
Die nativen Laufzeit-Pins werden beibehalten.

TypeScript-Prüfung ohne Fehler, bestehender Dashboard-Zugriffstest erfolgreich.
Browserprüfung mit echten React-Komponenten und einer ausdrücklich synthetischen
API: kostenloser Schalter aktiviert, gespeichert, neu geladen und auf Englisch
wieder ausgeschaltet. Ein alter Bot ohne neue Einstellung bleibt kompatibel:
Schalter deaktiviert und andere Einstellungen ohne unbekanntes Feld gespeichert.
Keine Browserfehler. React-Prüfliste angewendet: abgeleitete
Capability statt zusätzlichem Effect-State, beschrifteter Checkbox-Input,
keine neuen Netzwerkanfragen im Renderpfad und keine neuen Abhängigkeiten.

## PC-Vorher-/Nachher-Bilder

Nur PC, 1440 × 1050, Deutsch, gleicher synthetischer Datensatz und obere
Scrollposition. Zwei Bereiche: Abmelde-Konfiguration und Meine Schichten.
Vorher-Komponenten direkt mit `git show` aus dem angegebenen Ausgangscommit
gerendert, Nachher aus den geänderten Komponenten. Kein nachgebautes Vorher.
Die Bilder zeigen einen isolierten Komponenten-Preview mit Testdaten und
keine private oder angemeldete Produktionssitzung. Metadaten und Komponenten-
Prüfsummen stehen in `browser-proof.json`. HTML-Galerie und Original-PNGs
werden zusätzlich im eigenen Download-Ordner bereitgestellt.

Keine tatsächlichen Schichten, Rollen oder Abmeldungen auf Discord verändert.
Die Funktion muss auf dem Main-Bot durch die neue Startdatei eingespielt werden;
der Musik-/Lavalink-Server benötigt keine Änderung.

## Veröffentlichung auf main

Die tatsächliche Veröffentlichung wurde zunächst durch den alten Vercel-Branchfilter
für kostenlos und danach durch dieselbe Branch-Prüfung im Website-Preflight
verhindert. Der Nutzer hat main als neuen Arbeits- und Zielstand vorgegeben.
Der Preflight wird deshalb auf main umgestellt. Aktivierung, öffentliche HTTPS-
Adressen, serverseitige Secrets und Discord-OAuth bleiben Pflicht. Sieben zusätzliche
Node-Tests prüfen main positiv sowie alte/fremde Branches, rohe Commit-Refs,
fehlende Aktivierung, ungültige URLs, kurze oder öffentliche Secrets und OAuth
negativ. Das ändert keinen Bot-Laufzeitcode des vorbereiteten Starters.

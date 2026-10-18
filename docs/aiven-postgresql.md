# Aiven: automatischer erster Deploy und dauerhafter Datenzugriff

## Was die Umstellung macht

Nach Freigabe und Push führt Railway die Übergabe und den Import automatisch
vor dem neuen Bot-Start aus. Ein manueller ZIP-Upload bei Aiven ist nicht nötig.
Die persönlich bereitgestellte ZIP wird ausschließlich als private Testquelle
verwendet und niemals ins Repository oder Docker-Image aufgenommen.

**Speichermodell:** PostgreSQL ist der verbindliche Speicher der bestehenden
SQLite-Datenbanken. Die vorhandene SQLite-Engine interpretiert deren SQL
weiterhin in privaten Arbeitsspeichern. In PostgreSQL liegen versionierte
Metadaten und 4-KiB-Speicherblöcke, nicht 490 nach PostgreSQL übersetzte
Fachtabellen. Es gibt keine teilweise SQL-Übersetzung. SQLite-Schema, Datentypen,
IDs, Indizes, Constraints und Autoincrement bleiben dadurch erhalten.

Bei einem Schreibvorgang werden nur geänderte Blöcke übertragen. Metadaten,
Prüfsumme, Revision und Blöcke werden gemeinsam in einer PostgreSQL-Transaktion
gespeichert. Eine Schichtänderung wird erst nach erfolgreichem PostgreSQL-Commit
bestätigt. Die bisherigen Datenbankpfade enthalten anschließend nur Verweisdateien.
Dadurch kann auch ein alter Bot nach einem Code-Rollback nicht unbemerkt in
veraltete lokale SQLite-Daten schreiben. Gültige lokale SQLite-Rückfallkopien
liegen getrennt unter `DATA_DIR/backups/pg-current/`. Es gibt keine Offline-
Schreibalternative zum verbindlichen PostgreSQL-Stand.

## Bereits vorhandene Railway-Einstellungen

Im Hauptbot-Service bleiben erforderlich:

| Variable | Inhalt |
| --- | --- |
| `AIVEN_DATABASE_URL` | Vollständige PostgreSQL-Service-URI aus Aiven einschließlich Benutzer, Passwort, Host, Port und Datenbank |
| `AIVEN_CA_CERT` | Vollständiges Aiven-CA-Zertifikat als PEM, inklusive BEGIN/END; mehrzeilig oder mit literalen `\n` |
| `DATA_DIR` | Der bestehende Volume-Pfad, standardmäßig `/data` aus dem Dockerfile |
| `DASHBOARD_API_KEY` | Bestehender Schlüssel des laufenden Bots; für die authentifizierte automatische Übergabe |
| `RAILWAY_PUBLIC_DOMAIN` oder `NEXTAUTH_URL` | Bestehende öffentliche HTTPS-Adresse des Hauptbots |

Für Aiven wird kein API-Key benötigt. Niemals `NEXT_PUBLIC_`-Variablen für diese
Werte nutzen. Alle bisherigen OAuth-, Dashboard-, Bot- und Verschlüsselungs-
Secrets behalten, insbesondere `CUSTOM_BOT_ENCRYPTION_KEY`. Das vorhandene
Railway-Volume nicht löschen. Das Dashboard selbst spricht weiter die Bot-API
an und braucht keine PostgreSQL-Zugangsdaten.

Die Verbindung erzwingt `sslmode=verify-full`, CA- und Hostnamenprüfung,
Verbindungs-, Abfrage- und Sperrzeitlimits. Fehlerausgaben der Deploy-Werkzeuge
enthalten weder Service-URI noch Passwort oder Datei-/Datensatzinhalte.

## Ablauf beim ersten Deploy

1. **Pre-Deploy-Übergabe:** `railway.toml` startet im neuen Image
   `tools/aiven_legacy_capture.py`, während der bisherige Bot noch erreichbar
   sein muss. Der vorhandene authentifizierte Endpunkt
   `/api/v1/admin/umzug/download` liefert ein frisches vollständiges Archiv.
   HTTP-Weiterleitungen werden nicht mit dem Bearer-Schlüssel verfolgt.
2. **Archivprüfung:** Dateiliste, Pfade, Archivversion, Vollständigkeitsmerkmal
   und jede SHA-256-Dateiprüfsumme werden kontrolliert. Das Archiv wird in
   Aiven gespeichert und zurückgelesen. Ist der alte Exporter nach einem
   fehlgeschlagenen Deploy bereits offline, meldet Pre-Deploy dies und überlässt
   die verbindliche Entscheidung dem Start mit gemountetem Volume.
3. **Volume übernehmen:** Vor Dashboard, Bot, Worker und Bootstrap startet
   `tools/aiven_deploy_backup.py --before-start`. Das bestehende `DATA_DIR`
   muss ein erkanntes Railway-Volume sein. Das Übergabearchiv wird in einem
   privaten temporären Ordner vorbereitet. Neuere Dateien vom Live-Volume
   haben Vorrang; sie werden nicht durch das Übergabearchiv ersetzt.
   Fehlt die Übergabe, wird ausschließlich ein vorhandenes Volume mit dem
   vollständigen bekannten Pflichtbestand übernommen. Die generische Inventarliste
   in `bot/database/legacy_volume_inventory.json` enthält die 94 Datenbankpfade
   des bisherigen Exportstands sowie erforderliche JSON-Dateien und den
   Template-Schlüssel, jedoch keine exportierten Inhalte oder Nutzer-IDs.
   Auch neue zusätzliche Dateien werden übernommen. Fehlende Datenbanken oder
   Schlüssel werden niemals durch Repository-Daten oder alte Test-ZIPs ersetzt.
   Eine eng begrenzte Ausnahme betrifft ausschließlich die früher außerhalb des
   Volumes gespeicherten `channels.json` und `ignore.json`: Beide waren im
   bereitgestellten Export vom 18.10.2026, 09:27:58 leer (`{}` beziehungsweise
   `{"guilds": {}}`) und entsprachen den Bootstrap-Standards. Nur wenn diese
   Dateien fehlen, werden diese gesicherten Leerstände im temporären Import
   ergänzt. Vorhandene Dateien behalten unverändert Vorrang; beschädigte Dateien
   werden weiterhin abgewiesen. Die Ergänzung gelangt mit dem Import nach
   PostgreSQL und in die Erstsicherung; erst danach wird sie lokal hergestellt.
   `recovered_empty_state` und `empty_state_source` dokumentieren Dateinamen und
   Sicherungsstand im Importbericht. Die persönliche ZIP und ihre übrigen
   Inhalte werden dafür nicht ins Image aufgenommen.
   Alle folgenden Sperren, Integritätsprüfungen, Rückleseprüfungen und die lokale
   Erstsicherung gelten auch für diesen Weg. `import_source` zeigt die Quelle an.
   Alte Dateien entfernter Funktionen, etwa `jsondb/birthdays.json`, gehören
   nicht zu den aktiven Pflichtkonfigurationen. Sie werden einschließlich ihres
   ursprünglichen Formats bytegetreu importiert und gesichert. Eine alte leere
   UTF-16-Datei blockiert daher nicht den gesamten Bot. Fehler in tatsächlich
   benötigten JSON-Dateien nennen den betroffenen Pfad, ohne Inhalte auszugeben.
4. **SQLite-Quellen einfrieren:** Alle erfassten Live-SQLite-Dateien werden
   für alte Schreiber gesperrt. Die Backup-API übernimmt auch bereits
   bestätigte WAL-Daten. Jede Kopie wird strukturell geprüft.
5. **Atomarer Import:** Alle Datenbankstände, ihr Katalog und die zusätzlichen
   Zustandsdateien werden innerhalb einer PostgreSQL-Transaktion importiert.
   Gespeicherte Daten werden zurückgelesen und auf Bytegleichheit geprüft.
   Vor dem Abschluss wird zusätzlich eine vollständige, verifizierte lokale
   ZIP-Rückfallsicherung unter `DATA_DIR/backups/aiven-first-import/` angelegt.
   Vorher müssen mindestens das Doppelte der Quelldateigröße plus 64 MiB
   Reserve auf dem Volume frei sein; andernfalls wird der Import zurückgerollt.
   Erst danach wird der Abschlussmarker gemeinsam mit dem Import committed.
6. **Start:** Lokale Verweise und Rückfallkopien werden aufgebaut. Eine
   zusätzliche vollständige Deploy-Sicherung wird verifiziert und der Bot startet mit dem verbindlichen
   PostgreSQL-Speicher. Der erste alte SQLite-Startzugriff auf `db/prefix.db`
   wird bevorzugt gesperrt, bevor eine weitere lokale Rückfallkopie fehlschlagen
   könnte. Gehostete Custom-Bot-Prozesse aktivieren dieselbe
   Anbindung vor ihrem ersten Datenbankzugriff und nutzen denselben Datenstand.

Scheitert der erste Import vor dem PostgreSQL-Commit, werden seine
Datenbankänderungen zurückgerollt und die ursprünglichen SQLite-Pfade noch
nicht ersetzt. Nach erfolgreichem Commit sind PostgreSQL und die lokale
Erstsicherung maßgeblich. Ein späterer Fehler beim Aufbau von Verweisen oder
Sicherungen bricht den Start ab; ein Wiederanlauf setzt den bereits importierten
Stand fort. Es wird niemals automatisch auf einen älteren SQLite-Stand
zurückgeschaltet. Die Pre-Deploy-Übergabe bleibt zusätzlich in Aiven erhalten.

**Fehlende Übergabe und unvollständiges Volume:** Der Start benennt fehlende
Pflichtdateien und bleibt gesperrt. Ein Volume, das nur die Hauptdatenbanken
enthält, reicht nicht aus. Ausgenommen sind nur die zwei oben beschriebenen
gesicherten JSON-Leerstände. Fehlen weitere Pflichtdateien, muss der bisherige
Bot mit seinen Originaldaten für einen frischen Export wiederhergestellt werden.
Spätere Änderungen an den beiden JSON-Dateien nach dem gesicherten Export
können ohne neueren Export nicht rekonstruiert werden. Die aktuellen
Volume-Datenbanken werden unabhängig davon vollständig übernommen; es wird
kein alter Datenbankstand eingespielt. Die Inventarprüfung erkennt bekannte fehlende Dateien, beweist
jedoch nicht, dass unbekannte individuelle Dateien außerhalb des Volumes existieren.

**Zeitliche Grenze der Übergabe:** Daten auf dem Live-Volume werden beim Start
neu gelesen und für den SQL-Import gesperrt. Dateien, die im alten Container
außerhalb dieses Volumes liegen, stammen aus dem Pre-Deploy-Export. Spätere
Änderungen nur an solchen alten Containerdateien kann der neue Container nicht
nachträglich lesen. Die bisher verstreuten `ignore.json`, `channels.json` und
`instructions/` werden mit dieser Version dauerhaft ans Volume gebunden.
Eine absolut atomare Transaktion über den alten HTTP-Export, beliebige Dateien,
Discord und den Plattform-Containerwechsel gibt es nicht.

## Spätere Deploys und Neustarts

- Der PostgreSQL-Abschlussmarker verhindert erneuten Import alter ZIP-/Volume-
  Datenbanken. Änderungen seit dem ersten Deploy bleiben maßgeblich.
- Jeder Datenbankzugriff prüft unter einer PostgreSQL-Sperre die aktuelle
  Revision. Ein begrenzter Arbeitsspeicher-Cache spart erneute Downloads
  unveränderter Stände. Gleichzeitig schreibende Haupt- und Custom-Bots werden je
  Datenbanktransaktion serialisiert.
- Die geordneten Sperr- und Metadatenabfragen werden über PostgreSQL-Pipelines
  gemeinsam übertragen. Schreiboperationen bündeln Katalog, Revision und
  geänderte Blöcke ebenfalls; Commit und Sperren behalten ihre Bedeutung.
  Beim Prozessstart wird der bis zu 32 MiB große Cache aus verifizierten
  PostgreSQL-Blöcken vorgewärmt. Lokale Rückfallkopien sind keine Lesequelle
  bei einer Aiven-Störung.
- Aktivierung und Deploy-Sicherung lesen die Datenbankblöcke gebündelt statt
  durch Hunderte einzeln übertragene SQL-Aufrufe. Dabei verhindert die
  exklusive Start-Sperre das Mischen verschiedener Revisionen. Die Sicherung
  nimmt PostgreSQL-Daten auch bei fehlenden lokalen Verweisdateien auf und
  prüft die vollständigen SQLite-Kopien und Archiv-Prüfsummen weiterhin.
- Neue Datenbanken erhalten einen Katalogeintrag. Fehlt später der Stand einer
  bereits registrierten Datenbank, wird ein Fehler gemeldet; es wird keine
  leere Ersatzdatenbank erzeugt.
- Fehlende Secrets nach Aktivierung führen zum Startabbruch. Ein lokaler
  Marker verhindert einen stillen Rückfall auf veraltete SQLite-Dateien.
- Gemeinsame JSON-Schreibfunktionen speichern Änderungen zuerst in PostgreSQL
  und ersetzen danach die lokale Datei. Diese Dateien werden beim Neustart
  aus ihrem verbindlichen PostgreSQL-Stand hergestellt.
- Andere Dateien, insbesondere Uploads, bleiben auf dem persistenten Volume
  und werden bei jedem Deploy nach Aiven gespiegelt. Neue Dateien werden
  erfasst; gelöschte Dateien auf einem intakten Volume werden nicht durch
  alte Spiegelkopien wieder angelegt. Bei vollständiger Volume-Rekonstruktion
  kann der letzte gespiegelte Stand hergestellt werden. Uploads zwischen zwei
  Deploys benötigen weiterhin das Volume; sie sind keine durchgehend
  synchronisierte PostgreSQL-Objektspeicherung.
- Explizite Dashboard-Wiederherstellungen schreiben auch den PostgreSQL-Stand,
  statt bloß lokale Cachedateien auszutauschen. Bestehende SQLite-Exporte
  bleiben über die Backup-API nutzbar.

## Sicherungen und Rückweg

`public.cloudtix_deploy_backups` enthält die drei jüngsten verifizierten
Deploy-Sicherungen je Railway-Service und Umgebung. Speichern, Rücklesen und
Rotation erfolgen in einer gesperrten PostgreSQL-Transaktion. Live-Daten werden
niemals automatisch durch eine ältere Sicherung überschrieben.

Download aus `/app` im selben Railway-Service:

```bash
python tools/aiven_deploy_backup.py --download-latest /tmp/cloudtix-recovery.zip
```

Der Zielpfad muss neu sein. Die Datei wird mit Modus 0600 angelegt und geprüft,
aber nicht eingespielt. Das Format `cloudtix-deploy-snapshot` mit
`cloudtix-snapshot.json` ist nicht direkt der bisherige Dashboard-Umzugsimport.
Eine Wiederherstellung ist eine ausdrücklich auszuführende Aktion. Die
Verweisdateien blockieren den Zugriff alter SQLite-Versionen. Ein
Rollback nur des Codes stellt keine Daten wieder her und wird durch diese
Sperre am unbemerkten lokalen Weiterschreiben gehindert. Für eine ausdrücklich
geplante Rückkehr zu SQLite muss der letzte Datenstand kontrolliert exportiert
werden; aktive Schreiber dürfen dabei nicht parallel weiterlaufen.

Die lokalen Datenbankpfade sind Verweisdateien und selbst keine SQLite-
Datensicherung. Dashboard-Exporte und die Sicherungsfunktionen lesen den
aktuellen PostgreSQL-Stand und liefern weiterhin gültige SQLite-Kopien.
Zusätzlich liegen laufend aktualisierte native Rückfallkopien getrennt unter
`DATA_DIR/backups/pg-current/`; verspätete ältere Cacheveröffentlichungen
überschreiben dort keine neuere Revision. Die verifizierte Erstsicherung unter
`DATA_DIR/backups/aiven-first-import/` wird nicht automatisch gelöscht.

Konfliktkopien aus der Volume-Verknüpfung bleiben zusätzlich unter
`DATA_DIR/backups/before-volume/` erhalten. Verschachtelte Dateien werden
mitgenommen; vorhandene Volume-Dateien und Originale werden nicht gelöscht.

## Grenzen und Betriebsbedingungen

- Es wird das Hauptbot-Volume einschließlich dort abgelegter Louckup-Daten
  verwendet. Ein eigenständiger Statusbot in einem anderen Railway-Service
  wird nicht umkonfiguriert; in seinem Image existiert das Pre-Deploy-Werkzeug
  nicht. Im alten Export enthaltene Statusbot-Dateien bleiben unter
  `legacy/statusbot/` erhalten, ohne einen zweiten laufenden Service zu starten.
- Umfangsgrenzen der Übergabe/Sicherung: 256 MiB entpackte Quelldateien und
  100 MiB komprimiertes Archiv. Überschreitung bricht ab, statt Daten auszulassen.
  Tarifplatz, gespeicherte Sicherungen und PostgreSQL-Verwaltungsaufwand zählen
  zusätzlich. Lokale Konfliktkopien werden nicht automatisch rotiert.
- Pro Prozess werden höchstens vier PostgreSQL-Verbindungen gepoolt. Viele
  gehostete Worker benötigen ein dazu passendes Aiven-Verbindungslimit.
- Der Speicher lädt einen gesamten Datenbankstand bei einem Cachemiss, schreibt
  aber nur geänderte 4-KiB-Blöcke. Das erhält die vorhandene SQLite-Semantik;
  es ersetzt keinen Nachweis der Leistung unter produktiver Spitzenlast.
- Netzwerkfehler beim Commit können wie bei anderen Datenbanken ein unklares
  Bestätigungsergebnis erzeugen. Es gibt keinen ehrlichen 100-Prozent-Nachweis
  für jeden zukünftigen Netzwerk-, Plattform- oder Hardwarefehler.

## Reproduzierbare Tests

Benötigt: Python 3.11, `bot/requirements.txt`, `bot/requirements-test.txt`,
Docker und OpenSSL. Der Runner erzeugt einen eigenen lokalen PostgreSQL 16
mit überprüftem TLS und entfernt seinen Container anschließend:

```bash
bash tools/run_aiven_storage_tests.sh
```

Optional mit einer privaten Umzugs-ZIP für den vollständigen Datenvergleich:

```bash
bash tools/run_aiven_storage_tests.sh /sicherer/pfad/umzug.zip
```

Mit einem bestimmten Interpreter:

```bash
CLOUDTIX_TEST_PYTHON=/pfad/venv/bin/python bash tools/run_aiven_storage_tests.sh
```

Das private Audit akzeptiert ausschließlich einen lokalen PostgreSQL-Testhost.
Es vergleicht für jede Tabelle das vollständige Schema und sämtliche typisierten
Zeilen, prüft Zustandsdateien byteweise und testet einen neuen Prozess nach dem
Löschen sämtlicher lokaler Datenbankkopien. Es gibt nur Zählwerte aus und räumt
seinen Test-Namensraum auf. Die Original-ZIP wird nicht verändert.

Die lokalen Tests ersetzen keine noch nicht ausgeführte Verbindung zum echten
Aiven-Service und keinen tatsächlichen Railway-Rollout. Die Railway-Secrets
sind in diesem Entwicklungs-Workspace nicht automatisch verfügbar. Bis zur
expliziten Push-Freigabe wird nichts hochgeschoben oder ausgerollt.


## Prüfprotokoll vom 18.10.2026

- **72/72 PostgreSQL-Integrationstests bestanden**, keine übersprungenen Fälle.
  Darunter Importabbruch, parallele Erstaktivierung, WAL, Transaktionen,
  Savepoints, Prozessabsturz, Neustart, fehlende Secrets, falsche CA,
  beschädigte/fehlende Blöcke, spät publizierte alte Cachekopien, Dateierhalt,
  alte SQLite-Clients nach dem Cutover, lokale Rückfallsicherungen und
  individuell verschachtelte Louckup-Datenbankpfade, zu wenig Volume-Speicher
  und Fehler beim Aufbau der ersten lokalen Rückfallkopie,
  explizite Wiederherstellung, Sperren bis nach dem Commit, alle registrierten
  produktiven Cogs und die echten Schicht-/Aktivitäts-/Sticky-/Nickname-Stores.
- Die bereitgestellte private ZIP wurde gegen einen **isolierten lokalen
  PostgreSQL 16 mit geprüftem TLS** geprüft: **94 Datenbanken, 490 Tabellen,
  29.914 typisierte Datensätze und 21 zusätzliche Zustandsdateien** unverändert.
  Sämtliche Schemata/Indizes und Zeilen wurden verglichen. Nach Löschen aller
  lokalen Datenbankpfade konnte ein neuer Prozess alle 94 Stände lesen.
  Ein weiterer Deploy importierte keinen alten Stand erneut.
- Die vier vorhandenen Standalone-Suites für Umzug, Backups, Persistenz je
  Modul sowie Start/Premium bestanden mit **190 positiven Prüfpunkten**.
  Veraltete Mock-Signaturen wurden korrigiert; die Backup-Fehlerpfade werden
  ausdrücklich tatsächlich ausgeführt. Ein anfänglicher gemeinsamer pytest-
  Aufruf war nicht der vorgesehene Runner dieser alten Skripte; maßgeblich
  sind ihre erneut ausgeführten dokumentierten Standalone-Läufe.
- Python-Syntax, Shell-Syntax, TOML-Konfiguration, relevante Ruff-Prüfungen
  und `git diff --check` bestanden. Der vollständige Python-3.11-Compilelauf
  umfasst Bot, Statusbot, Louckup und die Integrationssuite. Zwei ältere
  Test-f-Strings wurden dafür ohne Änderung ihrer Prüfregeln kompatibel gemacht. SQLite-Serialisierung wurde zusätzlich
  im echten `python:3.11-slim`-Basisimage geprüft.
- Der bestehende **manuelle** GitHub-Workflow führt die neue Integrationssuite
  separat unter Python 3.11 aus. Seine manuellen Trigger bleiben erhalten;
  die neue pytest-Suite wird vom alten Skript-Runner nicht als leerer Test
  fehlgezählt.
- Eine DeprecationWarning von Discords `audioop`-Import unter Python 3.11
  ist kein fehlgeschlagener Test. **Nicht geprüft:** tatsächlicher Aiven-
  Account, produktive Railway-Installation, produktiver Discord-Login oder
  Spitzenlast. Es wurde kein vollständiger Produktions-Docker-Build ausgeführt.
  Erfolgreiche lokale Tests sind keine Zusicherung für jeden zukünftigen
  Provider-/Netzwerkfehler und keine Behauptung vollständiger Codeabdeckung.

## Ergänzung: vollständiger Starttest nach den Deploy-Fehlern

Am 18.10.2026 wurden **95/95 Integrationstests** erfolgreich ausgeführt, ohne
übersprungene Fälle. Der fehlerauslösende Altbestand enthält eine leere
UTF-16-Geburtstagsdatei einer längst entfernten Funktion. Sie bleibt als
unveränderte Altdatei erhalten; die aktive Konfiguration wird weiterhin geprüft.

Der optionale ZIP-Test führt jetzt zwei getrennte Durchläufe aus: den bisherigen
Import mit HTTP-Übergabe und zusätzlich den tatsächlichen Starthelfer
`tools/aiven_deploy_backup.py --before-start` gegen eine private Kopie des
vollständigen bereitgestellten Altbestands. Im zweiten Fall fehlen wie im
Railway-Log das Übergabearchiv sowie `channels.json` und `ignore.json`.
Der reale Starthelfer läuft zweimal erfolgreich durch und erzeugt zwei erneut
verifizierte Deploy-Sicherungen. Danach werden alle 94 Datenbanken mit 490
Tabellen und 29.914 typisierten Zeilen sowie 21 Zustandsdateien verglichen.
Die zwei ergänzten Leerstände werden semantisch verglichen; alle übrigen
Zustandsdateien einschließlich der UTF-16-Altdatei bleiben bytegleich.
Ein neuer Prozess liest alle 94 Datenbanken nach Löschen lokaler DB-Pfade.
Die vier bestehenden Standalone-Suites für Umzug, Backups, Modul-Persistenz
und Start/Premium wurden ebenfalls erneut erfolgreich ausgeführt.

Diese Prüfungen nutzen einen isolierten lokalen PostgreSQL-Server mit
verifiziertem TLS. Der produktive Railway-Start und Aiven-Service sind von
hier aus weiterhin nicht überprüft; es erfolgt kein produktiver Discord-Login.

## Website und Discord-Start nach der Migration

Der authentifizierte Website-Endpunkt `/api/v1/firewall/check` benötigt keine
Discord-Objekte. Er läuft auf dem API-Loop mit einem Worker-Thread für seine
synchronen Datenbankzugriffe. So wartet die Website-Firewall nicht auf das Laden
der Discord-Cogs. Alle anderen Discord-Routen und Streaming-Antworten behalten
ihre bisherige Zuordnung zum Bot-Loop. API-Key, Firewall-Regeln und die
Health-Prüfung auf eine tatsächlich bestehende Discord-Verbindung bleiben aktiv.

Die Firewall initialisiert ihre Tabellen und Standardmigrationen einmal pro
Datenbank/Prozess, statt dies mehrfach bei jeder Anfrage zu tun. Aktuelle Regeln
und Einstellungen werden weiterhin live gelesen; Sperränderungen gelten sofort.
Abgelaufene Regeln sind bereits durch die SQL-Filter unwirksam; das physische
Aufräumen erfolgt höchstens alle fünf Minuten. Ein ausdrückliches
`firewall.ensure()` führt die vollständige Prüfung weiterhin aus.

Dashboard-Rollen, Dashboard-Zugriff und Server-Module benutzen prozessweite,
threadfähige Sperren mit asynchronem Warten. Eine `asyncio.Lock` kann bei
parallelem Laden von API und Bot an einen der beiden Event-Loops gebunden werden
und den anderen hängen lassen. Die neuen Sperren sind nicht an einen Event-Loop
gebunden; abgebrochene wartende Tasks können sie nicht nachträglich übernehmen.
Startmeldungen nennen nun die Ladephase, Anzahl der Cogs und benötigte Zeit.

Die Testumgebung installiert auch die bereits deklarierten Louckup-Abhängigkeiten
wie das Docker-Image. Der zugehörige Installationsentwurf für spätere
Codex-Sitzungen wurde aktualisiert; er verändert keine Railway-Secrets.

### Prüfprotokoll für den Start- und Performance-Fix

- **107/107 PostgreSQL-Integrationstests erfolgreich**, keine übersprungenen
  Tests. Darunter fortbestehende Commit-/Rollback-, Parallelitäts-, Korruptions-,
  Authentifizierungs- und Neustartprüfungen.
- Drei wiederholte vollständige Parallelstarts von `setup_hook` und API-Lifespan
  über einen echten TLS-TCP-Proxy mit 10 ms zusätzlicher Antwortverzögerung:
  jeweils **166 Cogs**, ungefähr **14,6 Sekunden** im lokalen Testmodell,
  jeweils 39 erfolgreiche Firewall-Anfragen, langsamste Antwort unter
  **0,23 Sekunden**. Diese Werte sind keine Messung der produktiven Aiven-Region.
- Der private ZIP-Test bestätigt weiterhin **94 Datenbanken, 490 Tabellen,
  29.914 typisierte Zeilen und 21 Zustandsdateien**. Nach dem vollständigen
  Datenvergleich startet zusätzlich der echte Bot-Setup-Hook parallel zur API
  auf diesem historischen Datenstand: 166 Cogs, erfolgreicher Abschluss und
  gleichzeitig beantwortete Firewall-Anfragen. Discord-Login und externe
  Netzwerkverbindungen sind in diesen Proben ausgeschlossen.
- Die sechs bestehenden Standalone-Suites für Umzug, Backups, Persistenz,
  Start/Premium, Firewall und Loop-Bridge laufen erfolgreich. Die Loop-Bridge
  prüft jetzt ausdrücklich 40 Website-Prüfungen auf dem Server-Loop, 40
  Discord-Aktionen auf dem Bot-Loop und zwei Streaming-Downloads. Der bestehende
  Server-Dashboard-Zugriffstest besteht ebenfalls; sieben vorhandene
  Server-Modultests bestehen unter pytest.
- Ein zusätzlich ausgeführter älterer UI-Quelltexttest
  `test_dashboard_rollen.py` schlägt bei fünf Erwartungen an inzwischen
  geänderte Navigation/404-Gestaltung und anschließend mit einem `ValueError`
  fehl. Derselbe Fehler wurde mit dem unveränderten HEAD-Rollenmodul und den
  unveränderten Dashboard-Dateien reproduziert. Dieser Ausgangsfehler wird
  nicht als bestanden gezählt; seine Prüfungen wurden nicht abgeschwächt.
- Die öffentliche Health-Abfrage des noch unveränderten Live-Deploys lieferte
  während der Untersuchung Railway-HTTP 502. Die neuen Codeänderungen waren
  zu diesem Zeitpunkt nicht ausgerollt. Keine Behauptung eines produktiv
  verbundenen Discord-Bots oder einer bereits verbesserten Live-Antwortzeit.

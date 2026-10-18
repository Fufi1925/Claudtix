# Aiven PostgreSQL: Vorbereitung und verbleibende Migration

## Aktueller Stand

**Der laufende Bot verwendet weiterhin SQLite. Es wurde noch keine vollständige
PostgreSQL-Umstellung und kein Datenimport vorgenommen.** Die neuen Variablen
allein ändern das nicht. Der vorbereitete Startablauf sichert das bestehende
Volume nach Aiven, bevor Bot, Dashboard oder Bootstrap starten. Diese Sicherung
ist kein natives PostgreSQL-Live-Backend.

Vorbereitet sind ein nativer PostgreSQL-Treiber, eine Verbindung mit zwingender
CA- und Hostnamenprüfung und ein lesendes Bestandsaufnahme-Werkzeug. Es gibt
absichtlich keinen SQL-Adapter, der SQLite-Abfragen nur teilweise übersetzt,
und keinen stillen Rückfall auf eine leere lokale Datenbank.

Die Bestandsaufnahme des Checkouts hat 44 SQLite-Dateien mit 120 Tabellen und
37 Zeilen gefunden. Das sind **keine nachgewiesenen Produktionsdaten**. Im
Hauptbot importieren 195 Python-Dateien außerhalb der Tests SQLite-Bibliotheken.
Louckup und der eigenständige Statusbot verwenden ebenfalls SQLite. Dazu kommen
JSON-Dateien, Bilder, Audiodateien und Verschlüsselungsschlüssel auf dem Volume.

## 1. Service bei Aiven anlegen

1. Unter <https://console.aiven.io/> anmelden und ein Projekt auswählen/anlegen.
2. Einen **Aiven for PostgreSQL**-Service erstellen. Nicht MySQL oder Valkey.
3. Den ausdrücklich als **Free** gekennzeichneten Tarif auswählen, sofern er
   im Konto angeboten wird. Vor dem Erstellen prüfen, dass die angezeigten
   Kosten 0 sind. Keine kostenpflichtige Variante als Ersatz auswählen.
4. Eine möglichst nahe an der Railway-Region gelegene angebotene Region nutzen.
   Servicename beispielsweise `cloudtix-db`; die verfügbare Standardversion von
   PostgreSQL verwenden. Falls Free keine Region-/Versionsauswahl anbietet,
   gelten die Vorgaben des Tarifs.
5. Warten, bis der Service läuft. Unter **Overview / Connection information**
   die vollständige **Service URI** kopieren. Der übliche Standardbenutzer ist
   `avnadmin`, die Standarddatenbank `defaultdb`. Die tatsächlichen Werte der
   Konsole verwenden; den Port nicht durch 5432 ersetzen.
6. Dort das **CA certificate** herunterladen. Benötigt wird der gesamte
   PEM-Dateiinhalt einschließlich `BEGIN CERTIFICATE` und `END CERTIFICATE`.

Die Service URI enthält das Datenbankpasswort und ist ein Secret. Kein
separater Aiven-API-Token ist für die Datenbankverbindung erforderlich.
Bei IP-Einschränkungen braucht der Railway-Service einen erlaubten ausgehenden
IP-Bereich. Ohne statische Egress-IP keine wechselnde Railway-IP fest eintragen;
die vom Tarif erlaubte Erreichbarkeit und die Railway-Netzwerkkonfiguration
prüfen. TLS und Passwortschutz bleiben immer aktiv.

## 2. Railway-Variablen

Im **Hauptbot-Service → Variables** vorbereiten:

| Variable | Inhalt |
| --- | --- |
| `AIVEN_DATABASE_URL` | Vollständige Service URI aus Aiven, inklusive Benutzer, Passwort, Host, Port und Datenbank |
| `AIVEN_CA_CERT` | Vollständiger Inhalt der CA-PEM-Datei; mehrzeilig oder mit literalen `\n` |

Schema, **kein gültiger Zugang**:

```text
AIVEN_DATABASE_URL=postgres://avnadmin:PASSWORT@HOST:PORT/defaultdb?sslmode=require
```

Die Verbindungsfunktion verschärft `sslmode=require` auf `verify-full` und prüft
zusätzlich das Aiven-Zertifikat und den Hostnamen. Keine echten Zugangsdaten
in Dateien oder Chat schreiben. URI vollständig kopieren, damit Sonderzeichen
im Passwort korrekt kodiert bleiben. Die CA-Datei ist kein privater Schlüssel.

Kein `NEXT_PUBLIC_`-Präfix verwenden. Das Dashboard benötigt keine eigenen
Datenbank-Secrets: Es greift auf die Bot-API zu. Bestehende Bot-, OAuth-,
Dashboard- und Custom-Bot-Secrets unverändert lassen. Insbesondere
`CUSTOM_BOT_ENCRYPTION_KEY`, andere Verschlüsselungsschlüssel und das
Railway-Volume **nicht löschen**. Auch nach einer späteren SQL-Migration
bleiben hochgeladene Dateien und weitere Dateizustände persistent zu speichern.

Sobald einer der beiden Werte gesetzt ist, verlangt der vorbereitete Startablauf
eine erfolgreiche Sicherung nach Aiven. Ein Redeploy führt noch keinen
Datenbankwechsel aus. Teilweise gesetzte oder ungültige Werte brechen den
neuen Start ab, anstatt ungesichert fortzufahren.

## Zusätzliche Deploy-Sicherung

`start.sh` ruft vor allen schreibenden Bot-/Dashboard-Imports
`tools/aiven_deploy_backup.py --before-start` auf. Das Werkzeug:

- liest ausschließlich das vorhandene `DATA_DIR`, nicht die hochgeladene ZIP
  und nicht die mit dem Repository ausgelieferten Beispieldatenbanken;
- verlangt auf Railway ein erkanntes Volume und mindestens eine befüllte
  SQLite-Datenbank. Ohne diese Voraussetzungen startet es nicht mit einem
  leeren Stand weiter;
- erstellt pro SQLite-Datei eine konsistente Kopie über die SQLite-Backup-API,
  inklusive bestätigter WAL-Daten. Jede Kopie erhält eine Strukturprüfung;
- nimmt reguläre Dateien auf dem Volume mit, einschließlich JSON, Schlüsseln
  und Uploads. Alte Backup-Verzeichnisse, temporäre Journale/Locks und
  `.env`-Dateien sind ausgeschlossen;
- prüft ZIP und Dateiprüfsummen, überträgt das Archiv mit geprüftem TLS in
  `public.cloudtix_deploy_backups` und liest die gespeicherten Bytes zum
  Prüfsummenvergleich zurück;
- behält nach einer erfolgreichen Sicherung die drei neuesten Sicherungen
  je Railway-Service und Umgebung. Anlegen, Prüfen und Rotation liegen in
  einer PostgreSQL-Transaktion unter einer Deploy-Sperre. Fehler rollen die
  neue Sicherung und deren Rotation zurück;
- führt **keine automatische Wiederherstellung** aus und überschreibt keine
  Live-Dateien. Bei Fehlern wird der neue Start abgebrochen.

Grenzen: 256 MiB Quelldateien und 100 MiB komprimiertes Archiv. Das ist bewusst
begrenzt für den kleinen Aiven-Tarif; bei Überschreitung wird abgebrochen,
statt Daten auszulassen. Drei Archive können bis zu 300 MiB plus PostgreSQL-
Verwaltungsaufwand belegen. Vor dem späteren nativen Import Speicher prüfen.

Einzelne SQLite-Dateien sind konsistent, **alle Dateien zusammen sind bei
gleichzeitigen Schreibzugriffen nicht atomar**. Für die abschließende Migration
müssen der bisherige Hauptbot und seine Custom-Bot-Worker gestoppt werden.
Diese Deploy-Sicherung ersetzt kein abgestimmtes Wartungsfenster.

Die Sicherung umfasst nur Dateien im Volume dieses Services. Das eigenständige
Statusbot-Volume und Dateien außerhalb von `DATA_DIR` sind damit nicht
automatisch abgedeckt. `ignore.json`, `channels.json` und `instructions/`
werden künftig ebenfalls im Volume gehalten. Ihre aktuellen Werte aus einem
noch laufenden älteren Container müssen **vor dessen Austausch** gesichert
werden, falls sie bislang außerhalb des Volumes lagen. Ein neuer Container
kann alte, nur dort vorhandene Dateien nicht nachträglich auslesen.
Bei der Verknüpfung von Code- und Volume-Pfaden werden verschachtelte Dateien
mitgenommen, vorhandene Volume-Dateien behalten und abweichende Quelldateien
unter `DATA_DIR/backups/before-volume/` erhalten. Diese lokalen Konfliktkopien
werden nicht automatisch gelöscht; ihren Platzverbrauch später beobachten.

Download der neuesten Sicherung, im selben Railway-Service mit dessen
Variablen, z. B. aus `/app`:

```bash
python tools/aiven_deploy_backup.py --download-latest /tmp/cloudtix-recovery.zip
```

Der Zielpfad muss neu sein. Die Datei erhält Modus 0600 und wird verifiziert,
aber **nicht eingespielt**. Das Archivformat `cloudtix-deploy-snapshot` enthält
sein eigenes Manifest `cloudtix-snapshot.json`; es ist nicht direkt mit dem
bisherigen Dashboard-Umzugsimport austauschbar. Es dient als überprüfbare
Rückfallsicherung und als Quelle für eine gezielte Wiederherstellung.

## 3. Lesende Bestandsaufnahme

Auf dem System mit den **echten** Daten, aus dem Repository-Stamm:

```bash
python tools/aiven_readiness.py --source /data
```

Oder lokal für die im Checkout vorhandenen Dateien:

```bash
python tools/aiven_readiness.py --source bot
```

Das Werkzeug öffnet SQLite mit `mode=ro`, zählt Tabellen und Zeilen und erfasst
Indizes, Trigger, Views und generierte Spalten. Es gibt keine Zeileninhalte
aus und überspringt Backup-Ordner. Vorhandene WAL-Dateien bleiben berücksichtigt.
Für eine konsistente Datenübernahme über mehrere Datenbanken muss später ein
Wartungsfenster alle schreibenden Prozesse einschließlich Custom-Bot-Worker
anhalten. Eine Bestandsaufnahme allein ist kein vollständiges Backup.

Mit installierten `bot/requirements.txt` und sicher gesetzten Variablen lässt
sich die Zielverbindung separat lesend prüfen:

```bash
python tools/aiven_readiness.py --check-aiven
```

Dabei werden PostgreSQL-Version, Datenbankgröße und TLS-Zustand abgefragt.
Es werden keine Tabellen angelegt und keine Daten importiert. Der Befehl
endet bei Fehlern mit Exitcode 1. Verbindungsfehler geben keine URI aus.

## 4. Noch erforderliche Arbeiten vor dem Backendwechsel

1. Vollständiges Produktionsbackup inklusive JSON-Dateien, Schlüsseln und
   Uploads erstellen und dessen Wiederherstellbarkeit absichern.
2. Alle produktiven SQLite-Verbindungsstellen auf native PostgreSQL-Stores
   umstellen, einschließlich synchroner Zugriffe und Custom-Bot-Worker.
3. SQLite-spezifische SQL-Semantik portieren: `PRAGMA`, `sqlite_master`,
   `INSERT OR REPLACE/IGNORE`, `lastrowid`, Autoincrement, JSON-Ausdrücke,
   Zeitfunktionen und `BEGIN IMMEDIATE` einschließlich Konkurrenzschutz.
4. Schema-Migrationen und einen expliziten Import mit Tabellen-/Zeilenzahlen,
   Discord-ID-Erhalt, Sequenzen, Constraints und konfliktfreiem Wiederanlauf
   implementieren. Gleichnamige Tabellen verschiedener SQLite-Dateien dürfen
   nicht miteinander vermischt werden.
5. Datei-basierte Backups, Umzug, Konfigurationsübernahme und Statusanzeigen
   für das neue Backend anpassen. Geschwisterdienste separat berücksichtigen.
6. In einem Wartungsfenster importieren, Daten vergleichen und erst danach
   PostgreSQL als produktives Backend aktivieren. Kein paralleles Schreiben
   in alte und neue Datenbanken. Rollbackstand erhalten.

Ohne diese Schritte wäre „alles auf Aiven umgestellt“ eine falsche Aussage.
Auch eine regelmäßig nach Aiven hochgeladene SQLite-Datei wäre lediglich eine
Sicherung und keine native PostgreSQL-Umstellung.

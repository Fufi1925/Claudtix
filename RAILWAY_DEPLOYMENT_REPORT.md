# CloudTIX: abschließende Release-Prüfung

Stand: 24. Oktober 2026. **Lokal geprüft und zur weiteren Freigabe vorbereitet;
nicht gepusht, nicht gemergt, nicht deployt. Produktiver Rollout bleibt gesperrt.**

Die Anmeldung der Railway-App wurde vom Nutzer erneut bestätigt. Die danach
verfügbaren Railway-Lesewerkzeuge scheitern jedoch mit `MCP -32001: Unknown tool`
(unter anderem `railway.describe-environment`, `railway.list-projects` und
`railway.get-status`). Die Plugin-Verwaltung meldet Railway als installiert und
aktiviert. Dieser Schnittstellenfehler ist **kein Nachweis eines Railway-Ausfalls**.
Weder Live-Konfiguration noch produktive Metriken konnten damit gelesen werden.

Der Nutzer hat keine zusätzliche Testumgebung oder eigene Tests bestätigt
(„alles ist im code … keine weiteren test …“). Es wurde keine isolierte
Discord-/OAuth-Staging-Konfiguration nachgewiesen. Gemäß dem ausdrücklichen
Auftrag erfolgt deshalb kein ungetesteter Live-Rollout. Eine spätere ausdrückliche
Push-Freigabe ist zusätzlich erforderlich; „Weiter“ ersetzt diese nicht.

## 1. Git, Ausgangsstand und Rückweg

| Gegenstand | Geprüfter Stand |
|---|---|
| Repository | `Fufi1925/Claudtix` |
| Ausgangscommit / zuletzt abgerufenes `origin/main` | `03af2b1792e65ba0fe1d6d22e86c1be6822d70c0` |
| Bestehender Optimierungscommit | `b6fec57a936b4922a5b3e8f8c81004183d5c9473` |
| Arbeitsbranch | `perf/railway-optimization` |
| Vorhandener Backup-Branch | `backup/before-railway-optimization` → `03af2b17` |
| Zusätzlicher lokaler Backup-Branch | `backup/origin-main-before-release-20261024-133945` → `03af2b17` |
| Unterschied vor dem lokalen Prüfcommit | `origin/main...perf/railway-optimization`: 0 nur auf main, 1 nur auf perf |
| Fremde Änderungen | Beim erneuten Fetch keine neuen main-Commits; nichts überschrieben |
| Änderungen an main / Push / Deployment | Keine |

Das Arbeitsverzeichnis war zu Beginn sauber. Der separate, ältere und bereits
veränderte main-Worktree wurde nicht verändert. Die hier beschriebenen
Vorbereitungsänderungen werden separat auf dem Arbeitsbranch committed. Dessen
aktuellen vollständigen Prüfcommit liefert `git rev-parse perf/railway-optimization`.
Der Bericht enthält absichtlich nicht seinen eigenen, erst durch den Commit
entstehenden Hash.

**Wichtig:** Die Backups sichern den abgerufenen Git-main-Stand. Ob genau dieser
Commit aktuell in Railway läuft, ist unbekannt. Ein Backup des tatsächlichen
Produktionscommits muss nach Wiederherstellung des Railway-Lesezugangs zusätzlich
erstellt werden. Beide neuen Remote-Pushes bleiben bis zur Freigabe aus.

## 2. Vollständige lokale Prüfung und Korrekturen

`RAILWAY_COST_ANALYSIS.md`, `RAILWAY_OPTIMIZATION_RESULTS.md` und `AGENTS.md` wurden
vollständig gelesen. Die Optimierung wurde fortgesetzt und nicht neu geschrieben.
Die vollständige lokale Suite lief in einer wegwerfbaren Quellkopie mit
synthetischen Einstellungen. Produktions-ENV, Datenbanken, Uploads und Tokens
wurden nicht übernommen. Python-/Node-Netzwerkguards sperren externe Verbindungen
der Hauptsuite; HTTP-/WebSocket-Messungen nutzen Loopback, nginx/SQL-Sondertests
abgeschottete lokale Container. PostgreSQL-TLS-Integration nutzt ausschließlich
einen temporären, an 127.0.0.1 gebundenen Testserver mit eigener Testauthentifizierung.
Es gab keine echten Discord-Aktionen oder externen Lasttests.

| Prüfung | Ergebnis und Grenze |
|---|---|
| Alle 197 vorhandenen `bot/tests/test_*.py`-Programme | Exit 0 für alle 197; YouTube-Netzprüfung erwartungsgemäß übersprungen |
| Dashboard-Node-Suite, 22 Dateien | 115 bestanden, 0 fehlgeschlagen, 0 übersprungen |
| Vollständiger Next.js-Produktionsbuild | Exit 0, 88,21 s; Kompilierung, Lint und Typprüfung erfolgreich |
| Separates `tsc --noEmit` | Exit 0 |
| Vollständiges Cog-Laden ohne Discord-Login | 171 Cogs, 549 Prefix-Befehle, 74 registrierte App-Command-Einträge, 0 Ladefehler |
| TLS-PostgreSQL-Migration/Persistenz | 122 bestanden, 166,82 s; temporäre Datenbank entfernt |
| Optimierungs-SQL-/Parallelitätsprüfung | 100 identische parallele Dateisaves ergeben 1 Upload; beschädigte Datei repariert; 80/80 parallele Inkremente erhalten; Rollback, neue Revision und Korruptionserkennung bestanden |
| Supervisor-Recovery und Python-PC-Host | 13 Tests und 16 Untertests bestanden; simulierte Prozesse, kein Produktionsbot |
| Louckup-Login-/Owner-/OAuth-Ablauf mit Mocks | Alle 157 Prüfungen bestanden |
| Desktop-Go unter Linux | 20 Top-Level-Tests bestanden, 3 optionale/helper Tests übersprungen |
| Desktop-Windows-Testprogramm | Erfolgreich nach Windows/amd64 kompiliert; nicht unter Windows ausgeführt |
| Desktop-UI in echtem Chromium | ENV-Import, Dateiimport, Start/Stop, Status, Fehlererhalt, Logdownload, Desktop/Mobil bestanden; keine externen Requests/JS-Fehler |
| Compileall und Ruff | Bot/Status/Louckup kompiliert; E9 über Bot/Status sowie gepflegte F/E9-CI-Auswahl bestanden |
| Kostenlabor / Projektionsregressionen | 14 + 5 Tests bestanden |
| Erneute virtuelle Traffic-Simulation | 56 virtuelle Tages-Szenarien im bestehenden Labor; zusätzlich 12 Vorher/Nachher-Kombinationen nur umgesetzter Optimierungen |
| Echtes nginx mit tatsächlicher Konfiguration | 60 JSON-Antworten je Variante: 502.920 → 175.603 HTTP-Bytes; kleine Antworten/GIF nicht gzip-komprimiert |
| Lokaler `next start` | Start 0,396 s; Health 200, unangemeldetes Dashboard 307, private RP-API 401; beide Asset-URLs 200/304 mit immutable-Header |

Die endgültige Hauptsuite hat **199 erfolgreiche Programme**: 197 Botprogramme,
eine Node-Suite und ein Build. Das ist keine Behauptung, jeder einzelne Pfad sei
getestet oder ein echter Discord-/OAuth-/Voice-Liveablauf bestanden.

Der erste umfassende Lauf hatte 17 fehlgeschlagene Programme. Ursachen wurden
gezielt korrigiert und anschließend sowohl einzeln als auch im Gesamtlauf geprüft:

- Testkopie: Paketpfade und die ungefährliche getrackte `.env.example` ergänzt;
  echte ENV-Dateien bleiben ausgeschlossen. `NO_NETWORK=1` verhindert optionale
  echte YouTube-Abfragen. Fehlende deklarierte Louckup-Testabhängigkeiten separat
  unter `/tmp/cloudtix-...` installiert, nicht in Produktion verändert.
- `test_firewall.py`: Quelldateien relativ zum Repository statt zufälligem CWD.
- Veraltete generische Testlisten: Abmeldung, Partnerschaften und RP-Assistent
  verwenden bereits eigene Speicherformulare/private, servergebundene Daten.
  Keine zweite globale Speicherleiste oder öffentliche Template-Übertragung
  dieser Daten ergänzt; die jeweiligen Funktionssuiten bleiben ausgeführt.
- Partnerschafts-Testeinladung durch einen eindeutigen Platzhalter ersetzt.
- Dokumentationszähler von 60 auf tatsächlich vorhandene 63 Serverbereiche gesetzt.
- Tokenförmige alte Sanitizer-Testkonstante durch einen ausdrücklich synthetisch
  zusammengesetzten Musterwert ersetzt. Die Sanitizer-Prüfung bleibt erhalten.
- Browser-Test wartete zu früh auf `File.text()`; wartet jetzt auf das fertige
  Dateieinlesen. Kein Produktions-UI-Verhalten dafür geändert.

### Grenzen und Warnungen

Die lokale Hauptsuite verwendet Python 3.12.14 und Node 24.19.0, der vorhandene
Dockerfile dagegen Python 3.11 und Node 18. Ein vollständiger Docker-Build und
die native CI-Matrix 3.11/3.13 wurden hier **nicht** ausgeführt. Das muss vor einem
Rollout in der Build-/Staging-Umgebung geprüft werden. Node 18 ist eine bestehende
veraltete Runtime; ein Runtime-Upgrade ist eine gesondert zu testende Änderung.
Go wurde mit dem offiziellen, SHA256-geprüften Go-1.27.3-Werkzeug ausgeführt,
mit synthetischem eingebettetem Testpayload. Das ersetzt weder den vollständigen
EXE-Releasebuild noch native WSL-/DPAPI-/Microsoft-Installer-Tests.

Optionale Go-Skips: interaktiver Browser-Fixture-Server, vollständiges Ubuntu-Image
und direkter Worker-Helfer. Der separate Chromium-UI-Test und Worker-Pipe-Test
liefen erfolgreich. Die Live-YouTube-Prüfung bleibt auftragsgemäß aus.
`audioop` meldet eine bestehende DeprecationWarning; ein Test-Dokstring eine
Escape-SyntaxWarning. Der erfolgreiche Next-Build meldet bestehende img-/Hook-
Lintwarnungen. Diese Warnungen sind kein belegter neuer Laufzeitfehler, aber auch
nicht als behoben ausgewiesen.

## 3. Sicherheitsprüfung der Änderungen

- Routing liest bei jedem Zugriff autoritative Metadaten. Nur unveränderliche,
  digest-geprüfte Bildbytes werden wiederverwendet; Freshness-/Lease-Grenzen
  werden nicht erweitert. Fehler erlauben keinen lokalen Schreib-Fallback.
- Dateideduplizierung erfolgt unter demselben PostgreSQL-Gate/Lock und prüft den
  Remote-Payload-Hash zusätzlich; beschädigte Dateien werden weiterhin repariert.
- Support-Snapshots gelten nur für einen Wartungsdurchlauf. Speichern invalidiert
  vor und nach dem Commit; direkte Voice-/Berechtigungsabfragen bleiben frisch.
  Sprache wird separat aktuell gelesen.
- Datenbankintegrität, Backups und Wiederherstellung bleiben aktiv. Kein Pool-
  Limit wurde ohne Nachweis erhöht; die vorhandenen Connection-Pools bleiben.
- Private RP-ETags entstehen erst nach Authentifizierung und frischer
  Upstream-Antwort, getrennt nach Akteur, Ziel und Inhaltsbytes. Keine öffentlich
  gecachten Nutzer-/Serverdaten; Dateidownloads bleiben Streams.
- Öffentliche immutable-URLs betreffen ausschließlich content-gehashte eigene
  Logo-/Bannerdateien. GIF-Bytes, Animationen und Audio-Bitrate bleiben erhalten.
- Voice-Zähler erfassen erfolgreiche UDP-Payload-Sendungen, keine Audioinhalte.
  Sie sind speicherbegrenzt und keine dauerhaften Billing-Metriken.
- Provider-Clients behalten Zugangsdaten nicht als globale Standardheader;
  sie sind looplokal, begrenzt und werden beim Shutdown geschlossen.

Der wertfreie Scan `tools/release_check/secret_scan.py` prüft getrackte Textdateien
einschließlich gestagter neuer Dateien und verbotener ENV-/Schlüssel-/DB-Dateinamen.
Er gibt nur Dateipfad, Zeile und Regel aus. Elf verbliebene URI-Kandidaten wurden
manuell als vorhandene lokale/synthetische Testdaten geprüft:
`desktop/env_test.go` (3), `desktop/main_test.go` (2), `desktop/test_host.py` (4),
`integration_tests/test_aiven_storage.py` (1 ungültiger URL-Test),
`tools/run_aiven_storage_tests.sh` (1 ausschließlich lokaler Testserver).
Keine echten getrackten ENV-/Schlüssel-/DB-Dateien wurden festgestellt; keine
Produktionswerte wurden übernommen. Das heuristische Ergebnis ist keine Garantie
für sämtliche denkbaren Geheimnisformate und kein vollständiges Git-Historienaudit.

## 4. Railway-Konfiguration: Quellcode versus unbekannter Livezustand

Zielprojekt laut Auftrag: `cc07f89d-2778-4349-829d-6818f5919b3e`.
Keine stillschweigende Auswahl älterer Projekte aus dem Gespräch.

| Bereich | Im Repository gesehen | Liveprüfung |
|---|---|---|
| Build | `railway.toml`: DOCKERFILE; kein global erzwungener dockerfilePath | Blockiert |
| Hauptservice | `Dockerfile`: Python-Bot/API, Node-Dashboard und nginx, Supervisor über `start.sh` | Tatsächliche Prozesse/Instanzen unbekannt |
| Status-Service | Eigener `statusbot/Dockerfile`; darf nicht Haupt-Dockerfile verwenden | Servicezuordnung unbekannt |
| Restart-Policy | ON_FAILURE, maximal 5 Versuche im TOML | Effektive Overrides/Neustarts unbekannt |
| Predeploy | Bedingter Legacy-Capture; Start führt vorhandene Datensicherung aus | Erfolg nicht behauptet |
| Speicher | DATA_DIR=/data im Hauptimage; bestehende PostgreSQL-Speicherpfade erhalten | Volumes/Mounts/DB-Ziel nicht auslesbar |
| Netzwerk | nginx vor API und Dashboard; interne Loopback-Kommunikation | Domains/Privatnetz/Healthcheck unbekannt |
| Replikate | Keine neue Instanz durch diese Arbeit erstellt | Anzahl/Doppelbetrieb unbekannt |

Nach Reparatur der Anbindung sind Servicequellen, Commit, Dockerfile-Pfade,
Startbefehle, effektive Healthchecks, Restart-Policies, Replikate, Mounts, Domains,
Verbindungsziele und ausstehende Änderungen **lesend** zu prüfen. Variablennamen
genügen für die Bestandsaufnahme; Werte und Tokens gehören nicht in den Bericht.
Keinen Service löschen, kein Volume ersetzen, keine Secrets ändern. Unklare
Doppelinstanzen zunächst belegen; nicht auf Verdacht abschalten.

## 5. Erneuter Ressourcen- und Kostenvergleich

Die historischen Angaben betreffen 34 Tage, 130 Server und 40 Dashboardnutzer.
73,35 GB / 34 Tage sind rund **2,157 GB/Tag bzw. 89,89 MB/Stunde** als historischer
Gesamtdurchschnitt, nicht ein aktueller Messwert nach dieser Änderung. Gleichmäßig
auf 30 Tage normiert wären das 64,721 GB; das ist vom synthetischen Basismodell
mit 58,458 GB/30 Tage zu unterscheiden. Nutzungsstunden und Voice-Dauer fehlen
für eine sichere historische Ursachenattribution.

`analysis/railway_deployment/projection.json` verwendet die ursprüngliche
Baseline-Kalibrierung, dieselben Workload-Annahmen und erneut gemessene lokale
Nachher-Kalibrierung. Es bewertet ausschließlich die tatsächlich implementierten
Flags. Die frühere Vergleichsdatei bleibt unverändert erhalten.

| Kennzahl | Vorher-Modell | Erneutes Nachher-Modell |
|---|---:|---:|
| Egress erste 24 h, inklusive einmaliger Daten | 1,956712 GB | ca. 1,002467 GB |
| Egress 30 Tage | 58,458042 GB | 29,830680 GB |
| Externe HTTP-Anfragen/Tag | 178.700 | 49.550 |
| PostgreSQL-Statements/Tag | 9.979.471,9 | 2.850.892,9 |
| Kosten erste 24 h ohne Volume/Status | ca. 0,170635 USD | ca. 0,122923 USD |
| Kosten 30 Tage ohne Volume/Status | 5,106889 USD | 3,675521 USD |

Modellierte Egress-Reduktion **48,9708 %**, modellierte Einsparung **1,431368
USD/30 Tage** (ca. 0,047712 USD/Tag). Die Änderung gegenüber dem früheren
Nachherwert 29,828491 GB ist klein und beruht auf der erneut gemessenen
nginx-HTTP-Übertragung einschließlich Chunk-/Headerbytes; nicht auf einer neu
beobachteten Produktivlast.

RAM-/CPU-Kosten bleiben im Modell bei der historischen Rate. Keine zusätzliche
RAM-/CPU-Ersparnis wird behauptet. Der lokale Next-Smoke hatte 94.314.496 Bytes
Node-RSS nach seinen Requests; dies ist ein einzelner Prozesssample, nicht der
Gesamtspeicher des Produktivcontainers. Schema-Mikrobenchmark: 50 warme
Verbindungen, 150 SQLite-Statements, 0 DDL, 0,0328 CPU-s. Support-Benchmark:
130 Server × 20 Durchläufe, 20 SELECTs, 0,0138 CPU-s. Diese kleinen Messungen sind
keine produktiven Ressourcenprognosen und keine Wiederholung der CPU-Vorhermessung.

Der erneute 128-kbit-Opus-Test kodiert 30 Sekunden in 1.500 Pakete und 476.126
Opus-Bytes. Transportheader im Kostenmodell sind Annahmen. Es wurden weder
Bitrate noch Audiofunktionen reduziert. Varianten 96/64 bleiben Vergleichsdaten,
keine ausgerollte Qualitätsänderung.

**Bestätigte Einsparung in Produktion: unbekannt.** Deploymentzeitpunkt,
MB/Stunde, CPU, RAM, Neustarts, Datenbank- und Voice-Aktivität nach dem Release
sind noch nicht verfügbar. Der Bericht behauptet weder 49 % echte Einsparung
noch eine eindeutig bewiesene historische Ursache für die 73,35 GB.

## 6. Verbindliche Gates und spätere Bereitstellung

1. Railway-Lesewerkzeuge reparieren; Zielprojekt und Production-Environment
   eindeutig bestimmen. Tatsächlich laufenden Haupt-/Statuscommit und effektive
   Konfiguration erfassen. Bei zwischenzeitlichem main-Fortschritt neu fetchen,
   Änderungen erhalten und sichere Integration auf separatem Branch erneut testen.
2. Backup-Referenz des **wirklichen Produktionscommits** erstellen. Vorhandene
   Datenbackup-/Recovery-Mechanismen und schema-kompatiblen Rückweg prüfen; kein
   Datenbank- oder Volumereset. Ein Codebranch ersetzt kein Datenbackup.
3. Isoliertes Staging mit eigenem Discord-Testbot, Testserver, Testdatenbank und
   Test-OAuth nachweisen. Keine Produktionstokens für eine zweite Instanz und
   keine echten Nutzerdaten kopieren. Zusätzliche kostenpflichtige Services werden
   hier nicht automatisch angelegt.
4. Vollständigen Build mit Produktionsruntimes und Staging-E2E testen: Bot/Gateway,
   OAuth/Dashboard, Ticket, Supportqueue, Voice/Musik, Custom-Bot-Routing/Leases,
   Berechtigungs-/Premiumwechsel, Backups, Fehlererholung und Shutdown. Optionales
   Windows-Testmatrix-Ergebnis separat behandeln. Bei Fehlern gezielt korrigieren
   und betroffene Gates wiederholen.
5. Fertigen integrierten Commit, vollständigen Diff, produktiven Backupcommit und
   Staging-Nachweise vorlegen. **Erst jetzt ausdrücklich Push/Deploy freigeben lassen.**
6. Nach Freigabe Backupbranch und geprüften main-Stand ohne Force-Push übertragen.
   Ein separater sauberer Integrations-Worktree erhält den alten lokalen main-
   Worktree. GitHub-Autodeploy beobachten; keinen zusätzlichen manuellen Deploy
   starten. Staged Railway-Änderungen nicht ungeprüft mit anwenden.
7. Build-/Start-/Healthlogs kontrollieren, relevante Secrets bereinigen, auf
   erfolgreichen Datensicherungs-/Readiness-Schritt warten. Haupt- und Statusbot
   sowie Dashboard/API/OAuth mit wenigen risikoarmen Zugriffen prüfen. Keine
   Testtickets, Moderationsaktionen oder Lasttests auf echten Servern erzeugen.

Der aktuelle Gate-Status ist **STOP**: fehlende Railway-Liveprüfung, fehlendes
isoliertes Staging und fehlender Build mit Produktionsruntimes. Die lokale
Regressionssuite ist grün. Eine Push-Freigabe wird nicht als Ersatz für diese
technischen Nachweise angefordert.

## 7. Reale Verbrauchskontrolle nach einem späteren Deploy

- Vorher mindestens einen vergleichbaren 24-Stunden-Zeitraum sichern, nachher
  zunächst stündlich und anschließend mindestens 24–72 Stunden erfassen.
  Rolloutzeit, Warmup, Server-/aktive Dashboardzahl, Voice-Sekunden und laufende
  Custom-Bots dokumentieren. Unterschiedliche Last nicht als Optimierung verkaufen.
- Pro Service/Replica Zeitfenster, Egress-Byte-Differenz, CPU-Zeit/-Rate, RAM-
  Zeitreihe, Neustarts und Fehlerquote speichern. Monotone Zähler vor der
  Summierung differenzieren; Counterresets beachten. Ingress und interne
  Loopbackbytes nicht zusätzlich als externen Railway-Egress verbuchen.
- `MB/h = Egressbytes / 10^6 / Stunden`; `GB/Tag = Bytes / 10^9 / Stunden × 24`.
  CPU-/RAM-Abrechnung aus integrierten vCPU-Minuten/GB-Minuten berechnen.
- Vorhandene private Voice-Diagnose zählt UDP-Payloadbytes im Speicher. Vorher/
  Nachherdifferenzen und Botneustarts beachten; IP-/UDP-Header oder verlorene
  Samples nicht als gemessen ausgeben. Die Zähler sind keine vollständigen
  Discord-/TLS-/Railway-Netzwerkzähler.
- HTTP-/DB-Zahlen nur aus tatsächlich verfügbaren Zählern/aggregierten Logs
  übernehmen. nginx hat derzeit `access_log off`; es gibt keinen belegten
  produktiven HTTP-Gesamtzähler. Keine nachträglich erfundenen Requestzahlen.
- Preise: Egress 0,05 USD/GB; RAM 10 USD/GB-Monat; CPU 20 USD/vCPU-Monat;
  Volume 0,15 USD/GB-Monat, 43.200 Minuten/30 Tage. Status und Volume getrennt
  ausweisen, bevor sie zur Gesamtprognose addiert werden.
- Vergleich: `100 × (1 − Nachher/Vorher)` bei positiver Vorhermenge und gleicher
  Einheit. `USD/Tag` aus denselben vergleichbaren Zeitfenstern; `× 30` ausdrücklich
  als Prognose bezeichnen. Mit nur einer Stunde Daten Ergebnis vorläufig nennen.

## 8. Fehlererkennung und Rollback ohne Datenverlust

Abbruchkriterien: wiederholter Healthcheck-Ausfall/Crashloop, Schema-/Integritäts-
fehler, fremde Routingzuständigkeit oder Lease-Verletzung, Berechtigungsleck,
persistenter OAuth-Fehler, nicht funktionierende Kern-Interactions oder
unkontrollierte Request-/Egress-Zunahme bei vergleichbarer Last.

1. Zeit, neuen Commit und betroffenen Service festhalten; bereinigte Logs sichern.
   Nicht blind Haupt- und Statusservice gleichzeitig neu starten.
2. Den unmittelbar vorher verifizierten erfolgreichen Deploymentstand für den
   betroffenen Service wählen. Vorher Schema-/Datenkompatibilität des alten Codes
   bestätigen. Bei Unklarheit zunächst Fehler isolieren und einen Fix vorbereiten.
3. Nach Freigabe entweder das nachweislich funktionierende Codeartefakt über
   Railway erneut bereitstellen **oder** einen nachvollziehbaren Git-Revert-Commit
   deployen; nicht beide Wege parallel. Kein Force-Push und kein Hard-Reset fremder
   main-Commits. Neue Dienständerungen nicht unbemerkt mit zurückrollen.
4. **Keine produktive Datenbank, Volumes, Backups oder Secrets automatisch auf
   einen alten Zustand zurücksetzen.** Nach dem Deploy entstandene Daten bleiben.
   Die hier vorbereiteten Optimierungen enthalten keine neue destruktive Migration.
5. Health, Bot/API, Routing und Datenintegrität mit risikoarmen Checks bestätigen;
   Vorfall und neue Messgrenze im Bericht ergänzen. Keine Wiederholungsschleife
   aus Redeploys starten.

## 9. Nachweise und Reproduktion

Maschinenlesbare Nachweise liegen unter `analysis/railway_deployment/`:
`final-tests.json`, `retests.json`, `postgres.json`, `dashboard-start.json`,
`nginx.json`, `calibration.json`, `projection.json`, `secret-scan.json` und
`checks.json`. Die vollständigen Ausgaben bleiben lokal in ignorierten `.log`-
Dateien. `checks.json` enthält Prüfsummen der Testlogs und getesteten Quellstände.
Die Ausgangsberichte und historischen Messdateien wurden nicht überschrieben.

Werkzeuge und Befehle stehen in `tools/release_check/README.md`. Für eine erneute
Prüfung ohne Netzwerkzugriff auf Produktivdienste dieselben isolierten Quellkopien,
Allowlist-Umgebungen und frischen PostgreSQL-Container verwenden. Ein lokaler
Umgebungsneustart während der Prüfung hat nur temporäre Dateien entfernt; die
abschließenden Prüfungen wurden danach vollständig erneut ausgeführt.

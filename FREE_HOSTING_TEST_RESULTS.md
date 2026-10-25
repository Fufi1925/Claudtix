# Testbericht: Wispbyte-/Vercel-Vorbereitung

Stand: 25.10.2026, Europe/Berlin. **Lokale Abnahme, kein Hosting-Rollout.**
Ausgangspunkt ist `origin/main` = `d175cf3043702dfe3004e086bdb0fd1e62d68cf6`.
Die erhaltene PC-/Speicherarbeit liegt zusätzlich auf
`perf/pc-host-v10-storage` (`56e753213951a92b40c6c0e0c4a0bccf8a4f7d50`).
Getestet wurden die aktuellen Arbeitsdateien auf `kostenlos`, nicht nur dieser
Elterncommit. Der endgültige Quellstand ist der Commit dieses Berichts;
Paketprüfsumme und Quellmanifest werden separat erzeugt, um keine zirkuläre
Selbst-Commit-ID zu erfinden.

## Sicherheitsgrenzen

Alle Testdaten, Tokens, Sitzungen, TLS-Zertifikate und Datenbanken waren synthetisch.
Docker-Testcontainer verwendeten ausschließlich einen gemeinsamen
`--network none`-Loopback-Namensraum. Python-/Node-Tests sperrten externe
Verbindungen; der Next-Test erlaubte nur localhost und einen lokal aufgelösten
Testnamen mit explizit vertrautem Testzertifikat. Kein Produktionsbot wurde
angemeldet, keine Aiven-Produktionsdaten kopiert oder verändert und keine
Wispbyte-/Vercel-/Railway-Konfiguration geändert. Lokale Buildfehler wurden
behoben und die betroffenen Prüfungen wiederholt.

## Ergebnisse

| Prüfung | Ergebnis | Aussagegrenze |
|---|---|---|
| Breite Regressionen | **Abschließend 199/199 Testprogramme erfolgreich** (198 Botprogramme + Node-Suite); `analysis/free_hosting/regressions.json` | Lokale Mocks/Quellprüfungen, keine echten Discord-Aktionen |
| Dashboard-Regressionen | **122/122 bestanden**, Node 24.22.1 | Einschließlich Browserimport ohne Serverkonfiguration, HTTPS-/Redirectschutz, binärer Transport, Timeouts und begrenzte Gzip-Dekodierung |
| PostgreSQL-TLS/Integrität | **132/132 bestanden** unter Python 3.11.17; **132/132** auch unter 3.12.14 | Isoliertes PostgreSQL; Transaktionen, Read-Pool, Schreibrennen, Leases, Premium, Tickets, Backups, Recovery, Cacheinvalidierung und lesender Hostingimport |
| Hosting-Lifecycle/Preflight | **11/11 bestanden** zusätzlich unter gepinntem Python 3.11.17; betroffene Botregressionen erneut grün | Native Runtimeprüfung, Konfigurationsgrenzen, Signalweitergabe, API-Shutdown, Custom-Bot-Sperre, Status bei NaN/Infinity |
| Next-Produktionsbuild | **BESTANDEN**, `dashboard/` allein, Node 24.22.1, `VERCEL=1` | Keine Imports in Botquellen; kein tatsächlicher Vercel-Function-Build oder Plattformdeploy |
| Echter Next-BFF → HTTPS-Mock | **BESTANDEN**, 40 unterschiedliche signierte Nutzersitzungen | Berechtigungen und Proxy echt; Discord-OAuth-Providerantworten/Backenddaten synthetisch |
| Echter Bot-Setup/API → TLS-PostgreSQL | **BESTANDEN**, 130 synthetische Guilds/6.500 Mitglieder | Gatewaylogin gemockt; keine realen Serverkanäle, aktiven Scans oder produktiven Nebenwirkungen |
| SIGTERM | **BESTANDEN**, Exit 0, kein OOM | Wispbyte-ähnlicher lokaler Container, kein echter Providerstop |
| Markenassets | **BESTANDEN**, ursprüngliche GIF-Bytes/Hashes und immutable Cacheheader | Keine Standbildkonvertierung, Logo 3.030.097 B, Wolken 591.793 B |
| Voice/Opus | Lokale bestehende Opus-Kalibrierung bestanden; 30 s/128 kbit: 476.126 B bei 1.500 Paketen | Kein echter Discord-UDP-/Voice-/Lavalink-E2E; Bitrate unverändert |
| Git/Secrets | Separater Backupbranch remote verifiziert; `main` unverändert; heuristischer Scan + manuelle Kandidatenprüfung | Kein mathematischer Nachweis sämtlicher möglicher Geheimnisformate; GitHub-Webhooks/Deploymentliste nicht lesbar (403) |
| Tatsächliche Plattformabnahme | **NICHT GEPRÜFT** | Keine Provideraccounts/Services angelegt, keine Umschaltung freigegeben |

`analysis/free_hosting/` enthält maschinenlesbare Messungen. Rawlogs mit möglichen
Testinhalten, Testschlüssel, `.env`, lokale DBs und temporäre Buildbäume werden
nicht eingecheckt. Die JSON-Felder `source_commit` älterer Testrunner nennen den
Elterncommit; ihre Boundary und der oben genannte Arbeitsdateistand sind
maßgeblich. Es wurden keine erfolgreichen Live-E2E-Tests erfunden.

## Gemessene Kurzprobe: Python-Host

Quelle: `analysis/free_hosting/stack.json`. Bereits vorhandene gepinnte
Produktionsruntimes aus `cloudtix-main:release-locked`, darüber die **aktuellen**
bereinigten Quellen; nicht das unveränderte alte Image als neuen Code ausgegeben.
Startlimit ein Kern, anschließend 0,35 CPU; RAMlimit 512.000.000 B
(488,3 MiB, konservativer als 512 MiB). TLS-PostgreSQL läuft separat und zählt
nicht zum App-RAMlimit, wie beim geplanten externen Aiven.

- 130 Guilds × 50 synthetische gecachte Mitglieder; Start ca. **15,06 s**.
- 40 gleichzeitige Clients, 120 geschützte API-Aufrufe: **120 × HTTP 200**,
  **0 % Serverfehler**, 5,99 s Gesamtzeit, 20,05 Requests/s.
- Mittlere Antwortzeit **1,93 s**, p95 **5,69 s** unter CPUdrosselung.
- Antwortkörper insgesamt **57.520 B**, durchschnittlich 479,33 B.
- Docker-Snapshot **245,9 MiB / 488,3 MiB**, **35,82 % CPU**.
- RSS einzeln: Launcher 45.260.800 B, Bot 275.066.880 B,
  Messprozess 13.631.488 B. RSS-Summe und Docker-Working-Set haben unterschiedliche
  Cache-/Shared-Page-Abrechnung; nicht direkt gleichsetzen.
- SIGTERM sauber: Exit 0, `oom_killed=false`.

Das ist **kein** Nachweis, dass sämtliche 130 echten Server mit großen
Mitgliedercaches, Voice, KI-Scans, Tickets, Audio-/Exportdateien und Backups in
512 MB passen. Eine frühere leere Guild-Probe ist in `stack-empty.json` erhalten;
abweichende Working-Sets daraus sind kein belastbarer RAM-Vorher/Nachher-Beweis.
`NetIO=0B` stammt aus dem geteilten Loopbacknamespace, nicht aus einem
Nachweis kostenlosen oder fehlenden produktiven Egress. Es wurden HTTP-
Anwendungsbytes gemessen, nicht Ethernet/IP/TLS/Discord-Gateway-Bytes.

## Paket und 1-GB-Speicherbudget

Das geprüfte ZIP ist **85.639.465 B** groß, entpackt **110.277.801 B**
(einschließlich begrenztem, zunächst noch komprimiertem Tester-Quellarchiv).
3.880 Quelldateien sind einzeln per SHA256 im Paketmanifest geprüft;
die 870 inneren Testfixtures ebenfalls auf sichere Pfade/Dateitypen untersucht.
Private ENV-Dateien, Datenbanken, private Schlüssel, Logs, Symlinks und lokale
Caches sind ausgeschlossen. Originale animierte Banner bleiben bytegleich.
SHA256 und aktuelle Dateizahlen: `analysis/free_hosting/package.json` sowie
`artifacts/CloudTIX-Wispbyte-kostenlos.zip.sha256`.

Die lokale Python-3.12-Paketinstallation belegt logisch **436.972.570 B**.
Das sind keine gemessenen Wispbyte-Quotabytes: Imagepakete, Interpreter,
FFmpeg/Node/libopus und geteilte Pakete werden je Provider anders gerechnet.
Zusätzlich entstehen Datenabbilder, Backups, Testentpackung, Audio-/Exportdateien
und temporäre Dateien. Zusammen mit diesen Reserven ist **1 GB nicht als
langfristig ausreichend nachgewiesen**. ZIP nach Upload/Prüfung entfernen,
keine Produktionsdaten löschen und keine Features abschalten, um Platz zu sparen.

## Gemessene Kurzprobe: getrenntes Next-Dashboard

Quelle: `analysis/free_hosting/dashboard.json`. Echter Next-Produktionsserver mit
synthetischen NextAuth-JWTs, HTTPS-Mock-Backend und geprüftem Serverkey.
Anonym 401, unberechtigter Nutzer trotz ETag 403, Owner 200, gültiger privater
ETag 304; anderer Owner erhält eigene Repräsentation/ETag. Manipulierter Actor
wird durch den BFF ersetzt. Listen-GET funktioniert ohne Redirect mit API-Key.
Backendausfall 503, Wiederherstellung 200; alle Backendrequests korrekt signiert.
OAuth-Provider-Callback verweist auf die konfigurierte neue HTTPS-Origin.

40 verschiedene signierte Sessions: 40 erfolgreiche Requests in ca. **2,59 s**,
203.760 Antwortbytes, **1,01 CPU-s**, Node-RSS **166.592.512 B**.
Der vollständige Probeablauf erzeugte 214 Backendrequests, 81.978
Requestheader-/Requestzeilenbytes und 11.031 Antwortkörperbytes; verschiedene
Byteebenen nicht miteinander oder mit Providerabrechnung gleichsetzen.
Lokales Standalone-Artefakt **37.590.756 B**; dies ist ausdrücklich **keine**
Messung der endgültigen Vercel-Functionbundlegröße, Bandbreitenrechnung oder
Buildzeit auf Hobbyhardware. Lokaler Build verwendete einen begrenzten
1.536-MiB-Node-Heap; Wispbyte baut das Dashboard nicht.

## Erhaltene Performance: Modellvergleich

Quelle: `projection.json` und `calibration.json`. Gleiche bisherigen
Workloadannahmen: 130 Server, 40 Nutzer, 2 Stunden aktive Dashboardzeit pro Tag,
25 % verborgene Tabs, 100 Events, eine Voiceverbindung für 8 Stunden/Tag,
keine Customworkers. 24 virtuelle Stunden werden beschleunigt modelliert.
SQL/Parameterbytes und SQLite-Seitendeltas stammen aus lokalen Messungen;
Frequenzen, Draht-Overhead und Nutzerzeit bleiben Annahmen.

| Modellwert | Vorher | Aktueller optimierter Stand |
|---|---:|---:|
| Wiederkehrender Egress / 24 h | 1,948 GB | 0,976 GB |
| Egress / 30 Tage | 58,460 GB | **29,297 GB** |
| Externe HTTP-Aufrufe / Tag | 178.700 | **49.550** |
| PostgreSQL-Statements / Tag | 9.979.472 | **2.406.413** |
| Railway-Vergleichskosten / 30 Tage, ohne Volume/Status | $5,107 | **$3,649** |

Modellierter Egressrückgang **49,89 %**, modellierte Railway-Ersparnis
ca. **$1,458/30 Tage** bei unverändert angesetzten historischen CPU-/RAMkosten.
Diese Zahlen bestätigen weder die historische Ursache der 73,35 GB noch reale
produktive Einsparungen. Keine globale CPU-/RAMverbesserung aus synthetischen
Kurzproben ableiten. Keine Audioqualität verringert.

**Topologiegrenze:** Das Vergleichsmodell behält den alten gemeinsamen Host.
119.935.680 vormals interne Anwendungsbytes/Tag würden bei Trennung zusätzlich
plattformübergreifend fließen (bis 3,598 GB/30 Tage, beide Richtungen zusammen).
Nicht pauschal alles als Bot-Egress zählen. 40.800 Dashboard-API-Aufrufe/Tag
entsprechen bei einer Invocation je Aufruf **1.224.000/Monat**, 22,4 % über
Hobbys 1-Mio.-Budget, noch vor weiteren dynamischen Seiten/OAuth. Vercel-/Wispbyte-
Quoten und Aiventarif wurden nicht anhand echter Abrechnungen bestätigt.

## Behebungen während der Tests

- Ursprünglicher Launcher beendete nach SIGTERM schon beim Auslaufen eines
  vorher begonnenen 250-ms-Waits. Jetzt gilt die echte 15-s-Frist.
- Verbleibende aiosqlite-Worker und konkurrierender Shutdown konnten hängen.
  API wird entleert, Bot beendet, übrige Tasks abgewickelt, dann Worker/Pools
  geschlossen. Abschließende 130-Guild-Probe beendet sich ohne Killschleife.
- Ein noch nicht gemessener Gatewayping konnte NaN/Infinity sein und den
  Statushintergrundtask beenden. Bestehende Metrikfunktion liefert nun sicher
  „—“, bis ein gültiger Messwert vorliegt.
- Node-dekodiertes Gzip behielt komprimierte Header und verlor den privaten
  RP-ETag. Transport korrigiert Header und puffert nur begrenzt geeignete JSONs;
  große Binärdaten bleiben vollständige Streams.
- Bekannte FastAPI-Listen benötigen `/`; vorab kanonisiert, ohne beliebige
  Weiterleitungen mit dem geheimen API-Key zu erlauben.
- Browserimport darf keine serverseitige API-Konfiguration auswerten; BFF-Pfad
  und fehlender Browser-Authorizationheader sind explizit getestet.
- Fehler im anfänglichen Mock (fehlende Teamfelder/Queryberücksichtigung) wurden
  im Mock korrigiert, ohne Produktionsberechtigungen zu lockern.
- Ein unbeschränkter lokaler Build lief in Speicherknappheit; isolierter,
  begrenzter Build erfolgreich. Ein paralleler TLS-Lauf verfehlte eine strenge
  Loop-Timinggrenze; vollständige 132 Fälle beim ruhigen Wiederholungslauf grün.

## Reproduzieren

Nur in einer isolierten Entwicklungsumgebung mit lokalen Dependencies und
Testdaten ausführen, niemals mit Produktions-ENV. Die Probes erzeugen eigene
synthetische Werte und lassen den laufenden Bot unberührt.

```bash
python tools/optimization/verify.py --all --output /tmp/cloudtix-tests/results.json
node --test --test-concurrency=2 dashboard/tests/*.test.cjs
python hosting/tests/stack_probe.py --storage-suite
python hosting/tests/dashboard_probe.py --keep
python tools/optimization/measure.py --source /PFAD/ZUR/BEREINIGTEN/QUELLKOPIE --output /tmp/cloudtix-calibration.json
python tools/release_check/project_traffic.py --baseline-calibration analysis/railway_release/calibration-before.json --after-calibration /tmp/cloudtix-calibration.json --nginx-calibration analysis/railway_release/nginx.json --output /tmp/cloudtix-projection.json
python tools/release_check/secret_scan.py --output /tmp/cloudtix-secret-scan.json
python hosting/wispbyte/package.py
```

Die Dockerprobe benötigt bereits gebaute lokale Images
`cloudtix-main:release-locked` und `postgres:16-alpine`; sie lädt keine
Produktionsdaten. Dashboardprobe benötigt die gepinnten lokalen npm-Pakete,
Node 24, OpenSSL und psutil. Sie baut nur Dashboardquellen. Ein Containerbuild
beweist nicht, welche nativen Pakete Wispbytes tatsächliches Egg bereitstellt.

## Releaseentscheidung

**Code vorbereitet, vollständige kostenlose Umschaltung gesperrt**, bis die
Blocker in [FREE_HOSTING_LIMITATIONS.md](FREE_HOSTING_LIMITATIONS.md) gelöst und
echte Plattform-/OAuth-/Voiceabnahme sowie Datenbackup separat freigegeben sind.
Backupcode ist kein Datenbankbackup. Der bestehende Main-/Railway-Stand bleibt
erhalten; `kostenlos` ist die gesonderte Vorbereitung, kein zweiter Livebot.

## Nachtrag: Python-Image ohne Node (Wispbyte-Panel)

Das tatsächliche Panel zeigt ausschließlich Python-Images; der Clone war danach
erfolgreich, aber der native Preflight stoppte wegen fehlendem Node. Der Installer
ergänzt jetzt bei `--install` die offizielle Linux-x64/arm64-Version 24.22.1
lokal unter `.node-wispbyte`. Archivhashes sind im Code gepinnt, TLS bleibt aktiv,
es werden ausschließlich die beiden regulären Dateien `bin/node` und `LICENSE`
übernommen. Kein Root, kein apt, kein zweiter Prozess, keine Ausführung bei
falschem Hash. Neuinstallation nur ausdrücklich; spätere Starts verwenden die
geprüfte lokale Datei auch in venv und Botkindprozessen. Lokale Runtime und
Installationsreste sind von Git ausgeschlossen. 300 MiB temporärer Freiplatz
wird vorab verlangt; Providerquoten sind damit nicht nachgewiesen.

Echter lokaler Download und Ausführung bestanden: `v24.22.1`,
126.879.696 B Node-Binärdatei, unveränderte Wiederverwendung ohne erneuten Download.
Siehe `node-installer-real.json`. Beschädigtes Archiv wird vor Ausführung
abgewiesen, nicht unterstützte Plattform greift nicht aufs Netz zu, Cachemanipulation
wird erkannt und der PATH bleibt über den Speicherpreflight erhalten.
Die betroffenen Hosting-/Tester-/Optimierungstestprogramme wurden erneut isoliert
ausgeführt; `node-installer-regressions.json` enthält die Ergebnisse. Kein
Produktionsstart und kein erneuter vollständiger Next-/PostgreSQL-Lauf für diesen
rein Python-Launcher-bezogenen Nachtrag. Der vollständige Ausgangstest bleibt oben
dokumentiert. Ein unisolierter Testaufruf blieb beim Import hängen, wurde beendet
und durch den bestehenden netzgesperrten Testkopie-Runner ersetzt.

## Nachtrag: pip-Temporärspeicher

Die Nutzeranzeige nach einem ENOSPC-Abbruch zeigt 435,8 MiB belegt und 588,2 MiB
frei. Damit ist ein aktuell volles Servervolume nicht belegt; temporärer Peak,
separates `/tmp`, Inodes oder Providerquoten bleiben mögliche Ursachen.
Der Installer weist jetzt nur pip ein eigenes temporäres Verzeichnis unterhalb
des Projektroots zu (TMPDIR/TMP/TEMP), meldet beide freien Dateisystemplätze
ohne ENV-Werte und bereinigt seinen Ordner bei Erfolg oder regulärem Fehler.
Fehler werden nicht als Erfolg markiert; die verständliche Meldung nennt auch
Stop im Panel gegen automatische Wiederstarts. Die externe Restartpolicy wird
nicht verändert und keine künstliche Endlosschleife eingeführt.

17/17 Hostingfälle und die vier betroffenen Hosting-/Tester-/Optimierungsprogramme
sind grün. Echte lokale Offline-pip-Installation eines synthetischen Wheels in
einem eigenen venv, `pip check`, Import, Aufräumen und Cachewiederverwendung
bestanden. Siehe `pip-temp-regressions.json` und `pip-temp-real.json`.
Keine Behauptung, den konkreten Wispbyte-/tmp- oder Quotenfehler reproduziert
oder die volle App dauerhaft in 1 GiB untergebracht zu haben. Kein neuer
PostgreSQL-/Next-Komplettlauf für diese ausschließlich pip-bezogene Änderung.

## Nachtrag: isolierte Python-Umgebung vor --check betreten

Das Nutzerprotokoll zeigt ModuleNotFoundError vor der Offline-Prüfung nach
erfolgreicher venv-Paketinstallation. Reproduziert mit zwei echten lokalen venvs:
das äußere Python hat kein dotenv, die App-Umgebung hat dotenv. Alter Launcher
endet mit genau ModuleNotFoundError/Exit 1, neuer Launcher mit erfolgreicher
Offline-Konfiguration/Exit 0. Keine Datenbank-/Discord-/OAuth-Verbindung.

Ursache: dotenv wurde vor dem Reexec importiert, --check verließ den alten Code
sogar vor diesem Reexec. Der Wechsel in .venv-wispbyte erfolgt nun vor allen
Zusatzimports und ENV-Lesen, mit unveränderter Aktion und ursprünglichem ENV.
Im venv kein erneuter Reexec. Rechte-, Secrets-, Speicher- und Cutoverprüfungen
bleiben erhalten. --install bleibt unabhängig und verlangt keine Neuinstallation.
19 Hostingfälle und vier betroffene Regressionstestprogramme bestanden. Die
19 Fälle prüfen zusätzlich fehlendes dotenv vor Reexec, alle drei Aktionen und
Vermeidung einer Reexec-Schleife. Siehe venv-entry-real.json und
venv-entry-regressions.json. Keine neue vollständige Next-/PG-/Produktionsabnahme.

## Nachtrag: überlappende API-/Botinitialisierung und unvollständiger Start

Das Nutzerprotokoll bestätigt eine Gatewayanmeldung an 127 Guilds, aber zugleich
LockNotAvailable/lock timeout beim Hauptpaket cogs, Fehler in schema_guard und
Feature-/Rollenpreloads sowie nur einen geladenen Cog. Die Onlinebanner waren
also kein Nachweis vollständiger Funktionsbereitschaft. Eine spätere externe
Stopanforderung wurde sauber abgewickelt; deren Auslöser ist nicht bekannt.

Konkrete Korrekturen: Im Wispbyte-Profil wartet der Bot nach Registrierung seines
Eventloops asynchron auf den tatsächlichen Abschluss des API-lifespan/uvicorn-
Starts, bevor Login und Coginitialisierung beginnen. Fehler oder ein begrenztes
600-s-Startbudget brechen ab, ohne DB-Locks/Timeouts zu entfernen. Der Loop bleibt
dabei verfügbar. Die Feature-Standardwerte werden mit einem executemany statt
vielen einzelnen aiosqlite-Aufrufen eingefügt, weiterhin INSERT OR IGNORE mit
Commit und unveränderten vorhandenen Sicherheitswerten. Dies verkürzt die Zahl
der asynchronen Übergaben; es ist kein Nachweis entsprechender N-facher
PostgreSQL-Egressersparnis, denn die bisherige explizite Schreibtransaktion
hielt ihre PostgreSQL-Lease bereits über mehrere SQLite-Statements.

Wispbyte akzeptiert fehlgeschlagene Featureflag-Preloads nicht als geladene
Defaultkonfiguration. Ein fehlgeschlagenes Haupt-Extensionpaket lässt den Start
vor der Gatewayfreigabe scheitern statt eine Teilinstallation online zu melden.
Andere Hostingprofile behalten ihre bestehenden Fehler-/Recoveryregeln; bestehende
Custom-Worker bleiben ebenfalls strikt. Der Stacktest verlangt ausdrücklich
mindestens 130 erfolgreich geladene Cogs. Keine Produktionsdaten wurden zum
Reproduzieren abgefragt oder gesperrt. Eine zusätzliche laufende Altinstanz als
Ursache konkurrierender Sperren ist damit nicht ausgeschlossen.

23/23 gezielte Hostingfälle und fünf betroffene Regressionstestprogramme grün.
Neue Fälle prüfen responsive Startreihenfolge, API-Abbruch/Deadline, Extension-
Fehler, fehlenden Sicherheitsflag-Fallback und Erhalt gespeicherter Flagwerte
bei gebündelten Defaults. Maschinendaten: startup-lock-regressions.json.
Der komplette TLS-/Stacklauf steht separat in startup-lock-stack.json und
startup-lock-tls.json. Ein erster voller TLS-Lauf hatte 113 bestandene und
19 wegen angesammelter temporärer Testkopien abgebrochene Fälle. Die Testumgebung
bekam deshalb einen eigenen /tmp-Bereich und die offizielle pytest-Einstellung
tmp_path_retention_policy=failed: erfolgreiche Fixturekopien werden nach ihren
Prüfungen entfernt, fehlgeschlagene behalten. Keine Produktiv- oder Testassertion
und kein Sicherungsbudget wurde dafür abgesenkt. Keine Behauptung, die genaue
historische PostgreSQL-Sperrkette aus dem Nutzerlog eindeutig ermittelt zu haben.

Der wiederholte TLS-Lauf besteht **132/132 Fälle** (Python 3.11.17, 134,33 s).
Die strengere echte Wispbyte-Profilprobe besteht mit **172 geladenen Cogs**,
130 synthetischen Guilds und 6.500 Mitgliedern. APIinitialisierung wird vor
Botfeatures abgeschlossen, 120/120 HTTP-Aufrufe bei 40 parallelen Clients
erfolgreich; sauberer SIGTERM Exit 0, kein OOM. Start 15,94 s lokal,
CPU-Snapshot 34,89 %, Docker-Working-Set 242,1 MiB/488,3 MiB; kein behaupteter
produktiver Geschwindigkeits- oder Kapazitätsnachweis. Die genaue Wispbyte-
RTT und Sperrkette des historischen Fehlers wurden nicht reproduziert.

# CloudTIX – geprüfter Release und Railway-Bestandsaufnahme

Stand: 24.10.2026, nach ausdrücklicher Nutzerfreigabe: **Release
`0b6cf1c5e4dbc0e3f84700efdb11da28dfe6840b` auf `origin/main` gepusht und
per Remote-Referenz bestätigt.** Die vier unten beschriebenen Backup-Branches
wurden ebenfalls hochgeladen. Kein manueller Railway-Rollout, keine Änderung
an produktiven Secrets, Einstellungen oder Daten.

Aktueller lesender Railway-Nachcheck: Haupt- und Statusservice **Offline**, keine
aktiven Deployments. Der Nutzer meldet fehlendes Railway-Guthaben. Die folgenden
Online-/Metrikangaben dokumentieren den früheren Prüfzeitpunkt und sind keine
Behauptung eines aktuell laufenden Bots. Eine Nachher-Kostenmessung ist deshalb
weiterhin nicht möglich. PC-Host v6 wird als separater Windows-x64-Download mit
dem freigegebenen Bot-Code vorbereitet; Details in `desktop/README.md`.
GitHub meldet beim Push bestehende Dependency-Sicherheitswarnungen. Deren einzelne
Alert-Details sind mit dem vorhandenen Integrationszugriff nicht lesbar (403);
die bestandenen Funktionstests sind keine vollständige Sicherheitszertifizierung.

Die frühere Sperre wegen unbekannter MCP-Werkzeuge ist nicht mehr reproduzierbar.
Railway-Lesezugriff und isoliertes Docker-Staging funktionieren jetzt. Der finale
Freigabestatus und alle offenen Live-Grenzen stehen in
[RAILWAY_RELEASE_READINESS.md](RAILWAY_RELEASE_READINESS.md).
Der vorherige Prüfbericht bleibt im Git-Commit `ef321599` vollständig erhalten.

## 1. Railway-Verbindung und richtiges Projekt

Die aktuellen Werkzeuge wurden aus dem tatsächlich verfügbaren Toolkatalog samt
TypeScript-Aufrufschema geprüft. Erfolgreich verwendet wurden unter anderem:

- `mcp__codex_apps__railway_list_projects({})`;
- `mcp__codex_apps__railway_list_services({projectId})`;
- `mcp__codex_apps__railway_describe_environment({projectId, environmentId})`;
- `mcp__codex_apps__railway_describe_service({projectId, environmentId, serviceId})`;
- `mcp__codex_apps__railway_list_deployments({projectId, environmentId, serviceId, limit})`;
- `mcp__codex_apps__railway_environment_status({projectId, environmentId, includeSuccessful, hoursBack})`;
- `mcp__codex_apps__railway_get_service_metrics({projectId, environmentId, serviceId, hoursBack, sampleRateSeconds, measurements})`;
- `mcp__codex_apps__railway_get_logs({projectId, serviceId, environmentId, types, limit, startDate, endDate, filter})`.

Insbesondere heißen die aktuellen Logparameter `types` und `limit`, und das
Metrikfenster `hoursBack`. Die Schemata wurden geprüft; ein angezeigter Toolname
allein ist kein Nachweis eines funktionierenden Aufrufs.

Der alte `MCP -32001: Unknown tool` war ein Schnittstellen-/Toolauflösungsfehler,
kein Beweis eines Railway-Ausfalls. Jetzt funktionieren die Tools tatsächlich;
es wurde keine Repository-Codeänderung als vermeintliche MCP-Reparatur ausgegeben.
Die genaue serverseitige Ursache des früheren Fehlers bleibt unbekannt.

Die im Auftrag zunächst angegebene ID `cc07f89d-2778-4349-829d-6818f5919b3e`
antwortet mit fehlender Rolle `viewer` (`INVALID_ARGUMENT`). Das ist ein
Ressourcen-/Berechtigungsproblem, weder ein fehlendes Tool noch eine abgelaufene
Anmeldung. Der Nutzer hat danach ausdrücklich diesen Ziel-Link bestätigt:

`https://railway.com/project/96ce3c3a-7849-4baf-90b1-0e46f0af8d34/service/0f61839e-0fab-4073-b19d-aa3068d5c554?environmentId=28bd9b17-7cd6-4011-af9f-7ad642df7ed6`

Railway CLI und lokale CLI-Anmeldung sind nicht eingerichtet; es gibt keine
bereitgestellten Railway-Tokenvariablen oder Cloud-Zugangsbindungen. Da MCP für
das bestätigte Projekt erfolgreich arbeitet, war kein CLI-/GraphQL-Login oder
neues Zugangsmittel nötig. Keine Zugangsdaten wurden erzeugt, ausgegeben oder
zwischen Verbindungen übernommen. Die lokalen Testpasswörter/-zertifikate sind
rein synthetische, nach Testende entfernte Fixtures.

## 2. Tatsächliche Produktion, lesend geprüft

| Bereich | Hauptservice Claudtix | Status-Service |
|---|---|---|
| Projekt | `96ce3c3a-7849-4baf-90b1-0e46f0af8d34` | dasselbe |
| Environment | production, `28bd9b17-7cd6-4011-af9f-7ad642df7ed6` | dasselbe |
| Service | `0f61839e-0fab-4073-b19d-aa3068d5c554` | `77692672-a995-46fb-83df-6aba5c36b2d0` |
| Deployment | `616c0c3f-e743-43c1-9fe7-f288af64b01b` | `7b7a6eaa-0cff-4515-ae50-4e40e1b1a231` |
| Commit | `03af2b1792e65ba0fe1d6d22e86c1be6822d70c0` | `01a09316eeef111fc5e781950c1226c84cc8e092` |
| Zustand beim Lesen | SUCCESS, online, 1/1 Replica | SUCCESS, online, 1/1 Replica |
| Quelle | `Fufi1925/Claudtix@main` | `Fufi1925/Claudtix@main` |
| Dockerfile | `Dockerfile`, durch Buildlogs bestätigt | `/statusbot/Dockerfile` explizit konfiguriert |
| Region | europe-west4-drams3a | ams |
| Volume | claudtix-volume, 500 MB, `/data` | Data status, 500 MB, `/data` |
| Domain | `cloudtix.up.railway.app`, Port 8080 | `cloudtix-status.up.railway.app` |
| Privater Endpunkt | claudtix | disciplined-prosperity |
| Ausstehende Änderungen | keine | keine |

Der Hauptservice zeigt in der gespeicherten Konfiguration RAILPACK; die gezielt
auf den Buildbeginn begrenzten tatsächlichen Logs belegen aber den Build aus dem
Root-Dockerfile (bisher Python 3.11 / Node 18). Das Repository-TOML wählt
DOCKERFILE. Der Statusservice hat ausdrücklich seinen eigenen Dockerfilepfad.
Es wurde keine scheinbar falsche Einstellung auf Verdacht überschrieben.

Ein erneuter Environment-Check über 24 Stunden meldete je einen laufenden und
keinen abgestürzten Replica, keine fehlgeschlagenen Deployments oder aktiven
Warnungen. Das beweist nicht, dass kein interner Botworker neu gestartet wurde.
Eine produktive Prozessliste und interne Custom-Bot-Anzahl wurden nicht ausgelesen.

Beide Services haben `sleepApplication=true` in der ausgelesenen Konfiguration.
Diese bestehende Einstellung ist für dauerhafte Bots zu beobachten; sie wurde
nicht geändert. Keine expliziten Startbefehl-/Restart-/Healthcheck-Overrides waren
in dieser Konfiguration sichtbar. Die Quellvorgaben sind `./start.sh` mit
Supervisor beziehungsweise `python statusbot/status_bot.py`, sowie ON_FAILURE
mit maximal fünf Plattform-Neustartversuchen. Effektive Overrides vor dem späteren
Rollout erneut kontrollieren.

Risikoarme öffentliche Prüfungen: Hauptservice `/health` HTTP 200 mit
`bot_ready=true`; Next `/api/health` HTTP 200; Statusservice `/health` HTTP 200.
Status `/api/health` liefert 404 und ist dort kein vorgesehener Health-Endpunkt.
Für den Release ist `/health` mit 300 Sekunden Timeout im TOML vorbereitet und
für beide Images lokal geprüft. Diese neue Quellkonfiguration wurde noch nicht
auf Railway angewendet. Variablenwerte wurden nie ausgelesen; vorhandene Aiven-
Anbindung ist an den Variablennamen erkennbar. DB-Verbindungsziel, TLS-Verbindung
und Integrität wurden in Produktion nicht separat abgefragt.

## 3. Behobene reproduzierbare Fehler

Begrenzte Logs enthielten wiederholt drei DM-Listenerfehler sowie abgelehnte
Aktivitätsauswertungen. Es wurden ausschließlich Fehlerklassen und Quellstellen
übernommen, keine Nachrichteninhalte, IP-Adressen oder Nutzerlisten.

1. `blacklist.py`, `Media.py`, `autoresponder.py`: serverbezogene Listener prüfen
   jetzt vor jedem Guild-Zugriff, ob die Nachricht überhaupt zu einem Server
   gehört. DMs öffnen dafür keine Serverdatenbank mehr. Die zentrale Verarbeitung
   privater Befehle bleibt bestehen, und serverseitige Moderation bleibt aktiv.
2. `team_operations.py:finish`: ein einmaliges Components-V2-Panel darf nicht
   zurück in eine klassische Embed-Nachricht editiert werden. Ergebnisse verwenden
   jetzt `from_embed` als V2-Ansicht, entfernen alte Embeds ausdrücklich und
   behalten Inhalt, Erwähnungen ohne Pings, Bild, Farbe, Auswertung und Referenzen.
   Gleichzeitige Abschlüsse bleiben serialisiert und schließen genau einmal ab.
3. Quelltexttests erkennen die neue gemeinsame Louckup-Abhängigkeitsinstallation
   und das zulässige Leeren alter Embeds. Kein nichtleeres Embed mit V2 wurde
   freigegeben. Acht neue Regressionen testen DM-Speicherverzicht, fortbestehende
   Guild-Moderation sowie beide Sprachen und bestehende/neue Aktivitätsnachrichten.

Keine Produktionsnachricht oder Datenbankzeile wurde für diese Korrekturen geändert.

## 4. Docker, Laufzeit und Abhängigkeiten

Beide endgültigen Produktionsbuilds sind erfolgreich, getrennt nach Dockerfile.
Python bleibt 3.11, jetzt als `3.11.17-slim-bookworm`; Node 18 ist EOL und wurde
nach kompatiblem Build/Test durch `24.22.1-bookworm-slim` ersetzt. Der Runtime-
Container verwendet exakt die Node-Binärdatei des Builders. Eine zweite NodeSource-
Installation samt zusätzlicher Paketquelle und Shellinstaller entfällt.

Die in Python 3.11 tatsächlich getesteten 107 Paketversionen sind in
`requirements-release.lock` als Constraints gesichert. Anforderungen für Bot,
Tests und Louckup bleiben erhalten und werden gemeinsam aufgelöst. Status nutzt
dieselben Constraints nur für seine kleinere Anforderungsmenge. `pip check` ist
erfolgreich. Die Paketmenge im endgültigen Hauptimage stimmt mit jener des
umfassenden Produktionsruntime-Testlaufs überein. npm verwendet den vorhandenen
Lockfile mit `npm ci`; die manuelle CI testet Node 24 und gemeinsame Python-
Abhängigkeiten mit richtigen Paketpfaden. Sie wurde nicht automatisch gestartet.

Die App-Dateien werden zunächst separat zusammengestellt und dann einmal in das
abhängigkeitsreiche Runtimeimage kopiert. Das verhindert teure wiederholte
VFS-Vollkopien nach jedem kleinen COPY. Reiner Quellcodewechsel installiert damit
nicht erneut Python-Abhängigkeiten. Buildartefakte, lokale Analyseausgaben und
PC-Payloads gehören nicht in den Buildkontext. TLS-Prüfung blieb aktiv; die
Umgebungs-CA wird nur als optionales BuildKit-Secret eingebunden und nicht ins
Image kopiert. Next-Buildtelemetrie ist aus.

| Endgültiger Build | Dauer | Imagegröße | Dateisystemlayer |
|---|---:|---:|---:|
| Hauptimage | 209,61 s | 1.318.545.235 B | 11 |
| Statusimage | 13,57 s | 183.301.028 B | 13 |

Die Image-IDs und Paketstände stehen in `analysis/railway_release/images.json`.
Zusätzlich wurden 1.257 ausgelieferte Hauptimage-Quelldateien und elf Status-
Quelldateien direkt im fertigen Image gehasht und ohne Abweichung gegen den
Release-Code verglichen (`image-source-verification.json`). Dynamisch erzeugte
Tester-Historie und spätere reine Berichts-/Testharnessdateien sind davon getrennt.
Das sind lokale Testartefakte, keine hochgeladenen Railway-Deployments. Die erste
Buildvariante und ein späterer Wiederholungsversuch mit mehreren alten Images
scheiterten am 32-GB-Testlaufwerk/VFS, nicht an einem Paketfehler. Nur die in diesem
Auftrag erzeugten alten Images, Dependency-Exporte und ungenutzten Buildcaches
wurden entfernt. Docker-Treiber, andere Workspace-Prozesse und produktive Volumes
blieben unangetastet. Eine Größenersparnis gegenüber dem alten Produktionsimage
wird mangels verifizierter Altgröße nicht behauptet.

## 5. Tests und sicheres Staging

| Prüfung | Ergebnis | Aussagegrenze |
|---|---|---|
| Alle 197 Bot-Testprogramme in Python 3.11.17 | BESTANDEN nach zwei gezielten Quelltexttest-Korrekturen | 195 initial grün, zwei anschließend separat grün; kein behaupteter neuer kompletter Gesamtlauf |
| Dashboard unter Node 24.22.1 | 115/115 BESTANDEN | synthetische Sessions, echte lokale OAuth-Mockantworten, Rechte, RP, ETags, Polling, Assets |
| Next.js-Produktionsbuild | BESTANDEN | mit echten Builder-Abhängigkeiten, Typprüfung/Lint; bestehende Warnungen bleiben |
| Vollständiges Cog-Laden | 171 Cogs, 549 Prefix-Befehle, 74 App-Einträge, 0 Fehler | ohne echten Discord-Login |
| TLS-PostgreSQL-Integration im endgültigen Image | 122/122 BESTANDEN in 149,41 s | Migration, Locks, parallele Writes, Integrität, Backups, Routing und Erholung; neue synthetische Scopes |
| Neue Logregressionen + Recovery/PC-Host | 21 Tests + 16 Untertests BESTANDEN | umfasst die acht neuen Fehlerfälle |
| Louckup | 157 Prüfungen BESTANDEN | eigene OAuth-/Owner-Fixtures, keine echten Accounts |
| Produktionspakete | pip check BESTANDEN | 107 installierte Hauptimage-Pakete überprüft |
| Kosten-/Projektionsprüfungen | 14 + 5 BESTANDEN | keine produktive Kostenmessung |
| Compile/Lint | E9 und gepflegte F/E9-Auswahl BESTANDEN | bestehende allgemeine Lintwarnungen nicht pauschal entfernt |
| Live-Discord/OAuth/Voice-E2E | NICHT GEPRÜFT | erfordert eigenen Testbot, Testserver und Test-OAuth; keine Produktionstokens wiederverwendet |
| Native Windows-/WSL-Tests und zusätzliche Python-3.13-CI | NICHT ERNEUT GEPRÜFT | keine neue EXE ausgeliefert; Produktionsruntime 3.11 ist geprüft |

Der erste Runtime-Gesamtlauf enthält 203 Programme (197 Botprogramme plus sechs
Zusatzprogramme). Seine zwei damaligen Fehler sind dokumentiert und durch
`corrected-tests-final.json` korrigiert; die aktuelle CI-Datei wird zusätzlich
separat geprüft. Keine falsche Behauptung eines einzigen durchgehend grünen Laufs.

Das vollständige Stack-Staging verwendet die unveränderten Startbefehle aus den
gebauten Images: nginx, Next-Standalone und tatsächlichen Python-Bot/API-Code.
Eine frische PostgreSQL-Instanz mit eigenem TLS-Zertifikat läuft in einem
`--network none`-Namespace; die Testcontainer teilen ausschließlich dessen
Loopback. Es gibt keine veröffentlichten Ports oder Internetroute. Der reale
`setup_hook` des Bots läuft mit einem ausschließlich in der Testfixture ersetzten
Discord-Login und Brandingtransport. Keine solche Umgehung ist im Produktivcode.

Nachgewiesen bei 1 CPU und 512.000.000 B Hauptcontainer-Limit:

- `/health` und `/api/health` HTTP 200; private RP-BFF-Anfrage ohne Sitzung HTTP 401.
- Deutsch/Englisch und Präfixwechsel gespeichert und sofort frisch gelesen;
  Einstellungen zweier synthetischer Server bleiben getrennt.
- Erzwungener Botprozessabsturz, dann verifizierte Sicherung und automatischer
  Wiederanlauf. nginx und Next behalten ihre PIDs; zehn Websiteproben bleiben 200.
- Konfiguration und ein kontrollierter Datenbankinhalt bleiben nach dem Restart
  erhalten; zwei tatsächlich verifizierte Backupdatensätze.
- Separates Statusimage startet seine API mit `/health` 200.
- Geordneter Hauptcontainer-Shutdown mit Exit 0 und ohne OOM.

Die erste Stackprüfung hatte lediglich den durch Next geänderten Prozesstitel
nicht erkannt; diese Harness-Prüfung wurde berichtigt. Der TLS-Gesamtlauf war dort
bereits grün und wurde bei den folgenden Stackwiederholungen ausdrücklich nicht
nochmals behauptet. `staging-initial.json`, die TLS-Logs und das endgültige
`staging.json` unterscheiden diese Schritte.

Ein letzter lokaler Ressourcenpunkt: 237,6 MiB bei 488,3 MiB Limit; die Auslastung
ist eine kurze synthetische Stichprobe, keine Aussage für 130 echte Server. NetIO
0 ist hier eine Namespace-/Loopback-Eigenschaft und kein Produktivegress-Beweis.
Aktivitäts-, Ticket-, Premium-, Voice- und Moderationsfälle der Suiten verwenden
synthetische Discord-Objekte; dieser Stack-Smoke allein prüft nicht jeden Befehl.

## 6. Erneuter fairer Performance-Vergleich

Beide Quellstände wurden zusätzlich im selben endgültigen Python-/FFmpeg-/Opus-
Image kalibriert. Der alte Code stammt aus `origin/main`, der neue aus dem
Optimierungsstand. Keine Anpassung an 73,35 GB, keine produktiven APIs.

| Kennzahl | Vorher | Optimiert | Art |
|---|---:|---:|---|
| Support-SELECTs, 20 × 130 Server | 2.600 | 20 | gemessene Funktionsaufrufe |
| Warme Schema-DDL, 50 Verbindungen | 950 | 0 | gemessene SQL-Tracezählung |
| Schema-CPU | 57,41 ms | 38,35 ms | einzelne lokale Mikroprobe |
| Support-CPU | 356,45 ms | 21,11 ms | einzelne lokale Mikroprobe |
| 128-kbit-Opus / 30 s | 476.188 B | 476.188 B | tatsächlicher Codec im Produktionsimage |
| Egress / 30 Tage | 58,459828 GB | 29,832005 GB | Modell |
| Externe HTTP-Requests / Tag | 178.700 | 49.550 | Modell |
| PostgreSQL-Statements / Tag | 9.979.472 | 2.850.893 | Modell |
| Kosten / 30 Tage ohne Volume/Status | 5,106978 USD | 3,675587 USD | Modell mit historischer CPU-/RAM-Rate |

Die modellierte Egress-Einsparung bleibt **48,9701 %**, etwa **1,431391 USD/30
Tage** bzw. **0,047713 USD/Tag**. Die geringe Abweichung von den vorigen 29,831 GB
stammt aus der erneuten Kalibrierung mit dem Produktionscodec und dem echten
Debian-nginx. Es gab keine Bitraten-/Qualitätseinstellung oder Audioabschaltung.
Der Decoder-/Codecstand unterscheidet sich vom älteren Hostlabor; eine subjektive
Hörgleichheit wurde nicht behauptet. Es werden beide Quellstände unter identischen
neuen Runtimes verglichen.

Echter Produktionsimage-nginx: 60 identische JSON-Antworten ergeben einschließlich
HTTP-Header/Chunks 502.920 → 175.467 B; Dekompression ist bytegleich. Kleine JSONs
und GIFs bleiben unkomprimiert. TCP/IP/TLS sind nicht mitgemessen. Private ETag-
Hitquoten, Dateisavededuplizierung und eingesparte Schemaarbeiten erhalten weiterhin
keine unbelegte zusätzliche Modellgutschrift. Leases, Rechte und Audio bleiben.

## 7. Tatsächliche Vorher-Metriken und Kostenkontrolle

Lesende Railway-Snapshots vor einem neuen Release:

- Hauptservice: CPU-Limit 1 vCPU, RAM-Limit 0,512 GB. Ein letzter 1-h-Snapshot
  meldete CPU-Mittel 0,6297, RAM-Mittel 0,4903 GB, RAM-Maximum 0,512 GB.
- Status: früherer 1-h-Snapshot CPU-Mittel 0,000442 und RAM-Mittel 0,04449 GB.
  Eine zusätzliche Abfrage bestätigt aktuell 1 vCPU und 0,512 GB als Statuslimits.
- Ein HTTP-Snapshot im Review enthielt 1.015 Requests/1 h, darunter 56 mit 5xx.
  Ein später begrenzter aktueller Logausschnitt enthielt keine 5xx; daraus folgt
  keine nachgewiesene Behebung und keine vollständige historische Attribution.
- NETWORK_TX_GB und NETWORK_RX_GB sind als Current/Mean/Min/Max/Samplecount
  auslesbar. Der MCP-Summary liefert hier keine verifizierte Fenstersumme oder
  eindeutige Rate-/Bucketsemantik. Deshalb wird daraus kein erfundener gemessener
  MB/h-Wert oder abgerechneter Egress-Kostenbetrag berechnet.
- Produktive Voice-Zähler, DB-Statementzahlen, Worker-Neustarts und aktuelle
  abgerechnete Kosten je Service wurden nicht separat ausgelesen. Es wurden keine
  DB-Statistik-Erweiterungen oder zusätzliche Telemetriedienste eingerichtet.

Die jüngere CPU-/RAM-Stichprobe ist deutlich höher als die historische 34-Tage-
Mittelrate des Modells. **3,676 USD/Monat ist deshalb keine belastbare aktuelle
Railway-Rechnungsprognose.** Auch die lokalen 237,6 MiB dürfen nicht als gemessene
RAM-Ersparnis gegenüber dem produktiven 0,4903-GB-Snapshot verkauft werden.
Produktive Einsparung nach dem Release: noch nicht gemessen, kein Deployment.

Nach Freigabe mindestens vergleichbare 24–72 h beobachten: feste Zeitfenster,
aktive Server-/Dashboard-/Voice-Nutzung, Egress-Zählersummen mit dokumentierter
Metersemantik, CPU-/RAM-Zeitreihen, Neustarts, HTTP-Fehler und Voice-/DB-Aktivität.
Zählerresets differenzieren, Ingress und Loopback nicht nochmals als Egress zählen.
Keine Nutzer-IDs, IPs, Inhalte oder Secrets als Metriklabels.

Preise: Egress 0,05 USD/GB; RAM 10 USD/GB-Monat; CPU 20 USD/vCPU-Monat;
Volume 0,15 USD/GB-Monat; 43.200 Minuten/30 Tage, dezimale GB. Bei positiver
vergleichbarer Vorhermenge: `100 × (1 − Nachher/Vorher)`. Tageskosten aus demselben
Fenster ableiten und ×30 nur als Prognose ausweisen. Die zwei 500-MB-Volumes wären
bei ganztägig voller Monatszuordnung zusammen 0,15 USD/Monat nach diesem Preis;
abgerechnete Nutzung separat prüfen. Statuskosten nicht in Hauptserviceersparnis
hineinrechnen.

## 8. Git, Freigabe und Rückweg

`origin/main` wurde erneut gefetcht und blieb `03af2b17`. Der Arbeitsbranch ist
`perf/railway-optimization`; vorhandene Änderungen wurden erhalten. Main und der
andere bestehende Worktree sind unverändert. Vor dem Commit wird das komplette
Tester-Archiv mit `tools/freeze_history.py` ergänzt.

Lokale Backups:

- `backup/before-railway-optimization` → `03af2b17`;
- `backup/origin-main-before-release-20261024-133945` → `03af2b17`;
- `backup/railway-main-20261024-03af2b17` → tatsächlich laufender Hauptcommit;
- `backup/railway-status-20261024-01a09316` → tatsächlich laufender Statuscommit.

Der endgültige Release ist der diese Dateien enthaltende lokale Commit; seine
vollständige ID wird in der Abschlussnachricht genannt und ist über
`git rev-parse perf/railway-optimization` überprüfbar. Der Bericht kann nicht
seinen eigenen erst durch den Commit entstehenden Hash enthalten.

Vor späterer Ausführung erneut aktuelle main-/Produktivstände und ausstehende
Änderungen prüfen. Bei unverändertem Ausgangsstand nach ausdrücklicher Freigabe
nur den genannten geprüften Commit ohne Force-Push übernehmen. Ein neuer sauberer
Integrations-Worktree erhält fremde lokale Änderungen. Automatische Deployments
beobachten; kein zusätzliches manuelles Deployment starten. Build, Prestartbackup,
Health und beide Services bis SUCCESS überwachen. Der freigegebene Code führt
keinen destruktiven Datenformatwechsel aus.

Rollback: betroffenen Service und Fehlerzeit dokumentieren, bereinigte Logs
sichern, Schema-/Datenkompatibilität prüfen und nach Freigabe den oben verifizierten
vorherigen Code beziehungsweise das erfolgreiche Deployment wählen. Alternativ
nachvollziehbaren Git-Revert erstellen; nicht beide Wege gleichzeitig und keine
fremden Commits zurücksetzen. **Datenbanken, Volumes und Secrets niemals automatisch
auf einen alten Snapshot zurückrollen.** Neu entstandene Daten bleiben erhalten.
Fehlgeschlagene Integritäts-/Backup-/Berechtigungsprüfungen sperren den Rollout.

Alle aktuellen Nachweise stehen unter `analysis/railway_release/`; die historischen
Analyse- und Optimierungsartefakte bleiben unverändert. Raw-Logs sind lokal und
ignoriert. Testlog-Prüfsummen, Paketstände und Quellhashes machen die Überprüfung
nachvollziehbar, ohne Produktionsdaten zu speichern.

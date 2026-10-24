# CloudTIX – endgültige Release-Freigabeübersicht

Stand: 24.10.2026. **Nutzerfreigabe erteilt und Release `0b6cf1c5` auf
`origin/main` bestätigt.** Kein manuelles Deployment. Railway-Haupt- und
Statusservice sind beim aktuellen Nachcheck offline; laut Nutzer fehlt Guthaben.
Die folgende Prüfmatrix dokumentiert den Freigabestand vor diesem Push.
PC-Host v6 ergänzt den lokalen Betrieb; produktive Einsparungen bleiben ungeprüft.

**Empfehlung:** Der freigegebene Code ist auf GitHub; während des lokalen PC-Betriebs
keine zweite Instanz desselben Discord-Tokens auf Railway starten. Es gibt keinen aktuell fehlgeschlagenen lokalen
Sicherheits- oder Funktionstest. Echte Discord-/OAuth-/Voice-E2E und produktive
Einsparungen sind ausdrücklich noch nicht bestätigt. Diese Einschränkung gehört
zur Freigabeentscheidung; es wird kein Testbot mit Produktionstoken gestartet.

Der Kandidat ist der diese Übersicht enthaltende Commit auf
`perf/railway-optimization`; vollständiger Hash: `git rev-parse
perf/railway-optimization`, zusätzlich in der Abschlussnachricht. Code-, Paket-,
Image- und Testlog-Fingerprints: `analysis/railway_release/release-checks.json`.
Ein Commit kann seinen eigenen Hash nicht in seinem Dateiinhalt festschreiben.

## Gates

| Gate | Status | Beleg / Grenze |
|---|---|---|
| Railway-MCP aktuell aufrufbar | **BESTANDEN** | Echte Projekt-, Service-, Deployment-, Config-, Metrik- und Logantworten |
| Richtiges Projekt | **BESTANDEN** | Nutzer bestätigt `96ce3c3a-7849-4baf-90b1-0e46f0af8d34`; alte cc07-ID ist unberechtigt |
| Production-Environment | **BESTANDEN** | `28bd9b17-7cd6-4011-af9f-7ad642df7ed6` |
| Hauptservice | **BESTANDEN** | `03af2b1792e65ba0fe1d6d22e86c1be6822d70c0`, SUCCESS, 1/1 online, `/health` 200 und bot_ready |
| Statusservice | **BESTANDEN** | `01a09316eeef111fc5e781950c1226c84cc8e092`, SUCCESS, 1/1 online, `/health` 200 |
| Unveränderter main-Ausgangspunkt | **BESTANDEN** | Erneuter Fetch weiterhin `03af2b17`; keine fremden Commits überschrieben |
| Git-Rückweg | **BESTANDEN** | Backups des Ausgangsstands sowie beider tatsächlich laufenden Commits |
| Haupt-Docker-Build | **BESTANDEN** | Python 3.11.17, Node 24.22.1, gemeinsamer installierter Paketstand geprüft, pip check grün |
| Status-Docker-Build | **BESTANDEN** | Eigener `statusbot/Dockerfile`; eigenes kleines Image, kein zweiter Hauptbot |
| Kompletter Next.js-Produktionsbuild | **BESTANDEN** | Node 24.22.1, npm ci, Kompilierung/Typprüfung/Lint |
| Bot-Testprogramme | **BESTANDEN** | Alle 197, davon zwei gezielt nach korrigierten Quelltextprüfungen wiederholt |
| Dashboard-/Auth-/RP-Tests | **BESTANDEN** | 115 Tests, einschließlich echtem NextAuth-Handler mit lokalen OAuth-Mockantworten |
| Cogs/Commands ohne Live-Login | **BESTANDEN** | 171 Cogs, 549 Prefix-/74 App-Einträge, 0 Ladefehler |
| Neue Logfehler-Regressionen | **BESTANDEN** | 8 neue Fälle; zusammen mit Recovery/Host 21 Tests + 16 Untertests |
| TLS-PostgreSQL | **BESTANDEN** | 122 Tests im Produktionsinterpreter, echte isolierte Datenbank |
| Vollständiges lokales Stack-Staging | **BESTANDEN** | Reale Startbefehle, API, Next, nginx, synthetische TLS-PostgreSQL-Daten |
| Konfiguration/Invalidierung/Servertrennung | **BESTANDEN** | Sprach-/Präfixwechsel und getrennte Serverwerte über reale API |
| Prozess-Recovery und Daten | **BESTANDEN** | Botprozess erzwungen beendet; zwei verifizierte Backups, Werte erhalten |
| Website während Recovery | **BESTANDEN** | Next/nginx-PIDs unverändert, zehn HTTP-200-Proben |
| Geordneter Shutdown | **BESTANDEN** | Hauptcontainer Exit 0, kein OOM |
| Private API | **BESTANDEN** | Ohne Sitzung 401; Rechte-/ETag-Regressionen bleiben aktiv |
| nginx/Assets/Voice-Messpfade | **BESTANDEN** | Tatsächlicher Image-nginx komprimiert korrekt; GIFs unverändert; Opus und Voice-Zähler getestet |
| Erneute implementierte Traffic-Projektion | **BESTANDEN** | 48,9701 % weniger Modell-Egress bei gleichem Workload |
| Secrets/versehentliche Dateien | **BESTANDEN nach manueller Review** | Wertfreier Scan, nur erklärte synthetische URI-Fixtures; keine echten ENV-/Schlüssel-/DB-Dateien |
| Push-Freigabe | **ERTEILT / PUSH BESTÄTIGT** | Nutzerauftrag; `origin/main` = `0b6cf1c5` zum Pushzeitpunkt; Railway bleibt offline |
| Echte Discord-Gateway-/Slash-/Voice-Aktionen | **NICHT GEPRÜFT** | Lokale Objekte, WebSocket-/Codec- und Handlerprüfungen ersetzen kein echtes Testserver-E2E |
| Echtes Discord-OAuth mit Testkonto | **NICHT GEPRÜFT** | Lokale OAuth-Erfolgs-/Fehler-/Owner-Fixtures geprüft, kein echter Login |
| Native Windows-/WSL-Matrix und zusätzliche Python-3.13-CI | **NICHT ERNEUT GEPRÜFT** | Keine neue EXE; Produktionspython 3.11 tatsächlich geprüft |
| Aktuelle produktive DB-Integritätsabfrage | **NICHT GEPRÜFT** | Keine Produktionsdatenbankverbindung aus dieser Testumgebung |
| Tatsächliche Ersparnis nach Deploy | **NICHT GEPRÜFT** | Noch kein Deployment und kein vergleichbarer Nachherzeitraum |

## Fehler und Reparaturen

- **Historisch FEHLGESCHLAGEN, aktuell nicht reproduzierbar:** MCP Unknown tool.
  Aktuelle Namen und Parameter stammen aus dem tatsächlichen Toolkatalog. Die
  alte Projekt-ID fehlte dem Konto; das vom Nutzer bestätigte richtige Projekt
  ist vollständig lesbar. Keine Codeänderung als MCP-Reparatur ausgegeben.
- **FEHLGESCHLAGEN und BEHOBEN:** Drei serverbezogene DM-Listener griffen auf
  `guild.id` ohne Guild zu. Sie ignorieren private Nachrichten vor dem DB-Zugriff.
  Servermoderation und andere private Befehle bleiben erhalten.
- **FEHLGESCHLAGEN und BEHOBEN:** Components-V2-Aktivitätsnachrichten wurden beim
  Abschluss mit klassischen Embeds überschrieben. Ergebnisse bleiben jetzt V2,
  ohne Inhalte/Ergebnisrollen/Referenzen zu verlieren.
- **Lokale Harness-Probleme BEHOBEN:** VFS-Laufwerk bei unnötigen alten Images/
  vielen schweren Layerkopien voll; neue App-Assemblierung und gezielte Entfernung
  nur eigener Testartefakte. Debian-nginx benötigt zusätzlich beschreibbares
  `/var/lib/nginx` im nicht privilegierten Unix-Mock. Next benennt seinen Prozess
  um; die Prozesskontrolle erkennt `next-server` jetzt korrekt. Ein Host-Sandbox-
  Test wurde abgebrochen und in der korrekten isolierten Containerumgebung wiederholt.

Node 18 ist EOL. Node 24 LTS ist mit der tatsächlichen Anwendung geprüft. Die
Constraints sichern die getesteten Paketversionen, npm ci den JavaScript-Lockfile.
Der Release-TOML bereitet `/health` mit 300 Sekunden Timeout vor. Keine dieser
Quelländerungen ist schon eine produktive Railway-Konfigurationsänderung.

## Performance und verbleibende Unsicherheit

| Kennzahl | Vorher | Release |
|---|---:|---:|
| Egress / 30 Tage, Modell im gleichen Produktionsruntime-Labor | 58,459828 GB | 29,832005 GB |
| Externe HTTP-Requests / Tag, Modell | 178.700 | 49.550 |
| PostgreSQL-Statements / Tag, Modell | 9.979.472 | 2.850.893 |
| Kosten ohne Volume/Status / 30 Tage, historischer CPU-/RAM-Ansatz | 5,106978 USD | 3,675587 USD |
| Support-SELECTs, tatsächlich 20 × 130 Server | 2.600 | 20 |
| Warme Schema-DDL, tatsächlich 50 Verbindungen | 950 | 0 |
| Opus-Bytes / 30 s bei unveränderten 128 kbit/s | 476.188 B | 476.188 B |

Keine subjektive Audioqualitätsgleichheit oder globale CPU-/RAM-Ersparnis aus
einer Mikroprobe abgeleitet. Keine günstigeren Modellwerte durch abgeschaltete
Module, verzögerte Leases, veraltete Rechte oder niedrigere Audiobitrate.

Die echte jüngere 1-h-Baseline liegt mit rund 0,6297 vCPU und 0,4903 GB RAM nahe
dem 0,512-GB-Limit. Die kurze lokale Stagingprobe mit synthetischen Daten ist
kein repräsentativer Gegenvergleich. Die Modellkosten von 3,676 USD sind keine
zugesagte aktuelle Railway-Rechnung. NETWORK_TX_GB-Summaries haben keine hier
verifizierte Stundensummen-Semantik; keine erfundenen MB/h oder Kosten daraus.

Nach einem späteren Deploy vergleichbare 24–72 h erfassen: Egress mit sauberer
Meterdefinition, CPU/RAM, Fehler/Restarts, aktive Dashboard- und Voice-Zeit sowie
vorhandene DB-/Voice-Zähler. Keine zusätzliche Logflut oder personenbezogenen
Labels. Öffentliche HTTP-Zählungen dürfen nicht mit internen Proxyhops doppelt
gerechnet werden. Abgerechnete Kosten und Hochrechnungen getrennt ausweisen.

## Rückweg und sichere Ausführung nach Freigabe

Lokale Rückweg-Branches:

- `backup/before-railway-optimization` → `03af2b17`;
- `backup/origin-main-before-release-20261024-133945` → `03af2b17`;
- `backup/railway-main-20261024-03af2b17` → laufender Hauptcommit;
- `backup/railway-status-20261024-01a09316` → laufender Statuscommit.

Vor dem Push main und beide Produktivcommits erneut lesen, Diff und ausstehende
Railway-Änderungen prüfen. Bei Abweichung nicht ungeprüft weitermachen. Nach
ausdrücklicher Freigabe nur den genannten Kandidaten ohne Force-Push übernehmen,
GitHub-Autodeploy abwarten und keinen zweiten manuellen Deploy starten.

Bei kritischer Regression betroffenen Service identifizieren, Logs bereinigt
sichern und nach Kompatibilitätsprüfung zum vorherigen nachweislich funktionierenden
Code/Deployment zurückkehren. Kein gleichzeitiger Revert und Redeploy, kein
Zurücksetzen fremder Commits. **Keine produktive Datenbank, Volumes oder Secrets
automatisch zurücksetzen; neu geschriebene Daten bleiben erhalten.**

Live-E2E würde einen separaten Discord-Testbot, Testserver und Test-OAuth benötigen.
Vor deren Einrichtung oder neuen kostenpflichtigen Services ist eine zusätzliche
Freigabe nötig. Diese Arbeit erstellt und verwendet solche Zugänge nicht.

Details und Reproduktion: [RAILWAY_DEPLOYMENT_REPORT.md](RAILWAY_DEPLOYMENT_REPORT.md),
[tools/release_check/README.md](tools/release_check/README.md).

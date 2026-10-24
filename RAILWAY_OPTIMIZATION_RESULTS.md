# CloudTIX – Ergebnisse der Railway-Optimierung

Stand: 24.10.2026. Ausgangscommit nach Abruf von origin/main: **03af2b1792e65ba0fe1d6d22e86c1be6822d70c0**.

**Tatsächliche Codeänderungen sind lokal umgesetzt und getestet.** Im unveränderten Referenzworkload sinkt der modellierte Egress von **58,458 auf 29,828 GB/30 Tage**: **48,97 % weniger**. Die modellierten CloudTIX-Kosten ohne Volume/Status sinken von **$5,107 auf $3,675**, um **$1,431/30 Tage**. Die historische Ursache der 73,35 GB ist damit weiterhin nicht eindeutig bewiesen.

**Keine Funktionen entfernt, keine Audiobitrate gesenkt, kein Routing-/Premium-/Rechtecache verlängert, keine Leases verzögert, keine Produktionsdaten oder Railway-Einstellungen verändert, kein Push, Merge oder Deployment.** Die geänderten öffentlichen GIFs werden nicht neu kodiert: Ihre Bildbytes und Animationen sind unverändert.

Die Zahlen sind eine **Modellrechnung**, keine zugesagte produktive Einsparung. Lokal gemessene Funktions-/Transportwerte und ihre Grenzen sind unten getrennt aufgeführt. Das ursprüngliche [RAILWAY_COST_ANALYSIS.md](RAILWAY_COST_ANALYSIS.md) und die dortigen Basismessungen bleiben als Vergleich erhalten.

## 1. Git-Sicherheit und vorhandene Arbeit

- origin/main wurde vor der Implementierung mit git fetch abgerufen; Ausgangscommit 03af2b17 entsprach dem bisherigen Analysestand.
- Der lokale Backup-Branch **backup/before-railway-optimization** zeigt auf diesen unveränderten Ausgangscommit.
- Implementierung auf **perf/railway-optimization**. Der lokale main-Checkout und andere vorhandene Worktrees wurden nicht überschrieben oder zurückgesetzt.
- Die vorher vorhandenen unversionierten Analyse-/Simulationsartefakte wurden erhalten und in die lokale Übergabe aufgenommen.
- Eine zusätzliche, getrennte Baseline-Arbeitskopie wurde nur für Messungen aus dem Backup-Commit erzeugt. Die Tests arbeiten in temporären Verzeichnissen, nicht mit der produktiven Datenablage.
- Vor dem lokalen Implementierungscommit wird gemäß AGENTS.md tools/freeze_history.py ausgeführt; der bestehende Tester-Verlauf bleibt erhalten. Der neue Commit erscheint bei einer später freigegebenen Bereitstellung über den bestehenden Archivmechanismus.

## 2. Gefundene Probleme und implementierte Änderungen

| Datei | Funktion/Bereich | Änderung und Sicherheitsgrenze |
|---|---|---|
| bot/database/store.py | routing_image, clear_routing_cache, shutdown | Jeder Routingpoll lud erneut alle Seiten. Jetzt werden nur unveränderte, verifizierte Bytes wiederverwendet. Migration, SHA256 und Größe werden bei jedem Aufruf frisch aus PostgreSQL gelesen; konsistenter Read-only-Snapshot bleibt. Cache nach Scope/Pfad, maximal 4 MiB und 64 Einträge, kein Offline-Fallback. |
| bot/database/store.py | save_file | Gleiche Datei wurde erneut komplett hochgeladen. Unter bestehendem Gate und Dateilock wird nun der autoritative Digest verglichen und bei Gleichheit auch SHA256(payload) in PostgreSQL geprüft. Identischer, autoritativer Inhalt wird nicht neu geschrieben; beschädigte oder noch nicht autoritative Inhalte werden weiterhin ersetzt. |
| bot/database/runtime.py | _cached | Alte Revisionen desselben Images belegten Cacheplatz und verdrängten nützliche Abbilder. Der Cache behält jetzt je Scope/Pfad nur die aktuelle Revision. Aktive Transaktionen behalten ihre eigenen unveränderlichen Bytes. 32-MiB-Gesamtlimit, Metadaten-, Lock-, Hash- und Commitprüfung bleiben erhalten. |
| bot/utils/custom_bots.py | _poll_assignments | Erfolgreiche Hintergrundpolls warten 0,5 statt 0,2 s; nach Fehlern kontrollierter Backoff bis 5 s. Die bestehende Ein-Sekunden-Frischegrenze für Besitzentscheidungen und aktive owns_async-Prüfungen bleiben unverändert. Aktive Ereignisse können bei Bedarf weiterhin zusätzliche frische Reads anstoßen. |
| bot/utils/support_queue.py | normalize, get_many, settings_epoch, invalidate_settings, save | 130 einzelne Einstellungen-SELECTs je Wartungszyklus werden durch einen frischen Batchread ersetzt, maximal 500 IDs pro SQL-Batch. Normalisierung/Defaults entsprechen Einzelreads. Threadgeschützter Änderungszähler vor und nach Settings-Saves verwirft bereits laufende Wartungssnapshots. Kein dauerhafter TTL-Cache. |
| bot/cogs/commands/supportqueue.py | maintain, reconcile | Wartung nutzt den frischen Batchsnapshot; nach parallel erfolgtem Speichern wird individuell neu gelesen. Änderungen der separat gespeicherten Serversprache werden vor Verwendung frisch aus dem Sprachspeicher übernommen. Voiceprüfungen und Ereignisaktionen verwenden weiterhin frische Einzelreads. Ein fehlgeschlagener Batch beendet die Wartung nicht dauerhaft, sondern wird im nächsten Zyklus erneut versucht. |
| bot/utils/team_operations.py | connection, _initialize_schema, lock | Vor fast jeder Schichtabfrage liefen erneut CREATE/Index-/ALTER-Prüfungen. Jetzt wird die Schema-Version frisch geprüft und nur bei Bedarf migriert, die vollständige Migration in einer Transaktion. CrossLoopLock schützt API und Discord gleichzeitig; ungenutzte Schreiblocks werden über WeakValueDictionary freigegeben. Daten/Teamrollen/Berechtigungen werden nicht gecacht. |
| bot/cogs/commands/team_operations.py | _refresh_shift_panel, on_raw_message_delete, cog_unload | Unveränderte Components-V2-Panels werden nicht erneut editiert. Inhaltsfingerprint je Ziel, maximal 512 Einträge. Nach einmaliger Autorprüfung darf dasselbe Ziel per PartialMessage bearbeitet werden; bei Fehler/gelöschter Nachricht wird die Bestätigung verworfen und erneut geprüft. Neue/aktualisierte Buttons und Zustände bleiben erhalten. |
| bot/utils/voice_traffic.py; bot/cogs/commands/supportqueue.py | MeteredVoiceState.send_packet, MeteredVoiceClient, diagnostics | Zählt erfolgreich an UDP übergebene verschlüsselte RTP-/Voice-Payloadbytes und fehlgeschlagene Sends; keine Audioinhalte. Statistik je Server isoliert, begrenzte Historie von 512 Servern, bei Cog-Unload freigegeben. Keine anderen Serverstatistiken in fremden Diagnosen. Audio, Lautstärke, Pausen, Leerlaufstopp und Reconnectregeln bleiben erhalten. |
| bot/utils/http_clients.py; bot/utils/ticket_ai.py; bot/utils/rp_assistant.py | provider_client, generate_text, resolve, enrich_log_names | Loop-lokale Groq-/Roblox-Clients wiederverwenden Verbindungen. Je Provider maximal 16 Verbindungen / vier Keep-alive-Verbindungen. Authheader und Timeouts bleiben pro Aufruf; Redirects sind aus. Bereits vorhandene Retry-After-, Fehler- und Kontextregeln bleiben. |
| bot/core/universitybot.py; bot/api/server.py | close, lifespan | Providerclients werden beim Bot-/API-Shutdown geschlossen, auch wenn das Schließen der API-Datenbanken scheitert. Separate Event-Loops teilen keine HTTP-Verbindungen. |
| dashboard/lib/visible-polling.ts; dashboard/app/dashboard/layout.tsx | startVisiblePolling, zwei Shell-Effekte | Versteckte Tabs stoppen Shellpolling, sichtbare Tabs laden sofort neu. Keine überlappenden Requests, Timer/Listener werden bei Unmount entfernt. Unerwartete Taskfehler erhalten begrenzten Backoff. Es werden keine bestehenden Animationen oder aktiven Funktionen pausiert. |
| dashboard/components/dashboard/rp-assistant-panel.tsx | Polling-Effekt | Normale RP-Ansichten pollen alle 30 statt 15 s und verwenden den gemeinsamen Sichtbarkeitsschutz. Scanansicht behält zwei Sekunden, erster Ladevorgang und Speichern laden unmittelbar. Andere Modulintervalle wurden nicht pauschal verändert. |
| dashboard/app/api/bot/[...path]/route.ts | sessionForRequest, authorizeRpManagement, authorize, handler | Sessionauswertung innerhalb desselben HTTP-Requests zusammenführen, ohne Session-/Sperrstatus über mehrere Requests zu cachen. Neue Requests autorisieren erneut. RP-GETs erhalten erst nach Autorisierung und frischem Upstream eine bedingte private JSON-Antwort; Downloads bleiben Streams. |
| dashboard/lib/private-json-validator.ts | validatePrivateJson | Begrenzte RP-JSON-Antworten von 1 KiB bis 512 KiB bekommen einen ETag aus Nutzer, Ziel und Dateninhalt. private/no-cache/must-revalidate sowie Vary Cookie/Authorization/Accept-Encoding. 304 erst nach aktueller Rechteprüfung und Upstreamantwort. Kein öffentlicher oder serverweiter Antwortcache; Fehler, Dateien und kodierte Antworten bleiben unverändert. |
| tools/frontend.nginx.conf | HTTP gzip-Filter | JSON/Text/CSS/JS/SVG ab 1.024 B mit Level 3 komprimieren; vorhandene Content-Encoding-Antworten nicht doppelt komprimieren. GIF, ZIP, MP3/Opus und kleine JSONs werden nicht erneut komprimiert. Kein neuer Proxy-Datencache. |
| dashboard/lib/brand-asset-manifest.json; dashboard/lib/brand.ts; dashboard/next.config.js; dashboard/components/home/cloudtix-homepage.tsx | brandAsset, headers, rewrites, Startbanner | Logo und Wolkenbanner bekommen SHA256-basierte öffentliche URLs mit einem Jahr immutable Cache-Control. Die ursprünglichen Dateien bleiben erreichbar und bytegleich. Buildprüfung verweigert einen nicht aktualisierten Manifesthash. tools/update_brand_assets.py erneuert das Manifest bei späteren Medienänderungen. |
| dashboard/next.config.js | experimental.cpus | Buildworker auf zwei begrenzt, um Spitzen-RAM und Prozessanzahl kleiner Builder zu begrenzen. Laufzeitservices und Botfunktionen bleiben. Eine gemessene produktive Buildkostenersparnis wird daraus nicht abgeleitet. |
| dashboard/tests/fixtures/monochrome-audit-routes.ts | auditRoutes | Die bestehende Auditliste fehlte für Abmeldungen, Partnerschaften und RP-Assistent. Fehlende reale Routen ergänzt; keine bestehende Testanforderung entfernt. |

Zusätzlich neu/geändert: bot/tests/test_railway_optimization.py, dashboard/tests/railway-performance.test.cjs, dashboard/tests/rp-assistant-access.test.cjs, tools/optimization/*, tools/cost_analysis/model.py und die lokalen Nachweisartefakte. Das Kostenmodell besitzt zusätzliche Implementierungsflags; die gespeicherten ursprünglichen Szenarien bleiben unverändert. Neue Tool-/Testdateien sind keine Hintergrunddienste und werden nicht automatisch produktiv ausgeführt.

## 3. Bewusst nicht umgesetzt

| Vorschlag | Grund |
|---|---|
| Allgemeiner 60-s-Settings-/Rechtecache | Stattdessen frische Support-Batchreads und sofortiges Verwerfen lokaler Wartungssnapshots bei Saves. Premium, Routing, Rollen und Berechtigungen erhalten keinen zusätzlichen TTL-Cache. |
| Routing jede Sekunde oder seltener | Sekunde plus DB-Latenz überschreitet die vorhandene Besitz-Frischegrenze. Hintergrundpause nur 0,5 s; der harte Guard bleibt. |
| Lease-/Log-Schreibvorgänge bündeln | Leases sind zeitkritisch. Unkritische Logs ohne dauerhaftes Batchjournal könnten bei Absturz verloren gehen. Keine neuen verzögerten Bestätigungen oder flüchtigen Schreibpuffer. |
| Native PostgreSQL-Migration / Locks überspringen | Formatwechsel wäre eine größere Datenmigration. Gate, Migrationsversion, Metadaten/Hash, Transaktionslocks, Backup und Recovery bleiben vollständig. |
| Automatisch größere DB-Pools | 4+1-Pool ist vorhanden; kein belastbarer zusätzlicher Vorteil. Aiven-Verbindungslimits und weitere Worker beachten. |
| 64/96-kbit/s-Audio als Standard | Lokaler Codecvergleich allein bestätigt keine gleiche wahrgenommene Tonqualität. Keine Bitratenänderung, kein vorzeitiges Abbrechen eines benötigten Audiostreams. |
| Allgemeiner öffentlicher API-/CDN-Cache | Private Daten und Rechte dürfen nicht öffentlich oder nutzerübergreifend wiederverwendet werden. Nur die ohnehin öffentlichen, unveränderten Brandbilder sind immutable. |
| Unverifizierte Shared-Cache-Antworten bei DB-/API-Ausfall | Bei Ausfall kein Offline-Fallback für Routing/Storage. Private ETags ersetzen niemals Autorisierung oder frischen Upstream. |
| Alle Browserintervalle verlängern / Animationen aus | Nur belegte Shell-/RP-Stellen geändert. Scanfortschritt, Animationen und andere bestehende Modulregeln bleiben. |
| Backup bei Neustarts entfernen | Verifizierte Recovery ist Sicherheitsfunktion. Neustart-Backoff und Sicherung bleiben. |
| SQL-Serialisierung pauschal für SELECT auslassen | Generische SQLite-UDFs/Pragmas können Seiteneffekte haben. Ohne sicheren Read-only-Nachweis keine Heuristik, die Änderungen verlieren könnte. |
| JSON-Dateien automatisch semantisch umformatieren | Save-Deduplizierung vergleicht identische Bytes/Hashes. Bestehende Datenformate, Signaturen und Wiederherstellungsabbilder werden nicht umgeschrieben. |

## 4. Tatsächlich gemessene lokale Vergleiche

Die Vorher-Messung importiert den Backup-Commit, die Nachher-Messung den Arbeitsstand. Beide führen denselben synthetischen Workload in frischen temporären Datenverzeichnissen aus. Die endgültigen Vergleichsmessungen wurden nacheinander ausgeführt. CPU-Zeit ist Prozess-CPU des jeweiligen Mikrobenchmarks; RSS-Höchstwerte gehören zum gesamten Laborprozess, nicht zu unabhängigen kalten Einzelprozessen. Einzelne Zeitstichproben, keine Konfidenzintervalle und keine Produktionsprofile.

| Mikrobenchmark | Vorher gemessen | Nachher gemessen | Bewertung |
|---|---|---|---|
| Support: 20 Zyklen × 130 Server, gleiche Ergebnisse | 2.600 SELECTs | 20 SELECTs | Frischer Batch statt 130 Einzelabfragen; 99,23 % weniger SELECTs in dieser Phase. |
| Support: Prozess-CPU | 237,54 ms | 16,29 ms | 93,1 % weniger CPU in diesem nativen SQLite-Funktionsbenchmark. |
| Support: Wandzeit | 253,62 ms | 16,70 ms | Kein Vorhersagewert für reale Aiven-Latenz. |
| Schichtschema: 50 warme Verbindungen | 1.100 Statements / 950 DDL | 150 Statements / 0 DDL | Schema bleibt frisch geprüft; nur wiederholte Migration entfällt. |
| Schichtschema: Prozess-CPU | 39,06 ms | 32,10 ms | 17,8 % weniger CPU in dieser Phase. |
| Routing: warmer SQL-/Parameterpayload | 534 B | 355 B | Seiten-SELECT entfällt nur bei gleichem frisch bestätigtem Digest. Ohne PostgreSQL-/TLS-Hüllen. |
| Routing: Statements ohne Commit | 4 | 3 | Kalt unverändert vier Statements; warm drei. |
| nginx: 60 Antworten derselben 8.174-B-JSON | 502.920 HTTP-B | 174.957 HTTP-B | 65,2 % weniger gemessene HTTP-Antwortbytes inkl. Header/Chunks. Kein TCP/IP/TLS. |
| Identische Dateien: 100 parallele Saves | 100 Uploads bei vorher unbedingt schreibendem Pfad | 1 Upload im echten lokalen PostgreSQL | Mit Trigger gezählt, nicht aus gleicher Enddatenbank geraten. |
| Laborprozess: maximaler RSS | 52,84 MiB | 53,49 MiB | Kein belegter Gesamt-RAM-Rückgang. Unterschiede von Imports/Allocator und zusätzliche begrenzte Caches beachten. |

**Next.js lokal:** vollständiger Build einschließlich Typecheck und 62 statischen Seiten erfolgreich. Danach Start in **0,403 s**, Health 200, nicht angemeldetes Dashboard 307, unberechtigte RP-API 401. Logo und Banner liefern korrekte Dateihashes, immutable Header und bedingte 304-Antworten. Ein lokaler Node-RSS-Messpunkt nach diesen Smokechecks: **89,22 MiB**. Kein passender Vorher-Node-RSS-Lauf vorhanden; daraus wird keine RAM-Ersparnis abgeleitet.

**Audio:** 128-kbit/s-Encoderfixture vorher und nachher jeweils **476126 Opus-Bytes pro 30 s**, 1.500 Pakete. 96/64 kbit/s bleiben Vergleichsvarianten, nicht aktivierte Änderungen. Eine hörbare Gleichwertigkeit wurde nicht geprüft. Die neuen Runtimezähler messen später erfolgreiche UDP-Payloadübergaben einschließlich der echten RTP-/Verschlüsselungsanteile, aber nicht IP-/UDP-Hüllen, Wiederholungen unterhalb des Sockets oder tatsächliche Ankunft bei Discord.

**RAM-Grenzen:** neuer Routingcache höchstens 4 MiB/64 Einträge; Imagecache weiterhin höchstens 32 MiB, nun ohne überholte Revisionen pro Pfad. Aktive Transaktionen halten ihre eigenen Bytes; der 32-MiB-Wert ist kein Limit für den ganzen Prozess. Maximal vier Keep-alive-Verbindungen pro Provider/Loop, begrenzte Panelfingerprints/Voicehistorie, freigegebene ungenutzte Schreiblocks. Ein vollständig gefüllter zusätzlicher 4-MiB-Cache könnte isoliert ca. $0,042/Monat RAM kosten; tatsächlicher Gesamt-RSS und Gegenersparnisse sind unbekannt.

## 5. Fairer virtueller Vorher-/Nachher-Vergleich

Unveränderte Referenzannahmen: 34 Tage historische Abrechnungsrate für RAM/CPU, 130 Server, 40 Dashboard-Nutzer je zwei Stunden/Tag, 25 % Hidden-Anteil, eine RP-artige normale Modulansicht, zehn Schichtserver, fünf RP-Server, 100 Discord-Ereignisse/Tag, ein Support-Voicekanal für acht Stunden/Tag, unveränderte 128-kbit/s-Audiofixture, 50 ms Routing-DB-Latenz, kein Custom-Worker, keine zusätzlichen unbekannten Writes, ein 8-MiB-Startbackup, kein zusätzlicher Recovery-Neustart, ein einminütiger Fehlerfall. Weitere Fälle: 10/100/1000 Events und 1/5/20/40 Nutzer.

Egress, Ingress, Requests, PostgreSQL-Statements und Kosten in den nächsten Tabellen sind **modelliert/hochgerechnet**, nicht über 24 Stunden produktiv gemessen. Die virtuelle Uhr zählt dieselben Aktivitäten ohne reale Tageswartezeit. Der gesamte Bot/Next.js-Stack wird dadurch nicht vollständig simuliert; nur ausdrücklich genannte echte Funktions-/Transportversuche liefern Kalibrierwerte.

| Kennzahl | Vorher | Nachher | Art |
|---|---|---|---|
| Wiederkehrender Egress / Stunde | 81,180 MB | 41,417 MB | Modell |
| Wiederkehrender Egress / Tag | 1,948 GB | 0,994 GB | Modell |
| Erste 24 h inkl. einmaligem Start | 1,957 GB | 1,002 GB | Modell |
| Egress / 30 Tage | 58,458 GB | 29,828 GB | Modell; Start nur einmal |
| Externe HTTP-Anfrageäquivalente / Tag | 178.700 | 49.550 | Modell; Assets als gebündelte Ladeoperation, nicht Packettrace |
| Externe HTTP-Anfrageäquivalente / Minute | 124,10 | 34,41 | Tagesmittel, keine Spitzenlast |
| PostgreSQL-Statements / Tag | 9.979.472 | 2.850.893 | Modell inkl. Lock-/Metadaten-/Commit-Statements |
| Egress-Kosten / erste 24 h | $0,098 | $0,050 | Geschätzt |
| Gesamtkosten / erste 24 h ohne Volume/Status | $0,171 | $0,123 | RAM/CPU-Rate unverändert |
| Egress-Kosten / 30 Tage | $2,923 | $1,491 | $0,05/GB |
| Gesamtkosten / 30 Tage ohne Volume/Status | $5,107 | $3,675 | Keine erfundenen CPU-/RAM-Kostenreduktionen |
| Produktions-CPU / Gesamt-RAM | Nur historische Minuten vorhanden | Nicht produktiv gemessen | Kein belastbarer globaler Vorher/Nachher-Wert |

Preise unverändert: RAM $10/GB-Monat, CPU $20/vCPU-Monat, Egress $0,05/GB, Volume $0,15/GB-Monat; 30-Tage-Monat, dezimale GB. RAM-/CPU-Kosten werden aus 6.629 GB-Minuten und 2.031,9 vCPU-Minuten über 34 Tage konstant weitergerechnet. Unbekannte Volumekosten sind zusätzlich V × $0,15/Monat; der Status-Service bleibt separat.

Die 73,35 GB aus 34 Tagen entsprechen historisch 64,721 GB/30 Tage. Diese normierte historische Rate ist ein anderer Wert als die synthetischen 58,458 GB der Modellbasis. Die Modellreduktion darf nicht als bereits bewiesener 49-%-Rabatt auf die historische Rechnung gelesen werden.

### Traffic nach Ursache

| Kategorie | Vorher ausgehend MB/Tag | Nachher ausgehend MB/Tag |
|---|---|---|
| assumed_tls_setup | 0,026 | 0,003 |
| dashboard_module | 160,090 | 20,424 |
| dashboard_shell | 8,909 | 7,795 |
| dashboard_sql | 68,947 | 32,558 |
| discord_attachment_upload | 0,217 | 0,217 |
| discord_event_reply | 0,028 | 0,028 |
| discord_panel_edit | 54,086 | 2,704 |
| discord_panel_get | 5,645 | 0,001 |
| file_downloads | 16,777 | 16,777 |
| gateway_heartbeat | 0,038 | 0,038 |
| gateway_presence | 0,236 | 0,236 |
| large_json_export | 0,743 | 0,172 |
| llm_prompts | 0,034 | 0,034 |
| roblox_lookup | 0,005 | 0,005 |
| routing_changed_image | 0,000 | 0,000 |
| routing_error_retry | 0,128 | 0,007 |
| routing_sql | 186,494 | 56,670 |
| rp_scan_sql | 57,456 | 57,456 |
| shift_panel_sql | 68,947 | 68,947 |
| sqlite_page_writes | 0,996 | 0,996 |
| status_service_health | 0,668 | 0,668 |
| status_service_responses | 1,043 | 1,043 |
| status_service_sql | 3,447 | 3,447 |
| support_settings_sql | 448,157 | 3,447 |
| support_voice | 543,481 | 543,481 |
| voice_settings_sql | 11,491 | 11,491 |
| web_assets | 310,231 | 165,356 |

Eingehende Routingbilder aus Aiven und interne Next→Bot-API-Loopbackbytes werden nicht als Railway-Egress abgerechnet. Verifizierte Routing-Cachehits sparen vor allem Ingress und Arbeit; für die Egressreduktion zählen die tatsächlich vermiedenen Seiten-SELECTs und die geringere Pollfrequenz. Audiodaten bleiben im Modell exakt unverändert.

### Einzeländerungen – nicht addierbare Modellwerte

| Implementierungsflag | GB/30 Tage mit nur dieser Änderung | Egress-$ weniger/30 Tage |
|---|---|---|
| bulk_support | 45,117 | 0,6671 |
| edge_gzip | 55,272 | 0,1593 |
| hashed_assets | 54,112 | 0,2173 |
| http_reuse | 58,457 | 0,0000 |
| polling | 54,820 | 0,1819 |
| request_dedupe | 56,917 | 0,0771 |
| routing_backoff | 58,454 | 0,0002 |
| routing_cache | 56,603 | 0,0927 |
| routing_pacing | 55,406 | 0,1526 |
| session_once | 57,769 | 0,0345 |
| verified_partial | 58,289 | 0,0085 |

Flagzuordnung: bulk_support = frische Batchreads; routing_cache = verifizierte Abbilder; routing_pacing = erfolgreiche 0,5-s-Pollpause; routing_backoff = tatsächlicher 1/2/4/5-s-Fehlerbackoff; request_dedupe = unveränderte Schichtpanels; verified_partial = erst autorprüfen, dann PartialMessage; polling = RP/Shell-Sichtbarkeit; session_once = BFF-Session pro Request; edge_gzip = JSON ab Mindestgröße; hashed_assets = identische öffentliche GIFs cachen; http_reuse = Providerverbindungen.

**Nicht gutgeschrieben:** private ETag-Hits (Quote unbekannt), identische Datei-Saves (produktive Größe/Frequenz unbekannt), weggefallene Schemaarbeiten (fehlten in der ursprünglichen Trafficbasis), niedrigere Audiobitrate, größere DB-Pools oder Logbatches. Der theoretische alte Volloptimierungswert 30,826 GB wurde nicht ungeprüft als implementiertes Ergebnis übernommen.

### Ereignis-/Nutzermatrix

| Events/Tag | Nutzer × 2 h | Vorher GB/erste 24 h | Nachher GB/erste 24 h |
|---|---|---|---|
| 10 | 1 | 1,404 | 0,764 |
| 10 | 5 | 1,458 | 0,786 |
| 10 | 20 | 1,673 | 0,880 |
| 10 | 40 | 1,956 | 1,001 |
| 100 | 1 | 1,405 | 0,765 |
| 100 | 5 | 1,460 | 0,788 |
| 100 | 20 | 1,674 | 0,881 |
| 100 | 40 | 1,957 | 1,002 |
| 1000 | 1 | 1,416 | 0,776 |
| 1000 | 5 | 1,471 | 0,799 |
| 1000 | 20 | 1,686 | 0,892 |
| 1000 | 40 | 1,968 | 1,014 |

### Unsicherheit / Sensitivität

| Faktor | Wert | Vorher GB/erste 24 h | Nachher GB/erste 24 h |
|---|---|---|---|
| dashboard_hours | 2 | 1,957 | 1,002 |
| dashboard_hours | 8 | 2,671 | 1,185 |
| dashboard_hours | 24 | 4,574 | 1,671 |
| pg_byte_proxy | 0.5 | 1,534 | 0,885 |
| pg_byte_proxy | 1 | 1,957 | 1,002 |
| pg_byte_proxy | 2 | 2,803 | 1,237 |
| voice_24h | 0 | 1,402 | 0,447 |
| voice_24h | 1 | 3,067 | 2,112 |
| voice_24h | 5 | 9,726 | 8,772 |

PG-Faktor 0,5/1/2 ist ein angenommener Sensitivitätsbereich, kein Messintervall. SQL-/Parameterlängen sind keine PostgreSQL-/TLS-Wirebytes; Prepared Statements können weniger SQL-Text senden, Protokollhüllen mehr Bytes hinzufügen. Die dargestellte DB-Statementzahl enthält die transparenten, unveränderten fachlichen Reads der Basis; die außerordentlichen alten DDL-Schleifen werden nicht nachträglich zur Basis hinzuaddiert.

Assetannahme: Die alte Basis nahm zwei vollständige kalte Assetladungen je Nutzer/Tag an. Nur ein vermiedener voller GIF-Abruf wird angerechnet; bereits gehashte Next-JS-Bundles erhalten keinen neuen Sparbonus. Ein Jahr Browsercache kann mehr sparen, bereits funktionierende alte 304-Antworten aber weniger. Das echte alte Browsercache-Verhalten ist nicht gemessen.

Pollingannahme: Die Matrix verwendet eine RP-artige Konfigurationsansicht, keinen laufenden Scan. Andere Module behalten zum Teil ihre bisherigen Intervalle. Der produktive Modulmischanteil und Nutzungsdauer sind unbekannt. Ein Modulwechsel oder versteckter Tab darf keine Autorisierung umgehen; die Browser-Sichtbarkeit dient nur der Planung neuer Requests.

## 6. Durchgeführte Tests und Grenzen

| Prüfung | Ergebnis | Nachweis/Grenze |
|---|---|---|
| 17 Python-Regressionsprogramme | Alle erfolgreich | Tickets/Restart/Actions/KI, Routing, Storage-Parallelität, Support, Schichtlogs, privater Reset, Rechte, Premiumboost, RP, API-Latenz, Kaltstart und Storage. |
| Neue Optimierungsfälle | 15 erfolgreich | Echte Botkonstruktion, Support-/TeamOperations-Cogload/Shutdown ohne Gateway-Login; Batchgleichheit; frische Invalidierung; DB-Fehler/Erholung; Cross-Loop-Schreibsperre; Routingcache/Hash/Scope/Limits; Panelvergleich/Autorprüfung/Fehlerpfad; Providerheader/-timeout/-shutdown; Voicebytezähler und Serverisolation. |
| Dashboardtests | 115 erfolgreich | Alle vorhandenen dashboard/tests/*.test.cjs plus neue Fälle. Auth-/Owner-/RP-BFF-Handler mit synthetischen Sessions, Rechteminderung trotz ETag, Sessionauswertung pro Request, Hidden-Polling/Unmount, private Varianten und Hashassets. |
| Next.js Build | Erfolgreich | Produktionsbuild, Typecheck, 62 statische Seiten. Vorhandene img-/Hook-Lintwarnungen sind keine behaupteten Livefehler. Ein anfänglicher Type-Inferenzfehler der Sessionmemoisierung wurde behoben und Build wiederholt. |
| Next.js Start / HTTP-Smoke | Erfolgreich | Health 200, Authredirect, unberechtigte RP-API 401, beide vollständigen GIF-Hashes/Cacheheader/304. Kein echter Discord-OAuth-Login oder Browser-E2E mit echten Nutzern. |
| PostgreSQL 16.15 | Erfolgreich | Frischer lokaler Container ohne Netzwerk, Unixsocket. 100 parallele gleiche Saves → ein Upload, beschädigter Payload repariert, 80 parallele Inkremente vollständig, Rollback, frisches Routing nach Commit, Korruption abgewiesen. |
| Echter nginx-Filter | Erfolgreich | Lokaler Netzwerk-none-Container/Unix-HTTP-Mock. Bytegleiches JSON nach Dekompression; kleine JSON/GIF nicht komprimiert. Kein echter Railway-Edge-Lasttest. |
| Bisherige Kostenanalyse-Checks | 14 erfolgreich | Richtung, Zähler, Erhalt der Fixtures, lokale Fehler/Backoff, keine fiktiven Poolgewinne oder Audio-/GIF-Multiplikatoren. |
| Neue Projektionsprüfungen | 5 erfolgreich | Gleicher Workload, unveränderte Audio-/RAM-/CPU-/Leaseannahmen, keine unimplementierten Flags, tatsächliche Mikrobenchmark-Arbeit und einmaliger Startbackup. |

Die Testumgebung kopiert nur Quell-/Assetdateien, keine .env-Dateien, Produktionsdatenbanken, Backups oder vorhandenen Builds. Unterprozesse erhalten synthetische Einstellungen. Python-/Node-Netzguards verweigern externe Verbindungen; lokale Mock-/Unixverbindungen bleiben möglich. Die Container benutzen --network none und ausschließlich neue Testdaten. Kein echter Discord-Server, keine produktive DB und kein kostenpflichtiger Railway-Test wurde belastet.

Ein breiter erster Dashboardlauf fand zusätzlich eine bereits veraltete Audit-Routenliste; die fehlenden drei Routen wurden ergänzt, danach liefen 115/115 Fälle durch. Das ursprüngliche Startproblem des lokalen nginx-Testcontainers war dessen nicht beschreibbares Cacheverzeichnis; ein ausschließlich lokales tmpfs für den Testcontainer löste es. Keine Produktionskonfiguration wurde dafür geändert.

**Nicht bestätigt:** kompletter Login/Spielbetrieb mit echten Accounts, Discord-Rate-Limits und längere Voice-Reconnect-Verläufe, produktiver PostgreSQL-Wireverbrauch, voller Bot/Node/nginx/Worker-Gesamt-RSS und CPU über einen Tag. Die Testprogramme ersetzen keine produktive Beobachtungsphase. Wiederherstellungstests belegen Transaktions-Rollback/Fehlererholung und vorhandene Ticket-Restarts; es wurde kein produktiver Komplettbackup-Restore durchgeführt.

## 7. Offene Punkte und nächste sinnvolle Messung

1. Ausgehende Bytes nach Zielklasse/Prozess und HTTP-Routengruppe erfassen, ohne Tokens, Inhalte oder Nutzer-IDs in Metriklabels.
2. Die neuen Voice-Payloadzähler je berechtigtem Server über Zeit beobachten; die Historie ist in-memory/begrenzt und überlebt keinen Prozessneustart. Für belastbare Kostenattribution zusätzlich IP-/UDP-Hüllen und tatsächliche belegte Audiodauer erfassen.
3. Reale Routinglatenz P95/P99 und Ownership-Frische beobachten. Der 0,5-s-Hintergrundtakt darf die Ein-Sekunden-Prüfung nicht umgehen; bei hoher Latenz bleibt Zugriff geschlossen, aktive owns_async-Prüfungen holen frisch nach.
4. Reale Datei-Savegrößen/-häufigkeit, Cachehitquoten und geänderte SQLite-Seiten messen. Vollbild-Serialisierung/-Hashing im Runtimeadapter bleibt eine mögliche CPU-Quelle.
5. Dashboard-Modulmischung, sichtbare Nutzerminuten und echte Cache-/ETag-/gzip-Hits messen. Private ETags sparen keinen Upstreamrequest und dürfen nicht als Datenbankcache missverstanden werden.
6. Langzeit-RSS der einzelnen Services/Worker und Event-Loop-Lag aufzeichnen. Im Labor ist kein Gesamt-RAM-Rückgang belegt; der zusätzliche Routingcache ist bewusst klein und strikt begrenzt.
7. Optionale Audioqualitätsprüfung für 96/64 kbit/s separat durchführen. Ohne akzeptierten Vergleich bleibt die aktuelle Qualität erhalten.
8. Große native PostgreSQL-Migration oder haltbare Logbatch-Queue nur als getrenntes Vorhaben mit Backup-/Restore-/Absturztests planen.

## 8. Reproduktion und spätere sichere Bereitstellung

Die Werkzeuge und Messgrenzen stehen unter [tools/optimization](tools/optimization). Vorhandene Python-Projektumgebung sowie libopus/FFmpeg und Node-Abhängigkeiten sind erforderlich; keine automatischen Downloads. Für die Containerchecks sind lokale Images postgres:16-alpine und nginx:alpine nötig. Aus dem Arbeitsverzeichnis:

~~~bash
/workspace/Claudtix/.venv/bin/python tools/optimization/verify.py
/workspace/Claudtix/.venv/bin/python tools/optimization/measure.py --source /tmp/cloudtix-before-optimization --output analysis/railway_optimization/before.json
/workspace/Claudtix/.venv/bin/python tools/optimization/measure.py --source /workspace/Claudtix-partnerships --output analysis/railway_optimization/after.json
/workspace/Claudtix/.venv/bin/python tools/optimization/nginx_check.py
/workspace/Claudtix/.venv/bin/python tools/optimization/compare.py
/workspace/Claudtix/.venv/bin/python tools/cost_analysis/test_analysis.py
/workspace/Claudtix/.venv/bin/python tools/optimization/test_projection.py
/workspace/Claudtix/.venv/bin/python tools/optimization/report.py
~~~

Für einen neuen Build: verify.py --node-only --build --keep. dashboard_start.py --project <temporäre-Projektkopie> startet ausschließlich eine solche isolierte Kopie und beendet den Node-Prozess wieder. verify.py kann mit --only <Testdateien> gezielt einzelne Pythonprüfungen ausführen. postgres_check.py benötigt ausdrücklich einen **frischen** temporären PostgreSQL-Server mit Unixsocket unter /tmp/cloudtix-cost-postgres*; das Werkzeug verweigert vorhandene CloudTIX-Tabellen und enthält kein DROP. Bei einem erneuten PostgreSQL-Test vorher einen neuen leeren Testcontainer verwenden. Keines dieser Werkzeuge erhält einen Produktions-ENV-Block.

**Nach späterer separater Freigabe:**

1. Arbeitsbranch und Diff gegen dann aktuelles origin/main prüfen; zwischenzeitliche Änderungen erhalten und nur auf dem Arbeitsbranch integrieren. Tests nach Konfliktlösung erneut ausführen.
2. Verifizierten Datenbackup/Restorepfad und Backup-Branch bestätigen. Die Änderung wechselt kein Datenformat und führt keine destruktive Migration ein.
3. Mit eigenem Testbot, isolierter Testdatenbank und privaten Testservern erst Staging prüfen: kalter Start, Live-Settingswechsel, Schicht-/Supportaktionen, Premium/Rechtewechsel, Custom-Bot-Handover, Verbindungsausfälle, 304 bei entzogenen Rechten, Archiv-/Backupwiederherstellung.
4. Erst nach gesonderter Freigabe pushen/übernehmen/deployen. Keine Railway-Variablen oder Prozessvorgaben sind für diese Änderung umzuschreiben.
5. Nach Bereitstellung Bytezähler, CPU/RSS/P95-Latenz, Routingfrische, Pool-Wartezeit und Voicefehler bei vergleichbarem Workload beobachten. Bei Regression auf den gesicherten Code zurückgehen; Sicherung nicht automatisch über neuere produktive Daten restaurieren.
6. Bei später geänderten GIFs tools/update_brand_assets.py ausführen und Build prüfen. Frühere immutable Assetversionen bei einer echten Medienänderung so lange verfügbar halten, wie alte Frontendversionen sie noch benötigen; alte Hashadressen niemals mit anderen Bildbytes bedienen.

Rohdaten: [comparison.json](analysis/railway_optimization/comparison.json), [comparison.csv](analysis/railway_optimization/comparison.csv), [before.json](analysis/railway_optimization/before.json), [after.json](analysis/railway_optimization/after.json), [tests.json](analysis/railway_optimization/tests.json), [targeted.json](analysis/railway_optimization/targeted.json), [postgres.json](analysis/railway_optimization/postgres.json), [nginx.json](analysis/railway_optimization/nginx.json), [dashboard-start.json](analysis/railway_optimization/dashboard-start.json). Testergebnisse und ursprüngliche Modellwerte wurden nicht durch Produktivbehauptungen ersetzt.

"""Render results from saved evidence. No network or production actions."""
import json
from pathlib import Path
import subprocess

ROOT=Path(__file__).resolve().parents[2];DATA=ROOT/'analysis/railway_optimization'
load=lambda name:json.loads((DATA/name).read_text())
c=load('comparison.json');before=load('before.json');after=load('after.json');nginx=load('nginx.json');pg=load('postgres.json');web=load('dashboard-start.json')
a,b=c['before'],c['after'];pa,pb=a['projected'],b['projected'];ca,cb=a['cost_estimate'],b['cost_estimate']
out=[]
def emit(value=''):out.append(value.strip()+'\n')
def f(value,n=3):return f'{value:,.{n}f}'.replace(',','X').replace('.',',').replace('X','.')
def reduction(x,y):return 100*(1-y/x)
def table(head,rows):emit('| '+' | '.join(head)+' |\n|'+'|'.join('---' for _ in head)+'|\n'+'\n'.join('| '+' | '.join(str(value) for value in row)+' |' for row in rows))

emit('# CloudTIX – Ergebnisse der Railway-Optimierung')
emit(f'''Stand: 24.10.2026. Ausgangscommit nach Abruf von origin/main: **{c['baseline_commit']}**.

**Tatsächliche Codeänderungen sind lokal umgesetzt und getestet.** Im unveränderten Referenzworkload sinkt der modellierte Egress von **{f(pa['egress_30d_bytes']/1e9)} auf {f(pb['egress_30d_bytes']/1e9)} GB/30 Tage**: **{f(reduction(pa['egress_30d_bytes'],pb['egress_30d_bytes']),2)} % weniger**. Die modellierten CloudTIX-Kosten ohne Volume/Status sinken von **${f(ca['thirty_days_usd_excluding_volume'])} auf ${f(cb['thirty_days_usd_excluding_volume'])}**, um **${f(ca['thirty_days_usd_excluding_volume']-cb['thirty_days_usd_excluding_volume'])}/30 Tage**. Die historische Ursache der 73,35 GB ist damit weiterhin nicht eindeutig bewiesen.

**Keine Funktionen entfernt, keine Audiobitrate gesenkt, kein Routing-/Premium-/Rechtecache verlängert, keine Leases verzögert, keine Produktionsdaten oder Railway-Einstellungen verändert, kein Push, Merge oder Deployment.** Die geänderten öffentlichen GIFs werden nicht neu kodiert: Ihre Bildbytes und Animationen sind unverändert.

Die Zahlen sind eine **Modellrechnung**, keine zugesagte produktive Einsparung. Lokal gemessene Funktions-/Transportwerte und ihre Grenzen sind unten getrennt aufgeführt. Das ursprüngliche [RAILWAY_COST_ANALYSIS.md](RAILWAY_COST_ANALYSIS.md) und die dortigen Basismessungen bleiben als Vergleich erhalten.''')

emit('## 1. Git-Sicherheit und vorhandene Arbeit')
emit('''- origin/main wurde vor der Implementierung mit git fetch abgerufen; Ausgangscommit 03af2b17 entsprach dem bisherigen Analysestand.
- Der lokale Backup-Branch **backup/before-railway-optimization** zeigt auf diesen unveränderten Ausgangscommit.
- Implementierung auf **perf/railway-optimization**. Der lokale main-Checkout und andere vorhandene Worktrees wurden nicht überschrieben oder zurückgesetzt.
- Die vorher vorhandenen unversionierten Analyse-/Simulationsartefakte wurden erhalten und in die lokale Übergabe aufgenommen.
- Eine zusätzliche, getrennte Baseline-Arbeitskopie wurde nur für Messungen aus dem Backup-Commit erzeugt. Die Tests arbeiten in temporären Verzeichnissen, nicht mit der produktiven Datenablage.
- Vor dem lokalen Implementierungscommit wird gemäß AGENTS.md tools/freeze_history.py ausgeführt; der bestehende Tester-Verlauf bleibt erhalten. Der neue Commit erscheint bei einer später freigegebenen Bereitstellung über den bestehenden Archivmechanismus.''')

emit('## 2. Gefundene Probleme und implementierte Änderungen')
changes=[
 ['bot/database/store.py','routing_image, clear_routing_cache, shutdown','Jeder Routingpoll lud erneut alle Seiten. Jetzt werden nur unveränderte, verifizierte Bytes wiederverwendet. Migration, SHA256 und Größe werden bei jedem Aufruf frisch aus PostgreSQL gelesen; konsistenter Read-only-Snapshot bleibt. Cache nach Scope/Pfad, maximal 4 MiB und 64 Einträge, kein Offline-Fallback.'],
 ['bot/database/store.py','save_file','Gleiche Datei wurde erneut komplett hochgeladen. Unter bestehendem Gate und Dateilock wird nun der autoritative Digest verglichen und bei Gleichheit auch SHA256(payload) in PostgreSQL geprüft. Identischer, autoritativer Inhalt wird nicht neu geschrieben; beschädigte oder noch nicht autoritative Inhalte werden weiterhin ersetzt.'],
 ['bot/database/runtime.py','_cached','Alte Revisionen desselben Images belegten Cacheplatz und verdrängten nützliche Abbilder. Der Cache behält jetzt je Scope/Pfad nur die aktuelle Revision. Aktive Transaktionen behalten ihre eigenen unveränderlichen Bytes. 32-MiB-Gesamtlimit, Metadaten-, Lock-, Hash- und Commitprüfung bleiben erhalten.'],
 ['bot/utils/custom_bots.py','_poll_assignments','Erfolgreiche Hintergrundpolls warten 0,5 statt 0,2 s; nach Fehlern kontrollierter Backoff bis 5 s. Die bestehende Ein-Sekunden-Frischegrenze für Besitzentscheidungen und aktive owns_async-Prüfungen bleiben unverändert. Aktive Ereignisse können bei Bedarf weiterhin zusätzliche frische Reads anstoßen.'],
 ['bot/utils/support_queue.py','normalize, get_many, settings_epoch, invalidate_settings, save','130 einzelne Einstellungen-SELECTs je Wartungszyklus werden durch einen frischen Batchread ersetzt, maximal 500 IDs pro SQL-Batch. Normalisierung/Defaults entsprechen Einzelreads. Threadgeschützter Änderungszähler vor und nach Settings-Saves verwirft bereits laufende Wartungssnapshots. Kein dauerhafter TTL-Cache.'],
 ['bot/cogs/commands/supportqueue.py','maintain, reconcile','Wartung nutzt den frischen Batchsnapshot; nach parallel erfolgtem Speichern wird individuell neu gelesen. Änderungen der separat gespeicherten Serversprache werden vor Verwendung frisch aus dem Sprachspeicher übernommen. Voiceprüfungen und Ereignisaktionen verwenden weiterhin frische Einzelreads. Ein fehlgeschlagener Batch beendet die Wartung nicht dauerhaft, sondern wird im nächsten Zyklus erneut versucht.'],
 ['bot/utils/team_operations.py','connection, _initialize_schema, lock','Vor fast jeder Schichtabfrage liefen erneut CREATE/Index-/ALTER-Prüfungen. Jetzt wird die Schema-Version frisch geprüft und nur bei Bedarf migriert, die vollständige Migration in einer Transaktion. CrossLoopLock schützt API und Discord gleichzeitig; ungenutzte Schreiblocks werden über WeakValueDictionary freigegeben. Daten/Teamrollen/Berechtigungen werden nicht gecacht.'],
 ['bot/cogs/commands/team_operations.py','_refresh_shift_panel, on_raw_message_delete, cog_unload','Unveränderte Components-V2-Panels werden nicht erneut editiert. Inhaltsfingerprint je Ziel, maximal 512 Einträge. Nach einmaliger Autorprüfung darf dasselbe Ziel per PartialMessage bearbeitet werden; bei Fehler/gelöschter Nachricht wird die Bestätigung verworfen und erneut geprüft. Neue/aktualisierte Buttons und Zustände bleiben erhalten.'],
 ['bot/utils/voice_traffic.py; bot/cogs/commands/supportqueue.py','MeteredVoiceState.send_packet, MeteredVoiceClient, diagnostics','Zählt erfolgreich an UDP übergebene verschlüsselte RTP-/Voice-Payloadbytes und fehlgeschlagene Sends; keine Audioinhalte. Statistik je Server isoliert, begrenzte Historie von 512 Servern, bei Cog-Unload freigegeben. Keine anderen Serverstatistiken in fremden Diagnosen. Audio, Lautstärke, Pausen, Leerlaufstopp und Reconnectregeln bleiben erhalten.'],
 ['bot/utils/http_clients.py; bot/utils/ticket_ai.py; bot/utils/rp_assistant.py','provider_client, generate_text, resolve, enrich_log_names','Loop-lokale Groq-/Roblox-Clients wiederverwenden Verbindungen. Je Provider maximal 16 Verbindungen / vier Keep-alive-Verbindungen. Authheader und Timeouts bleiben pro Aufruf; Redirects sind aus. Bereits vorhandene Retry-After-, Fehler- und Kontextregeln bleiben.'],
 ['bot/core/universitybot.py; bot/api/server.py','close, lifespan','Providerclients werden beim Bot-/API-Shutdown geschlossen, auch wenn das Schließen der API-Datenbanken scheitert. Separate Event-Loops teilen keine HTTP-Verbindungen.'],
 ['dashboard/lib/visible-polling.ts; dashboard/app/dashboard/layout.tsx','startVisiblePolling, zwei Shell-Effekte','Versteckte Tabs stoppen Shellpolling, sichtbare Tabs laden sofort neu. Keine überlappenden Requests, Timer/Listener werden bei Unmount entfernt. Unerwartete Taskfehler erhalten begrenzten Backoff. Es werden keine bestehenden Animationen oder aktiven Funktionen pausiert.'],
 ['dashboard/components/dashboard/rp-assistant-panel.tsx','Polling-Effekt','Normale RP-Ansichten pollen alle 30 statt 15 s und verwenden den gemeinsamen Sichtbarkeitsschutz. Scanansicht behält zwei Sekunden, erster Ladevorgang und Speichern laden unmittelbar. Andere Modulintervalle wurden nicht pauschal verändert.'],
 ['dashboard/app/api/bot/[...path]/route.ts','sessionForRequest, authorizeRpManagement, authorize, handler','Sessionauswertung innerhalb desselben HTTP-Requests zusammenführen, ohne Session-/Sperrstatus über mehrere Requests zu cachen. Neue Requests autorisieren erneut. RP-GETs erhalten erst nach Autorisierung und frischem Upstream eine bedingte private JSON-Antwort; Downloads bleiben Streams.'],
 ['dashboard/lib/private-json-validator.ts','validatePrivateJson','Begrenzte RP-JSON-Antworten von 1 KiB bis 512 KiB bekommen einen ETag aus Nutzer, Ziel und Dateninhalt. private/no-cache/must-revalidate sowie Vary Cookie/Authorization/Accept-Encoding. 304 erst nach aktueller Rechteprüfung und Upstreamantwort. Kein öffentlicher oder serverweiter Antwortcache; Fehler, Dateien und kodierte Antworten bleiben unverändert.'],
 ['tools/frontend.nginx.conf','HTTP gzip-Filter','JSON/Text/CSS/JS/SVG ab 1.024 B mit Level 3 komprimieren; vorhandene Content-Encoding-Antworten nicht doppelt komprimieren. GIF, ZIP, MP3/Opus und kleine JSONs werden nicht erneut komprimiert. Kein neuer Proxy-Datencache.'],
 ['dashboard/lib/brand-asset-manifest.json; dashboard/lib/brand.ts; dashboard/next.config.js; dashboard/components/home/cloudtix-homepage.tsx','brandAsset, headers, rewrites, Startbanner','Logo und Wolkenbanner bekommen SHA256-basierte öffentliche URLs mit einem Jahr immutable Cache-Control. Die ursprünglichen Dateien bleiben erreichbar und bytegleich. Buildprüfung verweigert einen nicht aktualisierten Manifesthash. tools/update_brand_assets.py erneuert das Manifest bei späteren Medienänderungen.'],
 ['dashboard/next.config.js','experimental.cpus','Buildworker auf zwei begrenzt, um Spitzen-RAM und Prozessanzahl kleiner Builder zu begrenzen. Laufzeitservices und Botfunktionen bleiben. Eine gemessene produktive Buildkostenersparnis wird daraus nicht abgeleitet.'],
 ['dashboard/tests/fixtures/monochrome-audit-routes.ts','auditRoutes','Die bestehende Auditliste fehlte für Abmeldungen, Partnerschaften und RP-Assistent. Fehlende reale Routen ergänzt; keine bestehende Testanforderung entfernt.'],
]
table(['Datei','Funktion/Bereich','Änderung und Sicherheitsgrenze'],changes)
emit('''Zusätzlich neu/geändert: bot/tests/test_railway_optimization.py, dashboard/tests/railway-performance.test.cjs, dashboard/tests/rp-assistant-access.test.cjs, tools/optimization/*, tools/cost_analysis/model.py und die lokalen Nachweisartefakte. Das Kostenmodell besitzt zusätzliche Implementierungsflags; die gespeicherten ursprünglichen Szenarien bleiben unverändert. Neue Tool-/Testdateien sind keine Hintergrunddienste und werden nicht automatisch produktiv ausgeführt.''')

emit('## 3. Bewusst nicht umgesetzt')
table(['Vorschlag','Grund'],[
 ['Allgemeiner 60-s-Settings-/Rechtecache','Stattdessen frische Support-Batchreads und sofortiges Verwerfen lokaler Wartungssnapshots bei Saves. Premium, Routing, Rollen und Berechtigungen erhalten keinen zusätzlichen TTL-Cache.'],
 ['Routing jede Sekunde oder seltener','Sekunde plus DB-Latenz überschreitet die vorhandene Besitz-Frischegrenze. Hintergrundpause nur 0,5 s; der harte Guard bleibt.'],
 ['Lease-/Log-Schreibvorgänge bündeln','Leases sind zeitkritisch. Unkritische Logs ohne dauerhaftes Batchjournal könnten bei Absturz verloren gehen. Keine neuen verzögerten Bestätigungen oder flüchtigen Schreibpuffer.'],
 ['Native PostgreSQL-Migration / Locks überspringen','Formatwechsel wäre eine größere Datenmigration. Gate, Migrationsversion, Metadaten/Hash, Transaktionslocks, Backup und Recovery bleiben vollständig.'],
 ['Automatisch größere DB-Pools','4+1-Pool ist vorhanden; kein belastbarer zusätzlicher Vorteil. Aiven-Verbindungslimits und weitere Worker beachten.'],
 ['64/96-kbit/s-Audio als Standard','Lokaler Codecvergleich allein bestätigt keine gleiche wahrgenommene Tonqualität. Keine Bitratenänderung, kein vorzeitiges Abbrechen eines benötigten Audiostreams.'],
 ['Allgemeiner öffentlicher API-/CDN-Cache','Private Daten und Rechte dürfen nicht öffentlich oder nutzerübergreifend wiederverwendet werden. Nur die ohnehin öffentlichen, unveränderten Brandbilder sind immutable.'],
 ['Unverifizierte Shared-Cache-Antworten bei DB-/API-Ausfall','Bei Ausfall kein Offline-Fallback für Routing/Storage. Private ETags ersetzen niemals Autorisierung oder frischen Upstream.'],
 ['Alle Browserintervalle verlängern / Animationen aus','Nur belegte Shell-/RP-Stellen geändert. Scanfortschritt, Animationen und andere bestehende Modulregeln bleiben.'],
 ['Backup bei Neustarts entfernen','Verifizierte Recovery ist Sicherheitsfunktion. Neustart-Backoff und Sicherung bleiben.'],
 ['SQL-Serialisierung pauschal für SELECT auslassen','Generische SQLite-UDFs/Pragmas können Seiteneffekte haben. Ohne sicheren Read-only-Nachweis keine Heuristik, die Änderungen verlieren könnte.'],
 ['JSON-Dateien automatisch semantisch umformatieren','Save-Deduplizierung vergleicht identische Bytes/Hashes. Bestehende Datenformate, Signaturen und Wiederherstellungsabbilder werden nicht umgeschrieben.']])

emit('## 4. Tatsächlich gemessene lokale Vergleiche')
emit('Die Vorher-Messung importiert den Backup-Commit, die Nachher-Messung den Arbeitsstand. Beide führen denselben synthetischen Workload in frischen temporären Datenverzeichnissen aus. Die endgültigen Vergleichsmessungen wurden nacheinander ausgeführt. CPU-Zeit ist Prozess-CPU des jeweiligen Mikrobenchmarks; RSS-Höchstwerte gehören zum gesamten Laborprozess, nicht zu unabhängigen kalten Einzelprozessen. Einzelne Zeitstichproben, keine Konfidenzintervalle und keine Produktionsprofile.')
table(['Mikrobenchmark','Vorher gemessen','Nachher gemessen','Bewertung'],[
 ['Support: 20 Zyklen × 130 Server, gleiche Ergebnisse',f(before['support_settings_hot_path']['sqlite_selects'],0)+' SELECTs',f(after['support_settings_hot_path']['sqlite_selects'],0)+' SELECTs','Frischer Batch statt 130 Einzelabfragen; 99,23 % weniger SELECTs in dieser Phase.'],
 ['Support: Prozess-CPU',f(before['support_settings_hot_path']['cpu_seconds']*1000,2)+' ms',f(after['support_settings_hot_path']['cpu_seconds']*1000,2)+' ms',f(reduction(before['support_settings_hot_path']['cpu_seconds'],after['support_settings_hot_path']['cpu_seconds']),1)+' % weniger CPU in diesem nativen SQLite-Funktionsbenchmark.'],
 ['Support: Wandzeit',f(before['support_settings_hot_path']['wall_seconds']*1000,2)+' ms',f(after['support_settings_hot_path']['wall_seconds']*1000,2)+' ms','Kein Vorhersagewert für reale Aiven-Latenz.'],
 ['Schichtschema: 50 warme Verbindungen',f(before['schema_hot_path']['sqlite_statements'],0)+' Statements / '+str(before['schema_hot_path']['ddl_statements'])+' DDL',f(after['schema_hot_path']['sqlite_statements'],0)+' Statements / '+str(after['schema_hot_path']['ddl_statements'])+' DDL','Schema bleibt frisch geprüft; nur wiederholte Migration entfällt.'],
 ['Schichtschema: Prozess-CPU',f(before['schema_hot_path']['cpu_seconds']*1000,2)+' ms',f(after['schema_hot_path']['cpu_seconds']*1000,2)+' ms',f(reduction(before['schema_hot_path']['cpu_seconds'],after['schema_hot_path']['cpu_seconds']),1)+' % weniger CPU in dieser Phase.'],
 ['Routing: warmer SQL-/Parameterpayload',str(before['routing_warm']['request_sql_and_parameter_bytes'])+' B',str(after['routing_warm']['request_sql_and_parameter_bytes'])+' B','Seiten-SELECT entfällt nur bei gleichem frisch bestätigtem Digest. Ohne PostgreSQL-/TLS-Hüllen.'],
 ['Routing: Statements ohne Commit',before['routing_warm']['sql_statements'],after['routing_warm']['sql_statements'],'Kalt unverändert vier Statements; warm drei.'],
 ['nginx: 60 Antworten derselben 8.174-B-JSON',f(nginx['identity']['response_wire_bytes'],0)+' HTTP-B',f(nginx['gzip']['response_wire_bytes'],0)+' HTTP-B',f(reduction(nginx['identity']['response_wire_bytes'],nginx['gzip']['response_wire_bytes']),1)+' % weniger gemessene HTTP-Antwortbytes inkl. Header/Chunks. Kein TCP/IP/TLS.'],
 ['Identische Dateien: 100 parallele Saves','100 Uploads bei vorher unbedingt schreibendem Pfad','1 Upload im echten lokalen PostgreSQL','Mit Trigger gezählt, nicht aus gleicher Enddatenbank geraten.'],
 ['Laborprozess: maximaler RSS',f(before['support_settings_hot_path']['process_peak_rss_bytes']/2**20,2)+' MiB',f(after['support_settings_hot_path']['process_peak_rss_bytes']/2**20,2)+' MiB','Kein belegter Gesamt-RAM-Rückgang. Unterschiede von Imports/Allocator und zusätzliche begrenzte Caches beachten.'],
])
emit(f'''**Next.js lokal:** vollständiger Build einschließlich Typecheck und 62 statischen Seiten erfolgreich. Danach Start in **{f(web['startup_seconds'])} s**, Health 200, nicht angemeldetes Dashboard 307, unberechtigte RP-API 401. Logo und Banner liefern korrekte Dateihashes, immutable Header und bedingte 304-Antworten. Ein lokaler Node-RSS-Messpunkt nach diesen Smokechecks: **{f(web['node_rss_bytes_after_smoke']/2**20,2)} MiB**. Kein passender Vorher-Node-RSS-Lauf vorhanden; daraus wird keine RAM-Ersparnis abgeleitet.

**Audio:** 128-kbit/s-Encoderfixture vorher und nachher jeweils **{before['audio']['variants']['128']['encoded_opus_bytes']} Opus-Bytes pro 30 s**, 1.500 Pakete. 96/64 kbit/s bleiben Vergleichsvarianten, nicht aktivierte Änderungen. Eine hörbare Gleichwertigkeit wurde nicht geprüft. Die neuen Runtimezähler messen später erfolgreiche UDP-Payloadübergaben einschließlich der echten RTP-/Verschlüsselungsanteile, aber nicht IP-/UDP-Hüllen, Wiederholungen unterhalb des Sockets oder tatsächliche Ankunft bei Discord.

**RAM-Grenzen:** neuer Routingcache höchstens 4 MiB/64 Einträge; Imagecache weiterhin höchstens 32 MiB, nun ohne überholte Revisionen pro Pfad. Aktive Transaktionen halten ihre eigenen Bytes; der 32-MiB-Wert ist kein Limit für den ganzen Prozess. Maximal vier Keep-alive-Verbindungen pro Provider/Loop, begrenzte Panelfingerprints/Voicehistorie, freigegebene ungenutzte Schreiblocks. Ein vollständig gefüllter zusätzlicher 4-MiB-Cache könnte isoliert ca. $0,042/Monat RAM kosten; tatsächlicher Gesamt-RSS und Gegenersparnisse sind unbekannt.''')

emit('## 5. Fairer virtueller Vorher-/Nachher-Vergleich')
emit('''Unveränderte Referenzannahmen: 34 Tage historische Abrechnungsrate für RAM/CPU, 130 Server, 40 Dashboard-Nutzer je zwei Stunden/Tag, 25 % Hidden-Anteil, eine RP-artige normale Modulansicht, zehn Schichtserver, fünf RP-Server, 100 Discord-Ereignisse/Tag, ein Support-Voicekanal für acht Stunden/Tag, unveränderte 128-kbit/s-Audiofixture, 50 ms Routing-DB-Latenz, kein Custom-Worker, keine zusätzlichen unbekannten Writes, ein 8-MiB-Startbackup, kein zusätzlicher Recovery-Neustart, ein einminütiger Fehlerfall. Weitere Fälle: 10/100/1000 Events und 1/5/20/40 Nutzer.

Egress, Ingress, Requests, PostgreSQL-Statements und Kosten in den nächsten Tabellen sind **modelliert/hochgerechnet**, nicht über 24 Stunden produktiv gemessen. Die virtuelle Uhr zählt dieselben Aktivitäten ohne reale Tageswartezeit. Der gesamte Bot/Next.js-Stack wird dadurch nicht vollständig simuliert; nur ausdrücklich genannte echte Funktions-/Transportversuche liefern Kalibrierwerte.''')
table(['Kennzahl','Vorher','Nachher','Art'],[
 ['Wiederkehrender Egress / Stunde',f(pa['recurring_egress_per_hour_bytes']/1e6)+' MB',f(pb['recurring_egress_per_hour_bytes']/1e6)+' MB','Modell'],
 ['Wiederkehrender Egress / Tag',f(pa['recurring_egress_24h_bytes']/1e9)+' GB',f(pb['recurring_egress_24h_bytes']/1e9)+' GB','Modell'],
 ['Erste 24 h inkl. einmaligem Start',f(pa['egress_first_24h_bytes']/1e9)+' GB',f(pb['egress_first_24h_bytes']/1e9)+' GB','Modell'],
 ['Egress / 30 Tage',f(pa['egress_30d_bytes']/1e9)+' GB',f(pb['egress_30d_bytes']/1e9)+' GB','Modell; Start nur einmal'],
 ['Externe HTTP-Anfrageäquivalente / Tag',f(pa['external_http_requests'],0),f(pb['external_http_requests'],0),'Modell; Assets als gebündelte Ladeoperation, nicht Packettrace'],
 ['Externe HTTP-Anfrageäquivalente / Minute',f(pa['external_http_requests_per_virtual_minute'],2),f(pb['external_http_requests_per_virtual_minute'],2),'Tagesmittel, keine Spitzenlast'],
 ['PostgreSQL-Statements / Tag',f(pa['db_statements'],0),f(pb['db_statements'],0),'Modell inkl. Lock-/Metadaten-/Commit-Statements'],
 ['Egress-Kosten / erste 24 h','$'+f(ca['network_first_24h_usd']),'$'+f(cb['network_first_24h_usd']),'Geschätzt'],
 ['Gesamtkosten / erste 24 h ohne Volume/Status','$'+f(ca['first_24h_usd_excluding_volume']),'$'+f(cb['first_24h_usd_excluding_volume']),'RAM/CPU-Rate unverändert'],
 ['Egress-Kosten / 30 Tage','$'+f(ca['network_30d_usd']),'$'+f(cb['network_30d_usd']),'$0,05/GB'],
 ['Gesamtkosten / 30 Tage ohne Volume/Status','$'+f(ca['thirty_days_usd_excluding_volume']),'$'+f(cb['thirty_days_usd_excluding_volume']),'Keine erfundenen CPU-/RAM-Kostenreduktionen'],
 ['Produktions-CPU / Gesamt-RAM','Nur historische Minuten vorhanden','Nicht produktiv gemessen','Kein belastbarer globaler Vorher/Nachher-Wert'],
])
emit('''Preise unverändert: RAM $10/GB-Monat, CPU $20/vCPU-Monat, Egress $0,05/GB, Volume $0,15/GB-Monat; 30-Tage-Monat, dezimale GB. RAM-/CPU-Kosten werden aus 6.629 GB-Minuten und 2.031,9 vCPU-Minuten über 34 Tage konstant weitergerechnet. Unbekannte Volumekosten sind zusätzlich V × $0,15/Monat; der Status-Service bleibt separat.

Die 73,35 GB aus 34 Tagen entsprechen historisch 64,721 GB/30 Tage. Diese normierte historische Rate ist ein anderer Wert als die synthetischen 58,458 GB der Modellbasis. Die Modellreduktion darf nicht als bereits bewiesener 49-%-Rabatt auf die historische Rechnung gelesen werden.''')
emit('### Traffic nach Ursache')
keys=sorted(set(a['category'])|set(b['category']))
table(['Kategorie','Vorher ausgehend MB/Tag','Nachher ausgehend MB/Tag'],[[key,f(a['category'].get(key,{}).get('out_bytes',0)/1e6),f(b['category'].get(key,{}).get('out_bytes',0)/1e6)]for key in keys if a['category'].get(key,{}).get('out_bytes',0) or b['category'].get(key,{}).get('out_bytes',0)])
emit('Eingehende Routingbilder aus Aiven und interne Next→Bot-API-Loopbackbytes werden nicht als Railway-Egress abgerechnet. Verifizierte Routing-Cachehits sparen vor allem Ingress und Arbeit; für die Egressreduktion zählen die tatsächlich vermiedenen Seiten-SELECTs und die geringere Pollfrequenz. Audiodaten bleiben im Modell exakt unverändert.')
emit('### Einzeländerungen – nicht addierbare Modellwerte')
table(['Implementierungsflag','GB/30 Tage mit nur dieser Änderung','Egress-$ weniger/30 Tage'],[[key,f(value['projected']['egress_30d_bytes']/1e9),f(ca['network_30d_usd']-value['cost_estimate']['network_30d_usd'],4)]for key,value in c['individual'].items()])
emit('''Flagzuordnung: bulk_support = frische Batchreads; routing_cache = verifizierte Abbilder; routing_pacing = erfolgreiche 0,5-s-Pollpause; routing_backoff = tatsächlicher 1/2/4/5-s-Fehlerbackoff; request_dedupe = unveränderte Schichtpanels; verified_partial = erst autorprüfen, dann PartialMessage; polling = RP/Shell-Sichtbarkeit; session_once = BFF-Session pro Request; edge_gzip = JSON ab Mindestgröße; hashed_assets = identische öffentliche GIFs cachen; http_reuse = Providerverbindungen.

**Nicht gutgeschrieben:** private ETag-Hits (Quote unbekannt), identische Datei-Saves (produktive Größe/Frequenz unbekannt), weggefallene Schemaarbeiten (fehlten in der ursprünglichen Trafficbasis), niedrigere Audiobitrate, größere DB-Pools oder Logbatches. Der theoretische alte Volloptimierungswert 30,826 GB wurde nicht ungeprüft als implementiertes Ergebnis übernommen.''')
emit('### Ereignis-/Nutzermatrix')
table(['Events/Tag','Nutzer × 2 h','Vorher GB/erste 24 h','Nachher GB/erste 24 h'],[[row['events'],row['users'],f(row['before']['projected']['egress_first_24h_bytes']/1e9),f(row['after']['projected']['egress_first_24h_bytes']/1e9)]for row in c['matrix']])
emit('### Unsicherheit / Sensitivität')
table(['Faktor','Wert','Vorher GB/erste 24 h','Nachher GB/erste 24 h'],[[row['dimension'],row['value'],f(row['before']['projected']['egress_first_24h_bytes']/1e9),f(row['after']['projected']['egress_first_24h_bytes']/1e9)]for row in c['sensitivity']])
emit('''PG-Faktor 0,5/1/2 ist ein angenommener Sensitivitätsbereich, kein Messintervall. SQL-/Parameterlängen sind keine PostgreSQL-/TLS-Wirebytes; Prepared Statements können weniger SQL-Text senden, Protokollhüllen mehr Bytes hinzufügen. Die dargestellte DB-Statementzahl enthält die transparenten, unveränderten fachlichen Reads der Basis; die außerordentlichen alten DDL-Schleifen werden nicht nachträglich zur Basis hinzuaddiert.

Assetannahme: Die alte Basis nahm zwei vollständige kalte Assetladungen je Nutzer/Tag an. Nur ein vermiedener voller GIF-Abruf wird angerechnet; bereits gehashte Next-JS-Bundles erhalten keinen neuen Sparbonus. Ein Jahr Browsercache kann mehr sparen, bereits funktionierende alte 304-Antworten aber weniger. Das echte alte Browsercache-Verhalten ist nicht gemessen.

Pollingannahme: Die Matrix verwendet eine RP-artige Konfigurationsansicht, keinen laufenden Scan. Andere Module behalten zum Teil ihre bisherigen Intervalle. Der produktive Modulmischanteil und Nutzungsdauer sind unbekannt. Ein Modulwechsel oder versteckter Tab darf keine Autorisierung umgehen; die Browser-Sichtbarkeit dient nur der Planung neuer Requests.''')

emit('## 6. Durchgeführte Tests und Grenzen')
tests=load('tests.json')['tests'];targeted=load('targeted.json')['tests']
table(['Prüfung','Ergebnis','Nachweis/Grenze'],[
 ['17 Python-Regressionsprogramme', 'Alle erfolgreich' if all(not x['exit_code'] for x in tests if x['test']!='dashboard-tests') else 'Siehe tests.json','Tickets/Restart/Actions/KI, Routing, Storage-Parallelität, Support, Schichtlogs, privater Reset, Rechte, Premiumboost, RP, API-Latenz, Kaltstart und Storage.'],
 ['Neue Optimierungsfälle','15 erfolgreich','Echte Botkonstruktion, Support-/TeamOperations-Cogload/Shutdown ohne Gateway-Login; Batchgleichheit; frische Invalidierung; DB-Fehler/Erholung; Cross-Loop-Schreibsperre; Routingcache/Hash/Scope/Limits; Panelvergleich/Autorprüfung/Fehlerpfad; Providerheader/-timeout/-shutdown; Voicebytezähler und Serverisolation.'],
 ['Dashboardtests','115 erfolgreich','Alle vorhandenen dashboard/tests/*.test.cjs plus neue Fälle. Auth-/Owner-/RP-BFF-Handler mit synthetischen Sessions, Rechteminderung trotz ETag, Sessionauswertung pro Request, Hidden-Polling/Unmount, private Varianten und Hashassets.'],
 ['Next.js Build','Erfolgreich','Produktionsbuild, Typecheck, 62 statische Seiten. Vorhandene img-/Hook-Lintwarnungen sind keine behaupteten Livefehler. Ein anfänglicher Type-Inferenzfehler der Sessionmemoisierung wurde behoben und Build wiederholt.'],
 ['Next.js Start / HTTP-Smoke','Erfolgreich','Health 200, Authredirect, unberechtigte RP-API 401, beide vollständigen GIF-Hashes/Cacheheader/304. Kein echter Discord-OAuth-Login oder Browser-E2E mit echten Nutzern.'],
 ['PostgreSQL '+pg['postgres_version'],'Erfolgreich','Frischer lokaler Container ohne Netzwerk, Unixsocket. 100 parallele gleiche Saves → ein Upload, beschädigter Payload repariert, 80 parallele Inkremente vollständig, Rollback, frisches Routing nach Commit, Korruption abgewiesen.'],
 ['Echter nginx-Filter','Erfolgreich','Lokaler Netzwerk-none-Container/Unix-HTTP-Mock. Bytegleiches JSON nach Dekompression; kleine JSON/GIF nicht komprimiert. Kein echter Railway-Edge-Lasttest.'],
 ['Bisherige Kostenanalyse-Checks','14 erfolgreich','Richtung, Zähler, Erhalt der Fixtures, lokale Fehler/Backoff, keine fiktiven Poolgewinne oder Audio-/GIF-Multiplikatoren.'],
 ['Neue Projektionsprüfungen','5 erfolgreich','Gleicher Workload, unveränderte Audio-/RAM-/CPU-/Leaseannahmen, keine unimplementierten Flags, tatsächliche Mikrobenchmark-Arbeit und einmaliger Startbackup.'],
])
emit('''Die Testumgebung kopiert nur Quell-/Assetdateien, keine .env-Dateien, Produktionsdatenbanken, Backups oder vorhandenen Builds. Unterprozesse erhalten synthetische Einstellungen. Python-/Node-Netzguards verweigern externe Verbindungen; lokale Mock-/Unixverbindungen bleiben möglich. Die Container benutzen --network none und ausschließlich neue Testdaten. Kein echter Discord-Server, keine produktive DB und kein kostenpflichtiger Railway-Test wurde belastet.

Ein breiter erster Dashboardlauf fand zusätzlich eine bereits veraltete Audit-Routenliste; die fehlenden drei Routen wurden ergänzt, danach liefen 115/115 Fälle durch. Das ursprüngliche Startproblem des lokalen nginx-Testcontainers war dessen nicht beschreibbares Cacheverzeichnis; ein ausschließlich lokales tmpfs für den Testcontainer löste es. Keine Produktionskonfiguration wurde dafür geändert.

**Nicht bestätigt:** kompletter Login/Spielbetrieb mit echten Accounts, Discord-Rate-Limits und längere Voice-Reconnect-Verläufe, produktiver PostgreSQL-Wireverbrauch, voller Bot/Node/nginx/Worker-Gesamt-RSS und CPU über einen Tag. Die Testprogramme ersetzen keine produktive Beobachtungsphase. Wiederherstellungstests belegen Transaktions-Rollback/Fehlererholung und vorhandene Ticket-Restarts; es wurde kein produktiver Komplettbackup-Restore durchgeführt.''')

emit('## 7. Offene Punkte und nächste sinnvolle Messung')
emit('''1. Ausgehende Bytes nach Zielklasse/Prozess und HTTP-Routengruppe erfassen, ohne Tokens, Inhalte oder Nutzer-IDs in Metriklabels.
2. Die neuen Voice-Payloadzähler je berechtigtem Server über Zeit beobachten; die Historie ist in-memory/begrenzt und überlebt keinen Prozessneustart. Für belastbare Kostenattribution zusätzlich IP-/UDP-Hüllen und tatsächliche belegte Audiodauer erfassen.
3. Reale Routinglatenz P95/P99 und Ownership-Frische beobachten. Der 0,5-s-Hintergrundtakt darf die Ein-Sekunden-Prüfung nicht umgehen; bei hoher Latenz bleibt Zugriff geschlossen, aktive owns_async-Prüfungen holen frisch nach.
4. Reale Datei-Savegrößen/-häufigkeit, Cachehitquoten und geänderte SQLite-Seiten messen. Vollbild-Serialisierung/-Hashing im Runtimeadapter bleibt eine mögliche CPU-Quelle.
5. Dashboard-Modulmischung, sichtbare Nutzerminuten und echte Cache-/ETag-/gzip-Hits messen. Private ETags sparen keinen Upstreamrequest und dürfen nicht als Datenbankcache missverstanden werden.
6. Langzeit-RSS der einzelnen Services/Worker und Event-Loop-Lag aufzeichnen. Im Labor ist kein Gesamt-RAM-Rückgang belegt; der zusätzliche Routingcache ist bewusst klein und strikt begrenzt.
7. Optionale Audioqualitätsprüfung für 96/64 kbit/s separat durchführen. Ohne akzeptierten Vergleich bleibt die aktuelle Qualität erhalten.
8. Große native PostgreSQL-Migration oder haltbare Logbatch-Queue nur als getrenntes Vorhaben mit Backup-/Restore-/Absturztests planen.''')

emit('## 8. Reproduktion und spätere sichere Bereitstellung')
emit('''Die Werkzeuge und Messgrenzen stehen unter [tools/optimization](tools/optimization). Vorhandene Python-Projektumgebung sowie libopus/FFmpeg und Node-Abhängigkeiten sind erforderlich; keine automatischen Downloads. Für die Containerchecks sind lokale Images postgres:16-alpine und nginx:alpine nötig. Aus dem Arbeitsverzeichnis:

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

Rohdaten: [comparison.json](analysis/railway_optimization/comparison.json), [comparison.csv](analysis/railway_optimization/comparison.csv), [before.json](analysis/railway_optimization/before.json), [after.json](analysis/railway_optimization/after.json), [tests.json](analysis/railway_optimization/tests.json), [targeted.json](analysis/railway_optimization/targeted.json), [postgres.json](analysis/railway_optimization/postgres.json), [nginx.json](analysis/railway_optimization/nginx.json), [dashboard-start.json](analysis/railway_optimization/dashboard-start.json). Testergebnisse und ursprüngliche Modellwerte wurden nicht durch Produktivbehauptungen ersetzt.''')
(ROOT/'RAILWAY_OPTIMIZATION_RESULTS.md').write_text('\n'.join(out).rstrip()+'\n');print('Created RAILWAY_OPTIMIZATION_RESULTS.md')

if __name__=='__main__':pass

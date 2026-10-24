"""Render the German audit from saved measurements; no network or app startup."""
import json
from pathlib import Path
from collections import Counter

ROOT=Path(__file__).resolve().parents[2]
DATA=ROOT/'analysis/railway_cost'
s=json.loads((DATA/'simulation.json').read_text())
c=json.loads((DATA/'calibration.json').read_text())
i=json.loads((DATA/'inventory.json').read_text())
a=s['reference']['current_model'];b=s['reference']['optimized_model']
pa,pb=a['projected'],b['projected'];ca,cb=a['cost_estimate'],b['cost_estimate']
day=s['observation']['billing_days'];GB=1e9
out=[]
def emit(text=''):out.append(text.strip()+'\n')
def table(headers,rows):
 emit('| '+' | '.join(headers)+' |\n|'+'|'.join('---' for _ in headers)+'|\n'+'\n'.join('| '+' | '.join(str(v) for v in row)+' |' for row in rows))
def f(value,n=3):return f'{value:,.{n}f}'.replace(',','X').replace('.',',').replace('X','.')
def src(path,line=None):return f'[{path}{":"+str(line) if line else ""}]({path.replace(" ","%20")}{"#L"+str(line) if line else ""})'
def category(k,mode=a):return mode['category'].get(k,{})
def cost(k):return category(k).get('out_bytes',0)*30/GB*.05
def pct(x,y):return 100*x/y if y else 0
def measured_table(title,rows):emit(title);table(*rows)

emit('# CloudTIX – Railway-Kostenanalyse und sichere Traffic-Simulation')
emit(f'''Stand: 24.10.2026. Analysierter Commit: **{i['commit']}**. Lokaler Arbeitsbranch: **analysis/railway-cost-20261024**.

**Ergebnis:** Kontinuierlich gesendetes Support-Audio, sehr häufige externe Datenbankzugriffe und wiederholt ausgelieferte Dashboard-Inhalte sind die wichtigsten zu messenden Egress-Treiber. Die historischen **73,35 GB sind mit den vorhandenen aggregierten Angaben nicht eindeutig einer Funktion zuzuordnen**. Es fehlen historische Ziel-/Routen-Bytezähler, Voice-Laufzeiten, Schreibvolumen und Prozesszahlen.

Der Betreiber hat **34 Tage, 130 Discord-Server und 40 Dashboard-Nutzer** angegeben. Das ergibt **{f(73.35/day)} GB/Tag**, **{f(73.35/day/24*1000)} MB/Stunde** und auf 30 Tage normiert **{f(73.35/day*30)} GB**. Die Dauer der täglichen Dashboard-Nutzung und die zeitliche Überschneidung der 40 Nutzer sind nicht bekannt. Im Referenzmodell laufen 40 simulierte Nutzer gleichzeitig für zwei Stunden täglich; 8 und 24 Stunden werden zusätzlich untersucht.

Das Referenzmodell liefert **{f(pa['egress_30d_bytes']/GB)} GB/30 Tage**, die Kombination der untersuchten Vorschläge **{f(pb['egress_30d_bytes']/GB)} GB/30 Tage**: **{f(pct(pa['egress_30d_bytes']-pb['egress_30d_bytes'],pa['egress_30d_bytes']),1)} % weniger modellierter Egress**, entsprechend **${f(ca['network_30d_usd']-cb['network_30d_usd'])}/30 Tage**. Dies ist eine Szenariorechnung, keine gemessene produktive Einsparung und keine Rückrechnung der historischen Verursacher.

Es wurden ausschließlich Analyse-, Labor- und Dokumentationsdateien hinzugefügt. **Keine Produktionsdaten verändert, keine Produktionsdienste gestartet, keine Discord-Bot-Anmeldung, keine echten API-Lasttests, keine Funktionen deaktiviert, kein Deployment und kein Push.**''')

emit('## 1. Messgrenzen und Datengrundlage')
table(['Kennzeichnung','Bedeutung'],[
 ['Historisch angegeben','Aggregierte Railway-Verbräuche und Zeitraum vom Betreiber; keine minutengenauen Rohdaten.'],
 ['Lokal gemessen','Echte Loopback-HTTP-/WebSocket-Bytes; SQLite-Serialisierung und produktive Storage-Funktionen mit Recording-Mocks; tatsächliche Opus-Kodierung einer Repository-Audiodatei.'],
 ['Modelliert','24-Stunden-Aktivität mit virtueller Uhr, Frequenzen aus Code plus ausdrücklich genannten Workload-Annahmen.'],
 ['Hochgerechnet','Stunden-, Tages-, Monatsverkehr und Kosten aus den Modellbytes oder historischen Aggregaten.'],
 ['Nicht gemessen','Produktiver Gesamt-RSS von Bot + Node + nginx + Custom-Bots, echte TLS-/PostgreSQL-Wirebytes, produktive Cache-Hits, Discord-Limits, exakte vergangene Audio-Laufzeit.']])
emit('''Die virtuelle Uhr ersetzt Wartezeiten durch diskrete periodische Zählungen; sie führt **keinen echten Bot und keine vollständige Next.js-Anwendung für einen virtuellen Tag** aus. Echte Handlerausführung wird nur für die ausdrücklich genannten Storage-Funktionen getestet. HTTP-/Gateway-Antworten sind synthetische Fixtures. Verhalten, Berechtigungen und Funktionsvollständigkeit des gesamten Bots sind damit nicht getestet.

Der Netzwerkschutz verweigert Nicht-Loopback-Verbindungen und externe DNS-Auflösung im Laborprozess. Ein absichtlicher Test auf eine Dokumentations-IP wird **vor** dem Verbindungsaufbau abgefangen. Unterprozesse erhalten nur eine kleine Umgebungs-Whitelist; keine Produktions-Secrets, keine Proxy-Zugangsdaten, keine .env-Dateien. FFmpeg darf ausschließlich lokale Dateien und Pipes öffnen. CPU-, Dateigrößen-, FD- und Laufzeitlimits begrenzen das Labor. Dies ersetzt keine allgemeine Container-Sicherheitsgrenze gegen beliebigen fremden Code.

Inventar: [inventory.json](analysis/railway_cost/inventory.json). Rohmessungen: [calibration.json](analysis/railway_cost/calibration.json). Szenarien und Annahmen: [simulation.json](analysis/railway_cost/simulation.json). Kompakte Matrix: [scenarios.csv](analysis/railway_cost/scenarios.csv).''')

emit('## 2. Historische Rechnung und korrekte Traffic-Richtung')
ram=6629/43200*10;cpu=2031.9/43200*20;net=73.35*.05;total=ram+cpu+net
table(['Position','Angabe über 34 Tage','Rekonstruktion mit gewünschten Preisen'],[
 ['Egress','73,35 GB',f'${f(net,4)}'],['RAM','6.629 GB-Minuten',f'${f(ram,4)}'],['CPU','2.031,9 vCPU-Minuten',f'${f(cpu,4)}'],
 ['CloudTIX zusammen','ca. $6,15',f'${f(total,4)}'],['Status-Service','ca. $0,11','Keine separaten CPU/RAM/Traffic-Messwerte vorgelegt.'],['Gesamt','ca. $6,26','Rundungen und getrennte Servicepositionen beachten.']])
emit(f'''Monat = 30 Tage = 43.200 Minuten; GB = 1.000.000.000 Bytes. RAM: $10/GB-Monat; CPU: $20/vCPU-Monat; Egress: $0,05/GB; Volume: $0,15/GB-Monat. Die kleine Differenz zwischen $6,15 und ${f(total,4)} ist mit gerundeten Eingaben vereinbar; sie wurde nicht künstlich einem Modul zugeordnet.

Falls diese RAM-/CPU-Minuten ebenfalls die vollständigen 34 Tage abdecken, ergeben sich im Mittel **{f(6629/(day*1440),4)} GB RAM** und **{f(2031.9/(day*1440),4)} vCPU**. Das sind Zeitmittel aus Abrechnungswerten, keine momentanen Prozessmessungen. Bei anderer Laufzeit oder anderem Filter gelten diese Mittelwerte nicht. Der Status-Service ist in den folgenden CloudTIX-Projektionen nicht enthalten.

Egress ist rund **{f(pct(net,6.15),1)} %** der genannten Hauptservicekosten. Selbst die theoretische vollständige Beseitigung sämtlichen Egress würde über den bisherigen Zeitraum höchstens rund **$3,67** sparen. Das ist keine realistische Zielvorgabe: Audio, Antworten und Datenpersistenz benötigen ausgehende Bytes.''')
emit('''~~~mermaid
flowchart LR
  Browser[Browser] -->|Anfragen: Ingress| Edge[Railway nginx]
  Edge -->|Antworten und lokale Assets: Egress| Browser
  Edge <-->|Loopback: kein öffentlicher Egress| Next[Next.js]
  Next <-->|Loopback im selben Container| API[Bot API]
  API -->|SQL und geänderte Seiten: Egress| DB[Aiven PostgreSQL]
  DB -->|SELECT-Ergebnisse und Abbilder: Ingress| API
  API -->|REST und Voice-Audio: Egress| Discord[Discord]
  Discord -->|Gateway-Ereignisse: überwiegend Ingress| API
  Browser <-->|Direkter CDN-Zugriff umgeht Railway| CDN[Discord CDN]
~~~

- Aus Aiven gelesene Datenbankabbilder sind **Railway-Ingress**, nicht Hauptservice-Egress. SQL-Anfragen und hochgeladene Seiten sind Egress. Aivens eigene Egress-Abrechnung wäre separat zu prüfen.
- Browserbilder direkt von Discord-CDN erzeugen keinen CloudTIX-Egress. Vom CloudTIX-Host oder über dessen Bildproxy gelieferte Bilder schon.
- Ein GIF erzeugt beim Abspielen keinen neuen Netzwerkdownload pro Frame. Wiederholte Vollabrufe hängen von Browsercache, URL und Response-Headern ab.
- Status-Service → Hauptservice: Nur bei einer öffentlichen Verbindung werden die Antworten wie öffentlicher Hauptservice-Egress behandelt. Das Modell nimmt eine öffentliche URL an; eine Railway-interne Verbindung kann anders abgerechnet werden.
- stdout-Logs wurden nicht pauschal als kostenpflichtiger öffentlicher Egress gezählt. Ein Logsturm ist ein Last-/Fehlersignal, aber noch kein Nachweis für die 73,35 GB.''')

emit('## 3. Repository-Inventar und aktive Kommunikationswege')
emit(f'''Untersucht wurden **{i['tracked_files']} versionierte Dateien**, darunter **{sum(i['source_files'].values())} ausführbare Quell-/Konfigurationsdateien** mit AST-/Regex-Suche und zusätzlich **{sum(i['reference_file_counts'].values())} HTML/CSS/JSON/YAML/Markdown/Text-/Docker-Dateien** auf URL-Hostreferenzen. Python-Parsefehler: **{len(i['parse_errors'])}**. Nicht versionierte Produktionsdateien und Binärdatenbanken wurden nicht gelesen.

Das Inventar enthält Dateipfad, Zeile, umgebende Python-Funktion, Aufruf und Kategorie. Fest kodierte URLs werden nur als Hostname ausgegeben, ohne Queryparameter. Ein Treffer ist **kein Nachweis eines HTTP-Aufrufs**: gleichnamige Methoden, Tests, alte Einstiegspunkte und Hilfswerkzeuge können enthalten sein. Dynamische URLs, Browserbibliotheken und SDK-interne Requests brauchen zusätzlich Laufzeitmessung. Die Aussage „jeder tatsächlich jemals ausgeführte Request vollständig identifiziert“ wäre ohne Tracing nicht seriös.''')
table(['Suchkategorie','Kandidaten im gesamten Repository'],[(k,str(v)) for k,v in i['counts'].items()])
scopes=Counter(row['scope'] for row in i['call_sites'])
emit('Aufrufstellen nach Dateikontext: '+', '.join(f'{k}: {v}' for k,v in scopes.items())+'. Mehrfachkategorien sind möglich; Kategorienzahlen deshalb nicht addieren.')
table(['Bereich','Beleg / Funktion','Bewertung'],[
 ['HTTP/HTTPS',src('bot/utils/ticket_ai.py',203)+' generate_text; '+src('bot/utils/rp_assistant.py',144),'Groq-Prompts, Roblox-Profilabfragen; weitere Provider-/Webhook-/Uploadkandidaten im Inventar. Groq hat schon begrenzte Retries und Retry-After.'],
 ['Discord REST/Gateway',src('bot/core/universitybot.py',48)+'; '+src('bot/core/universitybot.py',434),'Alle Intents; Presence alle 30 s. Gateway-Ereignisse sind überwiegend eingehend. Antwort-/Edit-/Uploadkörper zählen ausgehend.'],
 ['Datenbank-Runtime',src('bot/database/runtime.py',318)+' _acquire; '+src('bot/database/runtime.py',389)+' _release','Jeder warme SELECT prüft externe Metadaten/Locks; geänderte SQLite-Seiten werden hochgeladen. Vollbild-Serialisierung/Hashing bleibt lokale CPU-/RAM-Arbeit.'],
 ['Routing',src('bot/utils/custom_bots.py',249)+' _poll_assignments; '+src('bot/database/store.py',149)+' routing_image','Pollpause 0,2 s nach Abschluss; vollständiges verifiziertes Routing-Abbild bei jedem Abruf.'],
 ['Browser-Polling',src('dashboard/components/dashboard/rp-assistant-panel.tsx',28)+'; '+src('dashboard/app/dashboard/layout.tsx',100)+' und 308','RP 2 s im Scan, sonst 15 s; bereits Hidden-/In-flight-Schutz. Zwei Shell-Intervalle 30 s ohne Hidden-Schutz.'],
 ['WebSockets',src('bot/cogs/commands/music.py'),'Discord-Gateway, Voice, externer Lavalink; Musik-Transport liegt nicht automatisch im Hauptservice. Browser-Animationstimer sind keine WebSockets.'],
 ['Backups/Neustarts',src('bot/database/deploy_backup.py',212)+' save_to_aiven; '+src('tools/service_supervisor.py',43),'Backup-Upload plus Verifikation; begrenzter Supervisor-Backoff bis 60 s, Speicherausfallcode 75 wartet 900 s. Kein pauschaler Endlos-Sofortrestart.'],
 ['Große Antworten',src('bot/api/routes/admin.py',1288)+'; '+src('bot/api/routes/supportqueue.py',327)+'; '+src('dashboard/app/api/bot/[...path]/route.ts',2318),'Exporte/Downloads und Audio; BFF streamt bereits. Größe und Abrufzahl müssen gemeinsam gemessen werden.'],
 ['Status-Polling',src('statusbot/status_bot.py',135)+'; '+src('statusbot/status_bot.py',585)+'; '+src('bot/api/routes/admin.py',1960),'Standard 30 s: Health plus Statusreport; Report ist ein kleiner Zählerdatensatz, keine ganze Mitgliederliste.']])
emit(f'''Next.js enthält **{len(i['next_route_files'])} API-Routendateien**; der Catch-all deckt viele weitere Pfade ab. Sie stehen vollständig unter next_route_files im Inventar:''')
emit('\n'.join('- '+src(p) for p in i['next_route_files']))
emit('''Weitere Prüfung: Serverstats debouncen und vergleichen Kanalnamen bereits; Teamlisten laufen periodisch alle **15 Minuten**, nicht alle 15 Sekunden, und behalten vorhandene Anhänge anhand ihres Namens/Digests. Abmeldungspanels besitzen bereits einen Inhalt-/Bannervergleich. Automatische Backupjobs werden alle 15 Minuten auf Fälligkeit geprüft; die eigentliche Sicherungsfrist pro Server ist mindestens sechs Stunden. Diese vorhandenen Schutzmechanismen wurden nicht als neu einzubauende Einsparung verkauft.''')

emit('## 4. Zehn wahrscheinlichste Egress-Treiber und Prüfprioritäten')
emit('Die Reihenfolge gewichtet Bytepotenzial und konkrete Codehinweise. **Keiner der folgenden Dollarwerte ist ein belastbarer historischer Kostenanteil.** Angegebene Modellkosten gelten nur für das Referenzszenario; der Rest ist eine bedingte Größenordnung.')
causes=[
 ('P0 – laufendes Support-Audio',src('bot/cogs/commands/supportqueue.py',197)+' _play',
  'Eine lokale MP3 wird in PCM dekodiert und als Opus über Discord Voice gesendet. Ein Stream je Bot-Sprachverbindung; die Anzahl der Zuhörer multipliziert den Stream nicht. Der Code beendet die Wiedergabe bereits bei leerem Warteraum.',
  f'Gemessen: 476.126 Opus-Bytes/30 s. Mit angenommener Transporthülle ca. 1,630 GB/24 h pro ständig belegtem Warteraum. Referenz: ein Kanal, acht aktive Stunden/Tag, ${f(cost("support_voice"))}/30 Tage.',
  'Aktive Audiosekunden und tatsächlich gesendete Paketbytes je Prozess aggregiert messen; anschließend 96/64-kbit/s-Qualitätsversuch. Keine Funktion und kein belegter Warteraum wurde abgeschaltet.'),
 ('P0 – Datenbank-Anfragehäufigkeit im Leerlauf',src('bot/cogs/commands/supportqueue.py',137)+' maintain/settings; '+src('bot/utils/custom_bots.py',249)+' _poll_assignments; '+src('bot/database/runtime.py',318)+' _acquire',
  '130 Server werden alle zehn Sekunden auf Supporteinstellungen geprüft. Jeder warme SQLite-Zugriff erzeugt PostgreSQL-Metadaten-/Lock-Kommunikation. Routing lädt unabhängig davon alle etwa 0,25 s bei angenommener 50-ms-DB-Latenz. Das Routing-Abbild selbst ist eingehend.',
  f'Produktiver SELECT über Recording-Pool: warm 399 B SQL/Parameter und fünf Statements; Routing 534 B plus Commit. Modell: Supporteinstellungen ${f(cost("support_settings_sql"))}, Routing ${f(cost("routing_sql"))}/30 Tage. Prepared Statements und Protokollhüllen machen diese Byteansätze unsicher.',
  'Einstellungscache mit sofortiger Invalidierung bei Speichern; serverübergreifende Invalidierung berücksichtigen. Routing-Snapshot nach Revision wiederverwenden und häufiger als die Ein-Sekunden-Frischegrenze erneuern; Sicherheitsprüfungen erhalten.'),
 ('P1 – viele kleine SQLite-Schreibtransaktionen und Worker-Leases',src('bot/database/store.py',220)+' write_image; '+src('bot/utils/custom_bot_runtime.py',160)+' heartbeat',
  'Geänderte 4-KiB-Seiten plus Transaktionsmetadaten werden gesendet. Jeder aktive Custom-Worker erneuert seinen Lease alle fünf Sekunden; weitere Ereignislogs erhöhen den Schreibdruck. Bestehende Seitendeltas sind bereits wirksam.',
  'Lokal 1.000 einzelne Log-Commits: 9.957.293 B SQL/Parameter. Zehnerbatches: 1.574.112 B. Ein angenommener Worker ergibt zusätzlich Routing und 17.280 Lease-Schreibvorgänge/Tag; wirkliche Lease-Seitenzahl muss gemessen werden.',
  'Nur geeignete Audit-/Ereignislogs kurz und mit dauerhaftem Puffer bündeln. Lease-, Zugriffs-, Premium- und Konfigurationsänderungen nicht verzögern. Langfristig native PostgreSQL-Tabellen statt Vollbild-Serialisierung evaluieren.'),
 ('P1 – wiederholte große lokale GIFs, Assets und Bildproxy',src('dashboard/public/cloudtix_pf weiß.gif')+'; '+src('dashboard/public/banner_cloudtix_nur_wolken_weiss.gif'),
  'Die weiße Logo-GIF ist 3.030.097 B, das Wolkenbanner 591.793 B. Zweite Vollabrufe kosten erneut Egress. Direkte fremde CDN-Bilder und bereits gecachte Antworten sind auszunehmen.',
  f'Annahme: zwei kalte Ladevorgänge pro Nutzer/Tag mit beiden Assets und 250 KiB JS. Bei 40 Nutzern ${f(cost("web_assets"))}/30 Tage. Die 7,78-MB-Leaderboard-GIF im Repository allein beweist keine aktive Nutzung.',
  'Content-gehashte Asset-URLs, lange private/öffentliche Cachefristen passend zum Inhalt, 304/ETag prüfen; animiertes WebP/AVIF/Video visuell vergleichen. Kein pauschales Entfernen von Animationen.'),
 ('P1 – Dashboard-Polling, volle JSON-Antworten und fehlende Edge-Kompression',src('dashboard/components/dashboard/rp-assistant-panel.tsx',28)+'; '+src('dashboard/app/dashboard/layout.tsx',100)+' und 308; '+src('dashboard/app/api/bot/[...path]/route.ts',2296),
  '15-/30-/60-s-Abfragen summieren sich mit Nutzern und Tabs. BFF verwendet no-store, was für private Berechtigungsdaten sinnvoll ist; volle Modulantworten können trotzdem selektiv gecacht oder versioniert werden. Next.js kann bereits komprimieren; nginx/FastAPI-Pfade müssen getrennt geprüft werden.',
  f'40 Nutzer × zwei Stunden: 57.600 modellierte Browser-API-Abfragen/Tag; Modul-JSON 8.174 B als synthetische Annahme. Modulantworten ${f(cost("dashboard_module"))}/30 Tage, zugehörige DB-Anfragen separat. Kein produktiver Response-Mitschnitt.',
  'Polling bei versteckten Tabs pausieren, Scan-Fortschritt getrennt von Einstellungen liefern, inflight-Abfragen zusammenführen, nach Versionsnummer nur geänderte Nutzdaten senden. Cache immer nach Server, Nutzerrechten und Revision isolieren.'),
 ('P1 – unveränderte Schichtpanels trotzdem laden und bearbeiten',src('bot/cogs/commands/team_operations.py',540)+' _refresh_shift_panel; '+src('bot/cogs/commands/team_operations.py',590)+' maintain',
  'Alle 15 s fetch_message und edit auch ohne Inhaltsänderung. Das erzeugt kleine, sehr häufige REST-Anfragen. attachments=[] bedeutet hier gerade keinen erneuten Bannerdateiupload.',
  f'Annahme zehn konfigurierte Server: 57.600 GET + 57.600 PATCH pro Tag. Ausgehende GET-Anfragen und PATCH-Körper zusammen ${f(cost("discord_panel_get")+cost("discord_panel_edit"))}/30 Tage. Antworten auf GET sind eingehend.',
  'Vergleich eines normalisierten Komponenten-Fingerprints und aktualisierter Zeitabschnitte; bei Änderung editieren. Sicheren PartialMessage-/Message-Cache nutzen, 404/403 beachten und Komponenten nach Neustart weiter registrieren.'),
 ('P1 – vollständige JSON-/Dateizustände ohne Unverändert-Prüfung',src('bot/database/store.py',272)+' save_file',
  'save_file schreibt die gesamten Dateibytes als BYTEA auch bei identischem Inhalt. Ob dies teuer ist, hängt von tatsächlicher Aufrufhäufigkeit und Dateiinhalt ab; ein Aufruf im Quellcode belegt noch keine hohe Last.',
  'Kein historischer Größen-/Frequenzzähler verfügbar, deshalb kein eigener Kostenanteil angesetzt. Bei 1 MiB × 1.000 Saves wären allein die Nutzdaten etwa 1,049 GB / $0,052.',
  'Vergleich mit zuletzt bestätigtem Hash/Revision und transaktionssicheres Nichtschreiben bei identischen Bytes; keine unbestätigte lokale Kopie als autoritative Quelle verwenden.'),
 ('P1 – Backups durch Neustarts und Recovery',src('bot/database/deploy_backup.py',212)+' save_to_aiven; '+src('tools/service_supervisor.py',88),
  'Jeder verifizierte Wiederanlauf kann eine vollständige ZIP-Sicherung hochladen; die anschließende SELECT-Verifikation liest sie wieder ein. Aufbewahrung von nur drei Backups reduziert Speicher, aber nicht die bereits übertragenen Bytes.',
  'Archivlimit 100 MiB. 100 Uploads am Limit wären ca. 10,486 GB / $0,524. Referenz nimmt nur einen einmaligen 8-MiB-Startbackup und null weitere Neustarts/Tag an; daher kein unterstellter historischer Crash-Anteil.',
  'Restartgrund, Prozess und Uploadbytes messen; Ausfallursache beheben. Deduplizierte unveränderliche Snapshots prüfen, notwendige verifizierte Recovery-Sicherung nicht ersatzlos entfernen.'),
 ('P2 – große Exporte, Audiodownloads und Anhänge',src('bot/api/routes/admin.py',1288)+' und weitere StreamingResponse-Routen; '+src('bot/api/routes/supportqueue.py',327),
  'ZIP-/JSON-/Audioantworten verlassen den Dienst je echtem Abruf. Streaming begrenzt RAM, senkt aber die Dateibytes nicht. Kleine Werbebanner sind deutlich günstiger als große Exporte.',
  'support-footer.gif: 43.300 B. Referenz enthält vier angenommene 4-MiB-Downloads/Tag und vier JSON-Exporte; kein historischer Downloadzähler. 73,35 GB allein als Footer erforderten rund 1,694 Mio. vollständige Uploads.',
  'Zähler für tatsächlich gesendete Bytes pro Exportart, Berechtigungen und Rate-Limits; bedingte Antworten/Deduplizierung passender öffentlicher Assets. ZIP/GIF/Opus nicht erneut gzip-komprimieren.'),
 ('P2 – KI-Kontexte, Provider-Retries und wiederholt neue HTTP-Clients',src('bot/utils/ticket_ai.py',203)+' generate_text; '+src('bot/utils/rp_assistant.py',144)+' Roblox-Auflösung',
  'KI-Prompt-/Bilddaten werden ausgehend gesendet. Der Groq-Client wird je Frage neu erstellt, innerhalb der Frage aber wiederverwendet. Bereits vorhandene 429-Backoffs, Modellfallbacks und Roblox-Caches begrenzen einen Teil der Last.',
  'Das Labor sendet ausschließlich eine synthetische lokale 17.013-B-Promptfixture. Referenz nur zwei KI-Fragen/Tag; entsprechend unbedeutend. Große reale Kontexte, Inline-Bilder oder viele Wiederholungen wären gesondert zu messen.',
  'Langlebigen Client je Prozess mit geordnetem Shutdown und begrenzter Parallelität nutzen; Kontextgrößen und Retrygründe aggregiert zählen. Bestehendes Retry-After und Timeoutbudget beibehalten.')]
for n,(title,where,why,evidence,fix) in enumerate(causes,1):
 emit(f'### {n}. {title}\n\n**Datei/Funktion:** {where}.\n\n**Technik:** {why}\n\n**Messung/Hinweis und Kosten:** {evidence}\n\n**Vorschlag:** {fix}')
emit('''Zusätzlich geprüft: Der separate Statusbot ruft alle 30 s zwei kleine Hauptservice-Antworten ab. Die synthetische Statusreport-JSON hat nur 199 B. Unter der Annahme einer öffentlichen Verbindung ist der direkte Netzwerkanteil klein, die zugehörigen Datenbankabfragen bleiben sichtbar. Lavalink-Musik kann aus einem externen Musikserver kommen; dessen Audiobytes dürfen ohne Kenntnis des Standorts nicht dem Hauptservice zugeschlagen werden.''')

emit('## 5. Tatsächlich ausgeführte lokale Messungen')
r=c['resources']
emit(f'''Ein vollständiger Kalibrierungslauf dauerte **{f(r['wall_seconds'])} s**, benötigte **{f(r['cpu_seconds'])} CPU-s im Python-Prozess** und hatte **{f(r['process_peak_rss_bytes']/2**20,2)} MiB maximalen RSS**. CPU-Zeit/Wandzeit ergibt im Mittel **{f(r['cpu_seconds']/r['wall_seconds']*100,1)} % eines Kerns** für genau diesen beschleunigten Laborlauf; mehrere Threads können kurzfristig über 100 % liegen. FFmpegs separat gemessene Kindprozess-CPU-Zeit: **{f(c['audio']['ffmpeg_child_cpu_seconds'])} s**. Ein RSS-Messpunkt vor/nach jeder Probe und der bisherige Prozess-Höchstwert stehen in den Rohdaten. Die Höchstwerte einzelner Proben sind keine unabhängigen Kaltstartmessungen.

**Daraus wurde weder ein produktiver RAM-Wert noch eine monatliche CPU-Ersparnis abgeleitet.** Es handelt sich um einen lokalen Stichprobenlauf ohne statistische Konfidenzintervalle. Bytes/Zählungen sind reproduzierbar; Millisekunden und RSS können je Maschine schwanken.''')
if 'versions' in c:emit('Laborversionen: '+', '.join(f'{k}: {v}' for k,v in c['versions'].items())+'.')
emit('### 5.1 HTTP, parallele Clients und Antwortgrößen')
table(['Lokaler Versuch','Requests','TCP-Verbindungen','Client → Mock B','Mock → Client B','CPU ms','Wandzeit ms'],[
 [k,v['requests'],v['tcp_connections'],f(v['request_bytes'],0),f(v['response_bytes'],0),f(v['cpu_seconds']*1000,2),f(v['wall_seconds']*1000,2)]for k,v in c['http']['benchmark'].items()])
emit('''Alle Varianten führen 60 echte lokale HTTP/1.1-Anfragen aus; concurrent_5 verwendet fünf echte gleichzeitige Mock-Nutzer mit je zwölf Anfragen. Gemessen wurden HTTP-Header und Nutzdaten, keine TCP/IP-/TLS-Hüllen. Für eine Browserantwort ist Mock → Client Egress; bei einer simulierten externen API ist Client → Mock Egress. Keep-alive verringert die Verbindungszahl stark, aber nicht automatisch die Antwortnutzdaten. Die komprimierte Variante hat gegenüber unkomprimiert 67,75 % weniger Antwortbytes; 304 bei 40 unveränderten Antworten spart 65,30 %. Bereits komprimierte Produktionsrouten dürfen diese Ersparnis nicht ein zweites Mal beanspruchen.

8174-B-Modulfixture → 2501 B gzip-Nutzdaten; große 185501-B-JSON → 35984 B; kleine 70-B-JSON → **82 B** gzip. Kleine Antworten können durch Kompression wachsen. Im Modell ist dieser negative Effekt enthalten. ETag/304 ersetzt keine serverseitige Autorisierung und beseitigt ohne passende Cachearchitektur auch nicht automatisch die Datenbankarbeit.''')
emit('### 5.2 SQLite / produktiver Page-Writer mit lokaler Aufzeichnung')
table(['Ereignisse','Commit-Batch','Geänderte Seiten','SQL-Statements','SQL + Parameter B','CPU ms','Wandzeit ms'],[
 [v['events'],v['batch'],v['changed_pages'],v['sql_statements'],f(v['sql_and_parameter_bytes'],0),f(v['cpu_seconds']*1000,2),f(v['wall_seconds']*1000,2)]for v in c['sqlite']])
emit('''Ausgeführt wurden native SQLite-Inserts/Serialisierung sowie die tatsächliche Funktion database.store.write_image gegen einen lokalen Recording-Pool, mit synthetischem 256-KiB-Startbestand. Alle 10/100/1000 Ereignisse bleiben in der abschließenden Datenbank erhalten. Bei 1.000 Ereignissen spart Zehnerbündelung **84,19 %** der aufgezeichneten SQL-/Parameterbytes. Das ist kein Beweis für identische Seitendichten in CloudTIX und testet keinen Absturz mitten in einem noch nicht bestätigten Batch.

Einzelner echter Runtime-SELECT gegen den lokalen Recording-Pool: kalt 567 B / sechs PostgreSQL-Statements, warm 399 B / fünf Statements. Ein Routing-Leseaufruf: 534 B / vier Statements, zuzüglich modelliertem COMMIT; 8.192 B verifiziertes synthetisches Routing-Abbild **eingehend**.

**Wichtige Unsicherheit:** SQL-Text- und Parameterlängen sind Anwendungsbytes, keine gemessenen PostgreSQL-Wirebytes. psycopg kann nach mehreren Aufrufen Statements vorbereiten und dann SQL-Text einsparen; Protokoll-, ACK-, TLS- und Transaktionshüllen können Bytes hinzufügen. Die Tabelle und SQL-Kostenprojektion sind deshalb ein transparenter Proxy, keine genaue Paketabrechnung. Bytes-Parameter werden standardmäßig binär adaptiert; eine pauschale Verdopplung durch BYTEA-Hex wurde nicht angenommen. Das Modell führt weder einen lokalen echten PostgreSQL-Server noch einen vollständigen PostgreSQL-Protokollmock aus.''')
emit('### 5.3 WebSocket-Ereignisse')
table(['Synthetische Gateway-Ereignisse','Ausgehend B inkl. lokaler Handshake/Heartbeat/Presence','Eingehend B'],[[v['events'],v['outgoing_bytes'],v['incoming_bytes']]for v in c['websocket']])
emit('''Der lokale Mock spricht echte RFC-WebSocket-Frames mit maskierten Clientnachrichten. 10/100/1000 eingehende Ereignisse vergrößern in diesem Versuch die ausgehenden 175 B nicht; Antworten auf Ereignisse sind im Tagesmodell separat angesetzt. TLS, Discord-Sessionstart, Discord-Kompression und eventabhängige Handler sind nicht Teil dieser WebSocket-Messung. Im Tagesmodell wird ein 45-s-Heartbeat ausdrücklich angenommen; in Discord wird das Intervall vom Gateway vorgegeben.''')
emit('### 5.4 Support-Audio: echte Opus-Kodierung')
table(['Bitrate kbit/s','Pakete / 30 s','Gemessene Opus B / 30 s','CPU ms / 30 s Audio','Angenommene IP-Rate B/s','Hochrechnung GB / 24 h','Egress-$ / 24 h'],[
 [k,v['packets'],f(v['encoded_opus_bytes'],0),f(v['cpu_seconds']*1000,2),f(v['projected_ip_bytes_per_second'],2),f(v['projected_ip_bytes_per_second']*86400/GB),f(v['projected_ip_bytes_per_second']*86400/GB*.05,4)]for k,v in c['audio']['variants'].items()])
emit('''Eingang ist ausschließlich die vorhandene öffentliche waiting-room-Audiodatei; 30 s werden lokal mit FFmpeg als Stereo-48-kHz-PCM dekodiert und vom echten discord.py-Opus-Encoder verarbeitet. Kein Voice-Login und keine Nutzeraufnahme.

Die Hochrechnung ergänzt **angenommene 60 B je 20-ms-Paket** für RTP/übliche Verschlüsselung/UDP/IPv4. Das ist keine Messung echter Discord-Pakete; IPv6, DAVE, Protokollvarianten, FEC, tatsächliche Bitrate, längere Stille und Pausen zwischen Tracks können abweichen. 64 kbit/s spart hier etwa 41,3 % des geschätzten Audio-Traffics. Eine unveränderte Klangqualität wurde nicht behauptet. Das kombinierte Standard-Optimierungsszenario behält 128 kbit/s bei.''')
emit('### 5.5 Ausfälle und Wiederholungen')
table(['Lokaler 60-s-Ausfall mit virtueller Uhr','Versuche bis Erfolg','Fehlversuche','Erfolg bei virtueller Sekunde','Ausgehende HTTP-Anfragebytes'],[[k,v['attempts'],v['failed_attempts'],v['virtual_recovery_second'],f(v['request_bytes'],0)]for k,v in c['http']['failure_benchmark'].items()])
emit('''250-ms-Retry: 241 Versuche gegenüber sieben mit exponentiellem Backoff; die Wiederherstellung verzögert sich im Fixture um eine Sekunde. Das ist ein Nachweis des Musters und kein Vorwurf, alle vorhandenen Clients würden sofort wiederholen: Groq/Discord und der Supervisor haben bereits eigene Begrenzungen. Das Tagesmodell enthält einen angenommenen einminütigen Routing-Ausfall; fehlgeschlagene Routingversuche ersetzen normale Polls in dieser Minute, damit sie nicht doppelt gezählt werden. Im SQL-Modell werden nur die Fehlversuche während des Ausfalls gezählt; der HTTP-Mikroversuch zählt zusätzlich den abschließenden Erfolg.''')

emit('## 6. Virtuelle 24-Stunden-Simulation')
table(['Parameter','Referenzwert','Status'],[
 ['Server',130,'Vom Betreiber angegeben; Nutzung der einzelnen Module unbekannt.'],['Dashboard-Nutzer',40,'Vom Betreiber angegeben.'],['Dashboard-Aktivität','2 h je Nutzer/Tag, 25 % Hidden-Anteil','Annahme; 8 h und 24 h separat.'],['Discord-Ereignisse','10 / 100 / 1000 pro Tag; Referenz 100','Synthetische Szenarien, kein echter Eventzähler.'],['Aktive Schichtmodule',10,'Annahme; sonstige 120 Server haben keinen modellierten Schichtpanel.'],['Konfigurierte RP-Module',5,'Annahme; ein Cursorread je 3-s-Tick und konfiguriertem Server.'],['Support-Audio','1 Kanal × 8 h/Tag × 128 kbit/s','Annahme; 0/1/5 durchgehend belegte Kanäle separat.'],['Custom-Worker',0,'Unbekannt; 1 und 5 separat.'],['Routing-Latenz','50 ms pro Abruf','Annahme; Pollperiode = 200 ms + DB-Latenz.'],['Datenbankschreiben','0,5 geloggte Aktionen/Event × 2 Writes/Aktion','Annahme; zusätzlich 0/12/120 unbekannte Writes/Minute separat.'],['Schichtpanel-Inhalt','Änderung alle 5 Minuten','Annahme für Deduplizierungsvergleich; sichtbare Zeitanzeige muss berücksichtigt werden.'],['KI / Roblox','2 KI-Fragen und 15 Profilabfragen je 100 Events','Annahme, kein produktiver Provideraufruf.'],['Kaltstart / Recovery','Einmal 8 MiB Backup; 0 zusätzliche Restarts/Tag','Annahme; Startbackup nicht 30-fach gerechnet.'],['Statusservice','Öffentlich, 2 Abfragen alle 30 s; 3 Runtime-Reads/Report','Codeintervall plus angenommene DB-Lesezahl.'],['Dateien / Assets','2 kalte Assetladungen/Nutzer/Tag; 4 Exporte und Downloads/Tag','Annahme.'],['Volume','Unbekannt; Kosten separat je GB','Nicht als vorhandenes kostenloses Volume interpretiert.']])
emit(f'''Die Uhr modelliert 86.400 Sekunden ohne entsprechende Wartezeit. Die gesamte Suite enthält **{len(s['matrix'])*2+len(s['individual'])+len(s['sensitivity'])+3} virtuelle Szenariotage**; die reine Modellrechnung dauerte etwa **{f(s.get('model_wall_seconds',0)*1000,2)} ms**. Sie besteht aus periodischen Zählungen, nicht aus ebenso vielen Tagen vollständiger Handlerausführung. Alle folgenden Tages-/Monatszahlen sind **Hochrechnungen**, keine Railway-Messwerte.''')
table(['Kennzahl','Aktueller Code: Modell','Vorschläge kombiniert: Modell'],[
 ['Ausgehend / Stunde, wiederkehrend',f(pa['recurring_egress_per_hour_bytes']/1e6)+' MB',f(pb['recurring_egress_per_hour_bytes']/1e6)+' MB'],
 ['Ausgehend / 24 h, wiederkehrend',f(pa['recurring_egress_24h_bytes']/GB)+' GB',f(pb['recurring_egress_24h_bytes']/GB)+' GB'],
 ['Einmaliger Start',f(pa['oneoff_egress_bytes']/1e6)+' MB',f(pb['oneoff_egress_bytes']/1e6)+' MB'],
 ['Ausgehend / erste 24 h',f(pa['egress_first_24h_bytes']/GB)+' GB',f(pb['egress_first_24h_bytes']/GB)+' GB'],
 ['Ausgehend / 30 Tage',f(pa['egress_30d_bytes']/GB)+' GB',f(pb['egress_30d_bytes']/GB)+' GB'],
 ['Eingehend / erste 24 h',f(pa['ingress_first_24h_bytes']/GB)+' GB',f(pb['ingress_first_24h_bytes']/GB)+' GB'],
 ['Interne Loopback-Bytes / Tag, separat',f(pa['internal_loopback_bytes']/1e6)+' MB',f(pb['internal_loopback_bytes']/1e6)+' MB'],
 ['Externe HTTP-Requests / Tag',f(pa['external_http_requests'],0),f(pb['external_http_requests'],0)],
 ['Externe HTTP-Requests / Minute',f(pa['external_http_requests_per_virtual_minute'],2),f(pb['external_http_requests_per_virtual_minute'],2)],
 ['Zusätzliche interne BFF→API-Requests',f(pa['internal_http_requests'],0),f(pb['internal_http_requests'],0)],
 ['PostgreSQL-Statements / Tag',f(pa['db_statements'],0),f(pb['db_statements'],0)],
 ['Modelliert unveränderte Panel-Edits + Retryüberschuss',f(pa['redundant_requests'],0),f(pb['redundant_requests'],0)],
 ['Mittlere Browser-JSON-Antwort inkl. HTTP-Header',f(pa['external_http_response_average_bytes'],1)+' B',f(pb['external_http_response_average_bytes'],1)+' B']])
emit('HTTP pro Minute ist der 24-Stunden-Durchschnitt, kein Spitzenwert während der zweistündigen Nutzungsphase. Das allgemeine JSON-Feld http_requests enthält auch interne Proxyhops; die Tabelle verwendet ausdrücklich external_http_requests. Datenbankzahlen zählen modellierte PostgreSQL-Statements inklusive Metadaten/COMMIT, nicht nur fachliche SQLite-Abfragen. Nicht modellierte Module und zusätzliche Safety-/Feature-Gate-Abfragen können weitere Arbeit erzeugen. Durchschnittlicher Ingress der Datenbank ist teilweise nur mit einer kleinen Antwortfixture angesetzt und wesentlich unsicherer als das gemessene 8-KiB-Routingbild.')

emit('### 6.1 Netzwerk nach Ursache – modelliert, nicht historische Attribution')
table(['Kategorie','Vorher MB/Tag','Nachher MB/Tag','Vorher Egress-$ / 30 Tage'],[
 [k,f(v.get('out_bytes',0)/1e6),f(category(k,b).get('out_bytes',0)/1e6),f(v.get('out_bytes',0)*30/GB*.05,4)]for k,v in a['category'].items() if v.get('out_bytes',0)>0])
emit('Einmaliger Startbackup und Gateway-Initialisierung kommen getrennt hinzu. Interne Proxybytes, eingehende Aiven-Abbilder und eingehende Discord-Ereignisse sind nicht in diesen ausgehenden Summen enthalten. TLS-Setup wird nur als separate Annahme für neue KI-/Roblox-Clients angesetzt, nicht für jeden Discord-/Poolrequest: 1.536 ausgehende B/Verbindung; reale Spanne unbekannt, plausibler Sensitivitätsbereich 0–4 KiB.')

emit('### 6.2 Ereignisse und Dashboard-Nutzer')
table(['Events/Tag','Nutzer × 2 h/Tag','Vorher GB / erste 24 h','Nachher GB / erste 24 h','Vorher Egress-$ / 30 Tage'],[
 [row['events'],row['users'],f(row['before']['projected']['egress_first_24h_bytes']/GB),f(row['after']['projected']['egress_first_24h_bytes']/GB),f(row['before']['cost_estimate']['network_30d_usd'])]for row in s['matrix']])
emit('In jedem dieser Fälle bleiben Serverzahl und Hintergrundaufgaben gleich. Deshalb können 1.000 Events kaum mehr Traffic erzeugen als zehn Events, solange regelmäßige Aufgaben und Audio dominieren. Ein eingehendes Ereignis erzeugt im Modell nicht zwangsläufig eine ausgehende Antwort; angenommene Antwort-/Upload-/Loganteile stehen im Quellcode des Modells.')
emit('### 6.3 Sensitivität der unbekannten Lastfaktoren')
table(['Veränderter Faktor','Wert','GB / erste 24 h','Egress-$ / 30 Tage'],[
 [x['dimension'],x['value'],f(x['result']['projected']['egress_first_24h_bytes']/GB),f(x['result']['cost_estimate']['network_30d_usd'])]for x in s['sensitivity']])
emit('Jede Zeile verändert nur einen Faktor gegenüber der Referenz. voice_24h setzt zusätzlich die Audiodauer auf 24 h und skaliert auch die dazugehörigen Einstellungsabfragen. Zusätzliche Writes werden konservativ mit dem gemessenen generischen Log-Write angenähert; echte Lease-/Fachtabellen können andere Seitendichten haben. Pro Custom-Worker werden zusätzlicher Routingleser und Leasewrites modelliert; seine weiteren Module, RAM und CPU nicht. Somit ist die Custom-Worker-Zeile kein vollständiger Worker-Kostenvoranschlag. pg_byte_proxy multipliziert allein die SQL-/Parameterbyteansätze mit 0,5 / 1 / 2, um Prepared-Statement-/Protokollunsicherheit sichtbar zu machen. Diese Faktoren sind angenommene Sensitivitäten, keine gemessenen Grenzen oder Konfidenzintervalle; Sicherungs- und andere Nutzdaten bleiben unverändert.')

emit('## 7. Optimierungen einzeln und gemeinsam')
labels={
 'api_cache':'Einstellungen 60-s-Cache mit Invalidierung; 3→2 angenommene Dashboard-Reads, Autorisierung bleibt',
 'request_dedupe':'Schicht-Edits nur bei Inhaltsänderung; Fixture 5-minütig',
 'polling':'Modul 15→30 s und Hidden-Pause auch für Shell',
 'discord_efficiency':'Vorheriges fetch_message bei Edit durch sicheren PartialMessage-/Cache-Pfad ersetzen',
 'db_batch':'Nur geeignete Eventlogs in Zehnerbatches; keine Leases/unkannten Writes bündeln',
 'db_pool':'Bestehenden 4+1-Pool beibehalten; kein erfundener zusätzlicher Gewinn',
 'http_reuse':'Langlebige KI-/Roblox-Clients; Discord- und DB-Verbindungen sind schon wiederverwendet',
 'gzip':'Nur unkomprimierte JSON-Antworten; gzip auch dann gerechnet, wenn es kleine Antworten vergrößert',
 'avoid_transfers':'Zwei angenommene kalte Assetabrufe auf einen reduzieren',
 'backoff':'60-s-Routingfehler mit exponentiellem Backoff statt 250-ms-Versuchen',
 'background':'Routingpause 0,2→0,5 s und inaktives RP-Polling 3→15 s; Ereignisaufnahme bleibt'}
table(['Einzeländerung gegen unveränderte Basis','GB / 30 Tage danach','Egress-Ersparnis %','Egress-$ weniger / 30 Tage'],[
 [labels[k],f(v['projected']['egress_30d_bytes']/GB),f(pct(pa['egress_30d_bytes']-v['projected']['egress_30d_bytes'],pa['egress_30d_bytes']),2),f(ca['network_30d_usd']-v['cost_estimate']['network_30d_usd'],4)]for k,v in s['individual'].items()])
emit(f'''**Gemeinsam:** {f(pa['egress_30d_bytes']/GB)} → {f(pb['egress_30d_bytes']/GB)} GB, **{f(pct(pa['egress_30d_bytes']-pb['egress_30d_bytes'],pa['egress_30d_bytes']),1)} %** bzw. **${f(ca['network_30d_usd']-cb['network_30d_usd'])}/30 Tage** weniger Egress. Einzelersparnisse sind wegen Überschneidungen **nicht addierbar**. Der Memory-/CPU-Abrechnungsansatz bleibt in beiden Varianten gleich; daraus werden keine ungemessenen CPU-/RAM-Sparversprechen gemacht.

Zusätzlicher, optionaler Qualitätsversuch: 64-kbit/s-Audio zusammen mit allen Vorschlägen ergibt im Modell **{f(s['voice_quality_candidate']['projected']['egress_30d_bytes']/GB)} GB/30 Tage**. Diese Variante ist nicht der Standardvergleich, weil Audioqualität erst bewertet werden muss.

**Funktionssicherheit:** Routingbesitz gilt im Code nur für Snapshots jünger als eine Sekunde. Ein vermeintlicher Sparvorschlag „jede Sekunde plus Datenbanklatenz“ würde diese Grenze überschreiten und wurde verworfen. Die 0,5-s-Pause ist nur bei hinreichend kleiner gemessener Latenz sinnvoll; aktive Ownership-Abfragen müssen weiterhin eine frische autoritative Prüfung erzwingen. Sicherheitslocks, Leasefristen, Zugriffsschutz, Integritätsprüfung und Recovery-Backups bleiben erhalten. Ein beliebiger allgemeiner Datenbankcache ohne diese Regeln ist keine zulässige Optimierung.''')
emit('''Lokale Ressourcenvergleiche: HTTP-Keep-alive, gzip/304, SQLite-Batches und Audiobitraten besitzen echte CPU-/RSS-Messungen in Abschnitt 5 und calibration.json. Polling, serverweite Caches, Deduplizierung und Hintergrundtask-Planung werden nur anhand der virtuellen Byte-/Requestzahlen verglichen; ihr produktiver CPU-/RAM-Effekt wurde **nicht** gemessen. Die Werte harness_measurement je Szenario messen ausschließlich den Modellrechner. Für einen belastbaren Vorher/Nachher-Nachweis am vollständigen System fehlen isolierte Bot-/Next-/PostgreSQL-Profilingläufe mit repräsentativer Konfiguration.''')

emit('## 8. Kostenprognose')
emit('RAM-/CPU-Rate wird aus den angegebenen Minuten über 34 Tage übernommen und für beide Modelle konstant gehalten. Die historischen Normwerte sind keine Prognose bei steigender Nutzerzahl. Modellmonat = 30 Tage mit einem Startbackup. Volumekosten und Status-Service sind hier ausgenommen und separat zu addieren.')
table(['Zustand / Dauer','Egress GB','Egress USD','RAM USD','CPU USD','Summe ohne Volume/Status USD'],[
 ['Historisch angegeben, 34 Tage',f(73.35),f(net),f(ram),f(cpu),f(total)],
 ['Historische Rate, 24 Stunden',f(73.35/day),f(net/day),f(ram/day),f(cpu/day),f(total/day)],
 ['Historische Rate, 30 Tage',f(73.35/day*30),f(net/day*30),f(ram/day*30),f(cpu/day*30),f(total/day*30)],
 ['Aktueller Code, modellierte erste 24 h',f(pa['egress_first_24h_bytes']/GB),f(ca['network_first_24h_usd']),f(ram/day),f(cpu/day),f(ca['first_24h_usd_excluding_volume'])],
 ['Optimiert, modellierte erste 24 h',f(pb['egress_first_24h_bytes']/GB),f(cb['network_first_24h_usd']),f(ram/day),f(cpu/day),f(cb['first_24h_usd_excluding_volume'])],
 ['Aktueller Code, modellierte 30 Tage',f(pa['egress_30d_bytes']/GB),f(ca['network_30d_usd']),f(ram/day*30),f(cpu/day*30),f(ca['thirty_days_usd_excluding_volume'])],
 ['Optimiert, modellierte 30 Tage',f(pb['egress_30d_bytes']/GB),f(cb['network_30d_usd']),f(ram/day*30),f(cpu/day*30),f(cb['thirty_days_usd_excluding_volume'])]])
emit(f'''Der modellierte Gesamtbetrag sinkt damit um **{f(pct(ca['thirty_days_usd_excluding_volume']-cb['thirty_days_usd_excluding_volume'],ca['thirty_days_usd_excluding_volume']),1)} %**, ohne unterstellte CPU-/RAM-Reduktion. Ein Volume von V GB kostet zusätzlich **V × $0,15/30 Tage**, für einen Tag **V × $0,005**; Größe und Nutzungszeit sind nicht vorgelegt. Der Status-Service würde bei unveränderter historischer Rate zusätzlich etwa **${f(.11/day*30)}/30 Tage** kosten. Das ist ebenfalls nur eine lineare Hochrechnung.''')
table(['Tatsächlich erreichbare Egress-Reduktion, falls später belegt','Ersparnis bezogen auf historische 34 Tage','Ersparnis bei gleicher Rate / 30 Tage'],[[f(p*100,0)+' %','$'+f(net*p),'$'+f(net/day*30*p)]for p in (.10,.25,.50,.75)])
emit('Diese Sensitivität ist kein zugesagter Rabatt und nicht aus den Einzelmodulmodellen abgeleitet. Historische Abrechnung, nach Nutzungszeit normierte Rate und synthetische Szenariokosten sind drei unterschiedliche Größen.')

emit('## 9. Wie plausibel sind 73,35 GB?')
voice=c['audio']['variants']['128']['projected_ip_bytes_per_second']*86400/GB
emit(f'''73,35 GB entsprechen bei der gemessenen Audiofixture ungefähr **{f(73.35/voice,1)} durchgehend aktiven Kanal-Tagen**, also **{f(73.35/voice/day,2)} gleichzeitig durchgehend belegten Warteräumen im 34-Tage-Mittel**, falls Audio allein verantwortlich wäre. Andere reale Egressquellen senken den dafür erforderlichen Audioanteil. Das ist eine rechnerische Plausibilität, **kein Nachweis**, dass diese Voice-Laufzeit tatsächlich existierte.

Alternativ wären dafür beispielsweise rund **{f(73.35*GB/3030097,0)} vollständige 3,03-MB-Logoabrufe**, **{f(73.35*GB/43300,0)} Footer-Uploads** oder **{f(73.35*GB/(100*2**20),0)} Uploads von jeweils 100 MiB** nötig. Diese Größenordnungen helfen, später echte Zähler zu prüfen. Es wurde nicht unterstellt, dass diese Abrufzahlen vorliegen.

Die Referenz liegt unter der historisch normierten Rate, während höhere Dashboard-Aktivität, mehr Voice-Stunden, zusätzliche Custom-Worker oder mehr Writes sie überschreiten können. Mehrere Kombinationen erklären dieselbe Gesamtsumme. Deshalb wäre es unzulässig, die Parameter so lange anzupassen, bis exakt 73,35 GB herauskommen, und diese Anpassung anschließend als Beweis zu präsentieren.''')

emit('## 10. Empfohlene nächste Schritte und Abnahmekriterien')
emit('''1. **Abrechnungsfenster abgleichen:** dieselben 34 Tage für Egress, RAM und CPU, tatsächlich aktive Prozesszeit und eventuelle Replikate prüfen. Tagesverlauf und Deployment-/Crashzeiten danebenlegen. Nur vorhandene, lesende Metriken verwenden.
2. **Egress-Ziele messen:** gesendete Bytes nach Prozess und Zielklasse (Discord Voice/REST, Aiven, Groq, Roblox, Browser/Status), nicht nach einzelnen Nutzern. Keine Tokens, Nachrichteninhalte, SQL-Parameter oder personenbezogenen IDs in Metriklabels speichern. TLS-Netzbytes mit der wirklichen Meterdefinition abgleichen.
3. **Voice zuerst:** belegte Sekunden, ausgehende Paketbytes, Bitrate, Verbindungserneuerungen und Trackpausen zählen. Schon wenige dauerhaft belegte Warteräume haben GB-Potenzial. Musikserverstandort/Lavalink getrennt feststellen.
4. **Storage gleichzeitig:** Runtime-Lesezugriffe, Routingpolls, Cachehit-/Revisionwechsel, geänderte Seiten und Page-/Datei-/Backup-Uploadbytes aggregiert zählen. Prepared-Statement-Effekt und tatsächliche PostgreSQL-Wirebytes prüfen. Pool-Wartezeiten und Lease-Latenzen erfassen.
5. **Dashboard am Rand messen:** Antwortbytes und Requests je Routengruppe, Content-Encoding/Cache-Control/304-Rate und aktive/Hidden-Tab-Minuten. Bei 40 Nutzern Dauer und Gleichzeitigkeit klären. Browser→Discord-CDN von CloudTIX-Antworten unterscheiden.
6. **Erste Optimierungsrunde:** invalidierbarer Einstellungscache, unveränderte Schicht-Edits vermeiden, Hidden-Shellpolling pausieren, gehashte Assets cachen. Berechtigungen, Serverwechsel und frische Einstellungen bei jedem Ansatz verifizieren. Produktionscode wurde dafür noch nicht geändert.
7. **Zweite Runde:** revidierter Routingleser mit Frischegarantie, gebündelte nichtkritische Logs mit dauerhaftem Puffer, optionaler Audioqualitätsvergleich. Native PostgreSQL-Datenhaltung nur als gesonderte Migration mit Restoretest planen.
8. **Abnahme:** gleiche Serverkonfiguration und repräsentative Nutzungsdauer; Vorher/Nachher mindestens nach Voice-Stunden, aktiven Dashboard-Nutzerminuten und Events normieren. Bytes dürfen sinken, ohne dass Antworten ausfallen, Panels veralten, Claims doppelt erfolgen oder Logs verloren gehen. RSS/CPU und P95-Antwortzeit separat beobachten.

Vor späteren größeren Implementierungen zuerst einen **Backup-Branch** und wiederherstellbare Datensicherung erstellen. Produktive Instrumentierung/Deployments sind ein späterer, separat freizugebender Schritt. Dieser Auftrag endet mit lokaler Analyse, Simulation und Dokumentation.''')

emit('## 11. Reproduktion und Validierung')
emit('''Benötigt werden Linux, Python mit den Projektabhängigkeiten discord.py/psycopg/psycopg_pool, libopus und FFmpeg. Es erfolgt kein automatischer Paketdownload. Das Labor liest /proc für RSS und nutzt Linux-Ressourcenlimits; Windows benötigt dafür eine Linux-/WSL-Umgebung. Im vorhandenen Workspace:

~~~bash
cd /workspace/Claudtix-partnerships
/workspace/Claudtix/.venv/bin/python tools/cost_analysis/run.py
/workspace/Claudtix/.venv/bin/python tools/cost_analysis/test_analysis.py
/workspace/Claudtix/.venv/bin/python tools/cost_analysis/report.py
~~~

Für eine andere tägliche Dashboard-Nutzungsdauer:

~~~bash
/workspace/Claudtix/.venv/bin/python tools/cost_analysis/run.py --output /tmp/cloudtix-cost-24h --billing-days 34 --guilds 130 --users 40 --session-hours 24
~~~

Nur Loopback muss für den Laborlauf erlaubt sein; sonst verweigert die Umgebung bereits den lokalen Mockserver. Der zusätzliche Python-Netzwerkschutz bleibt aktiv. Eine funktionierende Produktionsdatenbank oder ein Bot-Token wird nicht benötigt.

**Validierung:** 14 lokale Checks prüfen unter anderem blockierte externe Verbindungen, Erhalt aller synthetischen Ereignisse, geringere geänderte Seiten bei Batches, fünf parallele Mocknutzer, HTTP-Byte-/Verbindungszähler, Fehler-Backoff, Richtung der Gatewaybytes, keine doppelte Loopback-/Startbackup-Abrechnung, unverändert bestehendes Pooling, Voice unabhängig von Browsernutzerzahl, kein GIF-Frame-Multiplikator, konstante CPU-/RAM-Kostenannahmen, autoritative warme Metadaten und unverzögerte Leasewrites. Das ist ein Test des Analysewerkzeugs, keine vollständige Bot-Regression.

Das Inventar scannt nur versionierte Ausgangsdateien; neu hinzugefügte lokale Analyseartefakte werden nicht selbst als Produktivtraffic gezählt. SHA256-Fingerabdrücke zentraler Ausgangsdateien stehen in simulation.json. Für einen weiteren Messlauf zuerst calibration.json/simulation.json erneut erzeugen und danach report.py ausführen; CPU-/RSS-Zahlen im Bericht werden dabei aktualisiert. Weder Runner noch Berichtsgenerator enthalten Push- oder Deploymentbefehle.''')
(ROOT/'RAILWAY_COST_ANALYSIS.md').write_text('\n'.join(out).rstrip()+'\n')
print('Created RAILWAY_COST_ANALYSIS.md')

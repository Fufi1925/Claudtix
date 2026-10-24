# CloudTIX – Railway-Kostenanalyse und sichere Traffic-Simulation

Stand: 24.10.2026. Analysierter Commit: **03af2b1792e65ba0fe1d6d22e86c1be6822d70c0**. Lokaler Arbeitsbranch: **analysis/railway-cost-20261024**.

**Ergebnis:** Kontinuierlich gesendetes Support-Audio, sehr häufige externe Datenbankzugriffe und wiederholt ausgelieferte Dashboard-Inhalte sind die wichtigsten zu messenden Egress-Treiber. Die historischen **73,35 GB sind mit den vorhandenen aggregierten Angaben nicht eindeutig einer Funktion zuzuordnen**. Es fehlen historische Ziel-/Routen-Bytezähler, Voice-Laufzeiten, Schreibvolumen und Prozesszahlen.

Der Betreiber hat **34 Tage, 130 Discord-Server und 40 Dashboard-Nutzer** angegeben. Das ergibt **2,157 GB/Tag**, **89,890 MB/Stunde** und auf 30 Tage normiert **64,721 GB**. Die Dauer der täglichen Dashboard-Nutzung und die zeitliche Überschneidung der 40 Nutzer sind nicht bekannt. Im Referenzmodell laufen 40 simulierte Nutzer gleichzeitig für zwei Stunden täglich; 8 und 24 Stunden werden zusätzlich untersucht.

Das Referenzmodell liefert **58,458 GB/30 Tage**, die Kombination der untersuchten Vorschläge **30,826 GB/30 Tage**: **47,3 % weniger modellierter Egress**, entsprechend **$1,382/30 Tage**. Dies ist eine Szenariorechnung, keine gemessene produktive Einsparung und keine Rückrechnung der historischen Verursacher.

Es wurden ausschließlich Analyse-, Labor- und Dokumentationsdateien hinzugefügt. **Keine Produktionsdaten verändert, keine Produktionsdienste gestartet, keine Discord-Bot-Anmeldung, keine echten API-Lasttests, keine Funktionen deaktiviert, kein Deployment und kein Push.**

## 1. Messgrenzen und Datengrundlage

| Kennzeichnung | Bedeutung |
|---|---|
| Historisch angegeben | Aggregierte Railway-Verbräuche und Zeitraum vom Betreiber; keine minutengenauen Rohdaten. |
| Lokal gemessen | Echte Loopback-HTTP-/WebSocket-Bytes; SQLite-Serialisierung und produktive Storage-Funktionen mit Recording-Mocks; tatsächliche Opus-Kodierung einer Repository-Audiodatei. |
| Modelliert | 24-Stunden-Aktivität mit virtueller Uhr, Frequenzen aus Code plus ausdrücklich genannten Workload-Annahmen. |
| Hochgerechnet | Stunden-, Tages-, Monatsverkehr und Kosten aus den Modellbytes oder historischen Aggregaten. |
| Nicht gemessen | Produktiver Gesamt-RSS von Bot + Node + nginx + Custom-Bots, echte TLS-/PostgreSQL-Wirebytes, produktive Cache-Hits, Discord-Limits, exakte vergangene Audio-Laufzeit. |

Die virtuelle Uhr ersetzt Wartezeiten durch diskrete periodische Zählungen; sie führt **keinen echten Bot und keine vollständige Next.js-Anwendung für einen virtuellen Tag** aus. Echte Handlerausführung wird nur für die ausdrücklich genannten Storage-Funktionen getestet. HTTP-/Gateway-Antworten sind synthetische Fixtures. Verhalten, Berechtigungen und Funktionsvollständigkeit des gesamten Bots sind damit nicht getestet.

Der Netzwerkschutz verweigert Nicht-Loopback-Verbindungen und externe DNS-Auflösung im Laborprozess. Ein absichtlicher Test auf eine Dokumentations-IP wird **vor** dem Verbindungsaufbau abgefangen. Unterprozesse erhalten nur eine kleine Umgebungs-Whitelist; keine Produktions-Secrets, keine Proxy-Zugangsdaten, keine .env-Dateien. FFmpeg darf ausschließlich lokale Dateien und Pipes öffnen. CPU-, Dateigrößen-, FD- und Laufzeitlimits begrenzen das Labor. Dies ersetzt keine allgemeine Container-Sicherheitsgrenze gegen beliebigen fremden Code.

Inventar: [inventory.json](analysis/railway_cost/inventory.json). Rohmessungen: [calibration.json](analysis/railway_cost/calibration.json). Szenarien und Annahmen: [simulation.json](analysis/railway_cost/simulation.json). Kompakte Matrix: [scenarios.csv](analysis/railway_cost/scenarios.csv).

## 2. Historische Rechnung und korrekte Traffic-Richtung

| Position | Angabe über 34 Tage | Rekonstruktion mit gewünschten Preisen |
|---|---|---|
| Egress | 73,35 GB | $3,6675 |
| RAM | 6.629 GB-Minuten | $1,5345 |
| CPU | 2.031,9 vCPU-Minuten | $0,9407 |
| CloudTIX zusammen | ca. $6,15 | $6,1427 |
| Status-Service | ca. $0,11 | Keine separaten CPU/RAM/Traffic-Messwerte vorgelegt. |
| Gesamt | ca. $6,26 | Rundungen und getrennte Servicepositionen beachten. |

Monat = 30 Tage = 43.200 Minuten; GB = 1.000.000.000 Bytes. RAM: $10/GB-Monat; CPU: $20/vCPU-Monat; Egress: $0,05/GB; Volume: $0,15/GB-Monat. Die kleine Differenz zwischen $6,15 und $6,1427 ist mit gerundeten Eingaben vereinbar; sie wurde nicht künstlich einem Modul zugeordnet.

Falls diese RAM-/CPU-Minuten ebenfalls die vollständigen 34 Tage abdecken, ergeben sich im Mittel **0,1354 GB RAM** und **0,0415 vCPU**. Das sind Zeitmittel aus Abrechnungswerten, keine momentanen Prozessmessungen. Bei anderer Laufzeit oder anderem Filter gelten diese Mittelwerte nicht. Der Status-Service ist in den folgenden CloudTIX-Projektionen nicht enthalten.

Egress ist rund **59,6 %** der genannten Hauptservicekosten. Selbst die theoretische vollständige Beseitigung sämtlichen Egress würde über den bisherigen Zeitraum höchstens rund **$3,67** sparen. Das ist keine realistische Zielvorgabe: Audio, Antworten und Datenpersistenz benötigen ausgehende Bytes.

~~~mermaid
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
- stdout-Logs wurden nicht pauschal als kostenpflichtiger öffentlicher Egress gezählt. Ein Logsturm ist ein Last-/Fehlersignal, aber noch kein Nachweis für die 73,35 GB.

## 3. Repository-Inventar und aktive Kommunikationswege

Untersucht wurden **4728 versionierte Dateien**, darunter **1282 ausführbare Quell-/Konfigurationsdateien** mit AST-/Regex-Suche und zusätzlich **306 HTML/CSS/JSON/YAML/Markdown/Text-/Docker-Dateien** auf URL-Hostreferenzen. Python-Parsefehler: **0**. Nicht versionierte Produktionsdateien und Binärdatenbanken wurden nicht gelesen.

Das Inventar enthält Dateipfad, Zeile, umgebende Python-Funktion, Aufruf und Kategorie. Fest kodierte URLs werden nur als Hostname ausgegeben, ohne Queryparameter. Ein Treffer ist **kein Nachweis eines HTTP-Aufrufs**: gleichnamige Methoden, Tests, alte Einstiegspunkte und Hilfswerkzeuge können enthalten sein. Dynamische URLs, Browserbibliotheken und SDK-interne Requests brauchen zusätzlich Laufzeitmessung. Die Aussage „jeder tatsächlich jemals ausgeführte Request vollständig identifiziert“ wäre ohne Tracing nicht seriös.

| Suchkategorie | Kandidaten im gesamten Repository |
|---|---|
| http | 1022 |
| discord | 3017 |
| database | 5337 |
| websocket | 9 |
| http_client | 82 |
| transfer | 158 |
| retry_or_background | 472 |
| scheduled_loop | 40 |
| poll_candidate | 58 |
| next_api_route | 20 |
| unbounded_loop_candidate | 23 |

Aufrufstellen nach Dateikontext: runtime_candidate: 7208, test: 1930, tool: 52. Mehrfachkategorien sind möglich; Kategorienzahlen deshalb nicht addieren.

| Bereich | Beleg / Funktion | Bewertung |
|---|---|---|
| HTTP/HTTPS | [bot/utils/ticket_ai.py:203](bot/utils/ticket_ai.py#L203) generate_text; [bot/utils/rp_assistant.py:144](bot/utils/rp_assistant.py#L144) | Groq-Prompts, Roblox-Profilabfragen; weitere Provider-/Webhook-/Uploadkandidaten im Inventar. Groq hat schon begrenzte Retries und Retry-After. |
| Discord REST/Gateway | [bot/core/universitybot.py:48](bot/core/universitybot.py#L48); [bot/core/universitybot.py:434](bot/core/universitybot.py#L434) | Alle Intents; Presence alle 30 s. Gateway-Ereignisse sind überwiegend eingehend. Antwort-/Edit-/Uploadkörper zählen ausgehend. |
| Datenbank-Runtime | [bot/database/runtime.py:318](bot/database/runtime.py#L318) _acquire; [bot/database/runtime.py:389](bot/database/runtime.py#L389) _release | Jeder warme SELECT prüft externe Metadaten/Locks; geänderte SQLite-Seiten werden hochgeladen. Vollbild-Serialisierung/Hashing bleibt lokale CPU-/RAM-Arbeit. |
| Routing | [bot/utils/custom_bots.py:249](bot/utils/custom_bots.py#L249) _poll_assignments; [bot/database/store.py:149](bot/database/store.py#L149) routing_image | Pollpause 0,2 s nach Abschluss; vollständiges verifiziertes Routing-Abbild bei jedem Abruf. |
| Browser-Polling | [dashboard/components/dashboard/rp-assistant-panel.tsx:28](dashboard/components/dashboard/rp-assistant-panel.tsx#L28); [dashboard/app/dashboard/layout.tsx:100](dashboard/app/dashboard/layout.tsx#L100) und 308 | RP 2 s im Scan, sonst 15 s; bereits Hidden-/In-flight-Schutz. Zwei Shell-Intervalle 30 s ohne Hidden-Schutz. |
| WebSockets | [bot/cogs/commands/music.py](bot/cogs/commands/music.py) | Discord-Gateway, Voice, externer Lavalink; Musik-Transport liegt nicht automatisch im Hauptservice. Browser-Animationstimer sind keine WebSockets. |
| Backups/Neustarts | [bot/database/deploy_backup.py:212](bot/database/deploy_backup.py#L212) save_to_aiven; [tools/service_supervisor.py:43](tools/service_supervisor.py#L43) | Backup-Upload plus Verifikation; begrenzter Supervisor-Backoff bis 60 s, Speicherausfallcode 75 wartet 900 s. Kein pauschaler Endlos-Sofortrestart. |
| Große Antworten | [bot/api/routes/admin.py:1288](bot/api/routes/admin.py#L1288); [bot/api/routes/supportqueue.py:327](bot/api/routes/supportqueue.py#L327); [dashboard/app/api/bot/[...path]/route.ts:2318](dashboard/app/api/bot/[...path]/route.ts#L2318) | Exporte/Downloads und Audio; BFF streamt bereits. Größe und Abrufzahl müssen gemeinsam gemessen werden. |
| Status-Polling | [statusbot/status_bot.py:135](statusbot/status_bot.py#L135); [statusbot/status_bot.py:585](statusbot/status_bot.py#L585); [bot/api/routes/admin.py:1960](bot/api/routes/admin.py#L1960) | Standard 30 s: Health plus Statusreport; Report ist ein kleiner Zählerdatensatz, keine ganze Mitgliederliste. |

Next.js enthält **12 API-Routendateien**; der Catch-all deckt viele weitere Pfade ab. Sie stehen vollständig unter next_route_files im Inventar:

- [dashboard/app/api/auth/[...nextauth]/route.ts](dashboard/app/api/auth/[...nextauth]/route.ts)
- [dashboard/app/api/bot/[...path]/route.ts](dashboard/app/api/bot/[...path]/route.ts)
- [dashboard/app/api/cloudtix-emojis/route.ts](dashboard/app/api/cloudtix-emojis/route.ts)
- [dashboard/app/api/cloudy/context/route.ts](dashboard/app/api/cloudy/context/route.ts)
- [dashboard/app/api/dashboard-settings/[...path]/route.ts](dashboard/app/api/dashboard-settings/[...path]/route.ts)
- [dashboard/app/api/health/route.ts](dashboard/app/api/health/route.ts)
- [dashboard/app/api/honeypot-stats/route.ts](dashboard/app/api/honeypot-stats/route.ts)
- [dashboard/app/api/owner-louckup/[...path]/route.ts](dashboard/app/api/owner-louckup/[...path]/route.ts)
- [dashboard/app/api/status/route.ts](dashboard/app/api/status/route.ts)
- [dashboard/app/api/verify/callback/route.ts](dashboard/app/api/verify/callback/route.ts)
- [dashboard/app/api/verify/security/route.ts](dashboard/app/api/verify/security/route.ts)
- [dashboard/app/api/verify/start/route.ts](dashboard/app/api/verify/start/route.ts)

Weitere Prüfung: Serverstats debouncen und vergleichen Kanalnamen bereits; Teamlisten laufen periodisch alle **15 Minuten**, nicht alle 15 Sekunden, und behalten vorhandene Anhänge anhand ihres Namens/Digests. Abmeldungspanels besitzen bereits einen Inhalt-/Bannervergleich. Automatische Backupjobs werden alle 15 Minuten auf Fälligkeit geprüft; die eigentliche Sicherungsfrist pro Server ist mindestens sechs Stunden. Diese vorhandenen Schutzmechanismen wurden nicht als neu einzubauende Einsparung verkauft.

## 4. Zehn wahrscheinlichste Egress-Treiber und Prüfprioritäten

Die Reihenfolge gewichtet Bytepotenzial und konkrete Codehinweise. **Keiner der folgenden Dollarwerte ist ein belastbarer historischer Kostenanteil.** Angegebene Modellkosten gelten nur für das Referenzszenario; der Rest ist eine bedingte Größenordnung.

### 1. P0 – laufendes Support-Audio

**Datei/Funktion:** [bot/cogs/commands/supportqueue.py:197](bot/cogs/commands/supportqueue.py#L197) _play.

**Technik:** Eine lokale MP3 wird in PCM dekodiert und als Opus über Discord Voice gesendet. Ein Stream je Bot-Sprachverbindung; die Anzahl der Zuhörer multipliziert den Stream nicht. Der Code beendet die Wiedergabe bereits bei leerem Warteraum.

**Messung/Hinweis und Kosten:** Gemessen: 476.126 Opus-Bytes/30 s. Mit angenommener Transporthülle ca. 1,630 GB/24 h pro ständig belegtem Warteraum. Referenz: ein Kanal, acht aktive Stunden/Tag, $0,815/30 Tage.

**Vorschlag:** Aktive Audiosekunden und tatsächlich gesendete Paketbytes je Prozess aggregiert messen; anschließend 96/64-kbit/s-Qualitätsversuch. Keine Funktion und kein belegter Warteraum wurde abgeschaltet.

### 2. P0 – Datenbank-Anfragehäufigkeit im Leerlauf

**Datei/Funktion:** [bot/cogs/commands/supportqueue.py:137](bot/cogs/commands/supportqueue.py#L137) maintain/settings; [bot/utils/custom_bots.py:249](bot/utils/custom_bots.py#L249) _poll_assignments; [bot/database/runtime.py:318](bot/database/runtime.py#L318) _acquire.

**Technik:** 130 Server werden alle zehn Sekunden auf Supporteinstellungen geprüft. Jeder warme SQLite-Zugriff erzeugt PostgreSQL-Metadaten-/Lock-Kommunikation. Routing lädt unabhängig davon alle etwa 0,25 s bei angenommener 50-ms-DB-Latenz. Das Routing-Abbild selbst ist eingehend.

**Messung/Hinweis und Kosten:** Produktiver SELECT über Recording-Pool: warm 399 B SQL/Parameter und fünf Statements; Routing 534 B plus Commit. Modell: Supporteinstellungen $0,672, Routing $0,280/30 Tage. Prepared Statements und Protokollhüllen machen diese Byteansätze unsicher.

**Vorschlag:** Einstellungscache mit sofortiger Invalidierung bei Speichern; serverübergreifende Invalidierung berücksichtigen. Routing-Snapshot nach Revision wiederverwenden und häufiger als die Ein-Sekunden-Frischegrenze erneuern; Sicherheitsprüfungen erhalten.

### 3. P1 – viele kleine SQLite-Schreibtransaktionen und Worker-Leases

**Datei/Funktion:** [bot/database/store.py:220](bot/database/store.py#L220) write_image; [bot/utils/custom_bot_runtime.py:160](bot/utils/custom_bot_runtime.py#L160) heartbeat.

**Technik:** Geänderte 4-KiB-Seiten plus Transaktionsmetadaten werden gesendet. Jeder aktive Custom-Worker erneuert seinen Lease alle fünf Sekunden; weitere Ereignislogs erhöhen den Schreibdruck. Bestehende Seitendeltas sind bereits wirksam.

**Messung/Hinweis und Kosten:** Lokal 1.000 einzelne Log-Commits: 9.957.293 B SQL/Parameter. Zehnerbatches: 1.574.112 B. Ein angenommener Worker ergibt zusätzlich Routing und 17.280 Lease-Schreibvorgänge/Tag; wirkliche Lease-Seitenzahl muss gemessen werden.

**Vorschlag:** Nur geeignete Audit-/Ereignislogs kurz und mit dauerhaftem Puffer bündeln. Lease-, Zugriffs-, Premium- und Konfigurationsänderungen nicht verzögern. Langfristig native PostgreSQL-Tabellen statt Vollbild-Serialisierung evaluieren.

### 4. P1 – wiederholte große lokale GIFs, Assets und Bildproxy

**Datei/Funktion:** [dashboard/public/cloudtix_pf weiß.gif](dashboard/public/cloudtix_pf%20weiß.gif); [dashboard/public/banner_cloudtix_nur_wolken_weiss.gif](dashboard/public/banner_cloudtix_nur_wolken_weiss.gif).

**Technik:** Die weiße Logo-GIF ist 3.030.097 B, das Wolkenbanner 591.793 B. Zweite Vollabrufe kosten erneut Egress. Direkte fremde CDN-Bilder und bereits gecachte Antworten sind auszunehmen.

**Messung/Hinweis und Kosten:** Annahme: zwei kalte Ladevorgänge pro Nutzer/Tag mit beiden Assets und 250 KiB JS. Bei 40 Nutzern $0,465/30 Tage. Die 7,78-MB-Leaderboard-GIF im Repository allein beweist keine aktive Nutzung.

**Vorschlag:** Content-gehashte Asset-URLs, lange private/öffentliche Cachefristen passend zum Inhalt, 304/ETag prüfen; animiertes WebP/AVIF/Video visuell vergleichen. Kein pauschales Entfernen von Animationen.

### 5. P1 – Dashboard-Polling, volle JSON-Antworten und fehlende Edge-Kompression

**Datei/Funktion:** [dashboard/components/dashboard/rp-assistant-panel.tsx:28](dashboard/components/dashboard/rp-assistant-panel.tsx#L28); [dashboard/app/dashboard/layout.tsx:100](dashboard/app/dashboard/layout.tsx#L100) und 308; [dashboard/app/api/bot/[...path]/route.ts:2296](dashboard/app/api/bot/[...path]/route.ts#L2296).

**Technik:** 15-/30-/60-s-Abfragen summieren sich mit Nutzern und Tabs. BFF verwendet no-store, was für private Berechtigungsdaten sinnvoll ist; volle Modulantworten können trotzdem selektiv gecacht oder versioniert werden. Next.js kann bereits komprimieren; nginx/FastAPI-Pfade müssen getrennt geprüft werden.

**Messung/Hinweis und Kosten:** 40 Nutzer × zwei Stunden: 57.600 modellierte Browser-API-Abfragen/Tag; Modul-JSON 8.174 B als synthetische Annahme. Modulantworten $0,240/30 Tage, zugehörige DB-Anfragen separat. Kein produktiver Response-Mitschnitt.

**Vorschlag:** Polling bei versteckten Tabs pausieren, Scan-Fortschritt getrennt von Einstellungen liefern, inflight-Abfragen zusammenführen, nach Versionsnummer nur geänderte Nutzdaten senden. Cache immer nach Server, Nutzerrechten und Revision isolieren.

### 6. P1 – unveränderte Schichtpanels trotzdem laden und bearbeiten

**Datei/Funktion:** [bot/cogs/commands/team_operations.py:540](bot/cogs/commands/team_operations.py#L540) _refresh_shift_panel; [bot/cogs/commands/team_operations.py:590](bot/cogs/commands/team_operations.py#L590) maintain.

**Technik:** Alle 15 s fetch_message und edit auch ohne Inhaltsänderung. Das erzeugt kleine, sehr häufige REST-Anfragen. attachments=[] bedeutet hier gerade keinen erneuten Bannerdateiupload.

**Messung/Hinweis und Kosten:** Annahme zehn konfigurierte Server: 57.600 GET + 57.600 PATCH pro Tag. Ausgehende GET-Anfragen und PATCH-Körper zusammen $0,090/30 Tage. Antworten auf GET sind eingehend.

**Vorschlag:** Vergleich eines normalisierten Komponenten-Fingerprints und aktualisierter Zeitabschnitte; bei Änderung editieren. Sicheren PartialMessage-/Message-Cache nutzen, 404/403 beachten und Komponenten nach Neustart weiter registrieren.

### 7. P1 – vollständige JSON-/Dateizustände ohne Unverändert-Prüfung

**Datei/Funktion:** [bot/database/store.py:272](bot/database/store.py#L272) save_file.

**Technik:** save_file schreibt die gesamten Dateibytes als BYTEA auch bei identischem Inhalt. Ob dies teuer ist, hängt von tatsächlicher Aufrufhäufigkeit und Dateiinhalt ab; ein Aufruf im Quellcode belegt noch keine hohe Last.

**Messung/Hinweis und Kosten:** Kein historischer Größen-/Frequenzzähler verfügbar, deshalb kein eigener Kostenanteil angesetzt. Bei 1 MiB × 1.000 Saves wären allein die Nutzdaten etwa 1,049 GB / $0,052.

**Vorschlag:** Vergleich mit zuletzt bestätigtem Hash/Revision und transaktionssicheres Nichtschreiben bei identischen Bytes; keine unbestätigte lokale Kopie als autoritative Quelle verwenden.

### 8. P1 – Backups durch Neustarts und Recovery

**Datei/Funktion:** [bot/database/deploy_backup.py:212](bot/database/deploy_backup.py#L212) save_to_aiven; [tools/service_supervisor.py:88](tools/service_supervisor.py#L88).

**Technik:** Jeder verifizierte Wiederanlauf kann eine vollständige ZIP-Sicherung hochladen; die anschließende SELECT-Verifikation liest sie wieder ein. Aufbewahrung von nur drei Backups reduziert Speicher, aber nicht die bereits übertragenen Bytes.

**Messung/Hinweis und Kosten:** Archivlimit 100 MiB. 100 Uploads am Limit wären ca. 10,486 GB / $0,524. Referenz nimmt nur einen einmaligen 8-MiB-Startbackup und null weitere Neustarts/Tag an; daher kein unterstellter historischer Crash-Anteil.

**Vorschlag:** Restartgrund, Prozess und Uploadbytes messen; Ausfallursache beheben. Deduplizierte unveränderliche Snapshots prüfen, notwendige verifizierte Recovery-Sicherung nicht ersatzlos entfernen.

### 9. P2 – große Exporte, Audiodownloads und Anhänge

**Datei/Funktion:** [bot/api/routes/admin.py:1288](bot/api/routes/admin.py#L1288) und weitere StreamingResponse-Routen; [bot/api/routes/supportqueue.py:327](bot/api/routes/supportqueue.py#L327).

**Technik:** ZIP-/JSON-/Audioantworten verlassen den Dienst je echtem Abruf. Streaming begrenzt RAM, senkt aber die Dateibytes nicht. Kleine Werbebanner sind deutlich günstiger als große Exporte.

**Messung/Hinweis und Kosten:** support-footer.gif: 43.300 B. Referenz enthält vier angenommene 4-MiB-Downloads/Tag und vier JSON-Exporte; kein historischer Downloadzähler. 73,35 GB allein als Footer erforderten rund 1,694 Mio. vollständige Uploads.

**Vorschlag:** Zähler für tatsächlich gesendete Bytes pro Exportart, Berechtigungen und Rate-Limits; bedingte Antworten/Deduplizierung passender öffentlicher Assets. ZIP/GIF/Opus nicht erneut gzip-komprimieren.

### 10. P2 – KI-Kontexte, Provider-Retries und wiederholt neue HTTP-Clients

**Datei/Funktion:** [bot/utils/ticket_ai.py:203](bot/utils/ticket_ai.py#L203) generate_text; [bot/utils/rp_assistant.py:144](bot/utils/rp_assistant.py#L144) Roblox-Auflösung.

**Technik:** KI-Prompt-/Bilddaten werden ausgehend gesendet. Der Groq-Client wird je Frage neu erstellt, innerhalb der Frage aber wiederverwendet. Bereits vorhandene 429-Backoffs, Modellfallbacks und Roblox-Caches begrenzen einen Teil der Last.

**Messung/Hinweis und Kosten:** Das Labor sendet ausschließlich eine synthetische lokale 17.013-B-Promptfixture. Referenz nur zwei KI-Fragen/Tag; entsprechend unbedeutend. Große reale Kontexte, Inline-Bilder oder viele Wiederholungen wären gesondert zu messen.

**Vorschlag:** Langlebigen Client je Prozess mit geordnetem Shutdown und begrenzter Parallelität nutzen; Kontextgrößen und Retrygründe aggregiert zählen. Bestehendes Retry-After und Timeoutbudget beibehalten.

Zusätzlich geprüft: Der separate Statusbot ruft alle 30 s zwei kleine Hauptservice-Antworten ab. Die synthetische Statusreport-JSON hat nur 199 B. Unter der Annahme einer öffentlichen Verbindung ist der direkte Netzwerkanteil klein, die zugehörigen Datenbankabfragen bleiben sichtbar. Lavalink-Musik kann aus einem externen Musikserver kommen; dessen Audiobytes dürfen ohne Kenntnis des Standorts nicht dem Hauptservice zugeschlagen werden.

## 5. Tatsächlich ausgeführte lokale Messungen

Ein vollständiger Kalibrierungslauf dauerte **2,611 s**, benötigte **2,016 CPU-s im Python-Prozess** und hatte **54,23 MiB maximalen RSS**. CPU-Zeit/Wandzeit ergibt im Mittel **77,2 % eines Kerns** für genau diesen beschleunigten Laborlauf; mehrere Threads können kurzfristig über 100 % liegen. FFmpegs separat gemessene Kindprozess-CPU-Zeit: **0,130 s**. Ein RSS-Messpunkt vor/nach jeder Probe und der bisherige Prozess-Höchstwert stehen in den Rohdaten. Die Höchstwerte einzelner Proben sind keine unabhängigen Kaltstartmessungen.

**Daraus wurde weder ein produktiver RAM-Wert noch eine monatliche CPU-Ersparnis abgeleitet.** Es handelt sich um einen lokalen Stichprobenlauf ohne statistische Konfidenzintervalle. Bytes/Zählungen sind reproduzierbar; Millisekunden und RSS können je Maschine schwanken.

Laborversionen: python: 3.12.14, system: Linux, architecture: x86_64, discord.py: 2.7.1, psycopg: 3.3.6, libopus: libopus.so.0, ffmpeg: ffmpeg version 7.1.5-0+deb13u1 Copyright (c) 2000-2026 the FFmpeg developers.

### 5.1 HTTP, parallele Clients und Antwortgrößen

| Lokaler Versuch | Requests | TCP-Verbindungen | Client → Mock B | Mock → Client B | CPU ms | Wandzeit ms |
|---|---|---|---|---|---|---|
| baseline | 60 | 60 | 5.700 | 500.280 | 42,53 | 45,45 |
| connection_reuse | 60 | 1 | 4.560 | 500.280 | 9,72 | 9,25 |
| gzip | 60 | 1 | 4.320 | 161.340 | 19,79 | 19,18 |
| conditional_304 | 60 | 1 | 5.600 | 173.600 | 12,43 | 12,08 |
| concurrent_5 | 60 | 5 | 4.560 | 500.280 | 22,75 | 16,36 |

Alle Varianten führen 60 echte lokale HTTP/1.1-Anfragen aus; concurrent_5 verwendet fünf echte gleichzeitige Mock-Nutzer mit je zwölf Anfragen. Gemessen wurden HTTP-Header und Nutzdaten, keine TCP/IP-/TLS-Hüllen. Für eine Browserantwort ist Mock → Client Egress; bei einer simulierten externen API ist Client → Mock Egress. Keep-alive verringert die Verbindungszahl stark, aber nicht automatisch die Antwortnutzdaten. Die komprimierte Variante hat gegenüber unkomprimiert 67,75 % weniger Antwortbytes; 304 bei 40 unveränderten Antworten spart 65,30 %. Bereits komprimierte Produktionsrouten dürfen diese Ersparnis nicht ein zweites Mal beanspruchen.

8174-B-Modulfixture → 2501 B gzip-Nutzdaten; große 185501-B-JSON → 35984 B; kleine 70-B-JSON → **82 B** gzip. Kleine Antworten können durch Kompression wachsen. Im Modell ist dieser negative Effekt enthalten. ETag/304 ersetzt keine serverseitige Autorisierung und beseitigt ohne passende Cachearchitektur auch nicht automatisch die Datenbankarbeit.

### 5.2 SQLite / produktiver Page-Writer mit lokaler Aufzeichnung

| Ereignisse | Commit-Batch | Geänderte Seiten | SQL-Statements | SQL + Parameter B | CPU ms | Wandzeit ms |
|---|---|---|---|---|---|---|
| 10 | 1 | 20 | 50 | 94.380 | 4,01 | 2,91 |
| 10 | 10 | 2 | 5 | 9.438 | 0,00 | 0,49 |
| 100 | 1 | 207 | 507 | 974.289 | 23,99 | 26,58 |
| 100 | 10 | 29 | 59 | 133.496 | 3,99 | 4,21 |
| 1000 | 1 | 2119 | 5119 | 9.957.293 | 323,27 | 324,87 |
| 1000 | 10 | 345 | 645 | 1.574.112 | 37,41 | 36,51 |

Ausgeführt wurden native SQLite-Inserts/Serialisierung sowie die tatsächliche Funktion database.store.write_image gegen einen lokalen Recording-Pool, mit synthetischem 256-KiB-Startbestand. Alle 10/100/1000 Ereignisse bleiben in der abschließenden Datenbank erhalten. Bei 1.000 Ereignissen spart Zehnerbündelung **84,19 %** der aufgezeichneten SQL-/Parameterbytes. Das ist kein Beweis für identische Seitendichten in CloudTIX und testet keinen Absturz mitten in einem noch nicht bestätigten Batch.

Einzelner echter Runtime-SELECT gegen den lokalen Recording-Pool: kalt 567 B / sechs PostgreSQL-Statements, warm 399 B / fünf Statements. Ein Routing-Leseaufruf: 534 B / vier Statements, zuzüglich modelliertem COMMIT; 8.192 B verifiziertes synthetisches Routing-Abbild **eingehend**.

**Wichtige Unsicherheit:** SQL-Text- und Parameterlängen sind Anwendungsbytes, keine gemessenen PostgreSQL-Wirebytes. psycopg kann nach mehreren Aufrufen Statements vorbereiten und dann SQL-Text einsparen; Protokoll-, ACK-, TLS- und Transaktionshüllen können Bytes hinzufügen. Die Tabelle und SQL-Kostenprojektion sind deshalb ein transparenter Proxy, keine genaue Paketabrechnung. Bytes-Parameter werden standardmäßig binär adaptiert; eine pauschale Verdopplung durch BYTEA-Hex wurde nicht angenommen. Das Modell führt weder einen lokalen echten PostgreSQL-Server noch einen vollständigen PostgreSQL-Protokollmock aus.

### 5.3 WebSocket-Ereignisse

| Synthetische Gateway-Ereignisse | Ausgehend B inkl. lokaler Handshake/Heartbeat/Presence | Eingehend B |
|---|---|---|
| 10 | 175 | 1130 |
| 100 | 175 | 10040 |
| 1000 | 175 | 99140 |

Der lokale Mock spricht echte RFC-WebSocket-Frames mit maskierten Clientnachrichten. 10/100/1000 eingehende Ereignisse vergrößern in diesem Versuch die ausgehenden 175 B nicht; Antworten auf Ereignisse sind im Tagesmodell separat angesetzt. TLS, Discord-Sessionstart, Discord-Kompression und eventabhängige Handler sind nicht Teil dieser WebSocket-Messung. Im Tagesmodell wird ein 45-s-Heartbeat ausdrücklich angenommen; in Discord wird das Intervall vom Gateway vorgegeben.

### 5.4 Support-Audio: echte Opus-Kodierung

| Bitrate kbit/s | Pakete / 30 s | Gemessene Opus B / 30 s | CPU ms / 30 s Audio | Angenommene IP-Rate B/s | Hochrechnung GB / 24 h | Egress-$ / 24 h |
|---|---|---|---|---|---|---|
| 128 | 1500 | 476.126 | 447,36 | 18.870,87 | 1,630 | 0,0815 |
| 96 | 1500 | 363.809 | 437,72 | 15.126,97 | 1,307 | 0,0653 |
| 64 | 1500 | 242.390 | 410,15 | 11.079,67 | 0,957 | 0,0479 |

Eingang ist ausschließlich die vorhandene öffentliche waiting-room-Audiodatei; 30 s werden lokal mit FFmpeg als Stereo-48-kHz-PCM dekodiert und vom echten discord.py-Opus-Encoder verarbeitet. Kein Voice-Login und keine Nutzeraufnahme.

Die Hochrechnung ergänzt **angenommene 60 B je 20-ms-Paket** für RTP/übliche Verschlüsselung/UDP/IPv4. Das ist keine Messung echter Discord-Pakete; IPv6, DAVE, Protokollvarianten, FEC, tatsächliche Bitrate, längere Stille und Pausen zwischen Tracks können abweichen. 64 kbit/s spart hier etwa 41,3 % des geschätzten Audio-Traffics. Eine unveränderte Klangqualität wurde nicht behauptet. Das kombinierte Standard-Optimierungsszenario behält 128 kbit/s bei.

### 5.5 Ausfälle und Wiederholungen

| Lokaler 60-s-Ausfall mit virtueller Uhr | Versuche bis Erfolg | Fehlversuche | Erfolg bei virtueller Sekunde | Ausgehende HTTP-Anfragebytes |
|---|---|---|---|---|
| fixed_250ms | 241 | 240 | 60.0 | 23.939 |
| exponential_backoff | 7 | 6 | 61.0 | 689 |

250-ms-Retry: 241 Versuche gegenüber sieben mit exponentiellem Backoff; die Wiederherstellung verzögert sich im Fixture um eine Sekunde. Das ist ein Nachweis des Musters und kein Vorwurf, alle vorhandenen Clients würden sofort wiederholen: Groq/Discord und der Supervisor haben bereits eigene Begrenzungen. Das Tagesmodell enthält einen angenommenen einminütigen Routing-Ausfall; fehlgeschlagene Routingversuche ersetzen normale Polls in dieser Minute, damit sie nicht doppelt gezählt werden. Im SQL-Modell werden nur die Fehlversuche während des Ausfalls gezählt; der HTTP-Mikroversuch zählt zusätzlich den abschließenden Erfolg.

## 6. Virtuelle 24-Stunden-Simulation

| Parameter | Referenzwert | Status |
|---|---|---|
| Server | 130 | Vom Betreiber angegeben; Nutzung der einzelnen Module unbekannt. |
| Dashboard-Nutzer | 40 | Vom Betreiber angegeben. |
| Dashboard-Aktivität | 2 h je Nutzer/Tag, 25 % Hidden-Anteil | Annahme; 8 h und 24 h separat. |
| Discord-Ereignisse | 10 / 100 / 1000 pro Tag; Referenz 100 | Synthetische Szenarien, kein echter Eventzähler. |
| Aktive Schichtmodule | 10 | Annahme; sonstige 120 Server haben keinen modellierten Schichtpanel. |
| Konfigurierte RP-Module | 5 | Annahme; ein Cursorread je 3-s-Tick und konfiguriertem Server. |
| Support-Audio | 1 Kanal × 8 h/Tag × 128 kbit/s | Annahme; 0/1/5 durchgehend belegte Kanäle separat. |
| Custom-Worker | 0 | Unbekannt; 1 und 5 separat. |
| Routing-Latenz | 50 ms pro Abruf | Annahme; Pollperiode = 200 ms + DB-Latenz. |
| Datenbankschreiben | 0,5 geloggte Aktionen/Event × 2 Writes/Aktion | Annahme; zusätzlich 0/12/120 unbekannte Writes/Minute separat. |
| Schichtpanel-Inhalt | Änderung alle 5 Minuten | Annahme für Deduplizierungsvergleich; sichtbare Zeitanzeige muss berücksichtigt werden. |
| KI / Roblox | 2 KI-Fragen und 15 Profilabfragen je 100 Events | Annahme, kein produktiver Provideraufruf. |
| Kaltstart / Recovery | Einmal 8 MiB Backup; 0 zusätzliche Restarts/Tag | Annahme; Startbackup nicht 30-fach gerechnet. |
| Statusservice | Öffentlich, 2 Abfragen alle 30 s; 3 Runtime-Reads/Report | Codeintervall plus angenommene DB-Lesezahl. |
| Dateien / Assets | 2 kalte Assetladungen/Nutzer/Tag; 4 Exporte und Downloads/Tag | Annahme. |
| Volume | Unbekannt; Kosten separat je GB | Nicht als vorhandenes kostenloses Volume interpretiert. |

Die Uhr modelliert 86.400 Sekunden ohne entsprechende Wartezeit. Die gesamte Suite enthält **56 virtuelle Szenariotage**; die reine Modellrechnung dauerte etwa **6,85 ms**. Sie besteht aus periodischen Zählungen, nicht aus ebenso vielen Tagen vollständiger Handlerausführung. Alle folgenden Tages-/Monatszahlen sind **Hochrechnungen**, keine Railway-Messwerte.

| Kennzahl | Aktueller Code: Modell | Vorschläge kombiniert: Modell |
|---|---|---|
| Ausgehend / Stunde, wiederkehrend | 81,180 MB | 42,803 MB |
| Ausgehend / 24 h, wiederkehrend | 1,948 GB | 1,027 GB |
| Einmaliger Start | 8,390 MB | 8,390 MB |
| Ausgehend / erste 24 h | 1,957 GB | 1,036 GB |
| Ausgehend / 30 Tage | 58,458 GB | 30,826 GB |
| Eingehend / erste 24 h | 3,081 GB | 1,348 GB |
| Interne Loopback-Bytes / Tag, separat | 485,741 MB | 113,587 MB |
| Externe HTTP-Requests / Tag | 178.700 | 49.540 |
| Externe HTTP-Requests / Minute | 124,10 | 34,40 |
| Zusätzliche interne BFF→API-Requests | 57.600 | 40.800 |
| PostgreSQL-Statements / Tag | 9.979.472 | 3.208.994 |
| Modelliert unveränderte Panel-Edits + Retryüberschuss | 54.959 | 5 |
| Mittlere Browser-JSON-Antwort inkl. HTTP-Header | 2.946,7 B | 698,7 B |

HTTP pro Minute ist der 24-Stunden-Durchschnitt, kein Spitzenwert während der zweistündigen Nutzungsphase. Das allgemeine JSON-Feld http_requests enthält auch interne Proxyhops; die Tabelle verwendet ausdrücklich external_http_requests. Datenbankzahlen zählen modellierte PostgreSQL-Statements inklusive Metadaten/COMMIT, nicht nur fachliche SQLite-Abfragen. Nicht modellierte Module und zusätzliche Safety-/Feature-Gate-Abfragen können weitere Arbeit erzeugen. Durchschnittlicher Ingress der Datenbank ist teilweise nur mit einer kleinen Antwortfixture angesetzt und wesentlich unsicherer als das gemessene 8-KiB-Routingbild.

### 6.1 Netzwerk nach Ursache – modelliert, nicht historische Attribution

| Kategorie | Vorher MB/Tag | Nachher MB/Tag | Vorher Egress-$ / 30 Tage |
|---|---|---|---|
| routing_sql | 186,494 | 84,770 | 0,2797 |
| support_settings_sql | 448,157 | 74,693 | 0,6722 |
| voice_settings_sql | 11,491 | 2,298 | 0,0172 |
| discord_panel_get | 5,645 | 0,000 | 0,0085 |
| discord_panel_edit | 54,086 | 2,704 | 0,0811 |
| shift_panel_sql | 68,947 | 68,947 | 0,1034 |
| rp_scan_sql | 57,456 | 11,491 | 0,0862 |
| sqlite_page_writes | 0,996 | 0,157 | 0,0015 |
| dashboard_module | 160,090 | 19,361 | 0,2401 |
| dashboard_shell | 8,909 | 9,005 | 0,0134 |
| status_service_responses | 1,043 | 0,979 | 0,0016 |
| status_service_health | 0,668 | 0,772 | 0,0010 |
| status_service_sql | 3,447 | 3,447 | 0,0052 |
| dashboard_sql | 68,947 | 32,558 | 0,1034 |
| web_assets | 310,231 | 155,116 | 0,4653 |
| large_json_export | 0,743 | 0,145 | 0,0011 |
| file_downloads | 16,777 | 16,777 | 0,0252 |
| discord_event_reply | 0,028 | 0,028 | 0,0000 |
| discord_attachment_upload | 0,217 | 0,217 | 0,0003 |
| llm_prompts | 0,034 | 0,034 | 0,0001 |
| roblox_lookup | 0,005 | 0,005 | 0,0000 |
| gateway_heartbeat | 0,038 | 0,038 | 0,0001 |
| gateway_presence | 0,236 | 0,236 | 0,0004 |
| support_voice | 543,481 | 543,481 | 0,8152 |
| assumed_tls_setup | 0,026 | 0,003 | 0,0000 |
| routing_error_retry | 0,128 | 0,003 | 0,0002 |

Einmaliger Startbackup und Gateway-Initialisierung kommen getrennt hinzu. Interne Proxybytes, eingehende Aiven-Abbilder und eingehende Discord-Ereignisse sind nicht in diesen ausgehenden Summen enthalten. TLS-Setup wird nur als separate Annahme für neue KI-/Roblox-Clients angesetzt, nicht für jeden Discord-/Poolrequest: 1.536 ausgehende B/Verbindung; reale Spanne unbekannt, plausibler Sensitivitätsbereich 0–4 KiB.

### 6.2 Ereignisse und Dashboard-Nutzer

| Events/Tag | Nutzer × 2 h/Tag | Vorher GB / erste 24 h | Nachher GB / erste 24 h | Vorher Egress-$ / 30 Tage |
|---|---|---|---|---|
| 10 | 1 | 1,404 | 0,808 | 2,093 |
| 10 | 5 | 1,458 | 0,829 | 2,175 |
| 10 | 20 | 1,673 | 0,919 | 2,497 |
| 10 | 40 | 1,956 | 1,035 | 2,921 |
| 100 | 1 | 1,405 | 0,808 | 2,095 |
| 100 | 5 | 1,460 | 0,830 | 2,177 |
| 100 | 20 | 1,674 | 0,919 | 2,499 |
| 100 | 40 | 1,957 | 1,036 | 2,923 |
| 1000 | 1 | 1,416 | 0,812 | 2,113 |
| 1000 | 5 | 1,471 | 0,834 | 2,195 |
| 1000 | 20 | 1,686 | 0,923 | 2,516 |
| 1000 | 40 | 1,968 | 1,040 | 2,941 |

In jedem dieser Fälle bleiben Serverzahl und Hintergrundaufgaben gleich. Deshalb können 1.000 Events kaum mehr Traffic erzeugen als zehn Events, solange regelmäßige Aufgaben und Audio dominieren. Ein eingehendes Ereignis erzeugt im Modell nicht zwangsläufig eine ausgehende Antwort; angenommene Antwort-/Upload-/Loganteile stehen im Quellcode des Modells.

### 6.3 Sensitivität der unbekannten Lastfaktoren

| Veränderter Faktor | Wert | GB / erste 24 h | Egress-$ / 30 Tage |
|---|---|---|---|
| voice_24h | 0 | 1,402 | 2,090 |
| voice_24h | 1 | 3,067 | 4,588 |
| voice_24h | 5 | 9,726 | 14,577 |
| custom_workers | 0 | 1,957 | 2,923 |
| custom_workers | 1 | 2,315 | 3,461 |
| custom_workers | 5 | 3,750 | 5,613 |
| write_pressure | 0 | 1,957 | 2,923 |
| write_pressure | 12 | 2,129 | 3,181 |
| write_pressure | 120 | 3,677 | 5,504 |
| guild_count | 10 | 1,543 | 2,302 |
| guild_count | 130 | 1,957 | 2,923 |
| guild_count | 1000 | 4,956 | 7,422 |
| dashboard_hours | 2 | 1,957 | 2,923 |
| dashboard_hours | 8 | 2,671 | 3,994 |
| dashboard_hours | 24 | 4,574 | 6,849 |
| pg_byte_proxy | 0.5 | 1,534 | 2,288 |
| pg_byte_proxy | 1 | 1,957 | 2,923 |
| pg_byte_proxy | 2 | 2,803 | 4,192 |

Jede Zeile verändert nur einen Faktor gegenüber der Referenz. voice_24h setzt zusätzlich die Audiodauer auf 24 h und skaliert auch die dazugehörigen Einstellungsabfragen. Zusätzliche Writes werden konservativ mit dem gemessenen generischen Log-Write angenähert; echte Lease-/Fachtabellen können andere Seitendichten haben. Pro Custom-Worker werden zusätzlicher Routingleser und Leasewrites modelliert; seine weiteren Module, RAM und CPU nicht. Somit ist die Custom-Worker-Zeile kein vollständiger Worker-Kostenvoranschlag. pg_byte_proxy multipliziert allein die SQL-/Parameterbyteansätze mit 0,5 / 1 / 2, um Prepared-Statement-/Protokollunsicherheit sichtbar zu machen. Diese Faktoren sind angenommene Sensitivitäten, keine gemessenen Grenzen oder Konfidenzintervalle; Sicherungs- und andere Nutzdaten bleiben unverändert.

## 7. Optimierungen einzeln und gemeinsam

| Einzeländerung gegen unveränderte Basis | GB / 30 Tage danach | Egress-Ersparnis % | Egress-$ weniger / 30 Tage |
|---|---|---|---|
| Einstellungen 60-s-Cache mit Invalidierung; 3→2 angenommene Dashboard-Reads, Autorisierung bleibt | 46,289 | 20,82 | 0,6085 |
| Zwei angenommene kalte Assetabrufe auf einen reduzieren | 53,805 | 7,96 | 0,2327 |
| Routingpause 0,2→0,5 s und inaktives RP-Polling 3→15 s; Ereignisaufnahme bleibt | 54,027 | 7,58 | 0,2215 |
| 60-s-Routingfehler mit exponentiellem Backoff statt 250-ms-Versuchen | 58,454 | 0,01 | 0,0002 |
| Nur geeignete Eventlogs in Zehnerbatches; keine Leases/unkannten Writes bündeln | 58,433 | 0,04 | 0,0013 |
| Bestehenden 4+1-Pool beibehalten; kein erfundener zusätzlicher Gewinn | 58,458 | 0,00 | 0,0000 |
| Vorheriges fetch_message bei Edit durch sicheren PartialMessage-/Cache-Pfad ersetzen | 58,289 | 0,29 | 0,0085 |
| Nur unkomprimierte JSON-Antworten; gzip auch dann gerechnet, wenn es kleine Antworten vergrößert | 55,229 | 5,52 | 0,1615 |
| Langlebige KI-/Roblox-Clients; Discord- und DB-Verbindungen sind schon wiederverwendet | 58,457 | 0,00 | 0,0000 |
| Modul 15→30 s und Hidden-Pause auch für Shell | 54,820 | 6,22 | 0,1819 |
| Schicht-Edits nur bei Inhaltsänderung; Fixture 5-minütig | 56,917 | 2,64 | 0,0771 |

**Gemeinsam:** 58,458 → 30,826 GB, **47,3 %** bzw. **$1,382/30 Tage** weniger Egress. Einzelersparnisse sind wegen Überschneidungen **nicht addierbar**. Der Memory-/CPU-Abrechnungsansatz bleibt in beiden Varianten gleich; daraus werden keine ungemessenen CPU-/RAM-Sparversprechen gemacht.

Zusätzlicher, optionaler Qualitätsversuch: 64-kbit/s-Audio zusammen mit allen Vorschlägen ergibt im Modell **24,095 GB/30 Tage**. Diese Variante ist nicht der Standardvergleich, weil Audioqualität erst bewertet werden muss.

**Funktionssicherheit:** Routingbesitz gilt im Code nur für Snapshots jünger als eine Sekunde. Ein vermeintlicher Sparvorschlag „jede Sekunde plus Datenbanklatenz“ würde diese Grenze überschreiten und wurde verworfen. Die 0,5-s-Pause ist nur bei hinreichend kleiner gemessener Latenz sinnvoll; aktive Ownership-Abfragen müssen weiterhin eine frische autoritative Prüfung erzwingen. Sicherheitslocks, Leasefristen, Zugriffsschutz, Integritätsprüfung und Recovery-Backups bleiben erhalten. Ein beliebiger allgemeiner Datenbankcache ohne diese Regeln ist keine zulässige Optimierung.

Lokale Ressourcenvergleiche: HTTP-Keep-alive, gzip/304, SQLite-Batches und Audiobitraten besitzen echte CPU-/RSS-Messungen in Abschnitt 5 und calibration.json. Polling, serverweite Caches, Deduplizierung und Hintergrundtask-Planung werden nur anhand der virtuellen Byte-/Requestzahlen verglichen; ihr produktiver CPU-/RAM-Effekt wurde **nicht** gemessen. Die Werte harness_measurement je Szenario messen ausschließlich den Modellrechner. Für einen belastbaren Vorher/Nachher-Nachweis am vollständigen System fehlen isolierte Bot-/Next-/PostgreSQL-Profilingläufe mit repräsentativer Konfiguration.

## 8. Kostenprognose

RAM-/CPU-Rate wird aus den angegebenen Minuten über 34 Tage übernommen und für beide Modelle konstant gehalten. Die historischen Normwerte sind keine Prognose bei steigender Nutzerzahl. Modellmonat = 30 Tage mit einem Startbackup. Volumekosten und Status-Service sind hier ausgenommen und separat zu addieren.

| Zustand / Dauer | Egress GB | Egress USD | RAM USD | CPU USD | Summe ohne Volume/Status USD |
|---|---|---|---|---|---|
| Historisch angegeben, 34 Tage | 73,350 | 3,667 | 1,534 | 0,941 | 6,143 |
| Historische Rate, 24 Stunden | 2,157 | 0,108 | 0,045 | 0,028 | 0,181 |
| Historische Rate, 30 Tage | 64,721 | 3,236 | 1,354 | 0,830 | 5,420 |
| Aktueller Code, modellierte erste 24 h | 1,957 | 0,098 | 0,045 | 0,028 | 0,171 |
| Optimiert, modellierte erste 24 h | 1,036 | 0,052 | 0,045 | 0,028 | 0,125 |
| Aktueller Code, modellierte 30 Tage | 58,458 | 2,923 | 1,354 | 0,830 | 5,107 |
| Optimiert, modellierte 30 Tage | 30,826 | 1,541 | 1,354 | 0,830 | 3,725 |

Der modellierte Gesamtbetrag sinkt damit um **27,1 %**, ohne unterstellte CPU-/RAM-Reduktion. Ein Volume von V GB kostet zusätzlich **V × $0,15/30 Tage**, für einen Tag **V × $0,005**; Größe und Nutzungszeit sind nicht vorgelegt. Der Status-Service würde bei unveränderter historischer Rate zusätzlich etwa **$0,097/30 Tage** kosten. Das ist ebenfalls nur eine lineare Hochrechnung.

| Tatsächlich erreichbare Egress-Reduktion, falls später belegt | Ersparnis bezogen auf historische 34 Tage | Ersparnis bei gleicher Rate / 30 Tage |
|---|---|---|
| 10 % | $0,367 | $0,324 |
| 25 % | $0,917 | $0,809 |
| 50 % | $1,834 | $1,618 |
| 75 % | $2,751 | $2,427 |

Diese Sensitivität ist kein zugesagter Rabatt und nicht aus den Einzelmodulmodellen abgeleitet. Historische Abrechnung, nach Nutzungszeit normierte Rate und synthetische Szenariokosten sind drei unterschiedliche Größen.

## 9. Wie plausibel sind 73,35 GB?

73,35 GB entsprechen bei der gemessenen Audiofixture ungefähr **45,0 durchgehend aktiven Kanal-Tagen**, also **1,32 gleichzeitig durchgehend belegten Warteräumen im 34-Tage-Mittel**, falls Audio allein verantwortlich wäre. Andere reale Egressquellen senken den dafür erforderlichen Audioanteil. Das ist eine rechnerische Plausibilität, **kein Nachweis**, dass diese Voice-Laufzeit tatsächlich existierte.

Alternativ wären dafür beispielsweise rund **24.207 vollständige 3,03-MB-Logoabrufe**, **1.693.995 Footer-Uploads** oder **700 Uploads von jeweils 100 MiB** nötig. Diese Größenordnungen helfen, später echte Zähler zu prüfen. Es wurde nicht unterstellt, dass diese Abrufzahlen vorliegen.

Die Referenz liegt unter der historisch normierten Rate, während höhere Dashboard-Aktivität, mehr Voice-Stunden, zusätzliche Custom-Worker oder mehr Writes sie überschreiten können. Mehrere Kombinationen erklären dieselbe Gesamtsumme. Deshalb wäre es unzulässig, die Parameter so lange anzupassen, bis exakt 73,35 GB herauskommen, und diese Anpassung anschließend als Beweis zu präsentieren.

## 10. Empfohlene nächste Schritte und Abnahmekriterien

1. **Abrechnungsfenster abgleichen:** dieselben 34 Tage für Egress, RAM und CPU, tatsächlich aktive Prozesszeit und eventuelle Replikate prüfen. Tagesverlauf und Deployment-/Crashzeiten danebenlegen. Nur vorhandene, lesende Metriken verwenden.
2. **Egress-Ziele messen:** gesendete Bytes nach Prozess und Zielklasse (Discord Voice/REST, Aiven, Groq, Roblox, Browser/Status), nicht nach einzelnen Nutzern. Keine Tokens, Nachrichteninhalte, SQL-Parameter oder personenbezogenen IDs in Metriklabels speichern. TLS-Netzbytes mit der wirklichen Meterdefinition abgleichen.
3. **Voice zuerst:** belegte Sekunden, ausgehende Paketbytes, Bitrate, Verbindungserneuerungen und Trackpausen zählen. Schon wenige dauerhaft belegte Warteräume haben GB-Potenzial. Musikserverstandort/Lavalink getrennt feststellen.
4. **Storage gleichzeitig:** Runtime-Lesezugriffe, Routingpolls, Cachehit-/Revisionwechsel, geänderte Seiten und Page-/Datei-/Backup-Uploadbytes aggregiert zählen. Prepared-Statement-Effekt und tatsächliche PostgreSQL-Wirebytes prüfen. Pool-Wartezeiten und Lease-Latenzen erfassen.
5. **Dashboard am Rand messen:** Antwortbytes und Requests je Routengruppe, Content-Encoding/Cache-Control/304-Rate und aktive/Hidden-Tab-Minuten. Bei 40 Nutzern Dauer und Gleichzeitigkeit klären. Browser→Discord-CDN von CloudTIX-Antworten unterscheiden.
6. **Erste Optimierungsrunde:** invalidierbarer Einstellungscache, unveränderte Schicht-Edits vermeiden, Hidden-Shellpolling pausieren, gehashte Assets cachen. Berechtigungen, Serverwechsel und frische Einstellungen bei jedem Ansatz verifizieren. Produktionscode wurde dafür noch nicht geändert.
7. **Zweite Runde:** revidierter Routingleser mit Frischegarantie, gebündelte nichtkritische Logs mit dauerhaftem Puffer, optionaler Audioqualitätsvergleich. Native PostgreSQL-Datenhaltung nur als gesonderte Migration mit Restoretest planen.
8. **Abnahme:** gleiche Serverkonfiguration und repräsentative Nutzungsdauer; Vorher/Nachher mindestens nach Voice-Stunden, aktiven Dashboard-Nutzerminuten und Events normieren. Bytes dürfen sinken, ohne dass Antworten ausfallen, Panels veralten, Claims doppelt erfolgen oder Logs verloren gehen. RSS/CPU und P95-Antwortzeit separat beobachten.

Vor späteren größeren Implementierungen zuerst einen **Backup-Branch** und wiederherstellbare Datensicherung erstellen. Produktive Instrumentierung/Deployments sind ein späterer, separat freizugebender Schritt. Dieser Auftrag endet mit lokaler Analyse, Simulation und Dokumentation.

## 11. Reproduktion und Validierung

Benötigt werden Linux, Python mit den Projektabhängigkeiten discord.py/psycopg/psycopg_pool, libopus und FFmpeg. Es erfolgt kein automatischer Paketdownload. Das Labor liest /proc für RSS und nutzt Linux-Ressourcenlimits; Windows benötigt dafür eine Linux-/WSL-Umgebung. Im vorhandenen Workspace:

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

Das Inventar scannt nur versionierte Ausgangsdateien; neu hinzugefügte lokale Analyseartefakte werden nicht selbst als Produktivtraffic gezählt. SHA256-Fingerabdrücke zentraler Ausgangsdateien stehen in simulation.json. Für einen weiteren Messlauf zuerst calibration.json/simulation.json erneut erzeugen und danach report.py ausführen; CPU-/RSS-Zahlen im Bericht werden dabei aktualisiert. Weder Runner noch Berichtsgenerator enthalten Push- oder Deploymentbefehle.

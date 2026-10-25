# Grenzen der kostenlosen Hosting-Migration

Stand 25.10.2026; Dokumentationsrecherche vom 24.10.2026. **Technische Vorbereitung ist keine Freigabe zum Umzug.**
Es wurden keine Wispbyte-/Vercel-Projekte erstellt und keine produktiven Daten
kopiert. Der bestehende Railway-Stack bleibt unverändert.

| Voraussetzung | Befund | Konsequenz |
|---|---|---|
| Ein Discord-Bot je Wispbyte-Server | Offizielle KB gilt für Free und reguläres Premium, sofern der Tarif nicht ausdrücklich mehr erlaubt | Hauptbot + N Custom-Workers ergeben bis zu N+1 eigenständige Token-/Gateway-Clients. Aktive Custom-Bots blockieren diesen Umzug; neue Workerstarts/Tokenanschlüsse im Wispbyte-Profil werden vor dem Start abgewiesen. Keine gespeicherten Tokens oder Grants werden gelöscht. Für volle Custom-Bot-Funktionalität ist ein erlaubter anderer Host nötig. |
| Öffentlicher HTTPS-API-Endpunkt | Öffentlicher Port für Web-Apps bestätigt; Subdomains nur „wo verfügbar“, Beta. Die gelesenen KB-Inhalte belegen keinen passenden kostenlosen TLS-Reverseproxy | **Ungeklärter technischer Blocker** bis die konkrete Panelkonfiguration und Zertifikatsprüfung erfolgreich sind. Kein unkontrollierter Tunnel oder fremder Proxy eingerichtet. |
| Python und native Pakete | Python-Image bestätigt, genaue verfügbare Versionen/FFmpeg/libopus nicht verifiziert | Launcher verlangt getestetes Python 3.11/3.12, FFmpeg und libopus. Musik benötigt weiterhin einen vorhandenen Lavalink-Server. Der Tester benötigt Node; `--install` ergänzt es bei Bedarf als lokal geprüfte offizielle Linux-x64/arm64-Binärdatei ohne Rootrechte. Downloadzugang, ausführbare ABI und 300 MiB temporärer Platz bleiben Voraussetzungen. Ein sonst unpassendes Image ergibt keine Vollmigration. |
| Wispbyte Free: 512 MB RAM, 1 GB Disk, ca. 35 % CPU | RAM/Disk durch Anbieter bestätigt; CPU/startup boost aus dessen eigener Vergleichsseite. Kein Konto-/Tarifzugriff | Lokale Kurzproben sind kein Nachweis für 130 reale Server samt Membercache, Scans, mehreren Voiceverbindungen und Backups. Ressourcenmessungen stehen im Testbericht. Bei Kapazitätsmangel nichts stillschweigend abschalten. |
| Dauerbetrieb | Startseite: kein Sleep bei Inaktivität des Bots, Anmeldung alle 14 Tage. KB Getting Started nennt abweichend einen Monat | 14 Tage als vorsichtige Mindestpflege verwenden, Panelvertrag entscheidet. Keine künstlichen Aktivitäts-/Keepalive-Accounts. |
| Git/SFTP/Backups | KB erwähnt GitHub dort, wo verfügbar; SFTP Premium, Backups tarifabhängig | Free-Autoupdate nicht bestätigt. Bereinigtes ZIP und Filemanager sind der dokumentierte Grundweg; eigene verifizierte Aiven-Sicherung bleibt Pflicht. |
| Vercel Hobby | Offiziell persönliche, nicht kommerzielle Nutzung | Die vorhandenen Premium-/Boost-Angebote machen CloudTIX nicht automatisch Hobby-kompatibel. Zulässigkeit klären; kein garantierter Gratis-Produktivbetrieb und kein heimliches kostenpflichtiges Upgrade. |
| Große Uploads/Exporte | Vercel Functions dokumentieren 4,5 MB für Requests/Responses, mit gesonderten Streamingregeln | CloudTIX-Backups/Audioimporte können größer sein. Uploads bleiben ein **Funktionsblocker** für die vollständige Migration, bis ein autorisierter direkter/chunkbasierter Weg oder geeigneter BFF-Host separat implementiert und getestet ist. Keine Funktion/Dateigröße im bestehenden Produkt reduziert. Downloads bleiben Streams; reale Plattformlimits noch nicht getestet. |
| Function-/Build-Limits | Hobby-Ressourcen sind begrenzt, aktuell u.a. 100 GB Transfer, 10 GB Origin Transfer, 1 Mio. Invocations/Monat; längere Functions bis 300 s mit Fluid Compute | Lokaler Next-Build ist keine Vercel-Plattformabnahme. Worker/API/Voice sind dauerhaft bei Python; keine Bot-Hintergrundtasks in Functions. Quoten und Funktionspakete im echten Projekt prüfen. |
| Invocation-Budget im Referenzmodell | 40 Nutzer × angenommene 2 Stunden/Tag ergeben bereits 40.800 Dashboard-API-Anfragen/Tag, also 1.224.000/30 Tage | Wenn jede davon eine Function aufruft, liegt das 22,4 % über 1 Mio., noch ohne weitere dynamische Seiten/OAuth. Nutzungsdauer ist eine Annahme; kostenlose Vollabdeckung ist damit nicht nachgewiesen. Bestehendes Polling wurde nicht heimlich abgeschaltet. |
| Aiven dauerhaft kostenlos | Es gibt einen separaten Free-Tarif mit 1 GB RAM/Disk und max. 20 Verbindungen, kein verwaltetes Connection-Pooling | Der bisherige Dienst war laut Nutzerbild ein Trial. Sein tatsächlicher Tarif wurde nicht ausgelesen/verändert. Bestehende Daten und Dienst erhalten; Trialende/aktuelle Rechnung selbst prüfen. Lokales psycopg-Pooling ist davon unabhängig, bis zu fünf Verbindungen je Botprozess plus kurzlebige Backup-/Migrationverbindung. Vercel öffnet keine PostgreSQL-Pools. |
| Statusservice | Eigenständiger Discord-Bot, eigener Dienst/Dockerfile | Nicht neben dem Hauptbot auf dem Ein-Bot-Gratisserver starten. Quelle/Funktionen bleiben erhalten, `STATUS_BOT_URL` braucht einen separat erlaubten öffentlich erreichbaren Host. Railway-interne Namen sind aus Vercel nicht erreichbar. |
| Persistente Dateien | Aiven-SQLite-Seiten und Zustandsdateien bleiben autoritativ; lokale Referenzen sind Cache | Nicht jede denkbare Railway-Volume-Datei ist automatisch eine Aiven-Zustandsdatei. Vor tatsächlichem Umzug lokale Audio-/Export-/Schlüssel-/sonstige Dateien inventarisieren und nach Freigabe übertragen. Code-Backup ist kein Datenbackup. Keine automatische Wiederherstellung über neue Daten. |
| Sicherheit der bestehenden Dependencies | GitHub meldet 42 bestehende Alerts; Details mit aktuellem Zugriff nicht lesbar | Erfolgreiche Regressionen sind keine vollständige Sicherheitszertifizierung. Keine ungeprüfte umfassende Major-Migration in diesem Hostingauftrag. Vor öffentlicher Aktivierung Alerts mit berechtigtem Zugriff bewerten. |

## Sichere Alternativen

Für einen einzelnen Hauptbot **ohne vorhandene Custom-Bots** kann das vorbereitete
Wispbyte-Profil nach bestätigtem HTTPS und Ressourcen-/Native-Paketnachweis nutzbar
sein. Die Zahl seiner Discord-Server ist dabei nicht die Zahl der Botclients.

Für alle heutigen Features einschließlich Custom-Workers, separatem Statusbot
und großen Dateiimporten braucht es derzeit einen geeigneten zusätzlichen Host
oder einen ausdrücklich passenden Tarif. Die alte Railway-Konfiguration und der
lokale PC-Host bleiben als Alternativen im Repository erhalten. Es wurden keine
Zusatzkonten, kostenpflichtigen Instanzen oder externen Tunnels angelegt.

## Offizielle Quellen

- [Wispbyte Startseite](https://wispbyte.com/),
  [KB](https://wispbyte.com/kb),
  [Getting Started](https://wispbyte.com/kb/getting-started),
  [Startup](https://wispbyte.com/kb/startup-settings),
  [Server Management](https://wispbyte.com/kb/server-management),
  [One Bot](https://wispbyte.com/kb/one-bot-per-server),
  [Subdomains](https://wispbyte.com/kb/subdomains).
- [Vercel Hobby](https://vercel.com/docs/plans/hobby),
  [Functions](https://vercel.com/docs/functions/limitations),
  [Git](https://vercel.com/docs/git),
  [Git-Konfiguration](https://vercel.com/docs/project-configuration/git-configuration).
- [Aiven PostgreSQL Free](https://aiven.io/docs/products/postgresql/concepts/pg-free-tier).

Direkte Wispbyte-HTTPabrufe lieferten aus dieser Umgebung 403 und der Browser-
Extractor teilweise leere Seiten. Offiziell indexierte KB-/Startseiteninhalte
waren lesbar. Nicht lesbare Tarif-/TLS-/Gitdetails wurden ausdrücklich nicht
durch Annahmen ersetzt. Widersprüchliche Aktivitätsfristen sind oben benannt.

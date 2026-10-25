# CloudTIX – Vorbereitung Wispbyte + Vercel

Stand 24.10.2026. **Arbeitsbranch `kostenlos`; keine Umschaltung.**
Die ursprünglichen Optimierungen sind enthalten. Der neue Python-Launcher und
die Vercel-Anbindung sind implementiert; eine vollständig kostenlose, geeignete
Produktivplattform für **alle** bestehenden Features ist derzeit nicht belegt.
Die konkreten Blocker stehen in [FREE_HOSTING_LIMITATIONS.md](FREE_HOSTING_LIMITATIONS.md).

## Gesicherter Git-Ausgangspunkt

- `git fetch origin` ausgeführt: neuester bestätigter `origin/main` ist
  **`d175cf3043702dfe3004e086bdb0fd1e62d68cf6`**.
- `backup/main-safe-20261025` wurde genau darauf angelegt und auf GitHub
  veröffentlicht; Remote-Ref und `main` stimmen überein. Ein bereits existierender
  Backup-Branch wurde nicht überschrieben.
- `perf/railway-optimization` enthält denselben integrierten Main-Stand mit den
  bereits getesteten Railway-Optimierungen. Kein Rücksprung auf `03af2b17`.
- Die beim Auftragswechsel noch offenen PC-Speicheränderungen wurden als
  **`56e753213951a92b40c6c0e0c4a0bccf8a4f7d50`** auf
  `perf/pc-host-v10-storage` lokal erhalten. `kostenlos` baut darauf auf.
  Die unvollständigen EXE-v10-Versions-/Publisherentwürfe wurden im neuen Branch
  auf den vorhandenen v9-Auslieferungsstand gebracht; die vorherige Arbeit bleibt
  auf ihrem eigenen Branch erhalten. Keine neue EXE veröffentlicht.
- `main`, bestehende andere Worktrees und die alten Railway-Konfigurationsdateien
  wurden nicht verändert oder zusammengeführt. Der diese Migration enthaltende
  Release-Commit ist mit `git rev-parse kostenlos` feststellbar.

Ein Code-Backup sichert weder PostgreSQL noch Railway-Volumes.

## Zielarchitektur und tatsächliche Grenzen

```mermaid
flowchart LR
  Browser -->|HTTPS + Sitzung| Vercel[Next.js / NextAuth / autorisierender BFF]
  Vercel -->|HTTPS + serverseitiger Bearer-Key| API[Python-API, im Hauptbot eingebettet]
  API <--> Bot[Discord-Hauptbot auf Wispbyte]
  API -->|TLS verify-full| Aiven[Bestehender PostgreSQL-Scope]
  Bot -->|TLS verify-full| Aiven
  Bot --> Discord
  Bot --> Lavalink[Vorhandener externer Lavalink]
  Vercel --> Status[Separat erlaubter Statushost]
```

Öffentliches Wispbyte-HTTPS ist noch nicht im konkreten Free-Panel nachgewiesen.
Custom-Workers und Statusbot benötigen eigene erlaubte Hosts. Vercel Hobby hat
Nutzungs-/Function-/Uploadgrenzen. Kein Tunnel, kein zusätzlicher Gratisaccount,
kein bezahlter Service und keine neuen Zugangsdaten wurden angelegt.

## Implementierte Änderungen

| Bereich | Dateien / Verhalten |
|---|---|
| Separater Start | `hosting/wispbyte/start.sh`, `bootstrap.py`: `--install`, Offline-`--check`, lesendes `--check-storage`, ausdrücklich gesperrter `--start` bis Umschaltfreigabe. Nur Hauptbot mit eingebetteter API, kein Next/nginx/Railway-Supervisor. |
| Abhängigkeiten | Vorhandene kompatible Pakete und persistenten venv wiederverwenden, Constraints aus `requirements-release.lock`, Bot/Louckup/Tester-Abhängigkeiten, kein erneuter Download bei unveränderten Installationsinputs. FFmpeg/libopus und getestetes Python 3.11/3.12 prüfen. Fehlendes Node wird nur bei `--install` aus fest gepinnten offiziellen Linux-x64/arm64-Archiven lokal ergänzt, geprüft und über Starts wiederverwendet. |
| Datenübernahme | `bot/database/hosting.py`: expliziter bestehender Scope, konsistenter read-only MVCC-Snapshot, SHA256-/Pfadprüfung, einzeln begrenzte Bildübertragung in lokale Referenzen; kein neuer Scope, kein automatischer ZIP-Restore und keine entfernten Schreibvorgänge im Preflight. Vor dem später freigegebenen Start bleibt der alte verifizierte Backupbefehl Pflicht. |
| Ein-Bot-Regel | Gespeicherte Custom-Bot-Credentials sperren den gesamten Wispbyte-Umzug. Tokenprüfung und Workerstart dort abgewiesen; auf anderen Hostingprofilen bleiben Custom-Bots unverändert. Vorhandene Konfiguration nicht gelöscht. |
| Öffentliche API | `API_HOST=0.0.0.0`, zugewiesener `PORT`, Keyless im Wispbyte-Profil verboten, CORS nur zur expliziten Website-Origin. `/health` prüft den Bot ohne zirkuläre Next-Abhängigkeit; Catch-all ist 404 statt eines offenen Dashboard-Proxys. |
| Netzwerk | Gemeinsames `dashboard/lib/backend-url.ts` für sämtliche bisherigen Backendbasen: auf Vercel explizites HTTPS-/api/v1, keine internen Railway-/Loopbackziele, kein requestgesteuerter Host, kein Redirect mit Serverkey, begrenzte Requests, keine automatischen Mutation-Retries. |
| Kompression/ETags | Python-only-Stack komprimiert geeignete Antworten; bereits komprimierte Medien/ZIP/SSE ausgeschlossen. Node-dekodierte Wireheader korrigiert, vorhandene private RP-ETags nach frischer Autorisierung erhalten; maximal begrenzter RP-Buffer, übergroße Antworten bleiben vollständige Streams. |
| Vercel | Root `dashboard`, Node 24.x, `npm ci`, lokaler eigener Produktionsbuild. `vercel.json` deaktiviert automatische Gitdeployments. Zusätzlicher Preflight verlangt Branch `kostenlos`, explizite Aktivierung, stabile Secrets, HTTPS-Origin und OAuthwerte. Keine Datenbank-/Botprozesse in Functions. |
| OAuth | NextAuth-/Verify-Clientpriorität vereinheitlicht. Tatsächliche neue Domain erst im angelegten Projekt ablesen, explizites NEXTAUTH_URL; keine erfundene Domain. Louckup behält eigene OAuth-/Sessionprüfung auf Python und wird im Splitprofil per HTTPS-Rewrite erreicht. |
| Shutdown | `bot/hosted_lifecycle.py`, `university_bot.py`: API erst entleeren, Bot/Cogs/Voice schließen, verbleibende aiosqlite-Worker schließen, PostgreSQL-Pools freigeben. Der Launcher gibt dem Kind wirklich 15 Sekunden statt einer versehentlichen 250-ms-Frist. Kein eigener Restartloop. |
| Paket/Selbsttests | `hosting/wispbyte/package.py`: versionierte erlaubte Quellen, bestehende Testprogramme und begrenztes Sourcefixture-Archiv, TypeScript-Compiler, eigene animierte Banner. Keine Produktionsdaten, ENV-Secrets, DBs, Downloads, privaten Schlüssel oder node_modules-Bäume im ZIP. |
| Variablen | Plattformvorlagen, Quellinventar und Alt→Neu-Zuordnung in `FREE_HOSTING_VARIABLES.md` / `hosting/variables.json`. Keine echten Werte kopiert. |

## Erhaltene Performance- und Integritätseigenschaften

Support-Batchreads, Routingfrische/-Leases, bounded Routing-/Imagecaches,
unveränderte Paneldeltas, Hidden-Polling, Provider-Keepalive, gehashte GIFs und
Voicezähler bleiben. Keine Bitrate/Audioqualität geändert. Die offene zusätzliche
Speicheroptimierung verwendet einen reservierten Leser bei unverändert insgesamt
fünf Poolverbindungen pro Prozess, autoritative Metadaten je Read und einen
schreibgeschützten SQLite-Interpreter. Schreibtransaktionen/Backupmechanismen
bleiben serialisiert. TLS-/Race-/Rollbacktests prüfen diese Pfade erneut.

## Sicherer Ablauf bis zu einer späteren Umschaltung

1. [Testbericht](FREE_HOSTING_TEST_RESULTS.md) und Limits lesen. Passenden Tarif,
   native Runtime, HTTPS und Großdateitransfers nachweisen.
2. [Wispbyte-Anleitung](WISPBYTE_SETUP.md) und
   [Vercel-Anleitung](VERCEL_SETUP.md) abarbeiten. Vorlagen nur mit den bereits
   vorhandenen Geheimnissen privat befüllen, keine produktiven Daten hierher senden.
3. Bestehendes Volume lesend inventarisieren: Aiven erfasst Datenbankabbilder und
   registrierte Zustandsdateien, nicht automatisch jede beliebige lokale Datei.
   Eine erforderliche echte Dateiübertragung braucht separate Freigabe.
4. Vor dem echten Start Datenbackup und Wiederherstellung separat verifizieren.
   Eine API-Healthprobe ist kein Nachweis eines vollständigen Datenbackups.
5. Erst nach ausdrücklicher Umschaltfreigabe alten Bot kontrolliert beenden,
   Doppelanmeldung ausschließen, die neuen Aktivierungsschalter setzen und exakt
   geprüften Code starten. OAuth-Redirects vorab zusätzlich registrieren.
6. Mit eigenem Testkonto/Server risikofrei Rechte, Login, Settings, Premium,
   Tickets, Support/Voice, RP, Exporte und Recovery prüfen. Hier erfolgten nur
   isolierte synthetische Tests, keine echten Discord-Interaktionen.

Rollback: neuen Bot zuerst stoppen, alte Konfiguration nach Freigabe wieder
verwenden. Neue PostgreSQL-Daten bleiben erhalten. **Keine Datenbank oder Volumes
auf alte Snapshots zurücksetzen.** Der bisherige Datenformat-/Scope bleibt gleich.

## Deploymentauswirkungen der Vorbereitung

Die aktuelle Railway-Inventarabfrage bestätigt Haupt-/Statusservice aus
`Fufi1925/Claudtix@main`, keine ausstehenden Änderungen. GitHub-Workflows sind
weiter ausschließlich manuell. Neues Vercel-Projekt/Auto-Update wurde nicht
angelegt; Gitdeployments sind im neuen Branch aus. Zusätzliche GitHub-Webhook-
und Deploymentlisten waren mit dem Integrationszugriff nicht lesbar (403);
dies wird nicht als vollständig geprüfte Drittanbieterlandschaft ausgegeben.
Ein späterer Push dieses Branchs ist keine Freigabe zum Produktivumzug.

# Sicherheitskorrekturen CT-01 bis CT-21 – `kostenlos`


> Nachtrag nach ausdrücklich freigegebenem Push/Produktionsauftrag:
> Laufzeitcommit `26330f2a39c7f490742c1c9326cdbb67472267ee` ist auf `kostenlos`
> gepusht. Der GitHub-Lauf [40861976051](https://github.com/Fufi1925/Claudtix/actions/runs/40861976051)
> besteht vollständig: Python, Dashboard und vollständiger Haupt-/Statusbot-
> Containerbuild einschließlich UID-/SQLite-Prüfungen. Eine frische Python-3.11.17-
> Installation aller 107 Pakete und 215 lokale Testprogramme sind erfolgreich.
> Der zunächst im echten CI gefundene PyNaCl-Konflikt ist mit expliziten vollständigen
> Voice-Abhängigkeiten korrigiert; echte Paketkryptographie wird negativ getestet.
>
> Die vier ausdrücklich genehmigten Vercel-Production-Schlüssel sind als Secrets
> gesetzt: `DASHBOARD_API_KEY`, `NEXTAUTH_SECRET`, `INTERNAL_ACTOR_SECRET`,
> `VERIFICATION_OAUTH_SECRET`. Projekt: `cloudtix-kostenlos`, Node 24, Next.js,
> Root `dashboard`, Functions `fra1`. Automatische Domain-Umschaltung ist für die
> abgestimmte Migration deaktiviert. Das bisherige öffentliche Deployment bleibt
> aktiv; seine erweiterte Health-Prüfung bestätigte HTTP 200, Bot bereit und API
> authentifiziert. Der neue Produktionsbuild `dpl_2RuwavVUDTDGnYLX6WTfPqvq4M6m` ist READY ohne Domain-Umschaltung; Liveness HTTP 200. Die erweiterte Prüfung liefert erwartungsgemäß HTTP 503 (`backend_authenticated=false`), solange Infynix noch die bisherigen Schlüssel verwendet. Daher keine Promotion. Maschinenlesbarer Stand: `analysis/security/rollout-status.json`.
>
> Infynix wurde **noch nicht live umgestellt**: Der konfigurierte TCP-Proxy der
> Arbeitsumgebung ist nicht erreichbar; es erfolgte keine SFTP-Anmeldung und kein
> Live-Dateiupload. Ein HTTPS-Panelzugang wird für die Fortsetzung benötigt.
> Das vollständige Infynix-Release `infynix-cpu-26330f2a` ist auf GitHub veröffentlicht,
> heruntergeladen und per SHA-256 überprüft; es erhält ENV, Daten und native Laufzeit.
> Der persönliche Starter mit unverändertem bisherigen TLS-Zertifikat liegt nur
> außerhalb von Git bereit. Neue Infynix-Werte dürfen erst mit gesicherten bisherigen
> Verschlüsselungsidentitäten aktiviert werden. Noch keine Behauptung einer
> vollständigen Live-Abnahme. Branch-Protection ist weiterhin mangels API-Recht
> unbestätigt (HTTP 403). `main` bleibt unverändert.
>
> Der folgende ursprüngliche Bericht dokumentiert den ersten Stand `faa47945`;
> insbesondere das damalige ENOSPC-Problem ist durch den später erfolgreichen
> GitHub-Gesamtbuild als Build-Nachweis abgelöst. Die offene Live-/Staging-Abnahme
> und die Branch-Regel bleiben Freigabegrenzen.

Stand: 29.10.2026. Ausgangscommit dieses Checkouts:
`7ddd0bdd88f74726fbb7fb3d4c0e4cd72a655946`. Der Abschlusscommit wird mit
`git log -1 kostenlos` angezeigt. Ausschließlich `kostenlos` wurde bearbeitet.
Der im Auftrag genannte Audit-Tree `d175cf30…` ist eine Referenz des früheren
Audits und wurde nicht ausgecheckt oder verändert. Der vorhandene lokale
`main`-Ref `f5428b02429f7f9412754cf29a550f4a3dff7d51` bleibt unverändert.
Keine Produktion deployt, keine Live-Daten verändert, keine echten OAuth-/Discord-
Anfragen oder produktiven Tokens in Tests verwendet. Bereits vorhandene fremde
ungetrackte Projektberichte bleiben unberührt.

## Bewertung je Befund

`behoben` bezeichnet die angegebene Implementierung mit den genannten lokalen
Nachweisen. Es ist keine Behauptung eines vollständigen Penetrationstests oder
eines erfolgreichen Produktionsstarts. Übergreifende Abnahmegrenzen stehen unten.
Die Zeilen beziehen sich auf diesen Stand; `Datei:Zeile` ist ein exakter Einstieg.

| Befund | Status | Änderung und Fundstelle | Nachweis / verbleibende Grenze |
| --- | --- | --- | --- |
| CT-01 | behoben | `bot/api/dependencies.py:75`, `bot/utils/security_keys.py:55`: kein impliziter Keyless-Modus; explizite lokale Ausnahme nur mit Loopback-Bindung und tatsächlichem Peer. Produktionsstart benötigt starke API-/Actor-Schlüssel. Partner-Methoden und Pfade exakt gebunden. | `test_security_foundation.py`, `test_security_boundaries.py`: fehlende/schwache/falsche Keys, Produktion/Entwicklung, fremde Partnerroute und gefälschter Loopback. |
| CT-02 | behoben | `bot/utils/webhook_admin.py:17`, Aufruf in `bot/university_bot.py`: URL nur per privater DM; bei Zustellfehler Rollback, keine öffentliche URL als Ersatz. | Vier Tests in `test_webhook_security.py`, einschließlich DM-Fehler, Rollback und unberechtigtem Mitglied. Bereits veröffentlichte Links müssen deren Administratoren rotieren. |
| CT-03 | behoben | `dashboard/package.json:1`, `dashboard/package-lock.json:1`: Next 16.4.3, NextAuth 4.24.15, React 19.3.1; asynchrone App-Router-Parameter/Cookies, React-Typen und Icons angepasst. `requirements-release.lock:1`: PyNaCl 1.6.2. Node 24 bleibt konsistent. | Next-Produktionsbuild, 145 Node-Tests und beide Dependency-Audits erfolgreich (je null bekannte Schwachstellen). Nachtrag: vollständiger GitHub-Dockerbuild erfolgreich; frische Installation unter Python 3.11.17 mit 107 Paketen kompatibel, 215 lokale Testprogramme erfolgreich. Echte Voice-Paketkryptographie mit PyNaCl 1.6.2 ebenfalls geprüft. |
| CT-04 | behoben | `bot/utils/maintenance_security.py:16`, `bot/utils/private_shift_reset.py:19`: explizite Owner-Teilmenge, exakte Guild, DM-Bestätigung mit 120 Sekunden Gültigkeit, TOTP, Replay-Schutz, konsistente Wiederherstellungskopie und unabhängiger Audit. Self-Test erlaubt ebenfalls nur konfigurierte Owner-Teilmenge. | `test_private_shift_reset.py` (9), `test_security_foundation.py`, `test_self_test_audit.py`, `test_system_self_test.py`: Fremdkonto, Zielbindung, Ablauf, Replay, Rollback und erlaubter Ablauf. |
| CT-05 | behoben | `dashboard/lib/auth.ts:127`, `dashboard/lib/server-discord-token.ts:8`, `dashboard/types/next-auth.d.ts:1`: öffentlich nur `hasDiscordToken`; serverseitiger Zugriff über verschlüsseltes, auch aufgeteiltes JWT-Cookie mit Identitäts-/Versionsbindung. Refresh-Token nicht in Session/JWT übernehmen. | `security-boundaries.test.cjs`, `auth-session.test.cjs`; echter gebauter Next-Server: `/api/auth/session` enthält keine Credentials, Guild-Abfrage funktioniert. Build scannt generierte Browserdateien auf flüchtige Build-Schlüssel. Keine Aussage über geheimen Inhalt außerhalb des geprüften Builds. |
| CT-06 | behoben | `dashboard/lib/discord-oauth.ts:1`, `dashboard/lib/oauth-consent.ts:3`, `bot/utils/owner_oauth.py:11`, `bot/utils/owner_louckup.py:166`, `bot/utils/privacy_tombstones.py:12`: minimale Scopes, signierte explizite Zustimmung für Zusatzdaten, Snapshot standardmäßig 24 Stunden/maximal sieben Tage, begrenzte Sammler, Owner+TOTP, Löschung verhindert spätere Wiederanlage. Beim Restore Löschregister erhalten und Löschungen erneut anwenden. | `test_owner_oauth.py`, `test_owner_louckup.py`, vier `test_privacy_security.py` sowie Consent-/Session-Tests. Extern exportierte historische Kopien können nicht nachträglich aus fremdem Besitz gelöscht werden; Betreiber müssen das aktuelle Löschregister beim Umzug auf einen neuen Host übernehmen. |
| CT-07 | behoben | `bot/utils/role_id_lists.py:7`, `bot/cogs/commands/autorole.py:238`: vier `eval`-Aufrufe entfernt; begrenztes JSON, streng eingeschränkter nicht ausführender Legacy-Leser, Typ-/ID-/Mengenprüfung; neue Schreibvorgänge als JSON. | `test_security_foundation.py`: alte Liste/Tupel/CSV/Einzel-ID, schadhafte Ausdrücke, Bool/Objekt/Verschachtelung/Überlänge/ungültige Snowflakes; vorhandene Autorollenregression bleibt grün. |
| CT-08 | behoben | `bot/api/routes/admin.py:1833`, `bot/api/archive_jobs.py:1`, `bot/api/archive_security.py:1`: deklarierte und tatsächliche Uploadgröße, Zeit, Archivverzeichnis, Expansion/Dateianzahl/Dateigröße/Verhältnis begrenzt; zwei Jobs; private temporäre Dateien und Cleanup. Auch Export-Snapshots begrenzt. | Zehn `test_archive_security.py`, vorhandene `test_umzug.py` und Datenschutzregression: Größenüberschreitung ohne Content-Length, Disconnect, Pfade, Duplikate, Symlink, Bomben, Hash-/Signaturfehler und saubere gültige Archive. Grenzen zentral im Quellcode konfiguriert; Providergrenzen gelten zusätzlich. |
| CT-09 | behoben | `dashboard/lib/bounded-stream.ts:1`, `dashboard/app/api/bot/[...path]/route.ts:2078`, `bot/api/proxy_transport.py:1`: begrenztes Streaming statt ZIP-`arrayBuffer`, früher Content-Length-Check und Laufzeitgrenze; interne Streaming-Claims nur auf exakten ZIP-Routen. | `security-boundaries.test.cjs`, `test_security_boundaries.py`, `test_dashboard_proxy_cookies.py`: tatsächlicher Stream-Overrun wird abgebrochen; Stream-Claim ist kein allgemeiner Body-Hash-Bypass. Vercels eigene Body-Grenze wird dadurch nicht aufgehoben. |
| CT-10 | behoben | `bot/utils/security_keys.py:1`, `dashboard/lib/security-keys.ts:1`, `start.sh:1`, `hosting/wispbyte/bootstrap.py:1`, `bot/utils/custom_bots.py:81`, `bot/utils/verification_tokens.py:148`, `louckup/louckup_app/krypto.py:1`: eigenständige validierte Schlüssel ohne API-Key-Fallback. Explizite begrenzte Legacy-Leseringe und Rotationshelfer. | `test_security_foundation.py`, `test_free_hosting.py`, Louckup-Regression, neuer Verification-State-Test. Ohne bisherige Schlüssel ist Entschlüsselung unmöglich: sicher stoppen, keine Bestandsdaten überschreiben. Stärkeprüfung erkennt keine echte Entropie eines manuell gewählten Passworts. |
| CT-11 | behoben | `dashboard/lib/trusted-ingress.ts:2`, `bot/api/trusted_actor.py:73`, `tools/frontend.nginx.conf:1`, `tools/service_supervisor.py:1`: untrusted IP-/Owner-Header entfernen, signierte BFF-Identität; nur explizite Peer-CIDRs bzw. Vercel-Ingress; Uvicorn ohne eigene Forwarded-Auswertung. Website-Host/Schema aus kanonischer Konfiguration. | Echte ASGI-Tests mit IPv4/IPv6, Header-Fälschung, Mehrfach-IP und kontrolliertem Proxy; `infynix-proxy.test.cjs`; Nginx-Konfiguration unter UID 10001 erfolgreich geprüft. Betreiber müssen Ingress und direkte Erreichbarkeit entsprechend konfigurieren. |
| CT-12 | behoben | `dashboard/middleware.ts:235`, `dashboard/lib/auth.ts:29`, `dashboard/lib/guild-auth.ts:1`, BFF `route.ts:1995`: kritische Firewall-/Account-/Autorisierungsfehler liefern sichere Ablehnung/503, keine positive Ersatzentscheidung. Health bleibt unabhängig. | `auth-session.test.cjs`: allow/deny/Timeout/500/Netzfehler/Health und Login-Ausfall. Echter Next-Server: Backend-Ausfall 503, danach Wiederanlauf 200. |
| CT-13 | teilweise | `Dockerfile:97`, `statusbot/Dockerfile:46`: UID/GID 10001, beschreibbare private Datenpfade, kein Root-Fallback. Nginx-Temp-Pfade unter `/tmp`. | Isoliertes Ableitungsimage mit aktuellem bereinigtem Quellcode: UID/GID, SQLite-Schreibzugriff, Offline-Cog-Boot und `nginx -t` bestanden. **Nachtrag: vollständiger neuer Haupt- und Statusbot-Dockerfile-Build in GitHub CI erfolgreich; ursprüngliche lokale ENOSPC-Grenze bleibt nur lokal bestehen.** Vollständiger Mehrprozessstart, echte Provider-Volume-Rechte, Aiven und alle Worker im neuen Image vor Freigabe noch zu prüfen. |
| CT-14 | teilweise | `.github/workflows/security.yml:1`: automatische Push-Checks auf `kostenlos`, PR-Checks für `kostenlos`/`main`, Compile/Negativtests/Build/Audits/Container, gepinnte Actions und ausschließlich `contents: read`. | Lokale entsprechende Prüfungen durchgeführt; Workflow syntaktisch/strukturell geprüft. Nachtrag: GitHub-Lauf 40861976051 erfolgreich; Branch-Protection weiterhin nicht bestätigt und Zugriff per Integration mit HTTP 403 abgewiesen. Erforderliche Checks und genaue Konto-Einstellung in `SECURITY_MIGRATION.md` dokumentiert. |
| CT-15 | behoben | `bot/university_bot.py:561`, `bot/core/universitybot.py:1`, `bot/utils/custom_bot_runtime.py:1`: Jishaku standardmäßig aus; nur explizites Opt-in mit tatsächlicher Owner-Liste; Worker deaktivieren Debug. Eigene Owner-Prüfung verhindert impliziten Team-Owner-Fallback. | Foundation-/Self-Test- und Bot-Boot-Prüfungen; normaler Offline-Boot ohne Jishaku erfolgreich. Paket bleibt für den ausdrücklich aktivierten Debugbetrieb installierbar. |
| CT-16 | behoben | `bot/utils/webhook_admin.py:42`, `bot/university_bot.py:1`: Löschung nur über öffentliche, nicht geheime Webhook-ID, aktuelle Guild und Kanal; keine URL als Commandparameter. Alte URL-Eingaben bestmöglich entfernen und niemals echoen. | Webhook-Negativtests: fehlende Rechte, fremder Kanal/Guild bzw. unbekannte ID; Listing/Fehlertexte enthalten keine URL. Bereits vom Benutzer gesendete Nachrichten/Kopien in fremden Logs lassen sich nicht rückwirkend garantieren. |
| CT-17 | behoben | `bot/api/routes/verify.py:332`, `bot/utils/signed_claims.py:1`, `dashboard/lib/verification-oauth.ts:1`: kein fester HMAC-Fallback, separate Schlüssel und Domain-Trennung, Quell-/Ziel-/Ablauf-/Nonce-Bindung. Alte nicht bestätigte Pull-Codes laufen kontrolliert ab. | Foundation-/Verify-Tests: fehlender/falscher Schlüssel, Quelle/Ziel, Ablauf, Payload, Replay; Node-State-Test mit fehlendem/wiederverwendetem Schlüssel, Manipulation und Ablauf. |
| CT-18 | behoben | `bot/api/umzug.py:325`, `bot/api/umzug.py:375`, `bot/api/umzug.py:568`, `bot/api/trusted_actor.py:48`: konsistente SQLite-Kopie und SHA-256 erhalten, signiertes v3-Manifest, Owner+TOTP für Gesamtdownload/Restore, privates temporäres FileResponse mit Cleanup/no-store; alle Ziele vor erster Änderung prüfen. | Archiv-/Umzug-/Boundary-/Privacy-Tests: manipuliertes Manifest, falscher Schlüssel, nicht authentifiziertes Altarchiv, Restore von Louckup/Statusbot, kein frühes Überschreiben bei später ungültigem Ziel. Alte v2-Archive nur mit expliziter Legacy-Freigabe wiederherstellen. Backups selbst enthalten sensible Daten und sind entsprechend aufzubewahren. |
| CT-19 | behoben | `dashboard/lib/internal-claims.ts:6`, BFF `route.ts:1995`, `bot/api/trusted_actor.py:48`, `bot/api/custom_bot_routing.py:1`: BFF-Rechteprüfung bleibt; danach HMAC mit Methode/Pfad/Query/Actor/Body/Proof/Ablauf/Nonce. Transport-Key oder gefälschte Owner-Header genügen nicht. Enge Service-Aktionslisten, je Worker abgeleiteter Schlüssel und kontrolliertes Neu-Signieren. | Zehn ASGI-Boundary-Tests, bestehende BFF-Rechtematrix-Tests für Guild-/Team-/Premium-/Partner-/Owner-Funktionen; echter Next-Server: anonym 401, fremdes Konto trotz ETag 403, 40 getrennte erlaubte Owner-Sitzungen ohne Vermischung. Keine Behauptung einer vollständigen Prüfung jeder möglichen Discord-Rollenkombination. |
| CT-20 | behoben | `bot/api/rate_limits.py:12`, `bot/api/server.py:179`: transaktionale begrenzte Buckets, aggregierte IP plus Actor/Methode/normalisierte Route, Ablauf, Retry-After, keine Header-Umgehung. Managed SQLite nutzt bei Aiven den bestehenden autoritativen Scope. | Parallele Grenzwert-/Ablauf-/Kapazitätstests in `test_security_boundaries.py`. Für mehrere voneinander unabhängige lokale Volumes ist vor Skalierung ein gemeinsames Backend/Edge-Limit erforderlich; dies wird nicht als bereits eingerichteter globaler Limiter ausgegeben. |
| CT-21 | behoben | `bot/utils/lavalink_config.py:6`, `bot/cogs/commands/music.py:1`, `.env.example:1`: keine automatisch kontaktierten öffentlichen Nodes/Passwörter; überprüfter TLS-Host und eigenes Secret; privates lokales HTTP nur explizit. | Foundation-/Musiktests: ohne Host keine Verbindung, bekannte Defaultpasswörter/unsicherer öffentlicher Host abgelehnt, eigene TLS-Konfiguration erhalten. Keine externen Lavalink-Anbieter getestet oder ausgewählt. |

## Tatsächlich ausgeführte Prüfungen

Die vollständige lokale Regression läuft mit bereinigter ENV in einer
wegwerfbaren Quellkopie. Python und Node dürfen dabei ausschließlich Loopback/Unix
ansprechen. Produktions-ENV, Datenbanken, Archive und beliebige ungetrackte Dateien
werden nicht in diese Kopie übernommen. Die neuen Auth-Negativtests verwenden
echte ASGI-Abhängigkeiten/Middleware, keine freigeschaltete Test-API.
Ein separater HMAC-Testclient wird nur für berechtigte Feature-Regressionen benutzt.

```sh
PYTHON_DOTENV_DISABLED=1 /workspace/scratch/cloudtix-pc-python312/bin/python tools/optimization/verify.py --all --output /workspace/output/security-final-regression.json
# 214 Testprogramme erfolgreich: 213 Python-Skripte sowie Node-Suite mit 145 Tests.

CLOUDTIX_DISABLE_BUILD_CACHE=1 NEXT_TELEMETRY_DISABLED=1 npm_config_cache=/workspace/scratch/cloudtix-npm-cache NODE_EXTRA_CA_CERTS=/etc/ssl/certs/ca-certificates.crt npm --prefix dashboard run build
# Next 16.4.3 Produktionsbuild und TypeScript erfolgreich;
# Browserdatei-Prüfung auf generierte private Build-Schlüssel erfolgreich.

/workspace/scratch/cloudtix-pc-python312/bin/python hosting/tests/dashboard_probe.py --use-checkout-build --output /workspace/output/security-next-runtime-final.json
# Gebauter Next-Server, HTTPS-Testbackend, echte verschlüsselte synthetische Cookies:
# Session ohne Tokens, Guild-Liste, privater ETag, 401/403, 40 getrennte Sitzungen,
# OAuth-Callback-Konfiguration, Backend-Ausfall/Wiederanlauf und animierte Assets bestanden.

npm_config_cache=/workspace/scratch/cloudtix-npm-cache NODE_EXTRA_CA_CERTS=/etc/ssl/certs/ca-certificates.crt npm --prefix dashboard audit --json
XDG_CACHE_HOME=/workspace/scratch/cloudtix-audit-cache /workspace/scratch/cloudtix-security-tools/bin/pip-audit --no-deps --disable-pip -r requirements-release.lock -f json
# npm: 0 bekannte Schwachstellen; Python: 107 gelockte Pakete, 0 bekannte Schwachstellen.

PYTHON_DOTENV_DISABLED=1 /workspace/scratch/cloudtix-pc-python312/bin/python -m compileall -q bot louckup statusbot tools/security_runtime_probe.py hosting/tests/dashboard_probe.py
git diff --check
# Erfolgreich.
```

Der Non-Root-Test wurde mit
`python tools/security_runtime_probe.py --output /workspace/output/security-nonroot-probe3.json`
auf dem lokalen Ableitungsimage `cloudtix-security:permission-smoke` durchgeführt.
Dieses enthält die aktualisierte PyNaCl-Version; Quellcode und Daten sind eine
bereinigte Testkopie, Netzwerk und veröffentlichte Ports sind ausgeschaltet.
Nur die Eigentümerschaft dieser wegwerfbaren Kopie wurde vorbereitet.
Das ist ausdrücklich **kein vollständiger Neubau des neuen Dockerfiles**.

Der Gesamtbuild wurde tatsächlich versucht:

```sh
DOCKER_CONFIG=/workspace/scratch/cloudtix-security-docker env -u DOCKER_HOST -u DOCKER_CONTEXT -u DOCKER_TLS -u DOCKER_TLS_VERIFY -u DOCKER_CERT_PATH docker --host=unix:///var/run/docker.sock build --network=host --build-arg HTTP_PROXY=http://proxy:8080 --build-arg HTTPS_PROXY=http://proxy:8080 --secret id=proxy_ca,src=/etc/ssl/certs/ca-certificates.crt --progress=plain -t cloudtix-security:kostenlos .
```

Ergebnis: `ENOSPC` während `npm ci` im Builder. Daher kein Gesamtbuild-Erfolg und
kein Produktionsstart behauptet. Zwischenfehler bei veralteten Testfixtures,
fehlender Nginx-Temp-Berechtigung und einem zu kleinen Listen-Backlog des lokalen
HTTPS-Testservers wurden korrigiert und danach erfolgreich erneut geprüft.
Next meldet weiterhin die unterstützte, aber veraltete Dateikonvention
`middleware.ts`; die Umbenennung zu `proxy.ts` ist keine Voraussetzung dieses Fixes.
Der isolierte Next-Test prüft keine reale Discord-Anmeldung oder Vercel-Infrastruktur.
Ein Laden jeder Seite unter 50 ms wird nicht versprochen.

Maschinenlesbare Ergebnisse und SHA-256 der ausführlichen lokalen Nachweise:
[`analysis/security/kostenlos-verification.json`](../analysis/security/kostenlos-verification.json).
Die referenzierten ausführlichen Logs liegen in `/workspace/output` und werden
nicht als möglicherweise sensible Rohlogs ins Repository aufgenommen.

## Konfiguration und kompatible Migration

Vollständiger Ablauf: [`SECURITY_MIGRATION.md`](SECURITY_MIGRATION.md).
Keine dieser Variablen wurde in einem produktiven Konto geändert.
Neue bzw. nun unabhängig erforderliche Variablennamen, ausschließlich ohne Werte:

```text
DASHBOARD_API_KEY
INTERNAL_ACTOR_SECRET
NEXTAUTH_SECRET
VERIFICATION_OAUTH_SECRET
OAUTH_TOKEN_SECRET
CUSTOM_BOT_ENCRYPTION_KEY
LOUCKUP_SECRET_KEY
BACKUP_SIGNING_KEY
MAINTENANCE_CONFIRM_SECRET
OWNER_LOUCKUP_TOTP_SECRET
OWNER_IDS
MAINTENANCE_OWNER_IDS
SELF_TEST_OWNER_IDS
CUSTOM_BOT_LEGACY_KEYS
OAUTH_TOKEN_LEGACY_KEYS
LOUCKUP_LEGACY_KEYS
BACKUP_LEGACY_KEYS
ALLOW_UNSIGNED_BACKUP_RESTORE
OAUTH_SNAPSHOT_RETENTION_HOURS
TRUSTED_PROXY_CIDRS
ENABLE_JISHAKU
LAVALINK_HOST
LAVALINK_PORT
LAVALINK_PASSWORD
LAVALINK_SECURE
LAVALINK_ALLOW_INSECURE_PRIVATE
```

Die Legacy-/Opt-in-/Funktionsvariablen sind nur bei tatsächlicher Nutzung nötig;
keine pauschale Aktivierung. `CLOUDTIX_STORAGE_SCOPE` und Bestandsdaten unverändert
übernehmen. Alte Sessions/Pull-Codes verlangen erneute Anmeldung/Anforderung.
Ohne bisherige Verschlüsselungsidentität keine automatische Datenrotation.
Beim Hostwechsel Volume-Rechte für UID/GID 10001 sowie das aktuelle Löschregister
vorbereiten. Die früheren Support-Warteraum-Pings und Website-Animationen werden
durch diesen Auftrag nicht umgestaltet.

## Merge- und Produktionsfreigabe

**Noch keine uneingeschränkte Merge-/Produktionsfreigabe.** Vorher erforderlich:

1. Vollständiger Haupt- und Statusbot-Containerbuild auf einem Worker mit genügend
   freiem Speicher; anschließender Mehrprozess-Boot und Rechte-/Backup-/Worker-
   Prüfung mit Testdaten unter Python 3.11 und den gelockten Paketen.
2. Erfolgreicher automatischer GitHub-Lauf und erforderliche Statuschecks/Regel
   für den Zielbranch konfigurieren. Workflow-Datei allein schützt keinen Branch.
3. Neue unabhängige Schlüssel, Legacy-Leseringe, kontrollierter Ingress und
   vorhandene Volume-Rechte im vorgesehenen Staging prüfen. Kein Live-Experiment.

Bei gemeinsamem Aiven-Scope bleibt dieser maßgeblich. Unabhängige lokale Volumes
benötigen vor Mehrinstanzbetrieb einen gemeinsamen Limiter. Custom-Bot-Worker
haben eigene interne Schlüssel, teilen aber weiterhin das Betriebssystemkonto:
dieser Patch behauptet keine zusätzliche OS-/Container-Sandbox für fremden Code.
Ein vollständiger Restore bleibt eine Wartungsaktion: bei späterem Disk-/I/O-Fehler
können bereits ersetzte Einzeldateien vorliegen; konsistente Vorab-Sicherungen
behalten und Wiederherstellung im Staging üben. Keine Live-Rotation, Löschung,
Veröffentlichung oder Änderung an `main` wurde vorgenommen.

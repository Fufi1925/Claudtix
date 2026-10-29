# Sicherheitsmigration auf `kostenlos`

Diese Änderung ist kein Produktions-Deployment. Vor einer Freigabe zuerst mit
synthetischen Daten bzw. einem ausdrücklich vorgesehenen Staging prüfen.
Bestehende Daten, Storage-Scope und verschlüsselte Identitäten nicht ersetzen.

## Schlüssel und Start

Alle Werte ausschließlich über die Secret-Verwaltung des jeweiligen Dienstes
setzen. Keine `NEXT_PUBLIC_*`-Secrets und keine echten Werte in Dateien/Logs.
Jeder Schlüssel muss unabhängig, zufällig und mindestens 32 Zeichen lang sein;
beispielsweise jeweils separat mit einem kryptographischen Generator erzeugen.
Die Validierung erkennt kurze, wiederholte und bekannte Platzhalter, kann aber
keine zufällige Entropie eines manuell gewählten Passworts beweisen.

| Name | Dienst / Verwendung |
| --- | --- |
| `DASHBOARD_API_KEY` | Bot und Dashboard; Transportzugang zur API |
| `INTERNAL_ACTOR_SECRET` | Bot und Dashboard; kurzlebiger autorisierter Aufruf |
| `NEXTAUTH_SECRET` | Dashboard; Sitzungen und gebundene Owner-Sitzung |
| `VERIFICATION_OAUTH_SECRET` | Dashboard; unabhängiger domain-separierter Verifikations-State |
| `OAUTH_TOKEN_SECRET` | Bot; verschlüsselte User-Pull-Grants und Bestätigungen |
| `CUSTOM_BOT_ENCRYPTION_KEY` | Hauptbot; verschlüsselte Custom-Bot-Tokens |
| `LOUCKUP_SECRET_KEY` | Eigenständiger Louckup-Dienst; Sessions und domain-separierte Tokenverschlüsselung |
| `BACKUP_SIGNING_KEY` | Bot; Authentizität vollständiger ZIP-Manifeste |
| `MAINTENANCE_CONFIRM_SECRET` | Bot; bestätigte Schicht-Wartung |
| `OWNER_LOUCKUP_TOTP_SECRET` | Bot; gesonderter Base32-Authentikatorschlüssel |

`OWNER_IDS` ist die tatsächliche Owner-Liste, ohne fest eingebautes Konto und
nicht gleichbedeutend mit allgemeinen Team-/Adminrollen.
`MAINTENANCE_OWNER_IDS` und `SELF_TEST_OWNER_IDS` sind explizite Teilmengen dieser
Liste. `ENABLE_JISHAKU` bleibt standardmäßig deaktiviert; die Debug-Erweiterung
benötigt eine explizite Owner-Liste und startet nie in Custom-Bot-Workern.
Fehlende Schlüssel sperren den betroffenen sicherheitskritischen Pfad. Der
öffentliche API-Listener verweigert seinen Start ohne API-/Actor-Schlüssel.

Für lokale isolierte Entwicklung ist Keyless ausschließlich mit
`CLOUDTIX_ENV=test` bzw. `development`, `ALLOW_KEYLESS_API=true`, einem
Loopback-`API_HOST`/`API_BIND_HOST` **und** einem tatsächlichen Loopback-Peer
zulässig. Gefälschte Forwarding-Header ändern diese Prüfung nicht. Diese Ausnahme
ersetzt keine Actor-Autorisierung für privilegierte Aktionen.

## Bestehende verschlüsselte Daten

1. Bestehende Schlüssel sicher aus der eigenen Secret-Verwaltung sichern.
2. Neue unabhängige Schlüssel konfigurieren. Die bisherige tatsächlich benutzte
   Identität gezielt in `CUSTOM_BOT_LEGACY_KEYS`, `OAUTH_TOKEN_LEGACY_KEYS` oder
   `LOUCKUP_LEGACY_KEYS` aufnehmen (JSON-Liste, höchstens vier Einträge).
   Falls früher ein API-Key als Fallback diente, muss genau diese bisherige
   Identität ausdrücklich als Legacy-Schlüssel angegeben werden. Es gibt keine
   automatische Suche oder Rückfallkette mehr.
3. Erst im Staging prüfen, dass Bestandsdaten lesbar bleiben. Neue Schreibvorgänge
   verwenden nur den jeweiligen aktuellen Schlüssel. Refresh-Grant-Rotation ist
   über `rotate_refresh_token` möglich; niemals unlesbare Datensätze überschreiben.
4. Erst nach kontrollierter Neuverschlüsselung und überprüfter Wiederherstellung
   alte Schlüssel aus dem Lesering entfernen. Ohne alte Identität sicher stoppen.

Alte Dashboard-Sessions und alte noch nicht bestätigte Pull-Codes laufen beim
Versionswechsel kontrolliert ab. Die erneute Anmeldung/Codeanforderung ist nötig.
Builds verwenden ausschließlich flüchtige eigene Build-Schlüssel, wenn keine
bereitgestellt wurden; sie ändern keine Laufzeit-Schlüssel und werden nicht als
Runtime-Voreinstellung gespeichert.

## Vertrauensgrenzen und Limits

Der BFF prüft weiterhin Session, aktuelle Discord-/Guild- und Teamrechte. Erst
danach signiert er Methode, Zielpfad, Query, Actor, JSON-Hash und Ablaufzeit.
Schreibende API-Routen und kritische Admin-/Backup-Reads benötigen diesen
zusätzlichen Nachweis; ein gestohlener Transport-Key genügt dafür nicht.
Signierte Schreibnachweise werden nur einmal verwendet. Partner-Zugänge bleiben
exakt auf ihre Methode/Route mit eigenem Schlüssel beschränkt. OAuth- und
öffentliche Einwilligungsdienste besitzen enge getrennte Aktionslisten.

Custom-Bot-Worker erhalten einen je Runtime/Guild abgeleiteten Actor-Schlüssel;
der Hauptbot validiert vor der Weiterleitung. Das ersetzt keine vollständige
Betriebssystem-Isolation von Python-Workern mit gemeinsamem Storage. Worker dürfen
kein fremdes Guild-API bedienen; sie erhalten keine Dashboard-/TOTP-/Backup-Secrets.

Ungeprüfte CF-, X-Real-IP-, X-Forwarded-For- und Owner-Header werden nicht als
Identität verwendet. Vercel nutzt nur seinen überschriebenen
`x-vercel-forwarded-for`-Header. Ohne verifizierten Ingress wird konservativ
`unknown` begrenzt. Für selbst verwaltete Ingresses darf `TRUSTED_PROXY_CIDRS` nur
tatsächlich erreichbare, kontrollierte Proxy-Netze enthalten; der Proxy muss den
IP-Header überschreiben und direkte Zugriffe müssen gesperrt sein. Uvicorn wertet
Forwarded-Header nicht selbst aus. Der Website-Proxy verwendet die konfigurierte
kanonische `NEXTAUTH_URL`, niemals die vom Client behauptete Domain.

Die atomaren Limits und Nonces liegen im verwalteten SQLite-Speicher. Bei Aiven
müssen alle Instanzen denselben autoritativen Storage-Scope verwenden. Unabhängige
lokale Volumes dürfen nicht als globales Multi-Instanz-Limit betrachtet werden;
dafür ist vor Skalierung ein gemeinsamer autoritativer Speicher oder ein streng
konfigurierter gemeinsamer Edge-Limiter nötig. Kein IP-/Owner-Header-Bypass.

## Backups, Wartung und Container

Komplette Exporte und Wiederherstellungen erfordern konfigurierte Owner und einen
frischen TOTP-Code je Aktion. Die Backup-Oberflächen haben dafür ein separates
Feld. Der private Reset beginnt mit `>clear-shift SERVER-ID` per DM; die Antwort
enthält eine kurzlebige gebundene Bestätigung. Erst der bestätigte Aufruf mit TOTP
führt nach einer konsistenten Sicherung die Löschung aus. Der unabhängige
Wartungs-Audit liegt außerhalb der Schichttabellen.

ZIP-Limits: 256 MiB komprimiert, 1 GiB entpackt, 128 MiB je Datei, 2048 Einträge,
Verhältnis höchstens 200:1, Manifest höchstens 2 MiB, Laufzeit 120 Sekunden und
höchstens zwei Archivjobs je Container. Die ZIP-Verzeichnisgrenzen werden vor der
Parser-Allokation geprüft. Archive mit Traversal, Symlinks, Duplikaten oder falscher
Signatur werden abgelehnt. Sehr große legitime Installationen benötigen eine
überprüfte Anpassung dieser Grenzen und einen getrennten administrativen Transfer;
Die zentralen Obergrenzen stehen in `bot/api/archive_security.py` und für den Upload zusätzlich in `dashboard/lib/bounded-stream.ts`; Anpassungen gemeinsam prüfen und bauen. Limits nicht unkontrolliert aufheben. Vercels eigener Request-Body-Grenzwert gilt
zusätzlich und kann durch Streaming nicht umgangen werden.

Neue ZIP-Exporte speichern Dateien ohne Kompression, damit auch stark komprimierbare
legitime Daten sicher innerhalb derselben Verhältnisgrenzen zurückgelesen werden.
Snapshot-Dateien, Laufzeit und die fertige ZIP-Größe werden ebenfalls begrenzt.

Version-3-Manifeste verwenden SHA-256 und eine separate HMAC-Signatur. Für einen
Hostwechsel den Signaturschlüssel sicher mitnehmen oder einen geprüften bisherigen
Schlüssel in `BACKUP_LEGACY_KEYS` eintragen. Version-2-Archive bleiben lesbar, sind
aber nicht authentifiziert. Deren Restore benötigt zusätzlich die ausdrückliche
kurzzeitige Einstellung `ALLOW_UNSIGNED_BACKUP_RESTORE=true` nach unabhängiger
Herkunftsprüfung und Owner-Step-Up; anschließend wieder deaktivieren.

Der Container läuft als UID/GID 10001. Neue Volumes erben diese Eigentümerschaft.
Bei vorhandenen root-eigenen Provider-Volumes muss vor der Freigabe der Betreiber
im Staging die Eigentümerschaft gezielt vorbereiten. Kein rekursives Live-`chown`
und kein root-Fallback im Startskript. Dateien/Backups sind privat, Nginx verwendet
hohe Ports und beschreibbare temporäre Pfade.

Historisch öffentlich geteilte Webhook-URLs durch die jeweiligen Administratoren
gezielt rotieren. Dieser Patch zerstört keine bestehenden Webhooks.

## OAuth und Musik

Dashboard-Anmeldung verlangt standardmäßig nur `identify guilds`. Zusätzliche
Verknüpfungen/Mitgliedschaften benötigen das sichtbare freiwillige Opt-in und die
Freigabe in der Owner-Policy. Eine signierte HttpOnly-Zustimmung bindet die Auswahl
auch über den OAuth-Callback. Owner-Snapshots speichern keine Bearer-Credentials;
Sammler halten sie nur kurz im Arbeitsspeicher. Zugriff erfordert Owner und TOTP.
`OAUTH_SNAPSHOT_RETENTION_HOURS` ist standardmäßig 24 Stunden und auf sieben Tage
begrenzt. Widerruf/Löschung stoppt Sammler und entfernt aktuelle Snapshots/Grants.
Historische Backups bleiben sensible, zugriffsbeschränkte Wiederherstellungsdaten.
Ein getrenntes Löschregister speichert nur zweckgebundene Konto-Hashes und Zeitpunkte.
Beim Datei-Restore wird das aktuelle Register nicht überschrieben; bekannte Löschungen
werden vor einer Erfolgsmeldung erneut angewendet. Register aus einem signierten
Umzugsarchiv werden ausschließlich additiv übernommen. Bereits exportierte Kopien
außerhalb dieses Dienstes bleiben in Verantwortung ihrer Betreiber; vor dem Restore
eines alten Archivs auf einem völlig neuen Host auch das aktuelle Löschregister sicher
übernehmen. Keine automatische Löschung aller anderen Nutzerdaten aus Bestandsbackups.

Ohne `LAVALINK_HOST` wird kein öffentlicher Ersatzknoten kontaktiert. Einen eigenen
oder überprüften TLS-Anbieter mit privatem `LAVALINK_PASSWORD` konfigurieren.
`LAVALINK_ALLOW_INSECURE_PRIVATE` ist ausschließlich für den eigenen lokalen
Lavalink-Dienst gedacht. Musikbefehle bleiben erhalten und erklären eine fehlende
Verbindung.

## Prüfumgebung und Freigabe

Im Repository unter Settings → Rules → Rulesets (alternativ Branch protection)
für den Zielbranch eine Regel mit Pull Requests und erforderlichen Statuschecks
anlegen: `Security regression gate / python`, `Security regression gate / dashboard`
und `Security regression gate / container`. Die tatsächlich von GitHub angebotenen
Check-Namen nach dem ersten erfolgreichen Lauf auswählen. Kein Bypass für normale
Schreibberechtigte. Diese Kontoeinstellung wurde hier nicht geändert.

Der Gesamtneubau des Dockerfiles muss vor einer Produktionsfreigabe erfolgreich
sein. Ein isolierter Lauf mit aktuellem Quellcode und einem vorhandenen Runtime-
Image beweist Benutzer-/Dateirechte, ersetzt diesen Neubau aber nicht. Die
automatische Security-Workflow prüft auch den vollständigen Containerbuild; die
Workflow-Datei allein ist kein Nachweis eines ausgeführten GitHub-Laufs oder einer
eingerichteten Branch-Protection. Den erfolgreichen Check anschließend als
erforderlichen Merge-Check konfigurieren.

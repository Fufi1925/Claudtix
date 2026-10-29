# Infynix und Vercel: Website, HTTPS und Warteraum

Die Website bleibt unter https://cloudtix.vercel.app. Der Bot läuft unabhängig auf Infynix; Next.js wird nicht im Bot-Container gebaut. Vercel-Funktionen laufen in Frankfurt (`fra1`). Die bestehende Discord-Anmeldung und alle geheimen Werte bleiben erhalten.

## Einrichtung

Die veröffentlichte generische `start.py` enthält keine privaten TLS-Schlüssel. Für diesen Server wird mit `hosting/cpu_fix/prepare_tls_entry.py` außerhalb des Repositories eine private Startdatei erstellt. Nur diese persönliche Datei direkt nach `/home/container/start.py` hochladen und den Bot neu starten. Python 3.11 und MAIN FILE `start.py` bleiben bestehen. REQUIREMENTS FILE bleibt `requirements-host-unused.txt`; das vorhandene native Paket übernimmt die Abhängigkeiten. Projektquellen werden vor Änderungen geprüft und unter `.cpu-source-backups` gesichert. Unbekannte Änderungen werden nicht überschrieben. Bestehende ENV, Datenbanken, Speicher-Scope und native Laufzeit bleiben erhalten.

Die private Datei richtet das HTTPS-Schlüsselpaar im Projekt unter `.infynix-https` ein. Sie gehört nicht in GitHub oder einen öffentlichen Download. Für eine erneute Erstellung dasselbe lokale Ausgabeverzeichnis verwenden, damit Vercel und Server weiterhin dasselbe Zertifikat verwenden. Zertifikatsverlängerung vor Ablauf gesondert vornehmen; die Gültigkeit beträgt zwei Jahre.

In Vercel Production:

- `API_BASE_URL=https://server.infynix.de:40254/api/v1`
- `BACKEND_TLS_CA_CERT`: ausschließlich das öffentliche PEM-Zertifikat aus dem persönlichen Paket.
- `NEXTAUTH_URL=https://cloudtix.vercel.app` unverändert.
- Bestehende API-Schlüssel, NextAuth- und Discord-Secrets unverändert behalten.

Die zusätzliche CA gilt im Node-Fetch nur für den konfigurierten Backend-Host und Port. Zertifikat, Hostname und Gültigkeit werden überprüft. Andere Ziele behalten die normale Zertifikatsprüfung. Louckup behält seinen Python-Login, Cookies und Weiterleitungen über einen festen Next-Proxy. Keine geheimen Schlüssel werden dem Browser übergeben.

`/api/health` prüft nur den Website-Prozess. `/api/health?backend=1` prüft zusätzlich die Bot-Bereitschaft und authentifizierten API-Zugriff. Nur wenn beide erfolgreich sind, antwortet die erweiterte Prüfung mit HTTP 200. Gleichzeitige Prüfungen werden gebündelt und fünf Sekunden wiederverwendet; private Nutzerdaten erscheinen nicht in der Antwort.

## Flüssigere Navigation

Menüs laden keine komplette Sammlung von Dashboard-Seiten vor. Eine gezielt mindestens 90 ms angesteuerte Seite wird vorgeladen; schnelles Überqueren, Ausblenden, Datensparmodus und schwache Verbindungen lösen keine Arbeit aus. Die vorhandenen Animationen und Ladeansichten bleiben erhalten. Geschützte Seiten und Berechtigungsprüfungen werden nicht öffentlich gecacht. Eine vollständige Internet-Seitenladung unter 50 ms ist nicht zugesagt.

## Warteraum

Wie ursprünglich steht der Ping oben in den Komponenten der Fallkarte. Die erste Fallkarte darf die konfigurierten Rollen oder die ausgewählten Dienstmitglieder erwähnen. Es gibt keine zusätzliche Textnachricht. Bearbeitungen derselben Fallkarte erzeugen keine weiteren Pings. Versand und Datenbankschema entsprechen wieder exakt dem Stand vor der zusätzlichen Textbenachrichtigung. Bereits vorhandene Datenbankspalten und historische Nachrichten werden nicht gelöscht.

Die konfigurierten Discord-Rechte bleiben erforderlich. Es gibt keinen automatischen @everyone-Ping. Eine veraltete Custom-Bot-Zuordnung wird vor der Warteraum-API-Abfrage frisch geprüft; eine unlesbare Zuordnung führt zu HTTP 503, fremde Zuordnungen bleiben gesperrt.

## Prüfgrenzen der vorherigen Website-Umstellung

- Bei der Website-Umstellung bestanden 37 Python-Tests. Die inzwischen zurückgenommene Textbenachrichtigung ist damit keine aktuelle Funktionszusage. Eigene Regressionstests prüfen jetzt die ursprüngliche einzelne Fallkarte, ihren Komponenten-Ping und das Ausbleiben zusätzlicher Nachrichten.
- 20 Node-Tests: Vorladen, TLS-Host/Port-Bindung, falsche Zertifikate, Probe-Bündelung, Louckup und bestehende Authentifizierung.
- Echter Next-Produktionsbuild, signierte synthetische Sessions und 40 getrennte Testkonten: keine Datenfreigabe zwischen Konten, ETag-Isolation, Backend-Ausfall und Erholung, bestehende Animationen unverändert.
- Echter Python/API-Start unter musl mit lokalem TLS-PostgreSQL, 172 Funktionen, 130 synthetischen Servern und 6500 Cache-Mitgliedern; 120/120 HTTPS-Anfragen erfolgreich, sauberes Herunterfahren ohne OOM. Discord-Login und fremde Dienste wurden im Test ersetzt; keine Produktionsdaten verwendet.

Diese lokalen Tests sind weder eine Kapazitätsgarantie für 130 aktive Discord-Server noch ein gemessener Live-Ping. Die echte Vercel-Verbindung ist erst nach Installation der persönlichen Startdatei und erfolgreicher erweiterter Health-Prüfung bestätigt.

## Tab-Wartezeiten und Discord-Limits

Die Modulübersicht liest ihre relevanten SQLite-Abbilder gebündelt aus einem frischen, schreibgeschützten PostgreSQL-Snapshot. Prüfsummen, Speicher-Scope und der Schutz vor fehlenden registrierten Abbildern bleiben aktiv; bei einem Fehler gibt es keinen lokalen Datenbank-Rückfall. Die lokalen SQL-Abfragen laufen außerhalb der Event-Loops. Gleichzeitige Modulübersichten desselben Bots und Servers teilen nur die laufende Anfrage; danach liest die nächste Anfrage erneut frische Daten. Modulschalter werden ebenfalls gemeinsam gelesen, ohne bei jeder Leseanfrage Schema-Migrationen auszuführen. Die persönliche Schicht-Serverliste prüft dieselben Mitgliedschaften, Rollen, Rollen-Fallbacks, Leitungsrechte und historischen Schichten anhand gemeinsamer frischer Lesezugriffe.

Der autorisierte Server-Layout-Aufruf liefert die Modulschalter parallel mit. Damit entfällt die zusätzliche Modulstatus-Abfrage vor der ersten Anzeige. Beim schnellen Wechsel werden diese UI-Schalter zehn Sekunden lang innerhalb genau dieser Nutzer-/Server-Komponente verwendet; Speichern und Berechtigungsprüfungen behalten ihre eigenen Prüfungen. Lokale Änderungen aktualisieren die Schalter sofort. Deaktivierte Module bleiben ausgeblendet.

Teamlisten bearbeiten nur Seiten, deren Inhalt sich geändert hat. Der relative „aktualisiert“-Zeitstempel allein löst keine neue Bearbeitung aus. Gespeicherte Nachrichten werden weiterhin geprüft und fehlende Nachrichten wiederhergestellt; spätestens nach 15 Minuten erfolgt ein erneuter Abgleich. Mehrere geänderte Seiten desselben Kanals werden mit mindestens 1,25 Sekunden Abstand geschrieben. Zählerkanäle werden höchstens zweimal in einem Zeitfenster von 610 Sekunden umbenannt; der bestehende Ereignis-/Periodenabgleich verwendet danach den aktuellen Wert. Das begrenzt eigene unnötige Anfragen; von Discord vorgegebene Wartezeiten werden nicht umgangen oder nur aus den Logs entfernt. Grenzen durch andere Prozesse oder bereits verbrauchte Discord-Kontingente bleiben möglich.

Prüfungen dieser Änderung: gezielte Snapshot-, Parallelitäts-, Rechte-, Komponenten- und Discord-Update-Regressionen; echter Next-Produktionsbuild mit synthetischen getrennten Sessions; echter musl-Bot/API-Start mit TLS-PostgreSQL und 200/200 erfolgreichen HTTPS-Anfragen bei 40 parallelen Testaufrufen. Die Modulübersicht lag dabei im Mittel bei 830 ms, die persönliche Schicht-Serverliste bei 575 ms. Das sind lokale Lasttestwerte auf einem CPU-Kern mit synthetischen Daten, keine Live-Zusage für die Website und keine echte Discord-Lastprüfung.


## Sicherheitsmigration CT-01 bis CT-21

Seit dem Sicherheitsstand `faa47945` benötigt der Bot unter anderem einen
unabhängigen `INTERNAL_ACTOR_SECRET`; Bot und Dashboard müssen denselben Wert
verwenden. Die frühere Anweisung, alle API-/NextAuth-Schlüssel unverändert zu
lassen, gilt nur für die damalige reine Website-Umstellung. Für diese
Sicherheitsmigration gelten stattdessen `docs/SECURITY_MIGRATION.md` und die
expliziten Legacy-Leseringe. Bestehenden Storage-Scope und verschlüsselte Daten
unverändert erhalten; unbekannte alte Schlüssel niemals durch neue ersetzen,
ohne sie zum Lesen der Bestandsdaten zu sichern.

Der neue CPU-/Sicherheits-Starter enthält die vollständige eng erlaubte Liste
der Laufzeitkorrekturen und die Release-Constraints. Er prüft und sichert alle
Quellen vor der ersten Änderung, installiert danach die geprüften Abhängigkeiten
und startet erst anschließend den Bot. Dadurch fehlen die neuen importierten
Sicherheitsmodule nicht und PyNaCl bleibt nicht auf dem verwundbaren Altstand.
Die Voice-Abhängigkeiten werden vollständig explizit angegeben, weil das
`voice`-Extra von discord.py 2.7.1 noch eine veraltete Obergrenze besitzt.

Zuerst passende neue Secrets über den tatsächlich autorisierten Panel-Zugang
setzen und den alten Schlüsselring sichern. Danach den persönlichen Starter
mit dem bisherigen TLS-Zertifikat installieren. Vercel erst nach erfolgreicher
Bot-Umstellung mit den passenden Werten neu veröffentlichen. Bestehende
Vercel-Deployments behalten ihren bisherigen ENV-Snapshot; geänderte
Projektvariablen allein ersetzen kein Deployment. Einen fehlenden Infynix-Zugang
nicht mit den Zugangsdaten eines anderen Hosters ersetzen.


## Persönliche Einzeldatei für die freigegebene Sicherheitsmigration

`hosting/cpu_fix/prepare_security_entry.py` kombiniert außerhalb von Git einen
prüfsummenverifizierten persönlichen TLS-Starter mit dem privaten, bereits zu
Vercel passenden Schlüsselregister. Nur die resultierende persönliche `start.py`
nach `/home/container/start.py` hochladen; MAIN FILE bleibt `start.py`, Python
bleibt 3.11 und REQUIREMENTS FILE bleibt `requirements-host-unused.txt`.
Die persönliche Datei enthält Secrets und gehört weder in Git noch in einen
öffentlichen Release. Der öffentliche Generator enthält keine echten Werte.

Vor der ersten Quelländerung liest der Starter die tatsächlich vorhandene
Konfiguration mit der bestehenden Python-Laufzeit. TOKEN, Aiven-Zugang, Port,
Storage-Scope, Owner-Listen und `.env` bleiben erhalten. Die vorher tatsächlich
verwendeten Custom-Bot-, Pull-OAuth-, Louckup- und Backup-Signatur-Identitäten werden ausdrücklich
in die jeweiligen begrenzten Legacy-Leseringe übernommen. Ein bereits
registrierter TOTP-Schlüssel bleibt bestehen; fehlende MFA wird nicht heimlich
eingerichtet. Es werden keine zusätzlichen
Wartungs-Owner eingetragen. Ein voller Legacy-Ring wird nicht gekürzt, sondern
stoppt die Migration ohne Identitätsverlust.

Nach dem vollständigen Quellupdate und erfolgreicher Abhängigkeitsinstallation
werden die alten Schlüssel privat unter `.security-start/previous-keys.json`
und die wirksamen neuen Schlüssel unter `.security-start/active.json` gesichert.
Verzeichnisrechte sind 0700, Dateirechte 0600. Das Register bleibt lokal auf
dem Server; die persönliche Startdatei lädt es bei Wiederholungen unverändert.
Eine fremde bestehende Identität oder ein verknüpfter Konfigurationspfad wird
abgewiesen. Secret-Werte erscheinen nicht in den Statusmeldungen.

Für diese Variante sind keine neuen Secret-Einträge im Infynix-Panel nötig.
Die vorhandene persönliche Startdatei weiterverwenden und `.security-start`
bei einer vollständigen Servermigration privat mitnehmen. Die Originalquellen
bleiben zusätzlich in `.cpu-source-backups` erhalten. Erst nachdem die neue
Website-Vorschau die erweiterte Health-Prüfung mit authentifiziertem Backend
besteht, den vorbereiteten Vercel-Produktionsbuild auf die öffentliche Domain
promoten. Bis dahin bedient das bisherige Deployment die Domain weiter.


## Live-Freischaltung und Datenbank-Erholung am 29.10.2026

Die persönliche Sicherheitsstartdatei wurde vom Nutzer gestartet. Die neue
Website aus `7b4838fa` ist auf `https://cloudtix.vercel.app` freigeschaltet.
Startseite und erweiterte Backend-Prüfung antworteten öffentlich mit HTTP 200;
Bot-Bereitschaft und API-Authentifizierung waren erfolgreich. Ein anonymer
Admin-Aufruf antwortete mit HTTP 401. Der getrennte Middleware-Prozess läuft
jetzt unter Node und richtet seine eigene, ausschließlich an Backend-Host und
Port gebundene CA-Vertrauensstellung ein. Die Zertifikatsprüfung und die
Signatur-/Berechtigungsprüfungen bleiben aktiv. Der Security-CI-Lauf
`40869844592` für diesen Website-Stand bestand vollständig. Ein vollständiger
Discord-Login wurde nicht stellvertretend für einen Nutzer durchgeführt.

Ein externer PostgreSQL-Neustart kann bestehende Verbindungen verlieren lassen.
Die ergänzende Bot-Korrektur verwirft defekte Verbindungen, begrenzt die
Warteschlange und lässt nach zunehmenden Pausen nur eine Wiederherstellungsprobe
über alle drei Pools pro Prozess zu. Echte Hintergrund-Verbindungsfehler
aktivieren diese Sperre unabhängig von der Logausgabe; normale Poolauslastung
wird nicht als Provider-Ausfall gewertet. Es gibt keine automatische Wiederholung
einer Anwendungsschreibaktion oder eines möglicherweise bereits ausgeführten
Commits und keinen lokalen Schreib-Rückfall. Die bekannten Transportmeldungen
werden ohne Verbindungsdetails begrenzt ausgegeben; unbekannte Programmfehler
bleiben sichtbar. Vorübergehende Speicherfehler liefern HTTP 503 mit Retry-After
und ohne Cachefreigabe.

Statistikzähler führen ihre Schema-Migration nicht mehr bei jeder Leseabfrage
aus. Bestehende Einstellungen und Kanäle bleiben erhalten. Nonce- und
Ratenlimit-Schreibvorgänge fassen Schema und Änderung in derselben Transaktion
zusammen, ohne Replay-Schutz oder Limits abzuschalten.

Für diese ergänzende Bot-Korrektur die neu erstellte persönliche `start.py`
über die bisherige `/home/container/start.py` hochladen und neu starten. Die
Datei verwendet dasselbe private Schlüsselregister und dasselbe TLS-Zertifikat
wie die bereits freigeschaltete Website. `.env`, `.security-start`, Datenbanken
und Storage-Scope weder löschen noch neu erzeugen. Der tatsächliche Upload
ist mangels erreichbarem SFTP-Zugang nicht von dieser Arbeitsumgebung aus
bestätigt. Ein Provider-Neustart selbst wird durch Anwendungscode nicht verhindert.

Prüfung der ergänzenden Datenbankkorrektur: 216 Testprogramme in einer
bereinigten Quellkopie bestanden, einschließlich 146 Dashboard-Tests und
11 gezielten Wiederverbindungs-/Schemaregressionen. Zusätzlich bestanden
12 persönliche Starter- und 7 Quellupdate-Tests. Ein isolierter PostgreSQL-16-
Container ohne Netzwerk wurde tatsächlich gestoppt und erneut gestartet:
100 weitere Zugriffe wurden während der Sperrphase sofort abgewiesen, danach
wurde der Zugriff ohne Bot-Prozessneustart wiederhergestellt; die synthetischen
Daten blieben erhalten. Der Test nutzte einen Unix-Socket und ist keine
Messung eines echten Aiven-Ausfalls. Öffentliche Vercel-Prüfungen sowie diese
Testgrenzen stehen in `analysis/security/database-recovery-verification.json`.

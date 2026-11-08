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


## Abgebrochene Anmeldung, Admin-Daten und Hintergrund-Updates

Eine Discord-Antwort `access_denied` ohne Autorisierungscode beendet nur den
aktuellen Anmeldeversuch. Es wird keine Sitzung erzeugt. Die neue Meldung erklärt
die abgelehnte Autorisierung und bietet einen erneuten Versuch für das sichere
ursprüngliche Ziel. Technische Diagnose und Fehlercode fehlen bei diesem
Abbruch; eine echte Kontosperre bleibt davon getrennt. OAuth-State/PKCE-Reste
dieses Versuchs werden entfernt, eine bestehende Sitzung wird nicht gelöscht.

Das Admin-Panel veröffentlicht jede erfolgreich geladene Ressource einzeln.
Server-/Nutzerzahlen können aus der direkten Statistik erscheinen, während
die ausführliche Übersicht oder optionale Werkzeuge noch laden. Ein einzelner
Fehler verwirft keine anderen Ergebnisse. Unbekannte Werte bleiben als fehlend
markiert; es werden keine Ersatz-Nullwerte erfunden. Kontowechsel verwerfen alte
Antworten, Entwürfe desselben Kontos bleiben bei einer Aktualisierung erhalten.
Überlappende Abfragen und Abfragen versteckter Browser-Tabs werden vermieden.
Die Übersicht liest Feature-Zähler gemeinsam aus frischen, geprüften Abbildern;
Speicher-Ausfälle werden nicht als vermeintlich leere Datenbank ausgegeben.

Ein falscher Website-/Bot-API-Schlüssel bleibt gesperrt. Eine solche Antwort
wird eindeutig als Dienstkonfiguration erkannt und mit einer kurzen sicheren
HTTP-503-Pause beantwortet, statt den Besucher zum erneuten Discord-Login zu
schicken oder dieselbe Dienstverbindung sofort wieder abzufragen. Wiederholte
401/403/409/429-Logs derselben Route werden für 30 Sekunden samt Zähler gebündelt.
Neue Fehlerarten und Serverfehler bleiben sichtbar; die Request-Metriken zählen
weiter jede Anfrage. Die Live-Verbindung bestand bereits vor dieser Änderung
die authentifizierte Health-Prüfung; die historischen 401-Logs werden nicht
pauschal einer aktuellen Fehlkonfiguration zugeschrieben.

Teamlisten, Emoji-Abgleich und automatische Schichtpanel-Aktualisierungen teilen
pro Kanal einen konservativen Schreibabstand. Die Umbenennungsreserve für
Zählerkanäle liegt dauerhaft und atomar im bestehenden Statistik-Speicher; zwei
Versuche pro 610 Sekunden gelten auch nach Neustarts und zwischen Prozessen.
Der alte globale Zähler überschreibt keine konfigurierten Statistikkanäle mehr
und schreibt unveränderte Namen nicht erneut. Nicht konfigurierte Statistiken
fordern keine Kanalrechte an. Wiederholte identische Teamlisten-/Kanalfehler
werden nach einer erfolgreichen Wiederherstellung wieder als neue Fehler
gemeldet. Tatsächlich fehlende Discord-Rechte werden nicht umgangen.

Nachrichtenzähler verwenden asynchrone, atomare Transaktionen und erhalten
die bisherigen Tabellen/Zeilen. Ein unklarer Commit wird nicht wiederholt.
Bekannte Speicherausfälle werden begrenzt gemeldet; unbekannte Fehler bleiben
sichtbar. Die persönliche Startdatei übernimmt alle bisherigen Korrekturen und
die neuen Module mit denselben privaten Schlüsseln und demselben Zertifikat.
Wie zuvor nur `/home/container/start.py` ersetzen und neu starten. Ein absoluter
Ausschluss fremd verursachter Discord-Limits oder externer Datenbankausfälle
ist damit nicht zugesagt.

Prüfnachweis: `analysis/security/login-admin-rate-verification.json`. Enthalten
sind 217 Testprogramme mit bestandenen gezielten Wiederholungen, 151 aktuelle
Dashboard-Tests, Produktionsbuild/TypeScript und echte lokale Browser-/HTTPS-
Abläufe mit synthetischen Sitzungen, Teilfehlern und 40 getrennten Konten. Es
wurde kein fremdes Produktionskonto für diese Prüfung nachgebildet.


## Voice-, Command- und Panel-Lebenszyklus

Der vom Nutzer übermittelte Neustart installiert `64b4096e` erst nach den
vorangehenden Rate-Limit- und Voice-Meldungen. Diese Logzeilen belegen daher
keinen Fehler des erst danach installierten Quellstands. Der ergänzende Fix
übernimmt dessen Änderungen und setzt an den weiteren konkreten Ursachen an.

Unveränderte Teamlistenseiten werden nach 15 Minuten weiterhin frisch von
Discord gelesen, aber nicht allein wegen des vergangenen Intervalls erneut
bearbeitet. Eine gespeicherte Prüfsumme der tatsächlich bestätigten Nachricht
prüft Inhalt, Komponenten, Embeds, Anhangsidentitäten und Darstellungsflags.
Geänderte Daten, manipulierte Darstellungen und fehlende Nachrichten werden
weiter aktualisiert beziehungsweise wiederhergestellt. CDN-Signaturen und
Editier-Zeitstempel allein erzeugen keine Änderung. Automatische Reparaturen
der Custom-Command-Panels teilen ebenfalls die kanalweite Schreibpause.
Die von Discord vorgegebenen Ratenlimits bleiben verbindlich; keine pauschale
Unterdrückung von HTTP 429 und kein neuer aggressiver Wiederholungsloop.

Der Warteraum behandelt den konkreten geschlossenen UDP-Socket im Voice-
Reconnect als fehlgeschlagene Wiederherstellung. Der tatsächliche Discord-
Poller führt anschließend seine normale Bereinigung aus. Nach unerwartetem
Verbindungsende einschließlich Voice-Code 4021 verwendet der Warteraum seine
Wiederholungspause statt sofort erneut beizutreten. Absichtliches Trennen und
Task-Abbruch bleiben unterscheidbar; unbekannte Fehler werden nicht versteckt.
Voice-Verschlüsselung und Nutzdatenmessung bleiben erhalten.

Aktive Discord-Callbacks halten ihre aktuelle Task bis zum Ende fest, auch
wenn eine Bibliotheksfunktion sie ohne eigene starke Referenz startet.
Verschachtelte Aufrufe werden gezählt; Abschluss, Fehler und Abbruch geben
die Referenz wieder frei. Dadurch wird eine wartende CommandTree-Aufgabe
nicht durch Garbage Collection zerstört. Ein defensiver Schutz bei einer
Generator-Finalisierung in fremdem Context verändert dessen Serversprache
nicht. Regulärer fehlerhafter Context-Gebrauch löst weiterhin einen Fehler aus.

Die DM-Modalübersetzung behandelt moderne Label-Komponenten und alte direkte
TextInputs getrennt. Alte Labels bleiben übersetzt, ohne ihre veraltete
öffentliche Getter-/Setter-Eigenschaft anzusprechen. Geschützte Nutzertexte
bleiben unverändert. Das aufgegebene `google.generativeai`-SDK wird nicht mehr
importiert: die bisherigen Gemini-Chat-/Bildaufrufe verwenden native,
zeit-/größenbegrenzte HTTPS-Anfragen mit dem bestehenden GOOGLE_API_KEY.
Der Modellname kann mit GEMINI_MODEL beziehungsweise AI_CHAT_GEMINI_MODEL
konfiguriert werden; Standard ist wie beim bestehenden Chat-Dienst
`gemini-2.5-flash`. Legacy-Bildformate bleiben über eine begrenzte Pillow-
Konvertierung nutzbar; interne Bildziele, Zugangsdaten-URLs und Weiterleitungen
werden abgewiesen. Es ist kein neuer API-Schlüssel und kein SDK-Neuinstall nötig.

Normale Ressourcenwerte stehen nur noch auf Debug-Stufe; tatsächlicher
Speicherdruck und Wartungsfehler bleiben sichtbar. Die Startmeldung nennt
PostgreSQL nur dann als verbindlichen Datenbankspeicher, wenn dessen Laufzeit
tatsächlich aktiviert ist. Ohne PostgreSQL bleibt der Hinweis auf fehlenden
lokalen Mount erhalten, ohne einen falschen Railway-Bezug herzustellen. Private
Host-Konfiguration und Zertifikat bleiben weiterhin separat zu bewahren.

Der persönliche Starter enthält jetzt 82 eng erlaubte Laufzeitdateien und
akzeptiert den bestätigten Ausgangsstand `64b4096e`. Nur die private
`/home/container/start.py` ersetzen und neu starten. Schlüsselregister, TLS,
Storage-Scope und Bestandsdaten bleiben erhalten. Die Website benötigt für
diese ausschließlich serverseitigen Korrekturen kein neues Vercel-Deployment.
Prüfnachweise und Grenzen stehen in
`analysis/security/voice-panel-lifecycle-verification.json`.


### Dashboard-Navigation und Administrator-Erkennung (29. Oktober 2026)

Bestätigte Modulzustände des angemeldeten Server-Kontexts erscheinen beim
Tabwechsel sofort; abgelaufene Zustände werden parallel zu den Seitendaten neu
geprüft. Unbekannte und deaktivierte Module bleiben gesperrt. Die Werte werden
nicht zwischen Konten oder Servern geteilt. Native Discord-Administratoren und
Serverinhaber benötigen keine zusätzlichen Delegations-/Support-/Team-Abfragen
für ihren eigenen Server. Der BFF verwendet dieselbe geprüfte Sitzung innerhalb
einer HTTP-Anfrage erneut; Sitzungen werden nicht global zwischengespeichert.

Die DOM-Übersetzung beobachtet nur geänderte Teilbäume, fasst sie pro Frame
zusammen und beobachtet ihre eigenen Schreibvorgänge nicht erneut. Die
Serverübersicht liest ihre voneinander unabhängigen Datenquellen parallel.
Der Browser-Vergleichstest mit 1 Sekunde Modulstatus-Verzögerung und 300 ms
Seitendaten-Verzögerung ergibt rund 1,32 s vorher und 0,31 s nachher. Das sind
lokale Vergleichswerte, keine garantierten Ladezeiten im Internet.

Die Bot-Rechteberichte prüfen Administrator zuerst und verlangen bei fehlendem
Administrator nur dieses Recht. Administrator erfüllt sämtliche Einzelrechte,
auch wenn ein rohes Rechte-Bitfeld nur dieses Bit enthält. Rollenrangfolge,
Serverinhaber-Schutz und die Nutzerrechte des Dashboards gelten weiterhin.
Die neue persönliche `start.py` aktualisiert diese Backend-Quellen unter
`/home/container/Claudtix-kostenlos`; Vercel erhält den Dashboard-Teil getrennt.
Bisherige TLS-/Zweckschlüssel und Datenbanken werden dabei beibehalten.

Prüfungen: `tools/test_dashboard_navigation.cjs`,
`bot/tests/test_dashboard_administrator.py` und
`dashboard/tests/dashboard-tab-latency.test.cjs`; der vollständige
Next-Produktionsfluss wird mit `hosting/tests/dashboard_probe.py` geprüft.


### Admin-Listen, Support-Zustellung und Cloudy-Geschwindigkeit

Die Sammeladressen `/api/v1/servers/`, `/api/v1/commands/` und
`/api/v1/guilds/` werden vor Signatur und Versand gleich normalisiert.
Andernfalls war ein vom Browser ohne Schrägstrich angefragter Pfad anders
signiert als die tatsächlich gesendete Anfrage; die Bot-API wies sie trotz
gültiger Anmeldung ab. Signatur-, Sitzungs- und Berechtigungsprüfungen bleiben
vollständig aktiv. Der vollständige Next-Test prüft jetzt die Signatur aller
mit interner Identität versehenen GETs, auch der Sammeladressen.

Supportfälle behalten ihre bestehende Components-V2-Nachricht einschließlich
Rollen-/Dienst-Ping und Übernehmen-Buttons. Neue Sendungen speichern eine
stabile Nonce vor dem HTTP-Aufruf; discord.py setzt dafür `enforce_nonce`.
Verlorene Antworten werden dadurch als dieselbe Nachricht wiedergefunden.
Nach längeren Unterbrechungen bzw. bei Altfällen wird ein begrenzter Verlauf
auf die gespeicherte Nonce oder die eindeutigen Fall-Buttons geprüft. Ein
unvollständiger oder unlesbarer Verlauf führt zu keiner blinden Ersatzsendung.
Bestätigt abgelehnte Erstsendungen dürfen erneut versucht werden; fehlende
Benachrichtigungskanäle und falsch als gerendert markierte wartende Altfälle
bleiben zur Wiederherstellung vorgemerkt. Bekannte gelöschte Nachrichten werden
weiterhin nicht neu erstellt. Es gibt keine zusätzliche Plaintext-Pingnachricht.

Unter Cloudy → Einstellungen (unter dem Ausschalten-Button) und Konto → Cloudy
steht nun dieselbe Geschwindigkeitssteuerung. Die nominale Bewegungsdauer ist
von 50 bis 1000 Millisekunden je 100 Pixel einstellbar; kleinere Werte bewegen
Cloudy schneller. Zurücksetzen stellt den bisherigen Standard 225 wieder her.
Die Einstellung wird nach Eingabe automatisch gespeichert und ist je Konto
getrennt; Gäste behalten ihren bisherigen lokalen Einstellungsweg. Aussehen,
Sichtbarkeit und Einführung werden beim Zurücksetzen nicht verändert.
Bestehende Konten erhalten die neue Datenbankspalte mit Standardwert, ohne
bisherige Einstellungen zu überschreiben. Für geräteübergreifende Speicherung
und die Support-Zustellung muss die neue persönliche Infynix-Startdatei laufen.

Prüfungen: 222 isolierte Prüfprogramme, darunter 158 Node-Tests, Produktionsbuild
mit TypeScript, sechs Support-Zustellfälle, drei Speicher-/Migrationstests,
Chromium-Prüfung von Cloudy-Menü/Konto/Speicherung/Zurücksetzen und vollständiger
Next-/HTTPS-Test mit 40 getrennten signierten Testkonten.

### Abmeldung: bestehender Server-Dashboard-Zugang (29. Oktober 2026)

Auf ausdrücklichen Nutzerwunsch gilt im Abmeldungs-Modul dieselbe serverbezogene
Zugangsprüfung wie in den anderen Server-Tabs. Ein bereits freigegebener
Dashboard-Zugang reicht für Konfiguration, Einträge, Audit-Log, Live-Statistiken,
Panelversand und das Beenden einer Abmeldung. Zusätzliche Discord-Rechte wie
„Server verwalten“ sind dafür nicht erforderlich. Nur die Bot-Rolle auf
Administrator zu setzen, ersetzt weiterhin keine Freigabe des Kontos zum
jeweiligen Server-Dashboard.

Der BFF prüft bei jeder Anfrage Sitzung, Sperrstatus und `verifyGuildAccess` für
die konkrete Server-ID. Erst danach fügt er eine serverseitige Zugangsbestätigung
zur bestehenden internen HMAC-Signatur hinzu. Die Bestätigung ist an Konto,
Methode, Pfad, Query und Schreibinhalt gebunden und läuft nach 30 Sekunden ab.
Die Bot-API akzeptiert sie ausschließlich aus dem von `TrustedActorMiddleware`
verifizierten Kontext. Browser-Header und Actor-Felder können sie nicht erzeugen
oder auf einen anderen Server übertragen. Die strengere Regel für das separate
Partnerschafts-Modul bleibt erhalten.

Die Administrator-Prüfung des Bots umfasst alle erforderlichen Kanalrechte.
Nach einer erfolgreichen Aktualisierung verschwindet eine alte Fehlermeldung.
Alte und neue Bot-Fehler werden im Abmeldungs-Tab vollständig in der gewählten
Sprache erklärt, statt einzelne Wörter umzusortieren.

Für den neuen Dashboard-Zugang müssen Website und Bot-Quellen aktualisiert sein:
Die persönliche Startdatei ersetzt `/home/container/start.py`; Bot vorher stoppen
und danach starten. `MAIN FILE` bleibt `start.py`. Die bisherigen privaten
Schlüssel, das HTTPS-Zertifikat, Umgebungsvariablen und Datenbanken bleiben erhalten.


### Startabbruch bei abweichender Abmeldungsquelle (8. November 2026)

`Quelldatei weicht vom vorgesehenen Stand ab: bot/api/routes/absences.py` bedeutet,
dass die konkrete gepinnte Startdatei den vorhandenen Dateistand nicht kennt.
Die Nachricht allein unterscheidet nicht zwischen einer anderen veröffentlichten
Version und einer eigenen lokalen Änderung. Die Quellprüfung bleibt deshalb
aktiv; unbekannte Dateien werden nicht überschrieben oder gelöscht.

Für bekannte CloudTIX-Quellstände eine frisch erzeugte, auf den aktuellen
`main`-Commit festgelegte `start.py` verwenden: Hauptbot im Panel stoppen,
`/home/container/start.py` ersetzen, `MAIN_FILE=start.py` und die vorhandenen
Variablen beibehalten, Hauptbot starten. Kein automatischer Abruf zukünftiger
Commits wird versprochen. Der generische Ersatzstarter enthält keine privaten
Schlüssel. Er verwendet das vorhandene Sicherheitsregister und die vorhandenen
TLS-Dateien; diese sowie ENV, Datenbanken und Musik-Freigaben behalten.

Der Paketbau liest historische reguläre Quelldateien aus den ausdrücklich
freigegebenen Git-Commits gesammelt. Ein fehlgeschlagener Objektabruf in einem
partiellen Clone gilt nicht mehr fälschlich als fehlende Quelldatei. Fehlt ein
benötigtes Objekt, entsteht kein Starter. Die akzeptierten Commits und Hashes
werden dadurch nicht erweitert. Der Startfehler nennt zusätzlich die aktuelle
geprüfte Startdatei als nächsten Schritt.

Geprüft mit nachgebildetem alten Starter und einer neueren veröffentlichten
Abmeldungsdatei: Abbruch vor Quelländerungen, anschließendes vollständiges Update
desselben gemischten Projektstands mit dem aktuellen Paket und wiederholtes
Anwenden. Weitere Prüfungen betreffen unbekannte lokale Änderungen, Backups,
Rollback, ungültige Archive, gespeicherte Sicherheitsidentitäten, TLS und den
Erhalt synthetischer privater Dateien. Ein Neustart des tatsächlichen
Infynix-Servers wurde nicht ferngesteuert.

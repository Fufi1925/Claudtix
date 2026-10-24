# CloudTIX PC Host v10 — vollständigen ENV-Block einfügen und starten

Der Windows-Starter hostet den Discord-Bot und das Dashboard auf deinem PC. Eine Domain ist nicht
nötig. Er enthält den Bot und seine Assets, aber keine echten Zugangsdaten oder
Live-Datenbanken. Unterstützt werden Windows 10/11 x64, aktuelles WSL 2 und
Hardware-Virtualisierung. Die Erstinstallation benötigt Internet, einige
Gigabyte freien Speicher und je nach Verbindung/PC ungefähr 10–30 Minuten.

## Website und Discord-Anmeldung

Ab v8 wird das Dashboard automatisch mitinstalliert und mitgestartet. Adresse:
**http://localhost:3000**. Der Starter zeigt einen getrennten Website-Status und
einen Öffnen-Button. Beide Prozesse werden bei Stop/Beenden gemeinsam beendet.
Die Website bindet ausschließlich lokal; kein öffentlicher Tunnel oder Router-Port.

Für die Anmeldung im Discord Developer Portal unter OAuth2 → Redirects zusätzlich
`http://localhost:3000/api/auth/callback/discord` eintragen. Der vollständige ENV-
Block muss zur selben OAuth-Anwendung gehörende Client-ID und Client-Secret
enthalten (`UNIVERSITY_DISCORD_CLIENT_*`, `MAIN_BOT_CLIENT_*` oder `DISCORD_CLIENT_*`).
Die vorhandenen Verschlüsselungsschlüssel bleiben erhalten. Keine Umgehung der
Discord-Anmeldung oder Serverberechtigungen. Der erste Website-Build braucht
zusätzlich Zeit und Speicher. Die folgenden v6-/v7-Angaben sind historische Stände.

## Nur ein Eingabefeld

1. Die neue EXE aus dem privaten GitHub-Release herunterladen (ZIP alternativ vollständig
   entpacken) und **CloudTIX-PC-Host-v10.exe** öffnen. Der Assistent öffnet sich
   lokal im Browser. Die alte EXE vorher über „Starter beenden“ schließen.
2. Den **gesamten** Railway-Export aus Variables → Raw Editor → ENV einfügen
   oder als vollständige `.env`-Datei laden. Auch 100+ Variablen und mehrzeilige
   CA-Zertifikate funktionieren; insgesamt bis zu 250 Anwendungsvariablen.
3. **ENV übernehmen & alles starten** drücken. Der Starter prüft den Bot-Token,
   erkennt bei fehlendem OWNER_IDS den Discord-Application-Besitzer, speichert
   den ganzen Block verschlüsselt, richtet die Umgebung ein und startet den Bot.
   Es gibt keine einzelnen Secret-Felder und keine manuelle Serverauswahl.
4. Falls Windows WSL erst aktivieren muss, die Windows-Abfrage bestätigen.
   Bei erforderlichem Neustart Windows über das Startmenü neu starten und
   anschließend dieselbe EXE erneut öffnen. Die gespeicherte Einrichtung wird
   fortgesetzt. Kein zusätzliches Linux-Terminal muss bedient werden.
5. Auf **Verbunden · N Server automatisch erkannt** warten. Diese Anzeige setzt
   die tatsächliche Discord-Verbindung und einen antwortenden Bot-Eventloop
   voraus. PC, Internet und Starter müssen laufen; Schlafmodus vermeiden.

Beim nächsten Start reicht der Button für den gespeicherten ENV-Block. Änderungen
werden ausschließlich durch einen neuen vollständigen Block vorgenommen.
Ein neuer Block ersetzt alte optionale Schlüssel, statt unbemerkt alte Werte
beizubehalten; intern erzeugte lokale Verschlüsselungsschlüssel bleiben erhalten.
Die Eingabe wird erst nach bestätigter verschlüsselter Speicherung geleert.
Fehlerhafte Blöcke werden atomar abgelehnt; ihre Werte stehen nicht in Fehlermeldungen.

## Vorhandene Serverdaten automatisch erkennen

Enthält der Block AIVEN_DATABASE_URL und AIVEN_CA_CERT, verwendet der Starter
Aiven. DASHBOARD_API_KEY, NEXTAUTH_SECRET und alle früher gesetzten weiteren
Verschlüsselungsschlüssel unverändert aus dem bisherigen Export übernehmen.
Die Zertifikats- und Hostnamenprüfung bleibt aktiv. Ohne die tatsächlichen
Zugangsdaten kann der Starter keine bestehenden Einstellungen rekonstruieren.

RAILWAY_ENVIRONMENT_ID und RAILWAY_SERVICE_ID werden geprüft, wenn beide im
Export vorhanden sind. Fehlen diese automatisch injizierten Railway-Angaben,
sucht der Starter rein lesend nach vorhandenen CloudTIX-Beständen. Die konkrete
ursprüngliche Service-Zuordnung aus dem vom Nutzer gelieferten Railway-Link
wird bevorzugt; ansonsten ist ein einziger vorhandener Bestand eindeutig.
Mehrere unbekannte Zuordnungen werden nicht geraten. In diesem Fall muss der
vollständige ENV-Block die ursprünglichen Railway-Zuordnungsangaben enthalten.
Es gibt keinen Wechsel zu leeren lokalen Daten nach einem Aiven-Fehler und keine
automatische Erst- oder Fremdmigration.

Die gefundene Speicherkennung wird an den Bot und seine Worker weitergegeben.
Alle zu diesem Bestand gespeicherten Servereinstellungen werden als geprüfte
Caches geladen; Aiven bleibt während des Betriebs der verbindliche Speicher.
Discord selbst liefert anschließend die tatsächlichen Server des Bots. Der
Starter vergibt keine neuen Serverberechtigungen und lädt keine anderen Bots ein.

Ohne Aiven-Zugang nutzt eine neue lokale Einrichtung ihren eigenen SQLite-Bestand.
Das überträgt keine bisherigen Railway-Einstellungen. Ein bereits mit Aiven
verknüpftes Profil lehnt einen plötzlich fehlenden Aiven-Export zum Schutz der
bestehenden Daten ab. Lokale und Aiven-Daten liegen getrennt unter
`/var/lib/cloudtix/data` in der eigenen WSL-Distribution `CloudTIX-PC`.

## Einrichtung, Fehler und Sicherheit

Das Auflisten von WSL-Distributionen ist keine Startvoraussetzung: eine leere
WSL-Installation wird direkt durch Import der eigenen Distribution eingerichtet.
Die Windows-Aktivierung wird als Prozess überwacht; Exitcodes und erforderliche
Neustarts werden ausgewertet. Die beiden optionalen Komponenten
`Microsoft-Windows-Subsystem-Linux` und `VirtualMachinePlatform` werden getrennt
geprüft und bei Bedarf mit Administratorbestätigung aktiviert. Fehlt das moderne
WSL-Paket oder verlangt Windows ein Update, wird zuerst der offizielle Updater
mit `wsl --update --web-download` verwendet. Scheitert er, installiert der
Assistent das offizielle systemweite Microsoft-MSI 3.0.3 ohne Microsoft Store.
Eine bereits neuere installierte WSL-Version wird mit ihrem identischen
Originalpaket repariert und niemals auf die festgelegte Version zurückgesetzt.
Sowohl die offizielle SHA256-Prüfsumme als auch eine gültige Microsoft-Signatur
sind dafür erforderlich. Ein zusätzliches Ubuntu-
Terminal und eine Linux-Benutzereinrichtung sind nicht nötig.

Nur ausdrücklich von diesen Komponenten oder diesem Installer angeforderte
Neustarts unterbrechen die Einrichtung zur späteren Fortsetzung. Ein beliebiger
offener Windows-Update-Neustart reicht dafür nicht. Fehler werden mit ihrem
Windows-/MSI-Code und der eigentlichen Meldung im Protokoll angezeigt, statt
wiederholt einen Neustart zu verlangen. Erkennt Windows deaktivierte Hardware-
Virtualisierung, muss VT-x/AMD-V/SVM im BIOS/UEFI aktiviert werden; das kann die
EXE nicht selbst einschalten. Die erhöht ausgeführte Einrichtung erhält keine
Bot-Secrets. Distribution und Bot bleiben beim ursprünglichen Windows-Benutzer.

Bei MSI 1603/1612/1638 wird eine anhand der Windows-Registrierung eindeutig
erkannte alte WSL-MSI-Installation mit ihrem passenden, geprüften Originalpaket
repariert und dessen Installationsquelle wiederhergestellt. Das Update wird
höchstens einmal wiederholt. Distributionen werden weder abgemeldet noch gelöscht.
Pakete bleiben unter `%ProgramData%\CloudTIX-PC-Host\wsl-packages` erhalten,
damit spätere WSL-Updates ihre Quelle wiederfinden. Die letzten zehn eigenen
MSI-Protokolle bleiben unter `%ProgramData%\CloudTIX-PC-Host\wsl-install-logs`.
Der Starter zeigt die erste Fehlerstelle samt vorangehendem Kontext statt nur
der letzten SQL-Fehlertabellenmeldungen. Tastaturabfragen bekommen keine offene
Konsole; reine Versionsprüfungen haben ein Acht-Sekunden-Limit. Native Ausgabe
wird parallel aus beiden Kanälen gelesen und als UTF-16/UTF-8 bzw. Windows-ANSI
dekodiert, damit deutsche Windows-Fehler lesbar bleiben.

Ein bereits vorhandener gleichnamiger Linux-Bestand
wird nur repariert, wenn seine CloudTIX-Kennung stimmt oder sein in Windows
registrierter Speicherpfad nachweislich dem privaten Starter-Verzeichnis entspricht.
Es wird keine Distribution gelöscht oder abgemeldet.

Nach Installation werden tatsächliche Linux-Dateien, Paketversion, lesbare
Bot-Dateien und importierbare Abhängigkeiten unter dem Bot-Benutzer geprüft.
Ein alter Windows-Marker allein reicht nicht. Fehlende oder abgebrochene
Installationen werden fortgesetzt. Ein Installations-Lock verhindert parallele
Paketinstallationen; Netzwerkzugriffe und Starter-Kommandos haben Zeitgrenzen.

Installiert werden Python, die Bot-/Louckup-/Testabhängigkeiten, FFmpeg, Opus,
Node.js und TypeScript für die bestehenden Funktionstests. Ubuntu und Node werden
mit fest hinterlegten offiziellen SHA256-Prüfsummen geprüft. Das Ubuntu-Archiv
wird ohne interaktive Erstbenutzerabfrage vorbereitet; Linux-Rechte und Links
bleiben erhalten. Eine zusätzliche Dashboard-Installation ist nicht Teil
der Bedienung. Öffentliche Website-/Verify-Links benötigen weiterhin eine von
außen erreichbare Website; lokales Hosting veröffentlicht deinen PC nicht.
Musik benötigt einen erreichbaren Lavalink-Dienst, KI/GIF-Funktionen ihre API-Keys.

Der lokale Assistent bindet nur an 127.0.0.1 und prüft einen zufälligen
Zugriffsschlüssel, Origin und Host. Windows DPAPI verschlüsselt den kompletten
Variablenbestand für das aktuelle Windows-Konto. Keine Klartext-.env wird erzeugt;
Secrets gelangen per stdin und Prozessumgebung zum Bot, nicht in Kommandoargumente.
Lokale Prozess-/Portvorgaben aus dem Railway-Block werden automatisch übersprungen.
Der Bot-Token wird für eine authentifizierte, verschlüsselte Discord-Abfrage der
zugehörigen Application benutzt; es werden keine Nachrichten versendet.

Das **Protokoll speichern** lädt die begrenzten, bereinigten Protokollzeilen als
Datei herunter. Darin stehen auch echte Windows-/WSL-Diagnosen anstelle eines
pauschalen Bereitschaftsfehlers. Bot stoppen / Starter beenden beenden die eigenen
Worker-Prozessgruppen; ein Heartbeat beendet sie bei verlorener Starter-Verbindung.
Vor einem PC-Start dieselbe Railway-Instanz stoppen; vor Rückkehr zu Railway den
PC-Bot stoppen. Kein automatischer Start beim Windows-Login wird eingerichtet.

Konfiguration und WSL-Dateisystem: `%LOCALAPPDATA%\CloudTIX-PC-Host`.
Eine v1-Konfiguration wird übernommen. Dieses Verzeichnis oder die Distribution
nicht löschen, wenn die Daten weiterhin gebraucht werden.

Wenn der Start bei „Vorhandene Serverdaten automatisch erkennen“ abbricht,
zeigt Version 5 vor der allgemeinen Host-Meldung einen sicheren `[Speicher]`-Code:

- `AIVEN_CONNECTION`: PostgreSQL in Aiven muss „Running“ sein. Service-URI und
  Netzwerkfreigabe für den PC prüfen; danach erneut starten.
- `AIVEN_AUTH` / `AIVEN_TLS`: Den vollständigen ursprünglichen ENV-Block mit
  aktueller `AIVEN_DATABASE_URL` und vollständiger `AIVEN_CA_CERT` desselben
  Dienstes erneut einfügen. Keine einzelnen Secrets im Chat veröffentlichen.
- `AIVEN_DNS`: Namensauflösung/Internet in Windows und WSL prüfen.
- `LOCAL_SPACE` / `LOCAL_ACCESS` / `LOCAL_LOCKED`: Speicherplatz, Rechte oder
  parallele Host-Prozesse prüfen. Vorhandene Daten und die WSL-Distribution erhalten.

Die Fehlerklassifikation gibt ausschließlich feste Hilfetexte aus, keine
Treiberfehlermeldungen mit Verbindungsdaten. Ein unbekannter Fehler bleibt
`STORAGE_UNKNOWN`; die EXE weicht niemals auf einen leeren Ersatzbestand aus.
Beim Wechsel zur neuen EXE zuerst den alten Starter vollständig schließen.

Wenn `AIVEN_AUTH` trotz neu importierter Service-URI bleibt, gibt es einen
separaten direkten Verbindungstest: `CloudTIX-Aiven-Pruefung.ps1` und
`CloudTIX-Aiven-Pruefung.cmd` gemeinsam herunterladen bzw. das Diagnose-ZIP
entpacken und die CMD öffnen. Unter demselben Windows-Konto wie der PC-Host
ausführen; Administratorrechte sind nicht nötig. Der Test liest ausschließlich
die vorhandene DPAPI-Konfiguration, übergibt nur URI/CA über stdin an die
vorhandene CloudTIX-WSL-Umgebung und führt mit geprüfter TLS-Verbindung nur
`SELECT 1` in einer schreibgeschützten Transaktion aus. Er startet keinen Bot.
Er zeigt den angesprochenen Server, Port, Datenbank und Datenbanknutzer zum
Vergleich mit Aiven sowie einen festen Ergebniscode. Passwörter, komplette
URIs, Zertifikate, Treiberfehler und Passwort-Hashes werden nicht ausgegeben.
Es gibt keine Klartext-Konfigurationsdatei und keinen Upload von Secrets.
Ein Erfolg dieses Tests bestätigt die Datenbankanmeldung, noch nicht den
vollständigen Bot-Start oder die Zuordnung des vorhandenen Datenbestands.

## Build und Prüfung

Python 3, Go ab 1.24:

```
python desktop/build.py --go go --output artifacts/CloudTIX-PC-Host-v10.exe
cd desktop
go test -race -count=1 ./...
go vet ./...
```

Unter Linux setzt das Buildskript das Windows-x64-Ziel selbst. Neben der EXE wird
eine SHA256-Datei erzeugt. Quellbundles enthalten keine .env-Dateien, Live-DBs,
Uploads oder privaten Zustände. Der Build friert die Git-Historie als UTF-8 ein.

`python -m unittest desktop/test_host.py -v` prüft Scope-Erkennung,
Mehrdeutigkeitsabbruch, ausschließlich lesendes Wiederherstellen eines echten
SQLite-Beispiels, persistente lokale Daten und Linux-Prozessgruppen bei Stop/EOF.
`node desktop/test_ui.cjs` prüft die tatsächliche Oberfläche mit Chromium und
Playwright. Auf Windows prüft der manuell gestartete Workflow **Windows PC Host**
zusätzlich echte DPAPI-Verschlüsselung, Dateisperren und Szenarien des
tatsächlichen PowerShell-Aktivierungsskripts mit ersetzten Windows-Eingriffen.
Native Prozessprüfungen testen Ein-/Ausgabe, Zeitlimit, Exitcode und Kodierung.
Ein optional aktivierbarer Smoke-Test installiert/repariert das echte offizielle WSL-MSI
auf der kurzlebigen GitHub-Windows-VM und prüft anschließend `wsl --version`.
Der Workflow liefert die neue ZIP nur nach erfolgreichen Prüfungen.
Diese Prüfungen ersetzen keine vollständige WSL-/BIOS-/Neustartinstallation auf
dem Ziel-PC und keine Live-Anmeldung mit dessen echten Discord-/Aiven-Secrets.

## Version 6

Enthält den aktuellen optimierten Bot-Code, Node 24.22.1 LTS und die geprüften
Python-Paketversionen. Der vollständige ENV-Import, verschlüsselte Einstellungen
und bestehende Aiven-Zuordnungen bleiben erhalten. Bot-Betrieb benötigt keine
Domain und das Dashboard bleibt standardmäßig aus. Railway bleibt während des
PC-Betriebs ausgeschaltet; vor dem Wiederanlauf auf Railway den PC-Bot stoppen.

Native Windows-Tests umfassen DPAPI, Instanzsperre und die simulierten WSL-
Aktivierungsfälle. Der zusätzliche echte Microsoft-MSI-Test ist im manuellen
Workflow ausdrücklich optional; ein übersprungener MSI-Test ist keine Bestätigung
einer neuen WSL-Installation. Die EXE installiert bei Bedarf weiterhin das
geprüfte Originalpaket nach Windows-Bestätigung.

Lokal für v6 erneut geprüft: alle 197 Bot-Testprogramme und 115 Dashboard-Tests
in einer Wegwerfkopie ohne externe Netzwerkzugriffe; Python 3.12.14 mit den
Release-Constraints und `pip check`. Zusätzlich 20 Host-/Runtime-Tests mit
16 Untertests sowie 20 Go-Tests bestanden. Drei optionale Go-Integrationsfälle
wurden lokal übersprungen. Ein nativer Windows-/WSL-Start ist dadurch noch nicht
bestätigt; der veröffentlichte Download erhält seinen tatsächlichen Prüfstatus
in den Release-Notizen.

## Version 7 – npm-Upgrade repariert

Der bisherige Installer hat Node 24 über den vorhandenen Node-22-/npm-Ordner
entpackt. Übrig gebliebene npm-Abhängigkeiten lösten beim Laden von `npm install`
`Class extends value undefined is not a constructor or null` aus. `npm --version`
konnte gleichzeitig erfolgreich sein. Der Fehler wurde mit beiden offiziellen,
SHA256-geprüften Releasearchiven lokal exakt reproduziert.

v7 entpackt in einen getrennten Ordner, prüft Node, npm und ausdrücklich den
Install-Befehl und ersetzt erst danach den alten Runtime-Ordner. Scheitert die
Prüfung oder das Umbenennen, bleibt die bisherige Runtime erhalten beziehungsweise
wird zurückgesetzt. Der vollständige Node-/npm-Ordner wird ersetzt; Konfiguration,
Secrets, Datenbank und andere WSL-Distributionen bleiben unberührt. Die Startprüfung
kontrolliert außerdem den npm-Install-Befehl und das tatsächlich installierte
TypeScript-Testwerkzeug. Den alten Starter beenden und v7 mit gespeichertem ENV
starten; der neue Paketstand stößt die Reparatur automatisch an.

Neue Regressionen: sieben Installer-Tests einschließlich exakter Fehlerreproduktion,
sauberem Upgrade, echtem Offline-`npm install`, Hashfehler, Downloadfehler,
defektem npm, unsicheren Archivpfaden und Wiederherstellung nach fehlgeschlagenem
Ordnerwechsel. Die bisherigen v6-Testergebnisse oben sind historische Prüfungen;
der neue Windows-Build dokumentiert seine eigenen Ergebnisse im GitHub-Lauf.

## Version 9 – Abschlussprüfung nach erfolgreichem Build

v8 schrieb den nicht geheimen Website-Statusmarker als root mit `umask 077`.
Der anschließend als `cloudtix` ausgeführte Prüfer konnte die Datei nicht lesen;
der vollständig erfolgreiche Website-Build wurde deshalb noch nicht gestartet.
v9 setzt beide Statusdateien ausdrücklich lesbar (0644); das übergeordnete
Profil bleibt privat (0700). Daten, Secrets und WSL-Distributionen bleiben erhalten.

Der Installer führt die vollständige Prüfung vor seiner Erfolgsmeldung unter
dem tatsächlichen Bot-Benutzer aus. Fehler erhalten feste Kategorien wie
`LOCAL_ACCESS`, deren Ausgabe der Starter bewahrt. Beliebige Exception-Inhalte
mit möglichen Secrets werden nicht ausgegeben. Ein Root-/Worker-Regressionstest
führt den echten Metadatenabschnitt bei `umask 077` aus, reproduziert den alten
Zugriffsfehler mit anderer UID und prüft Reparatur, Wiederholung und Ablehnung
fehlender Website-Dateien. Keine Lockerung der Discord- oder Dashboard-Rechte.

Die Node-/npm-Pruefung verwendet ausdruecklich ihren eigenen Runtime-Ordner. Der Root-/Worker-Test startet aus einem fuer den Worker gesperrten Ordner und prueft damit auch die Unabhaengigkeit vom Arbeitsverzeichnis des Starters.

## Version 10 – Datenbank-Lesezugriffe und Reaktionszeit

Unabhängige SELECT-Abfragen lesen einen frisch verifizierten, konsistenten
PostgreSQL-Snapshot ohne exklusive Schreibsperre. Explizite Transaktionen und
Änderungen behalten ihre bisherigen Sperren und dauerhaft bestätigten Commits.
Eine reservierte Leseverbindung antwortet auch bei belegtem allgemeinen Pool;
der getrennte Routing-Leser bleibt unberührt. Drei allgemeine, ein Lese- und
ein Routing-Platz behalten die bisherige Obergrenze von fünf pro Prozess.

Die Verbindung wird nach dauerhaftem Commit vor lokalen Sicherungsdatei-Schreib-
vorgängen freigegeben. Sperr-/Rechteprüfungen erhalten weiterhin aktuelle Daten,
keinen TTL-Cache. Überlast liefert kurzzeitig HTTP 503 mit Retry-After, ohne
Anmeldeschutz zu umgehen oder dieselben Fehler ständig vollständig zu loggen.
Die Ping-Anzeige misst die komplette Datenbankoperation einschließlich Öffnen
und Schließen. Details und lokale Messgrenzen: `PC_HOST_V10_PERFORMANCE.md`.

# CloudTIX auf dem Windows-PC hosten

Die fertige `CloudTIX-PC-Host.exe` startet einen lokalen Einrichtungsassistenten.
Standard ist **nur der Discord-Bot**. Eine Domain ist dafür nicht erforderlich.
Die EXE enthält den Bot-Quellstand und die Assets, aber keine Zugangsdaten und
keine Live-Datenbanken. Die erste Einrichtung benötigt Internet.

## Benutzung

1. EXE unter Windows 10/11 **x64** starten. Falls WSL fehlt, im Assistenten
   **WSL für Windows aktivieren** wählen, die Windows-Abfrage bestätigen und
   den PC gegebenenfalls neu starten. Aktuelles WSL 2 und aktivierte
   Hardware-Virtualisierung sind erforderlich.
2. Datenbestand auswählen, bei Bedarf Railway-Variablen als `.env` oder
   JSON importieren oder den kompletten Inhalt aus Railway Raw Editor in das
   große **Raw Editor**-Feld einfügen. **Gesamten Block übernehmen** akzeptiert
   auch 100+ Einträge und mehrzeilige Zertifikate; insgesamt bis zu 250
   Anwendungsvariablen. Anschließend **Secrets & Auswahl speichern** drücken. Für nur den Bot
   sind mindestens `TOKEN` und `OWNER_IDS` notwendig. Token nur lokal
   eintragen, niemals in Nachrichten oder Quellcode.
3. **Umgebung einrichten / reparieren** drücken. Der Assistent lädt Ubuntu
   (ca. 371 MiB) mit fest hinterlegter SHA256-Prüfung und installiert Python,
   Bot- und Testabhängigkeiten, Louckup-Abhängigkeiten, FFmpeg und Opus.
   Node.js und ein isolierter TypeScript-Compiler stehen auch im Nur-Bot-Modus
   für die bestehenden Funktionstests bereit.
   Je nach PC/Verbindung dauert die erste Installation etwa 10–30 Minuten
   und benötigt einige Gigabyte Platz. Pakete werden von den offiziellen
   Paketquellen geladen; Laufzeitfehler erscheinen im Protokoll.
4. Dieselbe Railway-Bot-Instanz stoppen, **Bot starten** drücken. „Mit Discord
   verbunden · reagiert“ erscheint erst nach bestätigter Discord-Verbindung
   und erfolgreicher Antwort des Bot-Eventloops. Im Developer Portal müssen
   die für die verwendeten Funktionen nötigen Gateway Intents aktiviert sein,
   insbesondere Server Members und Message Content für Prefix-Befehle.
5. PC, Internetverbindung und Starter laufen lassen. Schlafmodus vermeiden.
   Nach Schließen des Browserfensters öffnet ein erneuter EXE-Doppelklick die
   Bedienung wieder. **Bot stoppen** beendet eigene Bot-/Custom-Bot-Prozesse;
   **Starter beenden** stoppt den Bot ebenfalls. Andere WSL-Distributionen
   und andere Python-Prozesse werden nicht gestoppt.

Vor einer Rückkehr zu Railway zuerst den PC-Bot stoppen. Der Starter startet
nicht automatisch beim Windows-Login. Wiederholte Startfehler bekommen
begrenzte Wiederholungen; Discord-Login-Ratelimits lösen 30 Minuten Wartezeit
aus, statt eine schnelle Neustartschleife zu erzeugen.

## Vorhandene Einstellungen und Tickets

**Vorhandene Aiven-Daten** braucht die ursprünglichen Werte von
`AIVEN_DATABASE_URL`, `AIVEN_CA_CERT`, `RAILWAY_ENVIRONMENT_ID`,
`RAILWAY_SERVICE_ID`, `DASHBOARD_API_KEY` und `NEXTAUTH_SECRET`.
Auch `CUSTOM_BOT_ENCRYPTION_KEY`, `OAUTH_TOKEN_SECRET` und andere vorher
gesetzte Verschlüsselungsschlüssel unverändert übernehmen. Das Importieren
aller Railway-Anwendungsvariablen ist hierfür am einfachsten.

Der Starter überprüft die vorhandene PostgreSQL-Zuordnung in einer
schreibgeschützten Transaktion und baut daraus lokale Caches. Er führt keine
Erstmigration aus, erstellt keinen leeren Ersatzbestand und schaltet bei
Verbindungsfehlern nicht auf eine leere lokale Datenbank um. Während des
Bot-Betriebs bleibt Aiven der verbindliche Speicher; Änderungen werden wie
bisher dort gespeichert. Aiven muss von deinem PC aus erreichbar sein.
Nur das Starten mit den echten Zugangsdaten kann diese Verbindung bestätigen.

**Neue lokale Daten** ist ausdrücklich ein leerer, separater SQLite-Bestand.
Alte Einstellungen und Ticket-Zuordnungen werden dadurch nicht rekonstruiert.
Lokale Änderungen werden später nicht automatisch nach Railway übertragen.

Persistente Bot-Daten: eigene WSL-Distribution `CloudTIX-PC`, unter
`/var/lib/cloudtix/data/local` oder `aiven-<Zuordnungs-Hash>`.
Verschlüsselte Konfiguration und WSL-Dateisystem:
`%LOCALAPPDATA%\CloudTIX-PC-Host`. Nicht löschen oder die WSL-Distribution
abmelden, wenn die Daten weiter gebraucht werden. Beim erneuten Einrichten
bleiben die Datenverzeichnisse erhalten.

## Secrets und externe Funktionen

Die EXE fragt Zugangsdaten ausschließlich auf `127.0.0.1` ab. Der
Einrichtungszugang ist mit einem zufälligen, pro Start erzeugten Schlüssel
geschützt. Gespeicherte Secrets sind über Windows DPAPI an dein Windows-Konto
gebunden; der Bot erhält sie über stdin und Prozessumgebungen. Es wird keine
Klartext-`.env` erzeugt. Die bereinigte Protokollansicht bleibt im Arbeitsspeicher.
Angezeigte Konfiguration enthält ausschließlich Variablennamen, keine Werte.
Leere Eingabefelder erhalten vorhandene Werte.
Ein übernommener Raw-Block wird sofort aus dem Textfeld entfernt. Fehlerhafte
Blöcke werden vor dem Vormerken vollständig geprüft; es gibt keinen Teilimport.
Leere Werte im Import lassen bestehende Werte unverändert. Vom Starter
verwaltete Prozessvariablen werden mit sichtbarer Zählung übersprungen.

FFmpeg/Opus sind enthalten. Musik benötigt zusätzlich einen erreichbaren
Lavalink-Dienst mit passenden `LAVALINK_*`-Werten; KI/GIF-Dienste benötigen
ihre jeweiligen API-Keys. Discord- und andere externe Dienste brauchen auch
beim lokalen Hosting Internet. Die EXE richtet keinen eigenen Lavalink-Server
ein und ersetzt keine externen Anbieter.

## Optionales lokales Dashboard

Nicht vorausgewählt. Bei Aktivierung **speichern und Einrichtung erneut
ausführen**: `npm ci` und Dashboard-Build ergänzen. Node.js wird mit einer
fest hinterlegten SHA256-Prüfsumme installiert.
`http://localhost:3000` braucht keine Domain. Discord-OAuth-Client-ID und
Client-Secret angeben und im Developer Portal beide Redirects eintragen:

```
http://localhost:3000/api/auth/callback/discord
http://localhost:3000/api/verify/callback
```

Bot-API (`127.0.0.1:8081`) und Dashboard (`127.0.0.1:3000`) bleiben lokal.
Öffentliche Website-/Verifizierungslinks für andere Nutzer werden dadurch
nicht verfügbar. Der Starter konfiguriert keine Portfreigaben, Domain oder
öffentlichen Tunnel. Vom Starter verwaltete Ports und lokale URLs werden
auch durch den Import alter Railway-Variablen nicht öffentlich umgestellt.

## Build und Prüfungen

Python 3 und ein echter Go-Compiler ab 1.24 sind erforderlich:

```
python desktop/build.py --go go --output artifacts/CloudTIX-PC-Host.exe
cd desktop
go test -count=1 -v ./...
```

Auf Linux `GOOS=windows GOARCH=amd64 CGO_ENABLED=0` setzt das Buildskript
selbst. Quellbundle und EXE werden nicht eingecheckt. Die SHA256-Datei wird
neben der EXE erzeugt. `python -m unittest desktop/test_host.py -v` prüft
Packausschlüsse, read-only Aiven-Abbruch und unter Linux echte Prozessgruppen
einschließlich Kindprozess beim Stoppen/Verbindungsverlust.

Der manuell gestartete GitHub-Actions-Workflow **Windows PC Host** führt
zusätzlich Windows-DPAPI-, Dateisperr- und Konfigurationstests auf einem
Windows-Runner aus und erstellt einen privaten Workflow-Artefakt-Download
(abhängig von den Repository-Zugriffsrechten). Er aktiviert kein WSL und
bestätigt keine vollständige Windows-Erstinstallation oder Discord-Anmeldung.

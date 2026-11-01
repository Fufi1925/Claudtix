# CloudTIX Status auf dem zweiten Infynix-Server

Dieses kleine Paket laeuft getrennt vom Hauptbot. Es benoetigt einen normalen
Python-Server und speichert den Verlauf als lokale Datei im Serververzeichnis.
Keine Aiven-/PostgreSQL-Verbindung und kein externer Datenbankdienst erforderlich.

## Empfohlen: eine Startdatei, Updates direkt aus GitHub

Auf einem bereits eingerichteten zweiten Statusserver nur die vorhandene
`/home/container/start.py` durch `github_start.py` aus diesem Ordner ersetzen
(beim Speichern wieder `start.py` nennen). MAIN FILE bleibt `start.py`.
REQUIREMENTS FILE bleibt `requirements-host-unused.txt`.

Beim Start liest diese einzelne Python-Datei den neuesten Commit des Branches
`kostenlos` aus `Fufi1925/Claudtix`, laedt den vollstaendigen Repository-Stand
und startet daraus direkt `statusbot/status_bot.py`. Befehle, Panels, gemeinsame
Helfer und Custom-Emoji-Dateien kommen aus demselben GitHub-Commit. Es gibt
keine abgespeckte Statusbot-Codekopie. Das Repository ist privat: Im Panel
GITHUB_TOKEN setzen oder in der bestehenden status-config.json einen
Eintrag `"GITHUB_TOKEN": "DEIN_GITHUB_TOKEN"` ergaenzen. Der Token benoetigt
nur Leserechte fuer Fufi1925/Claudtix (Contents: Read-only, Metadata: Read-only).
Er wird ausschliesslich an api.github.com gesendet, bei Weiterleitungen zu
Archivservern entfernt und nicht an den laufenden Bot weitergegeben. Ein
Git-Programm ist weiterhin nicht erforderlich. Den Token nicht in start.py
schreiben oder oeffentlich teilen.

`status-config.json`, `status-data` mit Verlauf und HTTPS-Schluesseln sowie
`.venv-status` bleiben im bisherigen Serververzeichnis. Anforderungen werden
nur bei Aenderungen neu installiert. Die Quellen liegen getrennt unter
`.status-source/releases/<commit>`. Bei unveraendertem Commit wird kein Archiv
erneut heruntergeladen. Ein Neustart prueft immer den neuesten GitHub-Stand;
ein laufender Prozess wird nicht mitten in der Arbeit ausgetauscht.

Falls GitHub gerade nicht erreichbar ist, verwendet der Starter nur einen
zuvor vollstaendig geprueften lokalen Quellstand und meldet dies im Log.
Unvollstaendige Updates, Archive mit unsicheren Pfaden und veraenderte lokale
Quellen werden nicht gestartet. Die vorhandene Konfiguration wird weder aus
GitHub ersetzt noch hochgeladen. Alte Quellversionen bleiben fuer Rueckfragen
und Wiederherstellung erhalten.

Der GitHub-Start aktiviert die normale Emoji-Synchronisation des Statusbots.
Wer sie bewusst deaktivieren moechte, kann in status-config.json
`"CLOUDTIX_EMOJI_SYNC": false` setzen. Bestehende manuelle Abschaltungen bleiben
wirksam. Die optionale Prefix-Funktion, Partner-Server und weitere bisherige
Statusbot-Einstellungen lassen sich in derselben Datei behalten.

Die Meldung ueber eine angeblich fehlende Ueberwachung ohne MAIN_BOT_URL ist
korrigiert: Ohne diese Variable laeuft die Website-Readiness-Pruefung. Fuer die
zusaetzlichen direkten Hauptbot-Statistiken und den Server-Lookup werden weiterhin
die passenden MAIN_BOT_URL/DASHBOARD_API_KEY-Einstellungen benoetigt.

## Alternative: bisheriges Upload-Paket

1. Beim ZWEITEN Server Python 3.11 oder neuer auswaehlen.
2. Das Status-ZIP nach `/home/container` hochladen und dort entpacken.
   `start.py` und der Ordner `statusbot` muessen direkt nebeneinander liegen.
3. Startup: **MAIN FILE = start.py**, **REQUIREMENTS FILE = requirements-host-unused.txt**.
4. Beim vorkonfigurierten Paket: einmal starten, fertig. Der Starter legt
   status-config.json mit der vorbereiteten Serveradresse an.
   Beim allgemeinen Quellpaket ohne Serveradresse stoppt er mit einem Hinweis;
   dann status-config.json im Dateimanager oeffnen.
5. Bei **STATUS_PUBLIC_URL** `https://HOST:PORT` eintragen. HOST und PORT kommen
   vom ZWEITEN Server aus Network/Netzwerk, zum Beispiel
   `https://server.infynix.de:12345`. Die SFTP-Adresse ist hier falsch.
6. Erneut starten. Python-Pakete werden einmalig im Serverordner installiert.
   Kein Bash, Node, Java, FFmpeg, Root oder Paketmanager des Betriebssystems.

PORT wird bevorzugt aus der Panelvariable SERVER_PORT genommen; andernfalls
verwendet der Starter den Port der STATUS_PUBLIC_URL. Falls das Panel einen
anderen internen Listen-Port vorgibt, `PORT` als zusaetzlichen JSON-Wert setzen.

Das persoenliche Installationspaket mit vorbereiteter HTTPS-Verbindung enthaelt
private TLS-Startdateien in `.status-initial-tls`. Es gehoert nur auf deinen
Statusserver und darf nicht oeffentlich weitergegeben werden. Diese Dateien
werden nie ins Git-Repository oder eine oeffentliche Release aufgenommen.
Bestehende Schluessel auf dem Server werden auch mit diesem Paket nicht ersetzt.

## Website verbinden

Nach dem ersten erfolgreichen Start entstehen HTTPS-Dateien unter
`status-data/tls`. In Vercel beim Projekt CloudTIX fuer Production setzen:

- `STATUS_BOT_URL`: dieselbe HTTPS-Adresse wie STATUS_PUBLIC_URL.
- `STATUS_BOT_TLS_CA_CERT`: der VOLLSTAENDIGE Inhalt von `status-data/tls/ca.pem`,
  einschliesslich BEGIN/END CERTIFICATE. Das ist ein oeffentliches Zertifikat.

Anschliessend die Website neu deployen. Der Statusdienst liefert `/status.json`,
`/history.json?hours=720` und `/health` ueber den zugewiesenen HTTPS-Port.
Die Website validiert Hostnamen und Zertifikat gegen genau diese CA; es gibt
keine abgeschaltete TLS-Pruefung. Der Browser kann beim direkten Besuch der
Serveradresse eine Zertifikatsmeldung zeigen: Diese lokale CA wird in Vercel
explizit vertraut, ist aber keine weltweit vorinstallierte Zertifizierungsstelle.
Auf cloudtix.vercel.app wird weiter das normale oeffentliche Zertifikat genutzt.

Nur `ca.pem` uebertragen. `ca-private-key.pem` und `private-key.pem` bleiben
auf dem zweiten Server. Serverzertifikate werden beim Start und waehrend des Betriebs bei Bedarf erneuert,
die CA und damit die Website-Verbindung bleiben erhalten.

## Was ueberwacht wird

Ohne weitere Einstellungen fragt der zweite Server die oeffentliche
Bereitschaftspruefung der Website unter `/api/health?backend=1` ab. Dort werden
Website, Bot-Server, API-Anmeldung und Discord-Bereitschaft getrennt gemeldet.
Dafuer muessen keine Hauptbot-Secrets auf den Statusserver kopiert werden.
Die echten Gesamtstatistiken fuer das Discord-Panel kommen parallel ueber
`/api/status/metrics` der Website. Diese Route liest mit dem vorhandenen
Website-Schluessel ausschliesslich Zahlen vom Hauptbot (`/bot/status-report`).
Nach einem Update deshalb auch den Hauptbot neu starten; aeltere Versionen
liefern uebergangsweise Server-/Nutzerzahlen und Discord-Ping, aber keine
Prozesswerte wie RAM und Laufzeit. Ein Statistikfehler beendet die unabhaengige
Verfuegbarkeitsaufzeichnung nicht.
Ist die Website selbst nicht erreichbar, bleiben die dahinterliegenden
Backend-Zustaende unbekannt; daraus wird kein angeblicher Bot-Ausfall erfunden.

Optional fuer einen direkten, von der Website unabhaengigen Bot-Server-Test:
`MAIN_BOT_URL` auf die HTTPS-Basisadresse des Hauptbots setzen und bei einem
privaten Zertifikat dessen OEFFENTLICHE certificate.pem als MAIN_BOT_CA_FILE
hinterlegen. Sie liegt beim aktuellen Hauptbot unter
`Claudtix-kostenlos/.infynix-https/certificate.pem`. Niemals dessen privaten
Schluessel kopieren. Fuer direkte Botstatistiken ist DASHBOARD_API_KEY optional.

## Server Lookup in Discord

Der Lookup-Button nutzt ebenfalls die bestehende Website-Verbindung. Auf dem
Statusserver sind dafuer weder MAIN_BOT_URL noch DASHBOARD_API_KEY erforderlich.
Die vorhandene start.py aktualisiert den Code beim naechsten Neustart aus GitHub;
es muss keine neue Startdatei hochgeladen werden.

Der Statusbot bestaetigt die tatsaechliche Discord-Nutzer-ID und Zielserver-ID
mit einer zufaelligen, einmalig verwendbaren Anfrage, die nach 30 Sekunden
verfaellt. Die Website holt sie ueber die schon eingerichtete HTTPS-Verbindung
zum Statusserver ab und meldet genau diesen Nutzer beim Hauptbot an. Dort
bleibt die bisherige Pruefung der Serverrechte aktiv. Das Ergebnis wird im
Discord-Dialog nur dem anfragenden Nutzer angezeigt. Ungueltige oder erneut
verwendete Anfragen erhalten keine Serverdaten.

Das benoetigt die bereits eingerichteten Website-Variablen STATUS_BOT_URL,
STATUS_BOT_TLS_CA_CERT, API_BASE_URL, DASHBOARD_API_KEY und INTERNAL_ACTOR_SECRET.
Die beiden Hauptbot-Secrets bleiben auf der Website. Bestehende direkte
Monitoring-Einstellungen auf dem Statusserver bleiben fuer die Ueberwachung
zulaessig, sind aber keine Voraussetzung fuer den Lookup.

## Optional auch Discord-Nachrichten

Fuer die Website-Aufzeichnung wird kein Discord-Token benoetigt. Soll der zweite
Bot zusaetzlich Nachrichten in Discord senden, in status-config.json einen
EIGENEN STATUS_BOT_TOKEN und STATUS_CHANNEL_ID eintragen. Nicht den Token des
Hauptbots verwenden. Der Statusbot braucht im Zielkanal Nachrichten senden,
Links einbetten, Verlauf lesen und fuer Medien Dateien anhaengen. Die automatische
Emoji-Massenuebernahme ist in diesem kleinen Paket deaktiviert; sichere
Unicode-Fallbacks bleiben vorhanden. Die Webueberwachung laeuft weiter, wenn
Discord den Login ablehnt oder kurzzeitig nicht erreichbar ist.

## Verlauf und Neustarts

Alle Aufzeichnungen liegen in `status-data/status_history.db`. Das ist eine
lokale SQLite-Datei; SQLite ist bereits Teil von Python und benoetigt keinen
eigenen Server, keine Zugangsdaten und keine Panel-Datenbank.

Aufbewahrung: standardmaessig 90 Tage. Ein normaler Neustart behaelt den Verlauf.
Das ZIP enthaelt weder `status-data` noch eine echte `status-config.json` und
ueberschreibt diese bei Updates daher nicht. Zum Aktualisieren Statusserver
stoppen, neues Paket entpacken, neu starten. Diesen Ordner und status-config.json
bei Sicherungen mitnehmen. Loeschen/Neuinstallieren des ganzen Servers entfernt
auch die lokalen Dateien, wenn sie nicht vorher gesichert wurden.

Fehlende Tage bleiben grau. Prozente werden aus tatsaechlichen Beobachtungen
berechnet. Der Statusdienst kann keinen Verlauf aus der Zeit vor seinem ersten
Start nachtragen.

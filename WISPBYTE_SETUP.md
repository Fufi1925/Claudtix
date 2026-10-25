# CloudTIX auf Wispbyte vorbereiten

**Branch `kostenlos`, kein Wechsel des laufenden Bots.** Erst die Blocker in
[FREE_HOSTING_LIMITATIONS.md](FREE_HOSTING_LIMITATIONS.md) klären. Die Dateien
sind vorbereitet; ein wirklich kostenloser, vollständiger Produktivbetrieb aller
CloudTIX-Funktionen ist damit nicht zugesagt.

## Im Panel

1. [Wispbyte](https://wispbyte.com/client) öffnen, eigenes Konto verwenden.
   Keine zusätzlichen Gratis-Konten anlegen. Create Server → Free Plan.
2. Python als Runtime wählen. CloudTIX prüft **Python 3.11 oder 3.12**. Die
   Knowledge Base bestätigt Python-Images, aber keine verbindliche Versionsliste.
   Im tatsächlichen Panel prüfen. FFmpeg und libopus müssen vorhanden sein;
   der Launcher stoppt sonst mit einer klaren Meldung, statt Audio abzuschalten.
   Node wird für die vorhandenen JavaScript-Testerfälle benötigt. Fehlt es im
   Python-Image, installiert `--install` einmalig Node 24.22.1 lokal aus dem
   offiziellen, per fest hinterlegtem SHA256 geprüften Linux-Archiv. Kein Root
   oder Imagewechsel nötig; kein zweiter dauerhafter Web-/Bot-Prozess. Bei späteren
   Starts wird die lokale Installation geprüft und wiederverwendet. Vorübergehend
   sind dafür 300 MiB freier Platz erforderlich; danach bleibt nur Node samt Lizenz.
3. Files öffnen. Das bereinigte `CloudTIX-Wispbyte-kostenlos.zip` hochladen und
   entpacken, sodass `hosting/`, `bot/`, `louckup/` im Serverhauptverzeichnis liegen.
   Das ZIP erzeugt lokal `python hosting/wispbyte/package.py`. Keine eigenen
   Datenbankdateien, privaten ENV-Dateien oder Railway-Volumes hineinpacken.
   Wenn das Panel keine Archivextraktion anbietet: einmalig als Startup Command
   `python3 -m zipfile -e CloudTIX-Wispbyte-kostenlos.zip .` ausführen. Danach das
   Kommando wie unten ändern; das ZIP nach erfolgreicher Prüfung entfernen,
   damit es nicht zusätzlich die kleine Disk belegt.
4. Alternativ nur bei tatsächlich vorhandener GitHub-Integration das private Repo
   `Fufi1925/Claudtix`, Branch **`kostenlos`**, verbinden. Private Clone-Anmeldung
   ausschließlich über unterstützte Panel-Felder; kein Token in Git-URLs,
   Startkommando oder Logs. GitHub/Auto-Update ist in der KB erwähnt, aber seine
   Verfügbarkeit im Free-Panel konnte ohne Konto nicht verifiziert werden.
   Sicherer Grundablauf ist deshalb manueller ZIP-Upload. SFTP ist laut KB Premium.
5. Startup → Server Configuration: Werte aus
   [hosting/wispbyte/.env.example](hosting/wispbyte/.env.example) setzen.
   Bestehende Schlüssel, Besitzer-IDs und Aiven-CA erhalten. Die Vorlage enthält
   ausschließlich Platzhalter. Sie ist kein verwendbarer ENV-Block.
   Falls das gewählte Egg nur vordefinierte Variablenfelder anbietet: vollständigen
   eigenen ENV-Block privat als `.env` im Serverhauptverzeichnis speichern. Der
   Launcher liest ausschließlich diese Datei vor dem Speicherzugriff; Panelwerte
   haben Vorrang. `.env` ist vom ZIP/Git ausgeschlossen und darf weder geteilt
   noch öffentlich herunterladbar sein. Der Python-API-Catch-all liefert kein
   Dateiverzeichnis aus. Anweisungen zur Paketinstallation gelten zuerst.
6. Den **zugewiesenen öffentlichen Port** aus dem Panel als `PORT` verwenden.
   Keinen Beispielport ungeprüft übernehmen. API bindet an `0.0.0.0`.
   Öffentlichen **HTTPS-Endpunkt mit gültiger Zertifikatskette** im Panel prüfen.
   Ein öffentlicher TCP-/HTTP-Port allein reicht für Vercel nicht.
   `https://<tatsächlicher-Endpunkt>/health` muss später erreichbar sein.
   Gibt es keinen unterstützten HTTPS-Proxy im Tarif: **hier stoppen**; kein
   unsicherer Tunnel oder kostenloser Fremdproxy wird eingerichtet.
7. `CLOUDTIX_STORAGE_SCOPE` aus dem bisherigen Host übernehmen. Falls dort nur
   Railway-IDs gesetzt waren, den Wert **lokal** berechnen:

   ```python
   import hashlib
   print(hashlib.sha256(b"URSPRUENGLICHE_ENVIRONMENT_ID:URSPRUENGLICHE_HAUPTSERVICE_ID").hexdigest())
   ```

   Nicht die IDs des Statusservices und keine neuen Wispbyte-IDs verwenden.
   Der Launcher entfernt später Railway-Prozessvariablen, nachdem der explizite
   Scope feststeht. Ohne fertigen bestehenden Scope erfolgt kein leerer Import.
8. Startup Command zunächst **`bash hosting/wispbyte/start.sh --install`**.
   Additional Packages/automatische unbeschränkte `pip install -U`-Schritte leer
   lassen beziehungsweise durch das eigene Kommando ersetzen. Der Launcher nutzt
   `.venv-wispbyte`, die geprüften Constraints und vorhandene kompatible Pakete.
   Nach unveränderten Requirements gibt es keinen erneuten Paketdownload.
   Keine Root-/apt-Rechte oder ein besonderes Image werden vorausgesetzt.
9. Danach **`bash hosting/wispbyte/start.sh --check`**: nur Offline-Prüfung,
   keine Discord-Anmeldung oder Datenbankverbindung.
10. **`bash hosting/wispbyte/start.sh --check-storage`** erst mit dem bewusst
    ausgewählten Backend: liest Aiven mit `verify-full`, prüft Hashes und Scope,
    schreibt nur lokale Caches, keine PostgreSQL-Daten. Dies wurde hier nur gegen
    die isolierte Testdatenbank ausgeführt. Es kopiert keine sonstigen Railway-
    Volume-Dateien; deren Abdeckung muss vor dem Umzug geprüft werden.
11. Aktive gespeicherte Custom-Bots blockieren den Umzug vollständig. Sie werden
    weder gelöscht noch stillschweigend deaktiviert. Ein Custom-Bot braucht eine
    weitere erlaubte Hostinginstanz; innerhalb dieses Gratisservers startet der
    Launcher ausschließlich den Hauptbot. Auch den Statusbot hier nicht starten.
12. **Erst nach gesonderter Umschaltfreigabe**, verifiziertem Datenbackup,
    geprüftem HTTPS, passenden Tarifbedingungen und beendetem alten Bot:
    `CLOUDTIX_CUTOVER_APPROVED=1`; Startup Command
    **`bash hosting/wispbyte/start.sh --start`**. Der bestehende verifizierte
    Aiven-Prestartbackup bleibt Pflicht. Bot und eingebettete API laufen als ein
    Python-Dienst; weder Next.js noch nginx werden gestartet.
13. Logs prüfen: Pakete bereit, Speicher ausschließlich lesend geprüft,
    Sicherung verifiziert, Bot/Gateway bereit. Keine ENV-Blöcke in Supportlogs
    kopieren. `/health` ist öffentlich und zeigt Botbereitschaft; `/api/v1/health`
    benötigt den serverseitigen Bearer-Key. Fehlender/falscher Key darf keine
    privaten Daten liefern. Im Dashboard anschließend Rechte und Einstellungen
    prüfen, bevor echte Nutzer umziehen.

## Updates, Stop und Fehler

- Bei Wispbyte laut aktueller Startseite spätestens alle **14 Tage** anmelden.
  Die Getting-Started-KB nennt abweichend einen Monat; vorsichtshalber die kürzere
  Frist und die konkrete Panelanzeige beachten. Kein automatischer Keepalive zur
  Umgehung dieser Regel.
- Stop/SIGTERM/SIGINT wird an die Prozessgruppe weitergegeben; nach 15 Sekunden
  folgt nötigenfalls SIGKILL. Der Launcher führt keinen eigenen Neustartloop aus.
  Bei einem Fehler erst Ursache beheben; Panel-Restartregeln nicht als Erfolg
  missverstehen.
- Updates: Bot kontrolliert stoppen, nur neues Quell-ZIP entpacken, `data/` und
  `.venv-wispbyte/` erhalten. `--install`, `--check`, freigegebenen Start wiederholen.
  Auto-Pull nur bei bestätigter Panelunterstützung und ausdrücklich aktivierter
  Branchzuordnung; nicht `main` oder Backup-Branches auswählen.
- Falscher Scope/CA/Passwort: Start bleibt geschlossen. Keine leere lokale DB
  als Ersatz anlegen und keine Datenbank zurücksetzen.
- Kein FFmpeg/libopus oder keine passende Python-Version: Imageauswahl/Support
  klären. Das Paket lädt keine ungeprüften nativen Binärdateien herunter.
- 1-GB-Disk/OOM/CPU-Limit: Ressourcenbericht und tatsächliche Panelwerte prüfen.
  Vorhandene Features bleiben erhalten; Kapazitätsmangel ist ein Hostingblocker.
  Der Tester-Selbsttest benötigt zusätzlich die Node-Laufzeit für JS-Prüfungen;
   das reine Python-Image garantiert diese nicht. Auch dann stoppt der Preflight,
   statt den Tester unbemerkt unvollständig auszuliefern.

Quellen, geprüft am 24.10.2026:
[Getting Started](https://wispbyte.com/kb/getting-started),
[Startup Settings](https://wispbyte.com/kb/startup-settings),
[Server Management](https://wispbyte.com/kb/server-management),
[One Bot](https://wispbyte.com/kb/one-bot-per-server),
[Startseite und Free-Ressourcen](https://wispbyte.com/).

## Installation meldet ENOSPC trotz freier Server-Disk

`[Errno 28] No space left on device` benennt nicht das betroffene Dateisystem.
Auch ein separat begrenztes `/tmp`, ein kurzfristiger Platzbedarf oder eine
Panelquota kann betroffen sein. Die aktuelle Version legt pips Download-,
Entpack- und Builddateien über TMPDIR/TMP/TEMP in einem eigenen temporären
Server-Unterordner ab und räumt ihn nach Erfolg oder regulärem Fehler auf.
Kein permanenter pip-Cache, keine automatische Löschung bestehender Daten.

Vor einem erneuten Versuch die Wispbyte-Neustartschleife mit **Stop** beenden,
auf der GitHub-Seite Branch `kostenlos` **Pull**, danach das bisherige
`bash hosting/wispbyte/start.sh --install` erneut starten. Bei Fehler die
`[Speicher]`-Zeile und die letzten pip-Fehler prüfen. Dateisystemfreiplatz und
Providerquote können abweichen. 1 GiB bleibt ein knappes, nicht garantiert
ausreichendes Gesamtbudget. Der Installer steuert Wispbytes Restartpolicy nicht;
keine künstliche Warteschleife wird zum Umgehen des Panels gestartet.

Nach erfolgreichem Installieren darf `--check` nicht mit ModuleNotFoundError
enden, nur weil das Image-Python keine Botpakete enthält: der aktuelle Launcher
betritt zuerst .venv-wispbyte. Bei diesem alten Fehler auf Branch kostenlos
Pull ausführen und das bestehende --check-Kommando wiederholen; keine Secrets
ändern und keine erfolgreiche Paketinstallation dafür löschen.

Ein Onlinebanner allein reicht nach dem Start nicht: Hauptfunktionen dürfen
nicht gleichzeitig mit LockNotAvailable/lock timeout ausgefallen sein. Die
aktuelle Wispbyte-Version trennt API-Schema-/Preloadphase und Botinitialisierung
und bricht bei einem fehlgeschlagenen Hauptpaket ab. Bei Sperrfehlern außerdem
prüfen, ob auf PC/Railway eine zweite Instanz denselben Bestand bearbeitet.
Keine DB-Locks umgehen, Datenbanken löschen oder ältere Datenbackups einspielen.

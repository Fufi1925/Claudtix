# Bestehenden musl-Python-Server starten

Der Anbieter startet Python mit einem auf 16 Zeichen begrenzten MAIN FILE.
Das aktuelle Basisimage hat musl statt glibc und enthält kein Bash. Ein
GNU-Node-Archiv kann dort mit FileNotFoundError abbrechen, obwohl die Datei
existiert: ihr dynamischer ELF-Loader ist im Basisimage nicht vorhanden.

Der Starter aus einem veröffentlichten `infynix-native-*`-Release heißt
`start.py` und liegt direkt unter `/home/container/start.py`. Der bestehende
Projektordner bleibt daneben; seine `.env` und der ursprüngliche
`CLOUDTIX_STORAGE_SCOPE` werden nicht ersetzt. MAIN FILE ist `start.py`,
REQUIREMENTS FILE ist ein nicht vorhandener Name wie
`requirements-host-unused.txt`, Docker Image bleibt Python 3.11.

Im Benutzerverzeichnis wird eine SHA256-geprüfte native Laufzeit eingerichtet.
Sie enthält Node 24.22.1, FFmpeg, FFprobe, Opus, deren Bibliotheken und echte
Linker-/Objdump-Werkzeuge für Pythons vorhandene Bibliothekserkennung.
Die Programme laufen über den eigenen musl-Loader; der Host benötigt keine
apt/apk-Installation. Es werden keine Features oder Sicherheitsprüfungen
abgeschaltet. Die Node-Einstiegshilfe nutzt das vorhandene Prüfsummenprotokoll
des CloudTIX-Launchers. Ein vorheriger anderer Node-Cache wird erhalten.
Nach unveränderten Starts werden die nativen Downloads wiederverwendet.

Vor dem ersten Produktivstart den alten Bot stoppen, PORT auf die neue
Zuteilung setzen und die vorhandenen Secrets übernehmen. Die Website bleibt
auf Vercel; ihr API_BASE_URL benötigt danach den tatsächlichen öffentlichen
HTTPS-Endpunkt des neuen Servers. Ein TCP-Port ist keine HTTPS-Zusage.

Das native Paket wird in einem isolierten Docker-Build aus dem gepinnten
Alpine-Image und dessen signierten Paketquellen gebaut. Root-Rechte benötigt
nur der isolierte Builder, nicht der gemietete Server. Das Archiv enthält
keine Produktionsquellen, ENV, Tokens oder Datenbanken. Im Release stehen
Prüfsummen und Paketprovenienz. Es werden ausschließlich reguläre Dateien
und Verzeichnisse ins private Laufzeitverzeichnis entpackt.

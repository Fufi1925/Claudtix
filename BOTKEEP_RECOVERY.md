# CloudTIX nach gelöschten Botkeep-Dateien wiederherstellen

Der Code liegt auf `kostenlos`; der Botkeep-Dateibestand kann aus einem
verifizierten Vollpaket neu aufgebaut werden. Die bestehende Website bleibt auf
Vercel. Die ursprünglichen Secrets sind laut Nutzer weiterhin in Botkeeps
Environment gespeichert. Den bisherigen Storage-Scope und die bisherigen
Verschlüsselungsschlüssel weiterverwenden.

## Einmaliger Einstieg in ein leeres Serververzeichnis

Das GitHub-Release `botkeep-recovery-<Commitkurznummer>` enthält das vollständige
Quellpaket, den Wiederhersteller `restore.py`, Prüfsummen und
`Startbefehl.txt`. Den Inhalt dieser Textdatei als Startbefehl des bestehenden
Python-Servers einsetzen. Der Wiederhersteller verwendet nur Python-Standardbibliothek. Der kurze
Einstiegsbefehl benötigt zusätzlich curl, sha256sum und grep; keine vorher
vorhandene main.py oder virtuelle Umgebung.

Der Einstieg ist auf 255 Zeichen begrenzt und enthält keine Anführungszeichen.
So bleibt er auch in einer zitierten Startvariablen syntaktisch unverändert.
Die tatsächliche Botkeep-Feldgrenze ist damit nicht behauptet. Der Einstieg
prüft die SHA256 der kleinen Startdatei; diese prüft wiederum den Wiederhersteller. Dieser lädt das Vollpaket
über HTTPS, prüft dessen fest vorgegebene SHA256 und das Quellenmanifest und
stellt die Dateien zunächst in einem temporären Verzeichnis bereit. Erst nach
vollständiger Prüfung werden die Quelldateien übernommen. Traversalpfade,
Archiv-Symlinks, bestehende Ziel-Symlinks und Laufzeitdatenpfade werden abgewiesen.

Nach erfolgreichem Entpacken werden ZIP und Staging entfernt. Danach läuft der
vorhandene Installer mit `--install`; bei Erfolg übernimmt der bisherige
`--start`-Launcher den Prozess. Ein fehlgeschlagener Installer startet keinen
unvollständigen Bot. Es gibt keine dauerhafte zusätzliche Downloader-Schleife.

## Neustarts und Daten

Die kleine Startdatei wird beim Start über HTTPS geladen und vor Ausführung
geprüft. Der große Quellendownload und der Wiederhersteller bleiben gecacht.

Ein lokaler Marker merkt sich Paketidentität und Dateiliste. Sind alle Dateien
vorhanden, wird das Vollpaket nicht nochmals heruntergeladen. Fehlt eine Datei,
wird die verifizierte Wiederherstellung wiederholt. Der vorhandene Installer
verwendet seinen Dependency-Fingerprint. Der Starter ersetzt seinen Prozess
beim Übergang zum normalen Botstart.

Das Paket enthält keine produktive `.env`, Datenbanken oder privaten Uploads.
Vorhandene Environment-Dateien und Laufzeitdaten werden nicht gelöscht. Die
Wiederaufnahme des Aiven-Speichers erfolgt ausschließlich durch den vorhandenen
Launcher mit dem bisherigen `CLOUDTIX_STORAGE_SCOPE`. Ausschließlich lokal
verlorene Dateien benötigen eine vorhandene Sicherung. Ein Codepaket ist keine
Sicherung privater Uploads oder externer Datenbanken.

Öffentliche Quellen zum Betriebsweg:

- https://botkeep.cloud/docs/python — Python-Start und Environment-Verwaltung
- https://botkeep.cloud/docs/zip — Quellpakete und Archivstruktur
- https://botkeep.cloud/docs/github — Revisionen und optionale Aktualisierung

## Lokale Prüfung

`python hosting/tests/test_botkeep_restore.py` prüft eine leere Installation,
Cache-Wiederverwendung, Reparatur nach Teillöschung, erhaltene ENV/Daten,
Prüfsummenfehler, falsche Manifeste, verbotene Pfade/Symlinks, Größenlimit,
Ursprungs-/Redirectprüfung und Installieren vor Starten. Eine fehlgeschlagene
Installation darf den Botstart nicht erreichen.

Die vollständige Paketprüfung und der lokale Start mit simuliertem Discord und
TLS-PostgreSQL sind getrennt vom produktiven Botkeep-Rollout zu betrachten.
Die ersten lokalen SFTP-Versuche scheiterten vor der Anmeldung; es erfolgte kein
SFTP-Upload. Das hier beschriebene Verfahren verwendet normalen HTTPS-Quellbezug
im bestehenden Hostingprozess und ändert keine Netzwerk-, Tarif- oder CPU-Grenzen.

## Veröffentlichung

Der Workflow `Botkeep recovery release` läuft bei passenden Änderungen auf
`kostenlos` mit einem normalen öffentlichen Ubuntu-Runner. Er liest genau den
auslösenden Commit, prüft den Wiederhersteller, baut das vollständige Paket und
veröffentlicht mit dem kurzlebigen Repository-Token ausschließlich die
Releaseartefakte dieses Repositorys. Keine Botkeep-Secrets werden an den Build
übertragen. Der Token ist nur im Veröffentlichungsschritt als Umgebungsvariable
verfügbar. Ein bereits öffentliches Release wird nicht überschrieben.

Vor dem Freischalten werden die hochgeladenen Dateien erneut heruntergeladen
und mit SHA256SUMS.txt verglichen. Der lokale Anhang-Upload scheiterte trotz
funktionierendem Code-Push mit HTTP 401; der Build verwendet deshalb die
normale GitHub-eigene Release-Veröffentlichung. Das zunächst angelegte leere
lokale Entwurfsrelease zählt nicht als veröffentlichte Wiederherstellung.

## Anführungszeichen im Panel

Ein Nutzerprotokoll zeigt in `.botkeep/launch.sh` vor dem Pythonstart den Fehler
`Unterminated quoted string`. Die genaue Panel-Einbettung ist nicht zugänglich;
der bisherige lange Python-String ist dafür zu empfindlich. Der neue kurze
Befehl vermeidet Shell-Anführungszeichen vollständig und bleibt unter 255
Zeichen. Tests führen ihn direkt und innerhalb einfach/doppelt zitierter
Startvariablen aus. Falsche SHA256, ein fehlgeschlagener Download oder ein
verknüpfter Starterpfad erreichen keinen Pythonstart.

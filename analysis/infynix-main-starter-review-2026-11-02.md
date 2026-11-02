# Tatsächliche Startdatei des Hauptbots geprüft

Die vom Nutzer hochgeladene `start (22).py` wurde ausschließlich als Quelltext
und eingebettetes ZIP untersucht, nicht ausgeführt. Dateigröße: 948471 Bytes;
SHA-256: `4dca8b874f880d0419aa4afcf263bd45ff3a38e53f628e7dcd5afbde017ca639`.

Das eingebettete Update ist fest auf `1bbbb74fa15db24ecfca6022ac7e1847c0d49b07`
gelegt. Seine Prüfsumme stimmt, und alle 140 enthaltenen Quelldateien stimmen
mit diesem Git-Commit überein. `cpu_apply_update()` verwendet einen festen
Release-Pfad, SHA-256 und eingebettete Bytes. Anschließend wird der lokale
Wispbyte-Bootstrap gestartet. Dieser Ablauf enthält keinen Abruf des neuesten
GitHub-Branches. Die vorherige Aussage, ein unveränderter Neustart lade bereits
die neuesten Befehlsänderungen, trifft auf diese konkrete Datei nicht zu.

Die letzten Bot-Änderungen aus `7798539f`/`dce20ee8` fehlen in dem bisherigen
Quellpaket. Der Paketbau und der passende sichere Updater wurden deshalb um
43 erforderliche Laufzeitdateien erweitert, darunter Help, Stats, Status,
Verify, die tatsächliche Cog-Registrierung, entfernte Hilfsplatzhalter, die
gemeinsamen Befehlsmetadaten und Link-Migration. Das neue vollständige Paket
enthält 183 Dateien. Der tatsächlich hochgeladene bisherige Commit und die
bereits aktualisierten Quellstände sind als bekannte Ausgangshashes zugelassen.

Die Ersatzdatei ist ein eigenständiger, fest geprüfter Update-Starter. Sie trägt
das Quellupdate direkt in sich, benötigt dafür keinen anonymen Zugriff auf das
private Repository und kein neues GitHub-Secret. Es wird kein automatischer
Abruf künftiger GitHub-Commits behauptet. Die bestehende musl-Laufzeit samt
Node-/FFmpeg-/Opus-Prüfsumme bleibt unverändert. Die allgemeine Datei enthält
keine persönlichen Schlüssel und keine neue TLS-Identität. Bestehende private
Host-Konfigurationen werden über die bisherigen geprüften Hooks übernommen.

Tatsächlich geprüft: vier neue Paket-/Update-Tests bestanden, einschließlich
vollständiger Abdeckung aller Laufzeitänderungen seit dem alten Starter,
Update vom exakten alten Quellstand ohne Quelldownload, wiederholtem Anwenden,
Kompilierung der enthaltenen Python-Dateien, Sicherung geänderter Quellen,
Erhalt von ENV/Datenbanken/privater Schlüsselregistrierung/TLS-Dateien/Musik-
Freigaben und Ablehnung unbekannter Quellen vor jeglicher Schreiboperation.
Zusätzlich zwei bestehende vollständige Starter-/Identitätstests und elf
Native-/TLS-Tests bestanden, insgesamt 17. Ein echter Login oder Neustart des
Infynix-Bots wurde nicht ausgeführt. `git diff --check` ohne Befund.

Benutzung: Die bisherige `/home/container/start.py` durch die neue `start.py`
ersetzen; `MAIN_FILE` bleibt `start.py`. Nur den Hauptbot neu starten. Der
Statusbot ist von dieser Datei nicht betroffen. Website-/Discord-Designs wurden
hier nicht verändert, daher keine zusätzlichen UI-Vergleichsbilder.

PC-Host v7 behebt den Installationsabbruch **npm: Class extends value undefined is not a constructor or null**.

1. Alte EXE ueber **Starter beenden** schliessen.
2. **CloudTIX-PC-Host-v7.exe** herunterladen und oeffnen.
3. Den gespeicherten ENV-Block verwenden und starten. Die Node-/npm-Reparatur laeuft automatisch.

Secrets und Serverdaten bleiben erhalten. Nichts an der WSL-Distribution oder dem Datenbestand loeschen. Der PC und Internet muessen laufen. Vor einem spaeteren Railway-Start den PC-Bot stoppen.

Die Ursache wurde mit den offiziellen Node-22-/24-Archiven reproduziert: alte npm-Dateien blieben nach dem Update liegen. v7 installiert in einem getrennten Ordner, prueft auch den npm-Install-Befehl und ersetzt die alte Runtime erst nach erfolgreicher Pruefung. Fehler beim Download, Hash, npm und Ordnerwechsel sind durch Regressionstests abgesichert. Der Veroeffentlichungsworkflow setzt erfolgreiche Linux-Installer- und native Windows-Tests voraus. Details und Grenzen stehen im Pruefstatus.

Privates Repository: bei GitHub mit berechtigtem Konto anmelden. Keine Zugangsdaten im Download. Kein echter Discord-Login oder produktiver DB-Zugriff in den Tests; kein vollstaendiger BIOS-/WSL-/Neustarttest auf dem Ziel-PC. Bestehende Drittanbieter-Sicherheitswarnungen bleiben offen.

```diff
- Node-Updates mischten alte und neue npm-Dateien und konnten den Start abbrechen.
+ PC-Host v7 ersetzt die Node-Runtime sauber und prueft npm vor dem Start.
+ Gespeicherte Secrets und Serverdaten bleiben erhalten.
```

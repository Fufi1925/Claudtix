Aktueller CloudTIX-Bot fuer Windows 10/11 x64, Quellstand `6982974e77faf9c674b6059bf3a09c1b21938768`.

1. Alte EXE ueber **Starter beenden** schliessen.
2. **CloudTIX-PC-Host-v6.exe** unten herunterladen und oeffnen. Alternativ die ZIP vollstaendig entpacken.
3. **Gespeicherten ENV verwenden & starten** oder einmal den gesamten ENV-Block importieren und **ENV uebernehmen & Bot starten** druecken.

Bestehende verschluesselte Einstellungen und Aiven-Daten bleiben erhalten. Keine eigene Domain noetig, Bot-only ist Standard. Der PC und Internet muessen laufen. Den PC-Bot stoppen, bevor derselbe Bot wieder auf Railway startet.

Der Windows-Build und 23 native Go-Tests sind [erfolgreich](https://github.com/Fufi1925/Claudtix/actions/runs/40122046287), darunter DPAPI und Instanzsperre; 3 optionale Faelle uebersprungen. Der echte WSL-MSI-Test wurde nicht ausgefuehrt. Ein kompletter Erstinstallations-/Neustartablauf auf deinem PC ist damit nicht bestaetigt. Lokal bestanden alle 197 Bot-Testprogramme, 115 Dashboard-Tests, 20 Host-/Runtime-Tests plus 16 Untertests und die Browserpruefung des ENV-Imports. Keine produktiven Secrets in den Testlaeufen.

Node 24.22.1 LTS und gepruefte Python-Paketversionen. SHA256 der EXE: `bcbed11f54bf3fd7bbf39ff7ffdc7d5f93f2d2a3b7dbc8d7bb767198e21d1d4a`.

Privates Repository: zum Herunterladen mit deinem berechtigten GitHub-Konto anmelden. Das Paket enthaelt privaten Quellcode, keine Zugangsdaten. Bestehende GitHub-Dependency-Sicherheitswarnungen bleiben offen; Details im Pruefstatus.

```diff
- Der PC-Starter enthielt den bisherigen Bot-Stand und aeltere Paketvorgaben.
+ PC-Host v6 liefert den aktuellen optimierten Bot mit geprueften Paketversionen.
+ Vollstaendiger ENV-Import und gespeicherte verschluesselte Einstellungen bleiben erhalten.
```

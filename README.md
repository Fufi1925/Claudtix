# CloudTIX PC Host v5 – Windows-Download

Dieser Branch enthält ausschließlich die fertigen Download-Dateien. Die Quellcode-Branches und der produktive Bot bleiben unverändert.

- [EXE herunterladen](https://github.com/Fufi1925/Claudtix/raw/refs/heads/downloads/pc-host-v5/CloudTIX-PC-Host-v5.exe)
- [ZIP herunterladen](https://github.com/Fufi1925/Claudtix/raw/refs/heads/downloads/pc-host-v5/CloudTIX-PC-Host-v5-Windows-x64.zip)

Das Repository ist privat: Bei GitHub mit einem berechtigten Konto anmelden. Alten Starter vollständig schließen. ZIP bei Verwendung erst entpacken, dann die EXE starten. Vorhandene Konfiguration verwenden oder vollständigen ENV-Block importieren. Vorhandene Daten und WSL-Distribution nicht löschen.

Binärdatei lokal aus Commit 5de0642ebc1c erstellt. Version 5 ergänzt sichere Speicherdiagnosen für Aiven-Verbindungs-, DNS-, Anmelde-, Zertifikats- und lokale Speicherfehler. Das Paket enthält keine echten Secrets oder Live-Datenbanken.

Prüfungen: neun Python-Hosttests, Go-Tests, go vet, Quellpaketfilter und SHA256 erfolgreich. Windows-x64-Build unter Linux erstellt; erfolgreicher Start mit den echten Secrets auf dem Ziel-PC noch nicht bestätigt.

## Anmeldung scheitert trotz aktueller URI?

[Separaten Aiven-Verbindungstest herunterladen](https://github.com/Fufi1925/Claudtix/raw/refs/heads/downloads/pc-host-v5/CloudTIX-Aiven-Pruefung.zip).

ZIP vollständig entpacken und `CloudTIX-Aiven-Pruefung.cmd` unter demselben Windows-Konto öffnen. Der Test liest nur die gespeicherte DPAPI-Konfiguration und prüft die direkte PostgreSQL-Anmeldung mit TLS und einer schreibgeschützten SELECT-1-Abfrage. Er startet keinen Bot. Angezeigten Server und Datenbanknutzer mit Aiven vergleichen; für die Diagnose nur die Zeilen `[Ziel]` und `[Pruefung]` weitergeben. Keine Passwörter, vollständigen URIs oder ENV-Blöcke teilen.

Diagnose-Quellstand: lokaler Commit 1a8311e6. Zwölf Python-Hosttests einschließlich eingebettetem Prüfcode, gesamte Go-Suite und go vet unter Linux erfolgreich. Die neue Regression prüft die aktualisierte URI bis Speicherung und Start einschließlich kodierter Sonderzeichen. PowerShell/DPAPI/WSL auf dem Ziel-PC wurde hier nicht ausgeführt. Ein Live-Authentifizierungsfehler wird nicht als behoben behauptet. Die bestehende v5-EXE bleibt unverändert.

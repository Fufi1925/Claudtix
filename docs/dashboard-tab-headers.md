# Hauptaktionen im Dashboard

Jeder Server-Tab hat einen eigenen Titel und eine kurze Erklärung. Rechts steht
eine passende Hauptaktion. Auf schmalen Bildschirmen steht dieselbe Aktion in
voller Breite unter dem Text. Die schwarzen Flächen und die im Konto gewählte
Akzentfarbe bleiben erhalten.

## Beispiele

| Bereich | Hauptaktion |
| --- | --- |
| Deine Server | CloudTIX hinzufügen |
| Server-Übersicht | Server-Einstellungen öffnen |
| Design | Alles speichern |
| Eigene Nachricht | Nachricht senden |
| Begrüßung, Logging, Rollen und weitere Einstellungen | Änderungen speichern |
| Backups | Backup erstellen; in den anderen Bereichen den Status aktualisieren |
| Gewinnspiele | Gewinnspiel erstellen |
| Custom Commands | Command erstellen |
| Auto-Reaktionen | Reaktion hinzufügen |
| Sticky-Nachricht | Festpinnen |
| Community-Vorlagen | Vorlage hochladen |
| Vorlage hochladen | Server einlesen, anschließend Vorlage veröffentlichen |
| User Pull | Autorisierten Pull starten |
| Hilfe | Discord-Support |
| Admin: Mitglieder | Gewählte Moderationsaktion ausführen |
| Admin: Kanäle | Textkanal anlegen |
| Admin: Scans | Admin-Rollen prüfen |
| Admin: Coins | Coins gutschreiben |
| Admin: Bot Ban | Sperren und bereinigen |
| Admin: Lookup | Discord-ID nachschlagen |
| Admin: Listen und Berichte | Jeweilige Liste aktualisieren oder Bericht exportieren |

## Umsetzung

- `DashboardTabFrame` stellt den Kopfbereich bereit.
- `DashboardPrimaryAction` registriert ausdrücklich den vorhandenen Button
  einer Funktion. Die Aktion nutzt dessen Handler, Berechtigungen, Ladezustand
  und Validierung. Es werden keine Buttons per DOM-Suche gesucht oder angeklickt.
- Bei langen Editoren bleibt die gleiche Aktion zusätzlich direkt am Formular
  erreichbar (`keepInline`). Im Kopfbereich erscheint genau ein Hauptbutton.
  Andere vorhandene Aktionen bleiben an ihrem ursprünglichen Platz erreichbar.
- `StickySaveBar` stellt dieselbe Speicheraktion auch oben bereit. Ohne
  Änderungen ist sie deaktiviert; eine fehlende Pflichtangabe sperrt beide
  Speicherbuttons. Die Leiste mit Verwerfen und Speichern bleibt unten erhalten.
  Sobald Änderungen vorliegen, hat das Speichern im Kopfbereich Vorrang.
- Die globale Admin-Speicherleiste beansprucht nur im System-Tab den Kopfbereich.
  Dadurch zeigen andere Tabs ihre eigene Aktion.
- Aus dem Formular versetzte Submit-Buttons bleiben über das `form`-Attribut
  mit ihrem Formular verbunden. Die native Pflichtfeldprüfung bleibt aktiv.
- Die Registrierung wird beim Wechsel einer Route oder eines Admin-Tabs
  entfernt. Datenbezogene Detailseiten behalten ihre eigenen Profilköpfe.

## Prüfung

Produktionsbuild und TypeScript-Prüfung aus dem Dashboard-Projekt durchführen.
Browserprüfungen mit echten Konten oder Aktionen auf Discord sind damit nicht
abgedeckt.

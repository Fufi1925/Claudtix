# Claudex-Auslieferung · 2. November 2026

- Branch: `kostenlos`; der Branch `main` wurde nicht verändert.
- Dashboard: Vercel-Deployment `dpl_8YSfn1vTz1Jw3aD5NY5CZhPNoDwq`, gebaut aus `2e25a4db59131bd3a13c747e239045ae74e78f2a`, Status READY und nach Produktion befördert. Die spätere Absicherung `57a5b8f2` verändert nur Hauptbot, Tests und Berichte; die Dashboard-Dateien sind identisch.
- Öffentliche URL: https://cloudtix.vercel.app — Startseite HTTP 200; nicht angemeldete Zugriffe auf den KI-Chat führen zum Login; die private Claudex-API verweigert nicht angemeldete Anfragen mit HTTP 401.
- Hauptbot: Die neu erzeugte, versionsgebundene `start.py` muss auf dem Infynix-Hauptserver die bisherige Startdatei ersetzen. Anschließend neu starten. Mit einem alten eingebetteten Starter reicht ein Neustart allein nicht aus. Die Oberfläche benötigt die neue Hauptbot-API.
- Das Update wurde mit 191 Laufzeitdateien offline gegen den bisherigen Stand `70260e2e` geprüft, zweimal angewendet und mit synthetischer privater Konfiguration und Daten geprüft; beides blieb unverändert. Der endgültige Starter trägt den Commit dieses Auslieferungsstands.
- Neue Pflicht-Secrets werden nicht eingeführt. Claudex nutzt den vorhandenen Text-KI-Zugang. Die neue Einrichtung bestätigt die Slowmode-/Kanal-Löschregel ausdrücklich; bestehende Kanäle werden nicht automatisch dafür aktiviert.

47 Tests erfolgreich (24 Claudex, 19 Dashboard/Sicherheit, 4 Starter-Paket). TypeScript, Produktionsbuild, Desktop-Vergleiche und Browser-Abläufe erfolgreich. Kein angemeldeter produktiver KI-Chat wurde getestet, solange der Hauptbot noch nicht mit der neuen Startdatei gestartet wurde. Es wurden für die Prüfung keine produktiven Kanäle gelöscht oder DMs/Modellanfragen versendet.

PC-Galerie und ZIP: [Review-Ordner](../../reviews/claudex-2026-11-02/). Die Galerie ist eigenständig lesbar; alle dargestellten Inhalte sind Testdaten.

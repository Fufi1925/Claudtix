PC-Host v8 startet jetzt **Discord-Bot und Website gemeinsam**.

1. Alten Starter beenden und **CloudTIX-PC-Host-v8.exe** herunterladen und oeffnen.
2. Den gespeicherten vollstaendigen ENV-Block verwenden. Die passende OAuth-Client-ID und das Client-Secret muessen enthalten sein.
3. Im Discord Developer Portal unter **OAuth2 -> Redirects** zusaetzlich `http://localhost:3000/api/auth/callback/discord` erlauben.
4. Starten. Die Website wird erstmals installiert und als Produktionsbuild erstellt; das kann mehrere Minuten dauern. Danach **Website oeffnen** oder **http://localhost:3000** aufrufen.

Die Oberflaeche zeigt den Website-Status getrennt vom Discord-Bot. Stoppen/Beenden beendet beide Prozesse. Website und Bot-API binden lokal; kein oeffentlicher Tunnel und keine eigene Domain erforderlich. Andere PCs koennen diese localhost-Adresse nicht erreichen. Die vorhandenen Secrets, Verschluesselungsschluessel und Serverdaten bleiben erhalten. Den PC-Bot stoppen, bevor Railway wieder mit demselben Token startet.

Der Build prueft den Node-/npm-Reparaturpfad aus v7 weiterhin. Die Veroeffentlichung setzt ausserdem einen vollstaendigen Next.js-Produktionsbuild und Smoke-Tests der tatsaechlichen Website mit synthetischer Bot-API voraus: Homepage/Assets, lokale OAuth-Weiterleitung, CSRF/State, private API und Dashboard-Zugriffsschutz. Keine Umgehung der Anmeldung. Ein echter Discord-Login und die WSL-Erstinstallation auf dem Ziel-PC sind nicht bestaetigt. Vorhandene Drittanbieter-Sicherheitswarnungen bleiben offen.

```diff
- Der PC-Starter startete bisher nur den Discord-Bot.
+ PC-Host v8 installiert und startet Bot und Website gemeinsam.
+ Die Website ist unter http://localhost:3000 mit Status und Oeffnen-Button erreichbar.
+ Gespeicherte Einstellungen und bestehende Zugriffspruefungen bleiben erhalten.
```

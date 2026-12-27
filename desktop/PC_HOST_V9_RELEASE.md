# CloudTIX PC-Host v9

Startet Bot und Dashboard auf einem Windows-PC unter **http://localhost:3000**.

## Neu in dieser Version

Nach einem erfolgreichen Website-Build bricht die Einrichtung nicht mehr mit „Die Installation wurde noch nicht vollständig bestätigt“ ab. Die Dateirechte werden automatisch repariert.

## Aktualisieren

1. Den alten Starter über **Starter beenden** vollständig schließen.
2. **CloudTIX-PC-Host-v9.exe** herunterladen und öffnen.
3. Den gespeicherten ENV-Block verwenden und starten.

WSL, Serverdaten und gespeicherte Zugangsdaten dabei nicht löschen.

## Hinweise

- Starte nie den PC-Host und den Bot auf Infynix gleichzeitig mit demselben Token.
- Geprüft wurde ohne echten Discord-Login und ohne Zugriff auf Produktionsdaten.

```diff
- Eine gesperrte Statusdatei verhinderte die Abschlussprüfung nach dem Website-Build
- Der Starter zeigte dazu keine genaue Meldung
+ Die Leserechte der Statusdatei werden automatisch repariert
+ Fehler der Abschlussprüfung erscheinen verständlich im Protokoll
```

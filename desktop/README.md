<p align="center"><img src="../docs/assets/banner/desktop.svg" alt="PC-Host" width="100%"></p>

# PC-Host

Der PC-Host startet Bot und Dashboard auf einem Windows-PC, ohne Domain und ohne öffentlichen Zugriff. Er eignet sich zum Testen oder als Notlösung. Der normale Betrieb läuft auf [Infynix](../docs/betrieb/bot-infynix.md).

> [!CAUTION]
> Starte nie den PC-Host und den Bot auf Infynix gleichzeitig mit demselben Token.

## Voraussetzungen

Windows 10 oder 11 (64 Bit), eingeschaltete Virtualisierung im BIOS, Internet und einige Gigabyte Speicher. Die erste Einrichtung dauert etwa 10 bis 30 Minuten.

## Starten

1. `CloudTIX-PC-Host-v9.exe` aus dem [Release](https://github.com/Fufi1925/Claudtix/releases/tag/pc-host-v9) laden und öffnen.
2. Die vollständige `.env` einfügen.
3. **ENV übernehmen & alles starten** drücken.
4. Fragt Windows nach der Einrichtung von WSL, zustimmen.
5. Warten, bis die Discord-Verbindung angezeigt wird. Das Dashboard liegt dann unter `http://localhost:3000`.

Trage in Discord vorher den Redirect `http://localhost:3000/api/auth/callback/discord` ein. Der PC darf nicht in den Schlafmodus wechseln.

## Daten

Für den gemeinsamen Datenbestand müssen PC-Host und Infynix-Bot dieselbe Enzonic-Datenbank und dieselbe Kennung (`CLOUDTIX_STORAGE_SCOPE`) verwenden. Findet er mehrere Bestände, fragt er nach, statt zu raten. Bei einer neuen Installation ohne PostgreSQL beginnt er mit leeren lokalen Daten.

Die `.env` wird unter Windows verschlüsselt gespeichert. Lösche `%LOCALAPPDATA%\CloudTIX-PC-Host` nicht.

## Wenn etwas nicht klappt

Die Fehlercodes mit `AIVEN_` gelten auch für die Verbindung zu Enzonic.

| Meldung | Lösung |
|---|---|
| `AIVEN_CONNECTION` | Ist die Datenbank bei Enzonic erreichbar und der Netzwerkzugriff erlaubt? |
| `AIVEN_AUTH`, `AIVEN_TLS` | Verbindungsadresse und CA-Zertifikat mit den Angaben bei Enzonic abgleichen |
| `AIVEN_DNS` | Internet und Namensauflösung prüfen |
| Virtualisierung deaktiviert | VT-x, AMD-V oder SVM im BIOS einschalten |

Hilft das nicht, **Protokoll speichern** und dem Team schicken. Es enthält keine Zugangsdaten.

## Selbst bauen

Der Workflow **Windows PC Host** in GitHub Actions baut und prüft die EXE. Eine Veröffentlichung ist ein eigener Schalter.

<p align="center"><img src="../assets/banner/eigene-bots.svg" alt="Eigene Bots" width="100%"></p>

# Eigene Bots

Mit einem eigenen Bot läuft CloudTIX auf deinem Server unter deinem Namen und mit deinem Bild.

## Freischalten

Ein globaler Admin verknüpft unter **Admin → Bot & Automationen → Custom Bot** eine Person mit einem Server. Der Hauptbot muss auf dem Server bleiben.

## Einrichten

1. **Anwendung:** Im [Discord Developer Portal](https://discord.com/developers/applications) eine Anwendung mit Name und Bild anlegen und die Application ID kopieren.
2. **Verbinden:** Unter **Bot** die drei Schalter Presence, Server Members und Message Content aktivieren. Den Bot danach über den angezeigten Link einladen.
3. **Bot-Token:** Token kopieren und eintragen.
4. **Installation:** Die Anzeige folgt den echten Startschritten.
5. **Fertig:** Die Serverübersicht öffnet sich.

Zum Verbinden und Entfernen brauchst du **Server verwalten**. Willst du den Token wechseln, entferne zuerst die alte Verbindung.

## Gut zu wissen

- Ein Bot gehört zu genau einem Server.
- Beim ersten Start lädt der Bot die Emojis hoch. Das kann einige Minuten dauern.
- Der Token liegt verschlüsselt in der Datenbank und wird nie wieder angezeigt.

## Wenn der Schlüssel nicht erkannt wird

Die Meldung kommt vom Hauptbot auf Infynix. Dort muss `CUSTOM_BOT_ENCRYPTION_KEY` mit mindestens 32 zufälligen Zeichen stehen. Nach der Änderung den Bot neu starten. Einen neuen Schlüssel erzeugst du so:

```bash
openssl rand -hex 32
```

Gibt es bereits verbundene Bots, wechsle den Schlüssel nur nach der [Anleitung](../betrieb/schluessel.md#einen-schlüssel-wechseln).

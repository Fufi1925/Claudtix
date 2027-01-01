<p align="center"><img src="../assets/banner/eigene-bots.svg" alt="Eigene Bots" width="100%"></p>

# Eigene Bots

Mit einem eigenen Bot läuft CloudTIX auf deinem Server unter deinem Namen und mit deinem Bild. CloudTIX bleibt dabei auf dem Server.

## Wer macht was

| Aufgabe | Bot |
|---|---|
| Befehle, Module, Buttons, Panels und Nachrichten | Eigener Bot |
| Aktionen aus dem Dashboard, auch das Verify-Panel | Eigener Bot |
| Rolle nach der Verifizierung vergeben oder entziehen | CloudTIX |
| Musik-Befehle, Player und Wiedergabe | CloudTIX |

Der Warteraum im Support gehört zu den Modulen. Seine Ansagen spielt der eigene Bot.

## Server freigeben

Nur Bot-Owner: **Admin → Bot & Betrieb → Custom Bot**. Server über Name oder ID suchen und **Freigeben** drücken. Am laufenden Betrieb ändert das nichts.

| Zustand | Bedeutung |
|---|---|
| Freigegeben | Es ist noch kein Bot verbunden. |
| Eingerichtet | Ein Bot ist verbunden, aber aus. CloudTIX arbeitet. |
| Startet | Der Bot lädt. CloudTIX arbeitet bis zum Umschalten weiter. |
| Aktiv | Der eigene Bot betreut den Server. |
| Gestört | Der eigene Bot läuft nicht. CloudTIX hat übernommen. |
| Wechselt zurück | CloudTIX übernimmt gerade wieder. |

**Entziehen** holt einen aktiven Server zuerst zu CloudTIX zurück und löscht danach Token und Freigabe.

## Einrichten

Im Server-Dashboard unter **Custom Bot**. Du brauchst auf dem Server „Server verwalten“.

1. **Überblick:** zeigt, was dein Bot übernimmt.
2. **Bot verbinden:** Im [Discord Developer Portal](https://discord.com/developers/applications) eine Anwendung anlegen, unter **Bot** die drei Intents einschalten, **Reset Token** drücken und den Token eintragen. Danach siehst du Name und Bild des Bots.
3. **Server prüfen:** Die Seite nennt jeden fehlenden Punkt und bietet die Einladung an. Für die Verifizierung muss die Rolle von CloudTIX über der Verify-Rolle stehen.
4. **Aktivieren:** Der Bot startet im Hintergrund. Umgeschaltet wird erst, wenn alle Module geladen sind. Das dauert beim ersten Mal wegen der Emojis etwas länger.

## Verwalten

- **Verbindung prüfen** fragt Discord erneut.
- **Token wechseln:** Der bisherige Bot läuft, bis der neue Token geprüft ist. Geht auch für einen anderen Bot.
- **Ausschalten:** CloudTIX übernimmt wieder. Der Token bleibt gespeichert.
- **Verbindung entfernen:** Zusätzlich wird der Token gelöscht.

## Panels beim Wechsel

Discord erlaubt einem Bot nicht, Nachrichten eines anderen Bots zu bearbeiten. Deshalb sendet der neue Bot gespeicherte Panels und die Buttons offener Tickets und Bewerbungen neu, trägt die neue Nachrichten-ID ein und löscht die alte Nachricht. Beendete Gewinnspiele und reine Textnachrichten bleiben stehen.

Was sich nicht verschieben ließ, steht als Zahl auf der Seite. Veröffentliche diese Panels im jeweiligen Modul noch einmal.

## Slash-Befehle

Discord zeigt im Menü die Befehle beider Bots. Ausgeführt wird ein Befehl nur vom eigenen Bot. Wer den von CloudTIX wählt, bekommt einen privaten Hinweis. So blendest du die doppelten Einträge aus: **Servereinstellungen → Integrationen → CloudTIX** öffnen und die Befehle für `@everyone` ausschalten. Musik läuft weiter, sie nutzt Präfix-Befehle.

## Wenn es nicht klappt

| Meldung | Nächster Schritt |
|---|---|
| Intent fehlt | Im Developer Portal unter **Bot** alle drei einschalten. |
| Token ist ungültig | **Reset Token** drücken und den neuen Token eintragen. |
| Kein Platz für einen weiteren Bot | Der Infynix-Server braucht etwa 280 MiB freien Arbeitsspeicher je Bot. |
| Token lässt sich nicht speichern | Auf Infynix fehlt `CUSTOM_BOT_ENCRYPTION_KEY` mit mindestens 32 zufälligen Zeichen. |

Nach einem Fehler versucht CloudTIX es frühestens nach fünf Minuten erneut. **Erneut versuchen** startet sofort.

Gibt es bereits verbundene Bots, wechsle den Schlüssel nur nach der [Anleitung](../betrieb/schluessel.md#einen-schlüssel-wechseln).

## Für die Entwicklung

Die Aufgabenteilung steht nur in `bot/utils/bot_duties.py`. Neue Module gehören automatisch zum eigenen Bot. Neue Bereiche der Schnittstelle mit einer Server-ID gehören dort in genau eine Liste, `bot/tests/test_bot_duties.py` prüft das.

```bash
python integration_tests/test_custom_bot_switch.py
```

Der Test startet Hauptbot und eigenen Bot gegen ein lokales Discord, ohne Internet und ohne echte Zugangsdaten.

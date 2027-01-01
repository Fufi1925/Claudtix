<!-- Erzeugt von tools/knowledge/build.py. Nicht von Hand ändern. -->

# Benutzerdefinierter Bot

## Benutzerdefinierter Bot

> **Prüfbedürftig:** Der Quellcode hat sich seit der letzten Prüfung geändert.

### Beschreibung

Verbinde deinen Discord-Bot mit CloudTIX. Deine Servereinstellungen bleiben erhalten.

### Funktionsweise

Mit einem eigenen Bot läuft CloudTIX unter deinem Namen und Bild. Er übernimmt Befehle, Module und Panels. CloudTIX bleibt auf dem Server und ist weiter für Musik und die Rolle nach der Verifizierung zuständig.

Ein Administrator schaltet im Admin-Dashboard unter Custom Bot ein Discord-Konto gemeinsam mit einer Server-ID frei. Dann erscheint Custom Bot ganz oben in der Server-Sidebar dieses Nutzers. Der Nutzer benötigt Server verwalten. Die Einrichtung hat fünf Schritte: Anwendung im Discord Developer Portal erstellen; Application ID eingeben, alle drei Privileged Gateway Intents aktivieren und den Bot mit Administratorrechten einladen; Bot-Token hinzufügen; tatsächlichen Installationsfortschritt mit Haken verfolgen; Einrichtung beginnen öffnet die frisch geladene Serverübersicht. Application ID und Token müssen zusammenpassen. Eine Schlüsselwarnung muss der Betreiber in der Hosting-Konfiguration des Hauptbots beheben und den Hauptbot danach neu starten. Ein gesetzter zu kurzer Schlüssel wird ausdrücklich als zu kurz gemeldet. Niemals im Cloudy-Chat nach Tokens oder Schlüsseln fragen oder sie annehmen. CloudTIX hostet den eigenen Bot mit den bisherigen Server-Einstellungen und lädt die eigenen Anwendungs-Emojis automatisch hoch; bei Discord-Limits folgen weitere Abgleiche im Hintergrund. Token entfernen beendet den Worker und reaktiviert den Hauptbot; der Hauptbot muss auf dem Server bleiben. Discord-Anmeldung, globale Administration und User Pull bleiben bei der zentralen CloudTIX-Anwendung. Erreichbare gespeicherte Bedienpanels, Teamlisten und Sticky-Anzeigen werden beim Absenderwechsel neu veröffentlicht und ihre Verweise aktualisiert; private, gelöschte oder nicht gespeicherte Nachrichten lassen sich nicht pauschal übernehmen. Der erste Start wartet auf echte Bereitschaft und wird bei ausbleibendem Fortschritt begrenzt beendet. Das Dashboard zeigt konkrete Hilfen zu fehlenden Intents, ungültigem Token, Discord-Rate-Limits und Hosting-Fehlern sowie den nächsten automatischen Versuch. Mit Erneut starten kann eine fehlgeschlagene Installation mit gespeichertem Token wiederholt werden; Discord-Pausen bleiben verbindlich. Live-Verbindungswerte sind aus diesem Hilfetext nicht bekannt.

### Voraussetzungen

- CloudTIX ist auf dem Server.
- Du hast Zugriff auf das Dashboard dieses Servers, etwa über „Server verwalten“ oder eine Freigabe.

### Benötigte Berechtigungen

Der Bot nutzt je nach Einstellung diese Discord-Rechte:
- Mitglieder im Timeout

„Administrator“ deckt alle ab. Die Rollenposition zählt trotzdem.

### Einrichtung

1. Allgemein → Mehr → Benutzerdefinierter Bot öffnen.
2. Im Discord Developer Portal eine Anwendung anlegen und unter Bot die drei Intents einschalten.
3. Den Token im Dashboard eintragen, niemals in einem Chat oder Ticket.
4. Den Server prüfen lassen und fehlende Punkte beheben.
5. Aktivieren. Umgeschaltet wird erst, wenn der Bot bereit ist.

### Bedienung

Die Bedienung erfolgt im Dashboard.

### Dashboard-Navigationspfad

Dashboard → Server auswählen → Allgemein → Mehr → Benutzerdefinierter Bot

### Häufige Fehler

- Der Bereich fehlt.
- Die Aktivierung geht nicht weiter.
- Slash-Befehle stehen doppelt im Menü.

### Problemlösungen

- **Der Bereich fehlt.** Custom Bots schaltet das CloudTIX-Team einzeln für Server frei. Außerdem brauchst du „Server verwalten“.
- **Die Aktivierung geht nicht weiter.** Der Schritt „Server prüfen“ nennt jeden fehlenden Punkt, etwa Intents, Berechtigungen oder die Position der Rolle. Bis alles passt, arbeitet CloudTIX weiter.
- **Slash-Befehle stehen doppelt im Menü.** Discord zeigt beide Bots. In den Servereinstellungen unter Integrationen → CloudTIX lassen sich die Befehle für alle ausschalten. Musik läuft weiter.

### Einschränkungen

- Ein Bot gehört zu genau einem Server.

### Beispiele

- Allgemein → Mehr → Benutzerdefinierter Bot öffnen.

## Benutzerdefinierter Bot: Eigene Bots

> **Prüfbedürftig:** Der Quellcode hat sich seit der letzten Prüfung geändert.

### Anleitung

Mit einem eigenen Bot läuft CloudTIX auf deinem Server unter deinem Namen und mit deinem Bild. CloudTIX bleibt dabei auf dem Server.

## Benutzerdefinierter Bot: Wer macht was

> **Prüfbedürftig:** Der Quellcode hat sich seit der letzten Prüfung geändert.

### Anleitung

| Aufgabe | Bot |
|---|---|
| Befehle, Module, Buttons, Panels und Nachrichten | Eigener Bot |
| Aktionen aus dem Dashboard, auch das Verify-Panel | Eigener Bot |
| Rolle nach der Verifizierung vergeben oder entziehen | CloudTIX |
| Musik-Befehle, Player und Wiedergabe | CloudTIX |

Der Warteraum im Support gehört zu den Modulen. Seine Ansagen spielt der eigene Bot.

## Benutzerdefinierter Bot: Server freigeben

> **Prüfbedürftig:** Der Quellcode hat sich seit der letzten Prüfung geändert.

### Anleitung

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

## Benutzerdefinierter Bot: Einrichten

> **Prüfbedürftig:** Der Quellcode hat sich seit der letzten Prüfung geändert.

### Anleitung

Im Server-Dashboard unter **Custom Bot**. Du brauchst auf dem Server „Server verwalten“.

1. **Überblick:** zeigt, was dein Bot übernimmt.
2. **Bot verbinden:** Im [Discord Developer Portal](https://discord.com/developers/applications) eine Anwendung anlegen, unter **Bot** die drei Intents einschalten, **Reset Token** drücken und den Token eintragen. Danach siehst du Name und Bild des Bots.
3. **Server prüfen:** Die Seite nennt jeden fehlenden Punkt und bietet die Einladung an. Für die Verifizierung muss die Rolle von CloudTIX über der Verify-Rolle stehen.
4. **Aktivieren:** Der Bot startet im Hintergrund. Umgeschaltet wird erst, wenn alle Module geladen sind. Das dauert beim ersten Mal wegen der Emojis etwas länger.

## Benutzerdefinierter Bot: Verwalten

> **Prüfbedürftig:** Der Quellcode hat sich seit der letzten Prüfung geändert.

### Anleitung

- **Verbindung prüfen** fragt Discord erneut.
- **Token wechseln:** Der bisherige Bot läuft, bis der neue Token geprüft ist. Geht auch für einen anderen Bot.
- **Ausschalten:** CloudTIX übernimmt wieder. Der Token bleibt gespeichert.
- **Verbindung entfernen:** Zusätzlich wird der Token gelöscht.

## Benutzerdefinierter Bot: Panels beim Wechsel

> **Prüfbedürftig:** Der Quellcode hat sich seit der letzten Prüfung geändert.

### Anleitung

Discord erlaubt einem Bot nicht, Nachrichten eines anderen Bots zu bearbeiten. Deshalb sendet der neue Bot gespeicherte Panels und die Buttons offener Tickets und Bewerbungen neu, trägt die neue Nachrichten-ID ein und löscht die alte Nachricht. Beendete Gewinnspiele und reine Textnachrichten bleiben stehen.

Was sich nicht verschieben ließ, steht als Zahl auf der Seite. Veröffentliche diese Panels im jeweiligen Modul noch einmal.

## Benutzerdefinierter Bot: Slash-Befehle

> **Prüfbedürftig:** Der Quellcode hat sich seit der letzten Prüfung geändert.

### Anleitung

Discord zeigt im Menü die Befehle beider Bots. Ausgeführt wird ein Befehl nur vom eigenen Bot. Wer den von CloudTIX wählt, bekommt einen privaten Hinweis. So blendest du die doppelten Einträge aus: **Servereinstellungen → Integrationen → CloudTIX** öffnen und die Befehle für `@everyone` ausschalten. Musik läuft weiter, sie nutzt Präfix-Befehle.

## Benutzerdefinierter Bot: Wenn es nicht klappt

> **Prüfbedürftig:** Der Quellcode hat sich seit der letzten Prüfung geändert.

### Anleitung

| Meldung | Nächster Schritt |
|---|---|
| Intent fehlt | Im Developer Portal unter **Bot** alle drei einschalten. |
| Token ist ungültig | **Reset Token** drücken und den neuen Token eintragen. |
|
|

Nach einem Fehler versucht CloudTIX es frühestens nach fünf Minuten erneut. **Erneut versuchen** startet sofort.

Gibt es bereits verbundene Bots, wechsle den Schlüssel nur nach der [Anleitung].

## Benutzerdefinierter Bot: Für die Entwicklung

> **Prüfbedürftig:** Der Quellcode hat sich seit der letzten Prüfung geändert.

### Anleitung

Neue Module gehören automatisch zum eigenen Bot. Neue Bereiche der Schnittstelle mit einer Server-ID gehören dort in genau eine Liste, `bot/tests/test_bot_duties.py` prüft das.

```bash
python integration_tests/test_custom_bot_switch.py
```

Der Test startet Hauptbot und eigenen Bot gegen ein lokales Discord, ohne Internet und ohne echte Zugangsdaten.

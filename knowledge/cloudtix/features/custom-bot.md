<!-- Erzeugt von tools/knowledge/build.py. Nicht von Hand ändern. -->

# Benutzerdefinierter Bot

## Benutzerdefinierter Bot

### Beschreibung

Verbinde deinen Discord-Bot mit CloudTIX. Deine Servereinstellungen bleiben erhalten.

### Funktionsweise

Mit einem eigenen Bot läuft CloudTIX unter deinem Namen und Bild. Der Hauptbot bleibt auf dem Server.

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
2. Anwendung im Discord Developer Portal anlegen.
3. Die drei Schalter Presence, Server Members und Message Content aktivieren und den Bot einladen.
4. Den Token im Dashboard eintragen, niemals in einem Chat oder Ticket.

### Bedienung

Die Bedienung erfolgt im Dashboard.

### Dashboard-Navigationspfad

Dashboard → Server auswählen → Allgemein → Mehr → Benutzerdefinierter Bot

### Häufige Fehler

- Der Bereich fehlt.
- Die Verbindung schlägt fehl.

### Problemlösungen

- **Der Bereich fehlt.** Custom Bots schaltet das CloudTIX-Team für eine Person und einen Server frei. Außerdem brauchst du „Server verwalten“.
- **Die Verbindung schlägt fehl.** Application ID und Token müssen zusammenpassen und alle drei Intents eingeschaltet sein.

### Einschränkungen

- Ein Bot gehört zu genau einem Server.

### Beispiele

- Allgemein → Mehr → Benutzerdefinierter Bot öffnen.

## Benutzerdefinierter Bot: Eigene Bots

### Anleitung

Mit einem eigenen Bot läuft CloudTIX auf deinem Server unter deinem Namen und mit deinem Bild.

## Benutzerdefinierter Bot: Freischalten

### Anleitung

Ein globaler Admin verknüpft unter **Admin → Bot & Automationen → Custom Bot** eine Person mit einem Server. Der Hauptbot muss auf dem Server bleiben.

## Benutzerdefinierter Bot: Einrichten

### Anleitung

1. **Anwendung:** Im [Discord Developer Portal](https://discord.com/developers/applications) eine Anwendung mit Name und Bild anlegen und die Application ID kopieren.
2. **Verbinden:** Unter **Bot** die drei Schalter Presence, Server Members und Message Content aktivieren. Den Bot danach über den angezeigten Link einladen.
3. **Bot-Token:** Token kopieren und eintragen.
4. **Installation:** Die Anzeige folgt den echten Startschritten.
5. **Fertig:** Die Serverübersicht öffnet sich.

Zum Verbinden und Entfernen brauchst du **Server verwalten**. Willst du den Token wechseln, entferne zuerst die alte Verbindung.

## Benutzerdefinierter Bot: Gut zu wissen

### Anleitung

- Ein Bot gehört zu genau einem Server.
- Beim ersten Start lädt der Bot die Emojis hoch. Das kann einige Minuten dauern.
- Der Token liegt verschlüsselt in der Datenbank und wird nie wieder angezeigt.

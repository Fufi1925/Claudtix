<!-- Erzeugt von tools/knowledge/build.py. Nicht von Hand ändern. -->

# KI-Chat

## KI-Chat

### Beschreibung

Wähle den Chatkanal und lege fest, welche Quellen die KI nutzen darf.

### Funktionsweise

Unter KI-Chat richtest du Claudex ein, einen KI-Kanal für deinen Server. Mit /chat gibt es außerdem eine persönliche Unterhaltung.

Öffne KI-Chat auf deinem Server. Dort richtest du mit Server-Premium Claudex in einem eigenen Discord-Kanal ein und wählst seine Quellen. Dein persönlicher Cloudy-Chat bleibt davon unabhängig.

### Voraussetzungen

- CloudTIX ist auf dem Server.
- Du hast Zugriff auf das Dashboard dieses Servers, etwa über „Server verwalten“ oder eine Freigabe.
- Claudex benötigt Premium für den Server. /chat ist kostenlos.

### Benötigte Berechtigungen

Der Bot nutzt je nach Einstellung diese Discord-Rechte:
- Kanal ansehen
- Nachrichten senden
- Links einbetten
- Kanäle verwalten
- Mitglieder im Timeout

„Administrator“ deckt alle ab. Die Rollenposition zählt trotzdem.

### Einrichtung

1. Support & Team → Mehr → KI-Chat öffnen.
2. Kanal wählen und einschalten.
3. Optional Quellen hinzufügen.
4. Speichern.

### Bedienung

Die Bedienung erfolgt im Dashboard.

### Dashboard-Navigationspfad

Dashboard → Server auswählen → Support & Team → Mehr → KI-Chat

### Häufige Fehler

- Claudex antwortet nicht.
- KI-Chat reagiert überhaupt nicht.

### Problemlösungen

- **Claudex antwortet nicht.** Prüfe Premium, den gewählten Kanal und das Tageskontingent.
- **KI-Chat reagiert überhaupt nicht.** Prüfe im Dashboard, ob der Bereich eingeschaltet und gespeichert ist. Ein ausgeschalteter Bereich ignoriert Knöpfe, Befehle und Ereignisse.

### Einschränkungen

- Claudex: 400 Antworten pro Tag und 12.000 pro Monat je Premium-Server.
- /chat: zehn Sekunden zwischen zwei Fragen.

### Beispiele

- /chat text:Hallo

## KI-Chat: Claudex

### Anleitung

Claudex antwortet in einem eigenen Kanal und kennt auf Wunsch deine Quellen. Du richtest ihn unter **Support & Team → Mehr → KI-Chat** ein.

- Kontingent: **400 Antworten pro Tag** und **12.000 pro Monat** je Premium-Server. Fehler und Ablehnungen kosten nichts.
- Mehr Kontingent beantragst du direkt im Dashboard.
- Bis zu fünf Quellen: öffentliche HTTPS-Seiten, TXT, MD, CSV oder PDF bis 20 Seiten.

## KI-Chat: KI-Chat

### Anleitung

```text
/chat text:Hallo, ich heiße Alex.
/chat-clear
/chat-channel channel:#ki-chat enabled:True
```

Jede Unterhaltung gehört zu einer Person, einem Server und einem Kanal. Der Bot merkt sich die letzten zehn Frage-Antwort-Paare, höchstens 30 Tage lang. Zwischen zwei Fragen liegen zehn Sekunden.

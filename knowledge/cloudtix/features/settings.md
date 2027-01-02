<!-- Erzeugt von tools/knowledge/build.py. Nicht von Hand ändern. -->

# Einstellungen

## Einstellungen

> **Prüfbedürftig:** Der Quellcode hat sich seit der letzten Prüfung geändert.

### Beschreibung

Passe Befehle, Berechtigungen und das Verhalten des Bots an.

### Funktionsweise

Hier steht, wie sich der Bot auf deinem Server verhält: Präfix, Regeln für Strafen, Farbe der Nachrichten, gesperrte Befehle, Verwarnungen und Musik. Beim ersten Besuch führen drei Fragen durch das Wichtigste.

Dieser Bereich enthält die allgemeinen Einstellungen des ausgewählten Servers. Lies die Beschriftungen der verfügbaren Optionen und bestätige Änderungen mit dem jeweiligen Speicherknopf.

### Voraussetzungen

- CloudTIX ist auf dem Server.
- Du hast Zugriff auf das Dashboard dieses Servers, etwa über „Server verwalten“ oder eine Freigabe.

### Benötigte Berechtigungen

Für die Ansicht reicht der Zugriff auf das Dashboard.

### Einrichtung

1. Allgemein → Einstellungen öffnen.
2. Einstellung ändern und in der Vorschau ansehen.
3. Unten speichern.
4. Seltenes steht unter „Erweiterte Einstellungen“.

### Bedienung

Die Bedienung erfolgt im Dashboard.

### Dashboard-Navigationspfad

Dashboard → Server auswählen → Allgemein → Einstellungen

### Häufige Fehler

- Der Bot reagiert nicht auf Präfix-Befehle.
- Die Farbe ändert sich bei einer Nachricht nicht.
- Ich kann einen Administrator nicht bannen.
- Die automatische Strafe nach Verwarnungen bleibt aus.

### Problemlösungen

- **Der Bot reagiert nicht auf Präfix-Befehle.** Erwähne den Bot, er nennt dann sein aktuelles Präfix. Prüfe, ob er den Kanal sehen und dort schreiben darf.
- **Die Farbe ändert sich bei einer Nachricht nicht.** Selbst gestaltete Nachrichten wie Begrüßung oder Ticket-Panel behalten ihre eigene Farbe. Bereits gesendete Nachrichten ändern sich erst beim nächsten Bearbeiten.
- **Ich kann einen Administrator nicht bannen.** „Administratoren schützen“ ist eingeschaltet. Nur der Inhaber kann Administratoren über CloudTIX bestrafen.
- **Die automatische Strafe nach Verwarnungen bleibt aus.** Die Rolle CloudTIX muss über dem Mitglied stehen und der Bot braucht das passende Recht.

### Einschränkungen

- Präfix höchstens 10 Zeichen ohne Leerzeichen.
- Höchstens 50 gesperrte Befehle.

### Beispiele

- Präfix auf ! stellen: Einstellungen öffnen, ! eintragen, speichern.

## Einstellungen: Einstellungen

> **Prüfbedürftig:** Der Quellcode hat sich seit der letzten Prüfung geändert.

### Anleitung

Öffne **Allgemein → Einstellungen**. Beim ersten Besuch führen dich drei Fragen durch Präfix, Moderation und Nachrichten. Hat dein Server schon eigene Einstellungen, siehst du sofort die Übersicht.

| Einstellung | Wirkung |
|---|---|
| Präfix | Steht vor jedem Textbefehl. Höchstens 10 Zeichen, keine Leerzeichen |
| Auf Erwähnung antworten | Wer CloudTIX erwähnt, erfährt das Präfix |
| Befehle aufräumen | Löscht die Nachricht mit dem Befehl nach der Antwort |
| Betroffene informieren | Direktnachricht bei Verwarnung, Timeout, Kick und Bann |
| Grund verlangen | `ban`, `kick`, `mute` und `warn` brauchen einen Grund |
| Administratoren schützen | Nur der Inhaber kann Administratoren über CloudTIX bestrafen |
| Moderationsprotokoll | Ein Kanal mit jeder Strafe. Das Modul **Protokolle** kann mehr und hat Vorrang, wenn beide denselben Kanal nutzen |
| Farbe, kurze Nachrichten, „Angefragt von“ | Aussehen aller Nachrichten, die CloudTIX selbst gestaltet |

Unter **Erweiterte Einstellungen** stehen gesperrte Befehle, Pausen zwischen Befehlen, die Folge nach mehreren Verwarnungen sowie DJ-Rolle, Sprachkanal-Regel und Länge der Warteschlange.

Der Pfeil neben einer Einstellung stellt ihren Standard wieder her. **Vom Bot bestätigt** heißt: Der Bot hat die gespeicherten Werte zurückgelesen und arbeitet damit.

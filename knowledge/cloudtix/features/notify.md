<!-- Erzeugt von tools/knowledge/build.py. Nicht von Hand ändern. -->

# Benachrichtigungen

## Benachrichtigungen

> **Prüfbedürftig:** Der Quellcode hat sich seit der letzten Prüfung geändert.

### Beschreibung

Wähle, wo der Bot neue Videos und Livestreams ankündigt und wen er erwähnt.

### Funktionsweise

Der Bot meldet neue Inhalte von Creatorn auf YouTube, Twitch und TikTok. Jede Meldung kommt genau einmal, auch nach einem Neustart.

CloudTIX meldet neue Videos und Livestreams von YouTube, Twitch und TikTok. Wähle eine Plattform, trage den Link des Kanals ein und wähle einen Discord-Kanal. Ein Klick auf den Creator öffnet Ereignisse, Texte, Buttons und Filter. TikTok-Creator stimmen über einen Link selbst zu.

### Voraussetzungen

- CloudTIX ist auf dem Server.
- Du hast Zugriff auf das Dashboard dieses Servers, etwa über „Server verwalten“ oder eine Freigabe.

### Benötigte Berechtigungen

Der Bot nutzt je nach Einstellung diese Discord-Rechte:
- Kanal ansehen
- Nachrichten senden
- Links einbetten

„Administrator“ deckt alle ab. Die Rollenposition zählt trotzdem.

### Einrichtung

1. Community → Mehr → Benachrichtigungen öffnen.
2. Plattform wählen und Link oder Namen des Kanals eintragen.
3. Discord-Kanal und auf Wunsch eine Rolle wählen.
4. „Hinzufügen“ drücken.

### Bedienung

Ein Klick auf den Creator öffnet Ereignisse, Texte, Aussehen, Buttons, Filter und eigene Kanäle. „Zuletzt gesendet“ zeigt, was ankam und was nicht.

Zugehörige Befehle: `setnotif`, `setnotif add`, `setnotif list`, `setnotif remove`

### Dashboard-Navigationspfad

Dashboard → Server auswählen → Community → Mehr → Benachrichtigungen

### Häufige Fehler

- Ein älteres Video wurde nicht gemeldet.
- Ein Ereignis lässt sich nicht einschalten.
- Ein TikTok-Creator soll hinzugefügt werden.
- Der Bot schreibt nicht in den gewählten Kanal.
- Benachrichtigungen reagiert überhaupt nicht.

### Problemlösungen

- **Ein älteres Video wurde nicht gemeldet.** Gemeldet wird nur, was nach dem Hinzufügen neu erscheint.
- **Ein Ereignis lässt sich nicht einschalten.** Dann fehlt CloudTIX der Zugang zur Plattform, oder die Plattform bietet das nicht an. Der Grund steht direkt beim Ereignis. Livestreams auf TikTok sind nicht möglich.
- **Ein TikTok-Creator soll hinzugefügt werden.** TikTok verlangt die Zustimmung. Erstelle im Dashboard einen Link und schicke ihn dem Creator. Er gilt einmal und 24 Stunden.
- **Der Bot schreibt nicht in den gewählten Kanal.** Öffne die Kanaleinstellungen → Berechtigungen und prüfe für die Bot-Rolle „Kanal ansehen“, „Nachrichten senden“ und „Links einbetten“. Ein rotes X bei einer anderen Rolle des Bots oder in der Kategorie kann das Senden verhindern. Wähle den Kanal danach im Dashboard erneut aus und speichere.
- **Benachrichtigungen reagiert überhaupt nicht.** Prüfe im Dashboard, ob der Bereich eingeschaltet und gespeichert ist. Ein ausgeschalteter Bereich ignoriert Knöpfe, Befehle und Ereignisse.

### Einschränkungen

- Bis zu 10 Creator je Server.
- Verlauf 30 Tage.

### Beispiele

- https://www.youtube.com/@name in #videos mit Erwähnung von @Videos

## Benachrichtigungen: Benachrichtigungen

> **Prüfbedürftig:** Der Quellcode hat sich seit der letzten Prüfung geändert.

### Anleitung

CloudTIX meldet neue Videos und Livestreams von YouTube, Twitch und TikTok.

1. **Dashboard → Benachrichtigungen** öffnen und eine Plattform wählen.
2. Link oder Namen des Kanals eintragen und einen Discord-Kanal wählen.
3. **Hinzufügen.** Was schon online ist, wird nicht gemeldet.

| Plattform | Ereignisse | Voraussetzung |
|---|---|---|
| YouTube | Videos, Shorts | Keine |
| YouTube | Livestreams, Ankündigungen, Premieren | Zugang zur YouTube-Schnittstelle |
| Twitch | Stream beginnt und endet, Titel und Kategorie, Videos, Clips | Twitch-Anwendung |
| TikTok | Videos | TikTok-Anwendung und Zustimmung des Creators |
| TikTok | Livestreams | Nicht möglich, TikTok bietet keine offizielle Schnittstelle |

Die Zugänge richtet der Betreiber ein, siehe [Soziale Plattformen]. Fehlt einer, steht das im Dashboard beim Ereignis.

- **TikTok:** Erstelle einen Link und schicke ihn dem Creator. Er gilt einmal und 24 Stunden.
- **Erweitert:** Texte je Ereignis, Farbe, Bilder, Buttons, Filter, Mindestabstand und eigene Kanäle. Die Vorschau zeigt jede Änderung.
- **Zuletzt gesendet** nennt auch, warum etwas nicht ankam. Fehlgeschlagene Meldungen lassen sich erneut senden.
- Ohne Zugang zur YouTube-Schnittstelle kann ein Livestream als Video erscheinen.
- Bis zu 10 Creator je Server. Der Verlauf reicht 30 Tage zurück.
- Befehle mit Präfix: `setnotif add`, `setnotif list`, `setnotif remove`.

## Benachrichtigungen: Felder und Grenzwerte

> **Prüfbedürftig:** Der Quellcode hat sich seit der letzten Prüfung geändert.

### Felder

- `creators`: eigener Aufbau, im Dashboard bearbeiten
- `enabled`: Schalter an oder aus

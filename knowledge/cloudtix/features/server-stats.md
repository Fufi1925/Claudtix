<!-- Erzeugt von tools/knowledge/build.py. Nicht von Hand ändern. -->

# Server-Statistiken

## Server-Statistiken

### Beschreibung

Wähle die Kennzahlen für deine Discord-Kanäle und passe die Anzeige an.

### Funktionsweise

Sprachkanäle zeigen Zahlen wie Mitglieder, Bots, Boosts oder Online-Nutzer im Kanalnamen. Der Bot aktualisiert nur den Namen.

Server Stats verwaltet Discord-Zählerkanäle. Mit Premium kannst du eigene Rollenzähler hinzufügen: Name, Unicode-Emoji und eine vorhandene Rolle auswählen und den Zähler aktivieren. Der Wert zählt Mitglieder mit dieser Rolle. Änderungen speichern und die angezeigte Übernahme beachten; ohne Premium sind eigene Rollenzähler nicht freigeschaltet. Die normalen angebotenen Statistikarten bleiben separat auswählbar. Wähle eine vorhandene Discord-Kategorie und speichere. Vorhandene Zähler ziehen einmalig um. Pro Kategorie sind 50 Kanäle möglich.

### Voraussetzungen

- CloudTIX ist auf dem Server.
- Du hast Zugriff auf das Dashboard dieses Servers, etwa über „Server verwalten“ oder eine Freigabe.

### Benötigte Berechtigungen

Der Bot nutzt je nach Einstellung diese Discord-Rechte:
- Kanäle verwalten
- Mitglieder verschieben

„Administrator“ deckt alle ab. Die Rollenposition zählt trotzdem.

### Einrichtung

1. Statistik & Logs → Server-Statistiken öffnen.
2. Die gewünschten Zähler einschalten.
3. Optional unter „Kategorie“ eine vorhandene Discord-Kategorie wählen.
4. Speichern. Der Bot legt die Kanäle an.

### Bedienung

Die Bedienung erfolgt im Dashboard.

### Dashboard-Navigationspfad

Dashboard → Server auswählen → Statistik & Logs → Server-Statistiken

### Häufige Fehler

- Die Zahlen ändern sich verzögert.
- Es werden keine Kanäle angelegt.
- Server-Statistiken reagiert überhaupt nicht.

### Problemlösungen

- **Die Zahlen ändern sich verzögert.** Discord erlaubt nur wenige Umbenennungen pro Kanal. Neue Zahlen erscheinen deshalb manchmal erst nach einigen Minuten.
- **Es werden keine Kanäle angelegt.** Der Bot braucht „Kanäle verwalten“ und „Verbinden“. In der gewählten Kategorie muss Platz sein, Discord erlaubt 50 Kanäle.
- **Server-Statistiken reagiert überhaupt nicht.** Prüfe im Dashboard, ob der Bereich eingeschaltet und gespeichert ist. Ein ausgeschalteter Bereich ignoriert Knöpfe, Befehle und Ereignisse.

### Einschränkungen

- Eigener Text, eigene Emojis und bis zu 20 Rollen-Zähler benötigen Premium.
- Kanalnamen zeigen nur normale Emojis.

### Beispiele

- Zähler „Mitglieder“ und „Boosts“ in der Kategorie INFO.

## Server-Statistiken: Server-Statistiken

### Anleitung

Sprachkanäle zeigen Mitglieder, Online-Zahlen und mehr als Namen.

- **Kategorie:** Wähle unter **Server Stats** eine vorhandene Discord-Kategorie und speichere. Neue Zähler entstehen dort, vorhandene ziehen einmalig um. Je Kategorie erlaubt Discord 50 Kanäle.
- Neue Zähler in einer privaten Kategorie sehen nur Mitglieder, die auch die Kategorie sehen. Umgezogene Kanäle behalten ihre Sichtbarkeit.
- **Eigener Text und Emoji** sowie **eigene Rollen-Zähler** (bis zu 20) benötigen Premium.
- Kanalnamen können nur normale Emojis zeigen, keine Discord-Custom-Emojis.
- Discord erlaubt nur wenige Umbenennungen. Neue Zahlen erscheinen deshalb manchmal verzögert.
- Du kannst die Kanäle frei verschieben. Der Bot ändert nur den Namen.

Der Bot braucht **Kanäle verwalten** und **Verbinden**.

## Server-Statistiken: Felder und Grenzwerte

### Felder

- `boosts`: Schalter an oder aus
- `bots`: Schalter an oder aus
- `category`: vorhandene Discord-Kategorie
- `channels`: Schalter an oder aus
- `humans`: Schalter an oder aus
- `online`: Schalter an oder aus
- `role_counters`: eigener Aufbau, im Dashboard bearbeiten
- `roles`: Schalter an oder aus
- `styles`: eigener Aufbau, im Dashboard bearbeiten

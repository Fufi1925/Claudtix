<!-- Erzeugt von tools/knowledge/build.py. Nicht von Hand ändern. -->

# Server-Statistiken

## Server-Statistiken

### Beschreibung

Zeige Zahlen deines Servers als Kanalnamen. CloudTIX hält sie aktuell.

### Funktionsweise

Sprachkanäle zeigen Zahlen wie Mitglieder, Bots, Boosts oder Online-Nutzer im Kanalnamen. Der Bot aktualisiert nur den Namen.

Server-Statistiken zeigen Zahlen als Namen gesperrter Sprachkanäle. Beim ersten Besuch wählst du die Zahlen und den Ort, CloudTIX legt die Kanäle an. Mitglieder, Bots und Boosts sind kostenlos, Online, Rollen und Kanäle gehören zu Premium. Mit Eigene Statistik zählst du zum Beispiel Mitglieder mit einer Rolle, im Sprachkanal oder neu seit 24 Stunden. Kostenlos sind 3 eigene Statistiken, mit Premium 13. Endet Premium, bleiben alle gespeichert und überzählige pausieren. Sortieren ändert die Reihenfolge. Kategorie, Abstand, Zahlenformat und das Verhalten bei gelöschten Kanälen stehen unter Erweiterte Einstellungen. Discord erlaubt je Kanal zwei neue Namen in zehn Minuten.

### Voraussetzungen

- CloudTIX ist auf dem Server.
- Du hast Zugriff auf das Dashboard dieses Servers, etwa über „Server verwalten“ oder eine Freigabe.

### Benötigte Berechtigungen

Der Bot nutzt je nach Einstellung diese Discord-Rechte:
- Kanäle verwalten
- Mitglieder verschieben

„Administrator“ deckt alle ab. Die Rollenposition zählt trotzdem.

### Einrichtung

1. Allgemein → Server-Statistiken öffnen.
2. Beim ersten Besuch Zahlen und Ort wählen, dann „Statistiken anlegen“.
3. Weitere Zahlen mit einem Tipp hinzufügen.
4. Über „Eigene Statistik“ zum Beispiel Mitglieder mit einer Rolle zählen.

### Bedienung

Die Bedienung erfolgt im Dashboard.

### Dashboard-Navigationspfad

Dashboard → Server auswählen → Allgemein → Server-Statistiken

### Häufige Fehler

- Die Zahlen ändern sich verzögert.
- Es werden keine Kanäle angelegt.
- Ein Kanal zeigt einen Strich statt einer Zahl.
- Ein gelöschter Kanal kommt zurück.
- Server-Statistiken reagiert überhaupt nicht.

### Problemlösungen

- **Die Zahlen ändern sich verzögert.** Discord erlaubt je Kanal zwei neue Namen in zehn Minuten. Die Seite zeigt, wann die neue Zahl folgt.
- **Es werden keine Kanäle angelegt.** Der Bot braucht „Kanäle verwalten“ und „Verbinden“. In der gewählten Kategorie muss Platz sein, Discord erlaubt 50 Kanäle.
- **Ein Kanal zeigt einen Strich statt einer Zahl.** Die Statistik pausiert. Entweder sind alle Plätze belegt, Premium ist abgelaufen oder die gezählte Rolle wurde gelöscht. Der Eintrag bleibt gespeichert.
- **Ein gelöschter Kanal kommt zurück.** Das ist der Standard. Unter „Erweiterte Einstellungen“ lässt sich die Statistik stattdessen ausschalten.
- **Server-Statistiken reagiert überhaupt nicht.** Prüfe im Dashboard, ob der Bereich eingeschaltet und gespeichert ist. Ein ausgeschalteter Bereich ignoriert Knöpfe, Befehle und Ereignisse.

### Einschränkungen

- Kostenlos sind 3 eigene Statistiken, mit Premium 13.
- Online, Rollen und Kanäle sowie eigene Namen für fertige Statistiken benötigen Premium.
- Kanalnamen zeigen nur normale Emojis.

### Beispiele

- Zähler „Mitglieder“ und „Boosts“ in der Kategorie INFO.

## Server-Statistiken: Server-Statistiken

### Anleitung

Gesperrte Sprachkanäle zeigen Zahlen deines Servers als Namen, zum Beispiel `👤 Nutzer: 428`.

1. **Dashboard → Server-Statistiken** öffnen und Zahlen wählen.
2. Ort wählen: neue Kategorie, vorhandene Kategorie oder ohne.
3. **Statistiken anlegen**. Die Kanäle stehen sofort in Discord.

Weitere Zahlen kommen mit einem Tipp dazu. Der Schalter in der Zeile entfernt den Kanal wieder.

## Server-Statistiken: Felder und Grenzwerte

### Felder

- `auto_repair`: Schalter an oder aus
- `boosts`: Schalter an oder aus
- `bots`: Schalter an oder aus
- `category`: vorhandene Discord-Kategorie
- `channels`: Schalter an oder aus
- `enabled`: Schalter an oder aus
- `humans`: Schalter an oder aus
- `interval`: eigener Aufbau, im Dashboard bearbeiten
- `number_format`: Auswahl aus plain, grouped, short
- `on_deleted`: Auswahl aus recreate, disable
- `online`: Schalter an oder aus
- `order`: eigener Aufbau, im Dashboard bearbeiten
- `role_counters`: eigener Aufbau, im Dashboard bearbeiten
- `roles`: Schalter an oder aus
- `statistics`: eigener Aufbau, im Dashboard bearbeiten
- `styles`: eigener Aufbau, im Dashboard bearbeiten
- `sync_order`: Schalter an oder aus
- `use_channels`: eigener Aufbau, im Dashboard bearbeiten

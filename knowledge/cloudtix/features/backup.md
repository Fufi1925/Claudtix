<!-- Erzeugt von tools/knowledge/build.py. Nicht von Hand ändern. -->

# Sicherung

## Sicherung

### Beschreibung

Erstelle Sicherungen und wähle aus, was du wiederherstellen möchtest.

### Funktionsweise

Ein Backup enthält Rollen, Kategorien, Kanäle, Berechtigungen und Einstellungen. „Auffüllen“ ergänzt nur, was fehlt. „Neu aufbauen“ entfernt den aktuellen Aufbau.

### Voraussetzungen

- CloudTIX ist auf dem Server.
- Du hast Zugriff auf das Dashboard dieses Servers, etwa über „Server verwalten“ oder eine Freigabe.

### Benötigte Berechtigungen

Der Bot nutzt je nach Einstellung diese Discord-Rechte:
- Kanal ansehen
- Nachrichten senden
- Links einbetten
- Rollen verwalten
- Kanäle verwalten
- Webhooks verwalten

„Administrator“ deckt alle ab. Die Rollenposition zählt trotzdem.

### Einrichtung

1. Allgemein → Mehr → Sicherung öffnen.
2. Backup erstellen.
3. Zum Wiederherstellen das Backup wählen und den Modus festlegen.
4. Den Hinweis lesen und bestätigen.

### Bedienung

Die Bedienung erfolgt im Dashboard.

### Dashboard-Navigationspfad

Dashboard → Server auswählen → Allgemein → Mehr → Sicherung

### Häufige Fehler

- Nachrichten fehlen nach der Wiederherstellung.
- Die Rolle wird nicht vergeben oder entfernt.
- Sicherung reagiert überhaupt nicht.

### Problemlösungen

- **Nachrichten fehlen nach der Wiederherstellung.** Der Aufbau wird wiederhergestellt. „Neu aufbauen“ löscht Kanäle samt Nachrichten, deshalb vorher ein aktuelles Backup machen.
- **Die Rolle wird nicht vergeben oder entfernt.** Öffne in Discord Servereinstellungen → Rollen und ziehe die Bot-Rolle über die Rolle, die der Bot vergeben soll. Prüfe außerdem, ob der Bot „Rollen verwalten“ hat. Rollen, die zu einer Integration gehören, kann niemand vergeben.
- **Sicherung reagiert überhaupt nicht.** Prüfe im Dashboard, ob der Bereich eingeschaltet und gespeichert ist. Ein ausgeschalteter Bereich ignoriert Knöpfe, Befehle und Ereignisse.

### Einschränkungen

- Für das Wiederherstellen braucht der Bot weitgehende Rechte, am besten „Administrator“.

### Beispiele

- Allgemein → Mehr → Sicherung öffnen.

## Sicherung: Backups

### Anleitung

Ein Backup enthält Rollen, Kategorien, Kanäle, Berechtigungen und Einstellungen.

| Modus | Wirkung |
|---|---|
| **Auffüllen** | Ergänzt, was fehlt. Löscht nichts |
| **Neu aufbauen** | Entfernt den aktuellen Aufbau und stellt den gesicherten her |

Mit **Berechtigungen auffrischen** setzt Auffüllen auch die gesicherten Rechte wieder. Die Sicherung selbst bleibt unverändert, du kannst sie also mehrfach verwenden.

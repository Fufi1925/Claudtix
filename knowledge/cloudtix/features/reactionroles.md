<!-- Erzeugt von tools/knowledge/build.py. Nicht von Hand ändern. -->

# Reaktions-Rollen

## Reaktions-Rollen

> **Prüfbedürftig:** Der Quellcode hat sich seit der letzten Prüfung geändert.

### Beschreibung

Mitglieder geben sich ihre Rollen selbst, per Button, Menü oder Reaktion.

### Funktionsweise

Mitglieder geben sich ihre Rollen selbst. Ein Panel arbeitet mit Buttons, einem Auswahlmenü oder Reaktionen. Reaktionen gehen auch auf einer Nachricht, die es schon gibt.

Mitglieder geben sich ihre Rollen selbst, per Button, Auswahlmenü oder Reaktion. Ein Panel entsteht in drei Schritten: Art, Rollen, Nachricht. Rechts kannst du es ausprobieren, bevor du es sendest. Reaktionen gehen auch auf einer vorhandenen Nachricht. Einzelauswahl, Höchstzahl, Voraussetzung und Ausschluss stehen unter „Erweiterte Einstellungen“.

### Voraussetzungen

- CloudTIX ist auf dem Server.
- Du hast Zugriff auf das Dashboard dieses Servers, etwa über „Server verwalten“ oder eine Freigabe.

### Benötigte Berechtigungen

Der Bot nutzt je nach Einstellung diese Discord-Rechte:
- Kanal ansehen
- Nachrichten senden
- Links einbetten
- Rollen verwalten
- Nachrichten verwalten
- Reaktionen hinzufügen

„Administrator“ deckt alle ab. Die Rollenposition zählt trotzdem.

### Einrichtung

1. Community → Mehr → Reaktions-Rollen öffnen.
2. Buttons, Auswahlmenü oder Reaktionen wählen.
3. Rollen hinzufügen, bei Reaktionen mit je einem Emoji.
4. Kanal wählen, Text anpassen und die Vorschau ausprobieren.
5. „Panel senden“ drücken.

### Bedienung

Panels lassen sich bearbeiten, pausieren, neu senden und löschen. Unter „Erweiterte Einstellungen“ stehen Einzelauswahl, Höchstzahl, Voraussetzung, Ausschluss und Aussehen.

Zugehörige Befehle: `createrr`, `dmrr`

### Dashboard-Navigationspfad

Dashboard → Server auswählen → Community → Mehr → Reaktions-Rollen

### Häufige Fehler

- Die Rolle wird nicht vergeben oder entfernt.
- Das Emoji wird nicht angenommen.
- Die Nachricht wurde gelöscht.
- Reaktionen fehlen auf der Nachricht.
- Bei der Einzelauswahl bleibt die alte Reaktion stehen.
- Reaktions-Rollen reagiert überhaupt nicht.

### Problemlösungen

- **Die Rolle wird nicht vergeben oder entfernt.** Öffne in Discord Servereinstellungen → Rollen und ziehe die Bot-Rolle über die Rolle, die der Bot vergeben soll. Prüfe außerdem, ob der Bot „Rollen verwalten“ hat. Rollen, die zu einer Integration gehören, kann niemand vergeben.
- **Das Emoji wird nicht angenommen.** Eigene Server-Emojis funktionieren nur von Servern, auf denen der Bot ist.
- **Die Nachricht wurde gelöscht.** Das steht am Panel. „Neu senden“ stellt sie mit allen Einstellungen wieder her.
- **Reaktionen fehlen auf der Nachricht.** „Nachrichten prüfen“ setzt sie wieder.
- **Bei der Einzelauswahl bleibt die alte Reaktion stehen.** Dafür braucht der Bot „Nachrichten verwalten“. Die Rolle wird trotzdem ersetzt.
- **Reaktions-Rollen reagiert überhaupt nicht.** Prüfe im Dashboard, ob der Bereich eingeschaltet und gespeichert ist. Ein ausgeschalteter Bereich ignoriert Knöpfe, Befehle und Ereignisse.

### Einschränkungen

- Bis zu 25 Panels je Server.
- 25 Rollen je Panel, bei Reaktionen 20.

### Beispiele

- Ein Panel mit Buttons für Spiele, Musik und Neuigkeiten.

## Reaktions-Rollen: Reaktions-Rollen

> **Prüfbedürftig:** Der Quellcode hat sich seit der letzten Prüfung geändert.

### Anleitung

Mitglieder geben sich ihre Rollen selbst, per Button, Auswahlmenü oder Reaktion.

1. **Dashboard → Reaktions-Rollen** öffnen und die Art wählen.
2. Rollen hinzufügen. Bei Reaktionen hat jede Rolle ein eigenes Emoji.
3. Kanal wählen, Text anpassen und rechts ausprobieren. **Panel senden.**

Reaktionen gehen auch auf einer Nachricht, die es schon gibt: **Vorhandene Nachricht** wählen und sie aus der Liste nehmen oder ihren Link einfügen.

| Erweiterte Einstellung | Wirkung |
|---|---|
| Mehrere Rollen | Aus: Eine neue Rolle ersetzt die bisherige |
| Höchstens | So viele Rollen aus dem Panel darf jemand haben |
| Rolle wieder abgeben | Aus: Die Rolle bleibt, auch ohne Reaktion oder nach einem zweiten Klick |
| Voraussetzung und Ausschluss | Wer das Panel benutzen darf |
| Aussehen | Farbe, Bilder, Fußzeile oder nur Text |

- Ein Menü im Kanal fügt Rollen hinzu. Danach siehst nur du deine Auswahl und kannst dort Rollen abwählen.
- Wurde die Nachricht gelöscht, steht das am Panel. **Neu senden** stellt sie wieder her.
- **Nachrichten prüfen** setzt fehlende Reaktionen wieder.
- Bis zu 25 Panels je Server, mit 25 Rollen je Panel und 20 bei Reaktionen.
- Frühere Reaktions-Rollen und Rollenmenüs wurden übernommen.
- Befehle mit Präfix: `createrr`, `dmrr`.

> [!IMPORTANT]
> Für beide Module braucht der Bot **Rollen verwalten**, und seine Rolle muss über den vergebenen Rollen stehen. Damit eine Einzelauswahl auch die alte Reaktion entfernt, braucht er **Nachrichten verwalten**.

## Reaktions-Rollen: Felder und Grenzwerte

> **Prüfbedürftig:** Der Quellcode hat sich seit der letzten Prüfung geändert.

### Felder

- `dm_enabled`: Schalter an oder aus
- `enabled`: Schalter an oder aus
- `panels`: eigener Aufbau, im Dashboard bearbeiten

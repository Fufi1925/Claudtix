<!-- Erzeugt von tools/knowledge/build.py. Nicht von Hand ändern. -->

# Auto-Rolle

## Auto-Rolle

> **Prüfbedürftig:** Der Quellcode hat sich seit der letzten Prüfung geändert.

### Beschreibung

Wähle die Rollen, die neue Mitglieder und Bots beim Beitritt erhalten.

### Funktionsweise

Neue Mitglieder und neue Bots bekommen beim Beitritt automatisch die gewählten Rollen. Beide Gruppen haben eine eigene Liste und einen eigenen Schalter.

Neue Mitglieder und neue Bots bekommen beim Beitritt automatisch Rollen, bis zu drei je Gruppe. Wähle, wer eine Rolle bekommt, suche die Rollen aus und starte. Rollen über der Bot-Rolle fehlen in der Auswahl. Wartezeit, Regel-Zustimmung, Mindestalter, Ausnahmen und Protokoll stehen unter „Erweiterte Einstellungen“.

### Voraussetzungen

- CloudTIX ist auf dem Server.
- Du hast Zugriff auf das Dashboard dieses Servers, etwa über „Server verwalten“ oder eine Freigabe.

### Benötigte Berechtigungen

Der Bot nutzt je nach Einstellung diese Discord-Rechte:
- Kanal ansehen
- Nachrichten senden
- Links einbetten
- Rollen verwalten

„Administrator“ deckt alle ab. Die Rollenposition zählt trotzdem.

### Einrichtung

1. Community → Mehr → Auto-Rolle öffnen.
2. Wählen, ob Mitglieder, Bots oder beide eine Rolle bekommen.
3. Bis zu drei Rollen je Gruppe aussuchen.
4. „Auto-Rollen starten“ drücken.

### Bedienung

Unter „Erweiterte Einstellungen“ stehen Wartezeit, Regel-Zustimmung, Mindestalter des Kontos, ausgeschlossene Nutzer, Protokoll und erneute Versuche.

Zugehörige Befehle: `autorole`, `autorole bots`, `autorole bots add`, `autorole bots remove`, `autorole config`, `autorole humans`, `autorole humans add`, `autorole humans remove`, `autorole reset`, `autorole reset all`, `autorole reset bots`, `autorole reset humans`

### Dashboard-Navigationspfad

Dashboard → Server auswählen → Community → Mehr → Auto-Rolle

### Häufige Fehler

- Die Rolle wird nicht vergeben oder entfernt.
- Eine Rolle fehlt in der Auswahl.
- Neue Mitglieder bekommen die Rolle erst später.
- Jemand bekommt keine Rolle.
- Auto-Rolle reagiert überhaupt nicht.

### Problemlösungen

- **Die Rolle wird nicht vergeben oder entfernt.** Öffne in Discord Servereinstellungen → Rollen und ziehe die Bot-Rolle über die Rolle, die der Bot vergeben soll. Prüfe außerdem, ob der Bot „Rollen verwalten“ hat. Rollen, die zu einer Integration gehören, kann niemand vergeben.
- **Eine Rolle fehlt in der Auswahl.** Sie steht über der Bot-Rolle oder gehört einer Integration. Schiebe die Bot-Rolle in Discord darüber.
- **Neue Mitglieder bekommen die Rolle erst später.** Prüfe unter „Erweiterte Einstellungen“ die Wartezeit und „Auf die Regel-Zustimmung warten“.
- **Jemand bekommt keine Rolle.** Das Konto ist jünger als das Mindestalter, der Nutzer ist ausgeschlossen oder die Gruppe ist ausgeschaltet. Mit einem Protokollkanal meldet CloudTIX den Grund.
- **Auto-Rolle reagiert überhaupt nicht.** Prüfe im Dashboard, ob der Bereich eingeschaltet und gespeichert ist. Ein ausgeschalteter Bereich ignoriert Knöpfe, Befehle und Ereignisse.

### Einschränkungen

- Höchstens 3 Rollen für Mitglieder und 3 für Bots. Längere Listen von früher arbeiten weiter und lassen sich nur kürzen.
- Gilt für neue Beitritte, nicht für vorhandene Mitglieder.

### Beispiele

- Neue Mitglieder bekommen Mitglied, neue Bots bekommen Bot.

## Auto-Rolle: Auto-Rollen

> **Prüfbedürftig:** Der Quellcode hat sich seit der letzten Prüfung geändert.

### Anleitung

Neue Mitglieder und neue Bots bekommen ihre Rollen von selbst.

1. **Dashboard → Auto-Rollen** öffnen und wählen, wer eine Rolle bekommt.
2. Bis zu drei Rollen für Mitglieder und drei für Bots aussuchen. Rollen, die der Bot nicht vergeben kann, fehlen in der Auswahl.
3. **Auto-Rollen starten.** Beide Gruppen lassen sich einzeln ausschalten.

| Erweiterte Einstellung | Wirkung |
|---|---|
| Rollen vergeben | Sofort oder nach bis zu 24 Stunden. Ein Neustart des Bots ändert daran nichts |
| Auf die Regel-Zustimmung warten | Rollen erst, wenn das Mitglied die Serverregeln in Discord angenommen hat |
| Mindestalter des Kontos | Jüngere Konten bekommen keine Rolle. Gilt nicht für Bots |
| Ausgeschlossene Nutzer | Bekommen auch beim erneuten Beitritt nichts |
| Protokoll | Meldet vergebene Rollen und Fehler mit Grund. Viele Beitritte werden zu einer Meldung |
| Automatisch erneut versuchen | Bei Störungen von Discord bis zu dreimal |

- Listen mit mehr als drei Rollen aus der Zeit vor dem Umbau arbeiten weiter. Du kannst sie kürzen, aber nicht verlängern.
- Befehle mit Präfix: `autorole`, `autorole humans add`, `autorole bots add`, `autorole reset`.

## Auto-Rolle: Felder und Grenzwerte

> **Prüfbedürftig:** Der Quellcode hat sich seit der letzten Prüfung geändert.

### Felder

- `bots`: eigener Aufbau, im Dashboard bearbeiten
- `bots_enabled`: Schalter an oder aus
- `delay`: Zahl von 0 bis 86400
- `enabled`: Schalter an oder aus
- `exempt_members`: eigener Aufbau, im Dashboard bearbeiten
- `humans`: eigener Aufbau, im Dashboard bearbeiten
- `humans_enabled`: Schalter an oder aus
- `log_channel`: eigener Aufbau, im Dashboard bearbeiten
- `log_failed`: Schalter an oder aus
- `log_given`: Schalter an oder aus
- `min_account_days`: Zahl von 0 bis 365
- `retry`: Schalter an oder aus
- `wait_for_rules`: Schalter an oder aus

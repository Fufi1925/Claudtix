<!-- Erzeugt von tools/knowledge/build.py. Nicht von Hand ändern. -->

# Vanity-Rollen

## Vanity-Rollen

> **Prüfbedürftig:** Der Quellcode hat sich seit der letzten Prüfung geändert.

### Beschreibung

Vergib eine Rolle, wenn Mitglieder deinen Server in ihrem Status erwähnen.

### Funktionsweise

Mitglieder mit deinem Einladungslink im Discord-Status bekommen eine Rolle. Fehlt der Text, geht die Rolle nach einer einstellbaren Wartezeit wieder weg. Wer offline oder unsichtbar ist, behält sie.

Mitglieder mit deinem Einladungslink im Discord-Status bekommen eine Rolle. Trage den Link ein und wähle die Rolle, rechts siehst du, welcher Status zählt. Wer offline ist, behält seine Rolle. Wartezeit, Ausnahmen und eigene Protokollnachrichten stehen unter „Erweiterte Einstellungen“.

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

1. Community → Mehr → Vanity-Rollen öffnen.
2. Einladungslink eintragen und eine Rolle wählen.
3. Rechts ausprobieren, welcher Status zählt.
4. „Regel anlegen“ drücken. Mitglieder, die den Text schon tragen, bekommen die Rolle gleich.

### Bedienung

„Jetzt abgleichen“ prüft alle sichtbaren Mitglieder. Unter „Erweiterte Einstellungen“ stehen Wartezeit, Ausnahmen und eigene Protokollnachrichten.

Zugehörige Befehle: `vanity`, `vanity add`, `vanity remove`, `vanity sync`

### Dashboard-Navigationspfad

Dashboard → Server auswählen → Community → Mehr → Vanity-Rollen

### Häufige Fehler

- Die Rolle wird nicht vergeben oder entfernt.
- Jemand hat den Text im Status, bekommt aber keine Rolle.
- Die Rolle bleibt, obwohl die Person offline ist.
- Vanity-Rollen reagiert überhaupt nicht.

### Problemlösungen

- **Die Rolle wird nicht vergeben oder entfernt.** Öffne in Discord Servereinstellungen → Rollen und ziehe die Bot-Rolle über die Rolle, die der Bot vergeben soll. Prüfe außerdem, ob der Bot „Rollen verwalten“ hat. Rollen, die zu einer Integration gehören, kann niemand vergeben.
- **Jemand hat den Text im Status, bekommt aber keine Rolle.** Ist die Person offline oder unsichtbar, zeigt Discord keinen Status. Fehlt der Link und steht nur das Wort im Status, schalte in der Regel „Auch ohne Link zählen“ ein. Hat dein Team die Rolle von Hand entfernt, bleibt sie weg, bis der Text einmal fehlte.
- **Die Rolle bleibt, obwohl die Person offline ist.** Das ist so gewollt. CloudTIX entfernt die Rolle erst, wenn die Person online ist und der Text fehlt.
- **Vanity-Rollen reagiert überhaupt nicht.** Prüfe im Dashboard, ob der Bereich eingeschaltet und gespeichert ist. Ein ausgeschalteter Bereich ignoriert Knöpfe, Befehle und Ereignisse.

### Einschränkungen

- Bis zu 20 Regeln je Server.
- Verlauf 30 Tage.

### Beispiele

- „.gg/deinserver“ im Status vergibt die Rolle Unterstützer.

## Vanity-Rollen: Vanity-Rollen

> **Prüfbedürftig:** Der Quellcode hat sich seit der letzten Prüfung geändert.

### Anleitung

Mitglieder mit deinem Einladungslink im Discord-Status bekommen automatisch eine Rolle.

1. **Dashboard → Vanity-Rollen** öffnen und den Link eintragen, zum Beispiel `.gg/dein-server`.
2. Eine Rolle wählen. Rechts siehst du sofort, welcher Status zählt.
3. **Regel anlegen.** Wer den Text schon trägt, bekommt die Rolle gleich.

| Situation | Was CloudTIX tut |
|---|---|
| Mitglied ist offline oder unsichtbar | Nichts. Discord zeigt dann keinen Status, die Rolle bleibt |
| Text fehlt | Rolle nach einer Minute entziehen. Die Wartezeit ist einstellbar |
| Dein Team nimmt die Rolle von Hand weg | Sie bleibt weg, bis der Text einmal fehlte. Auf Wunsch kommt sie zurück |
| Mitglied hatte die Rolle schon vorher | Sie wird nie entzogen |
| Neustart oder Verbindungsabbruch | Abgleich ohne Meldung, solange sich nichts geändert hat |

- **Auch ohne Link zählen:** Das Wort allein genügt. Regeln aus der Zeit vor dem Umbau arbeiten weiter so.
- **Erweiterte Einstellungen:** Wartezeit, Ausnahmen, eigene Protokollnachrichten mit Vorschau und Test. Viele Änderungen auf einmal werden zu einer Protokollzeile.
- Bis zu 20 Regeln je Server. Der Verlauf reicht 30 Tage zurück.
- Befehle mit Präfix: `vanity`, `vanity add`, `vanity remove`, `vanity sync`.

> [!IMPORTANT]
> Der Bot braucht **Rollen verwalten**, und seine Rolle muss über der vergebenen Rolle stehen.

## Vanity-Rollen: Felder und Grenzwerte

> **Prüfbedürftig:** Der Quellcode hat sich seit der letzten Prüfung geändert.

### Felder

- `enabled`: Schalter an oder aus
- `exempt_members`: eigener Aufbau, im Dashboard bearbeiten
- `exempt_roles`: eigener Aufbau, im Dashboard bearbeiten
- `granted_message`: eigener Aufbau, im Dashboard bearbeiten
- `log_granted`: Schalter an oder aus
- `log_removed`: Schalter an oder aus
- `remove_after`: Zahl von 0 bis 1440
- `removed_message`: eigener Aufbau, im Dashboard bearbeiten
- `restore`: Schalter an oder aus
- `rules`: eigener Aufbau, im Dashboard bearbeiten

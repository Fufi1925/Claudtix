<!-- Erzeugt von tools/knowledge/build.py. Nicht von Hand ändern. -->

# Zählen

## Zählen

> **Prüfbedürftig:** Der Quellcode hat sich seit der letzten Prüfung geändert.

### Beschreibung

Richte den Zählkanal ein und lege fest, was bei einer falschen Zahl passiert.

### Funktionsweise

Mitglieder zählen in einem Kanal gemeinsam hoch. Der Bot prüft jede Zahl und reagiert auf Fehler nach deinen Regeln.

### Voraussetzungen

- CloudTIX ist auf dem Server.
- Du hast Zugriff auf das Dashboard dieses Servers, etwa über „Server verwalten“ oder eine Freigabe.

### Benötigte Berechtigungen

Der Bot nutzt je nach Einstellung diese Discord-Rechte:
- Kanal ansehen
- Nachrichten senden
- Links einbetten
- Nachrichten verwalten
- Reaktionen hinzufügen

„Administrator“ deckt alle ab. Die Rollenposition zählt trotzdem.

### Einrichtung

1. Community → Zählen öffnen.
2. „Zählen aktiv“ einschalten und den Kanal wählen.
3. Festlegen, ob ein Fehler auf 0 zurücksetzt oder weitergezählt wird.
4. Speichern.

### Bedienung

Zugehörige Befehle: `counting`, `counting alternate`, `counting channel`, `counting config`, `counting disable`, `counting enable`, `counting reset`, `counting stats`

### Dashboard-Navigationspfad

Dashboard → Server auswählen → Community → Zählen

### Häufige Fehler

- Der Bot löscht falsche Zahlen nicht oder setzt keinen Haken.
- Der Zähler steht falsch.
- Zählen reagiert überhaupt nicht.

### Problemlösungen

- **Der Bot löscht falsche Zahlen nicht oder setzt keinen Haken.** Im Zählkanal braucht der Bot Schreibrechte, „Nachrichten verwalten“ und „Reaktionen hinzufügen“.
- **Der Zähler steht falsch.** Unter „Zähler verwalten“ den Stand von Hand setzen.
- **Zählen reagiert überhaupt nicht.** Prüfe im Dashboard, ob der Bereich eingeschaltet und gespeichert ist. Ein ausgeschalteter Bereich ignoriert Knöpfe, Befehle und Ereignisse.

### Einschränkungen

- Meilensteine von 0 bis 10000, 0 schaltet sie ab.

### Beispiele

- Community → Zählen öffnen.

## Zählen: Felder und Grenzwerte

> **Prüfbedürftig:** Der Quellcode hat sich seit der letzten Prüfung geändert.

### Felder

- `allow_chat`: Schalter an oder aus
- `channel`: vorhandener Kanal
- `current`: Zahl von 0 bis 2147483647
- `delete_wrong`: Schalter an oder aus
- `double_post_mode`: Auswahl aus reset, continue, Standard
- `enabled`: Schalter an oder aus
- `milestone_every`: Zahl von 0 bis 10000
- `mode`: Auswahl aus reset, continue
- `react_success`: Schalter an oder aus
- `require_alternate`: Schalter an oder aus
- `save_record`: Schalter an oder aus
- `success_emoji`: Text mit höchstens 64 Zeichen
- `wrong_number_mode`: Auswahl aus reset, continue, Standard

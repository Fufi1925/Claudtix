<!-- Erzeugt von tools/knowledge/build.py. Nicht von Hand ändern. -->

# Level-System

## Level-System

### Beschreibung

Lege fest, wie Mitglieder Erfahrungspunkte sammeln und Rollen freischalten.

### Funktionsweise

Mitglieder sammeln Erfahrungspunkte fürs Schreiben und steigen im Level auf. Ab bestimmten Leveln vergibt der Bot Belohnungsrollen.

Hier konfigurierst du das Level-System des ausgewählten Servers. Prüfe die angebotenen XP-Einstellungen, Ausnahmen und Belohnungen. Die Rangliste zeigt den Fortschritt der Mitglieder.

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

„Administrator“ deckt alle ab. Die Rollenposition zählt trotzdem.

### Einrichtung

1. Community → Level-System öffnen und einschalten.
2. Minimale und maximale XP sowie die Abklingzeit festlegen.
3. Kanal für Level-Meldungen wählen oder leer lassen.
4. Belohnungsrollen je Level eintragen.
5. Speichern.

### Bedienung

Zugehörige Befehle: `leaderboard`, `level`, `level addxp`, `level announce`, `level autodelete`, `level card`, `level channel`, `level color`, `level cooldown`, `level exclude`, `level exclude add`, `level exclude remove`, `level message`, `level multiplier`, `level multiplier remove`, `level multiplier set`, `level off`, `level on`, `level placeholders`, `level reset`, `level reward`, `level reward add`, `level reward remove`, `level setlevel`, `level setxp`, `level stack`, `level stats`, `level thumbnail`, `level xp`, `rank`

### Dashboard-Navigationspfad

Dashboard → Server auswählen → Community → Level-System

### Häufige Fehler

- Die Rolle wird nicht vergeben oder entfernt.
- Jemand bekommt keine XP.
- Belohnungsrollen fehlen bei vorhandenen Mitgliedern.
- Level-System reagiert überhaupt nicht.

### Problemlösungen

- **Die Rolle wird nicht vergeben oder entfernt.** Öffne in Discord Servereinstellungen → Rollen und ziehe die Bot-Rolle über die Rolle, die der Bot vergeben soll. Prüfe außerdem, ob der Bot „Rollen verwalten“ hat. Rollen, die zu einer Integration gehören, kann niemand vergeben.
- **Jemand bekommt keine XP.** Zwischen zwei XP-Gewinnen liegt die Abklingzeit. In ausgeschlossenen Kanälen oder mit ausgeschlossenen Rollen gibt es keine XP.
- **Belohnungsrollen fehlen bei vorhandenen Mitgliedern.** Nutze den Abgleich der Belohnungsrollen im Dashboard. Er vergibt die Rollen passend zum aktuellen Level.
- **Level-System reagiert überhaupt nicht.** Prüfe im Dashboard, ob der Bereich eingeschaltet und gespeichert ist. Ein ausgeschalteter Bereich ignoriert Knöpfe, Befehle und Ereignisse.

### Einschränkungen

- XP je Nachricht von 1 bis 1000, Abklingzeit von 1 bis 86400 Sekunden.

### Beispiele

- /level rank

## Level-System: Level, Gewinnspiele und mehr

### Anleitung

| Funktion | Kurz erklärt |
|---|---|
| **Level** | Erfahrungspunkte, Ranglisten und Belohnungsrollen |
| **Gewinnspiele** | Teilnahme per Knopf, Bedingungen, mehrere Gewinner |
| **Einladungen** | Zeigt, wer wen eingeladen hat |
| **Booster** | Dankeschön für Server-Boosts |
| **Join to Create** | Eigene Sprachkanäle beim Betreten eines Startkanals |
| **Bewerbungen** | Formulare mit Prüfung im Dashboard |

## Level-System: Felder und Grenzwerte

### Felder

- `announce_mode`: Auswahl aus channel, dm, off
- `card_style`: Auswahl aus image, text
- `channel`: vorhandener Kanal
- `command_delete_after`: Zahl von 0 bis 86400
- `cooldown_seconds`: Zahl von 1 bis 86400
- `delete_after`: Zahl von 0 bis 86400
- `delete_command_message`: Schalter an oder aus
- `embed_color`: Zahl von 0 bis 16777215
- `level_message`: Text mit höchstens 1000 Zeichen
- `max_xp`: Zahl von 1 bis 1000
- `min_xp`: Zahl von 1 bis 1000
- `stack_roles`: Schalter an oder aus
- `thumbnail_enabled`: Schalter an oder aus

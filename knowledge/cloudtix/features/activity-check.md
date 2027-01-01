<!-- Erzeugt von tools/knowledge/build.py. Nicht von Hand ändern. -->

# Aktivitäts-Check

## Aktivitäts-Check

### Beschreibung

Fordere eine Rückmeldung vom Team an und sieh, wer schon geantwortet hat.

### Funktionsweise

Der Bot fragt dein Team per Knopf, wer aktiv ist, und trennt am Ende Reagiert und Nicht reagiert.

Unter Team-Alltag → Aktivitäts-Check Kanal, Teamrollen, Titel, Nachrichtensprache und Dauer einstellen. Keine Rollenwahl übernimmt Teamliste/Team-Update. Änderungen speichern, dann Check starten. Mitglieder bestätigen per Button. Nach Ablauf oder Beenden veröffentlicht CloudTIX Reagiert und Nicht reagiert. Optional werden Aktiv-/Inaktiv-Rollen vergeben. Nachricht, Farbe, Bestätigungsbutton, Auswertungstext und Bild/GIF als direkter HTTPS-Link sind anpassbar. Bis zu drei Checks gleichzeitig und 1000 Teilnehmende pro Check.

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

1. Support & Team → Mehr → Aktivitäts-Check öffnen.
2. Kanal, Rollen, Titel und Dauer festlegen.
3. Speichern.
4. „Check starten“.

### Bedienung

Zugehörige Befehle: `activity cancel`, `activity end`, `activity list`, `activity report`, `activity start`, `shift history`, `shift list`, `shift off`, `shift on`, `shift panel`, `shift pause`, `shift resume`, `shift stats`, `shift week`

### Dashboard-Navigationspfad

Dashboard → Server auswählen → Support & Team → Mehr → Aktivitäts-Check

### Häufige Fehler

- Die Rolle wird nicht vergeben oder entfernt.
- Aktivitäts-Check reagiert überhaupt nicht.

### Problemlösungen

- **Die Rolle wird nicht vergeben oder entfernt.** Öffne in Discord Servereinstellungen → Rollen und ziehe die Bot-Rolle über die Rolle, die der Bot vergeben soll. Prüfe außerdem, ob der Bot „Rollen verwalten“ hat. Rollen, die zu einer Integration gehören, kann niemand vergeben.
- **Aktivitäts-Check reagiert überhaupt nicht.** Prüfe im Dashboard, ob der Bereich eingeschaltet und gespeichert ist. Ein ausgeschalteter Bereich ignoriert Knöpfe, Befehle und Ereignisse.

### Einschränkungen

- Bis zu drei Checks gleichzeitig mit je 1000 Personen.

### Beispiele

- /activity start minutes:1440 role:@Support title:Wöchentlicher Check

## Aktivitäts-Check: Aktivitäts-Check

### Anleitung

Der Bot fragt dein Team, wer noch aktiv ist, und trennt am Ende **Reagiert** und **Nicht reagiert**.

```text
/activity start minutes:1440 role:@Support title:Wöchentlicher Check
/activity list
/activity report check_id:<ID>
/activity end check_id:<ID>
```

Bis zu drei Checks mit je 1000 Personen laufen gleichzeitig. Vorgaben und Rollen für aktive oder inaktive Mitglieder stellst du im Dashboard ein.

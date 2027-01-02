<!-- Erzeugt von tools/knowledge/build.py. Nicht von Hand ändern. -->

# AutoMod

## AutoMod

> **Prüfbedürftig:** Der Quellcode hat sich seit der letzten Prüfung geändert.

### Beschreibung

Wähle die Filter und lege fest, wie der Bot auf Verstöße reagiert.

### Funktionsweise

AutoMod prüft neue und bearbeitete Nachrichten: Spam, Wiederholungen, fremde Einladungen, Massen-Erwähnungen, Links, Emojis, Großbuchstaben und eigene Wortregeln. Treffen mehrere zu, folgt nur die strengste Maßnahme.

Im AutoMod-Bereich richtest du die angebotenen Moderationsfilter und Ausnahmen ein. Prüfe Aktivierung, Grenzwerte und Aktionen, bevor du speicherst. Teste Regeln anschließend mit Rücksicht auf deine Community.

### Voraussetzungen

- CloudTIX ist auf dem Server.
- Du hast Zugriff auf das Dashboard dieses Servers, etwa über „Server verwalten“ oder eine Freigabe.

### Benötigte Berechtigungen

Der Bot nutzt je nach Einstellung diese Discord-Rechte:
- Kanal ansehen
- Nachrichten senden
- Links einbetten
- Mitglieder bannen
- Mitglieder kicken
- Mitglieder im Timeout
- Nachrichten verwalten

„Administrator“ deckt alle ab. Die Rollenposition zählt trotzdem.

### Einrichtung

1. Sicherheit → AutoMod öffnen.
2. Regeln wählen, die Empfehlung ist ausgewählt.
3. Maßnahme wählen: Timeout, Löschen, Verwarnen oder Nur protokollieren. Kicken und Bannen gibt es danach je Regel.
4. Ausgenommene Rollen und Protokollkanal festlegen.
5. Rechte prüfen und „AutoMod starten“ drücken.
6. Mit einem normalen Mitgliedskonto testen.

### Bedienung

Zugehörige Befehle: `automod`, `automod config`, `automod disable`, `automod enable`, `automod ignore`, `automod ignore channel`, `automod ignore reset`, `automod ignore role`, `automod ignore show`, `automod logging`, `automod punishment`, `automod unignore`, `automod unignore channel`, `automod unignore role`

### Dashboard-Navigationspfad

Dashboard → Server auswählen → Sicherheit → AutoMod

### Häufige Fehler

- AutoMod reagiert bei mir nicht.
- AutoMod löscht normale Nachrichten.
- Der Bot löscht nicht oder gibt keinen Timeout.
- AutoMod reagiert überhaupt nicht.

### Problemlösungen

- **AutoMod reagiert bei mir nicht.** Serverinhaber und alle mit „Nachrichten verwalten“ sind ausgenommen. Teste mit einem normalen Konto.
- **AutoMod löscht normale Nachrichten.** Erhöhe die Grenze der Regel oder nimm Kanal oder Rolle aus. Mit „Nur protokollieren“ siehst du, was die Regel treffen würde.
- **Der Bot löscht nicht oder gibt keinen Timeout.** Der Bot braucht „Nachrichten verwalten“ und für Maßnahmen „Mitglieder im Timeout“, „Mitglieder kicken“ oder „Mitglieder bannen“. Seine Rolle muss über der des Mitglieds stehen.
- **AutoMod reagiert überhaupt nicht.** Prüfe im Dashboard, ob der Bereich eingeschaltet und gespeichert ist. Ein ausgeschalteter Bereich ignoriert Knöpfe, Befehle und Ereignisse.

### Einschränkungen

- Timeout bis zu 28 Tage.
- 10 eigene Wortregeln mit je 50 Wörtern.
- Zeitfenster von 2 bis 120 Sekunden.

### Beispiele

- Eine eigene Website erlauben: Links aufklappen und die Adresse unter „Zusätzlich erlaubte Websites“ eintragen.

## AutoMod: Automod

> **Prüfbedürftig:** Der Quellcode hat sich seit der letzten Prüfung geändert.

### Anleitung

AutoMod prüft neue und bearbeitete Nachrichten. Treffen mehrere Regeln zu, entscheidet die strengste, und es folgt nur eine Maßnahme.

1. **Dashboard → AutoMod** öffnen und Regeln wählen. Die Empfehlung ist ausgewählt.
2. Maßnahme, ausgenommene Rollen und Protokollkanal festlegen.
3. Rechte prüfen und **AutoMod starten**.

| Regel | Findet |
|---|---|
| Spam | Zu viele Nachrichten in kurzer Zeit |
| Wiederholungen | Dieselbe Nachricht mehrmals, auch in verschiedenen Kanälen |
| Fremde Einladungen | Einladungen zu anderen Servern, der eigene ist erlaubt |
| Massen-Erwähnungen | Viele Personen oder Rollen in einer Nachricht |
| Links | Websites außer Discord, Spotify, GIFs und deiner Liste |
| Emoji-Flut, Großbuchstaben | Nachrichten voller Emojis oder Großbuchstaben |
| Eigene Wortregeln | Bis zu 10 Regeln mit je 50 Wörtern oder Sätzen |

- **Maßnahmen:** nur protokollieren, löschen, verwarnen, Timeout bis 28 Tage, kicken oder bannen.
- **Ausgenommen** sind der Serverbesitz und alle, die Nachrichten verwalten dürfen. Das Team kannst du einschließen. Kategorien und Threads zählen mit.
- **Protokoll:** Viele Verstöße hintereinander werden zu einer Meldung. Nachrichtentexte speichert CloudTIX nie.
- **Filter von Discord** blockiert anstößige Wörter, bevor sie jemand sieht. Der Bot braucht dafür „Server verwalten“.
- **Kein doppeltes Eingreifen:** @everyone übernimmt Anti-Nuke, wenn es diesen Bereich schützt. Den Köderkanal übernimmt der Honeypot.

## AutoMod: Felder und Grenzwerte

> **Prüfbedürftig:** Der Quellcode hat sich seit der letzten Prüfung geändert.

### Felder

- `allowed_domains`: eigener Aufbau, im Dashboard bearbeiten
- `confirm_off`: Schalter an oder aus
- `enabled`: Schalter an oder aus
- `explicit`: Schalter an oder aus
- `ignored_channels`: eigener Aufbau, im Dashboard bearbeiten
- `ignored_roles`: eigener Aufbau, im Dashboard bearbeiten
- `log_channel`: eigener Aufbau, im Dashboard bearbeiten
- `notify`: Schalter an oder aus
- `protect_staff`: Schalter an oder aus
- `rules`: eigener Aufbau, im Dashboard bearbeiten
- `word_rules`: eigener Aufbau, im Dashboard bearbeiten

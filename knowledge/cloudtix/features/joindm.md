<!-- Erzeugt von tools/knowledge/build.py. Nicht von Hand ändern. -->

# Beitritts-DM

## Beitritts-DM

### Beschreibung

Schreibe die private Nachricht, die neue Mitglieder beim Beitritt erhalten.

### Funktionsweise

Neue Mitglieder erhalten eine private Nachricht. Verzögerung und Mindestalter des Kontos sind einstellbar.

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

1. Community → Mehr → Beitritts-DM öffnen.
2. Überschrift, Text und optional einen Knopf mit Link eintragen.
3. Verzögerung und Mindest-Kontoalter festlegen.
4. Testnachricht an dich selbst schicken und speichern.

### Bedienung

Zugehörige Befehle: `joindm`, `joindm message`, `joindm off`, `joindm on`, `joindm test`

### Dashboard-Navigationspfad

Dashboard → Server auswählen → Community → Mehr → Beitritts-DM

### Häufige Fehler

- Die Nachricht kommt nicht an.
- Beitritts-DM reagiert überhaupt nicht.

### Problemlösungen

- **Die Nachricht kommt nicht an.** Die Person hat Direktnachrichten geschlossen. Das kann kein Bot umgehen. Der Zähler „DMs waren zu“ zeigt, wie oft das passiert.
- **Beitritts-DM reagiert überhaupt nicht.** Prüfe im Dashboard, ob der Bereich eingeschaltet und gespeichert ist. Ein ausgeschalteter Bereich ignoriert Knöpfe, Befehle und Ereignisse.

### Einschränkungen

- Bei Raids sollte die Beitritts-DM aus sein, weil viele DMs auf einmal bei Discord auffallen.

### Beispiele

- Community → Mehr → Beitritts-DM öffnen.

## Beitritts-DM: Felder und Grenzwerte

### Felder

- `colour`: Zahl von 0 bis 16777215
- `delay_seconds`: Zahl von 0 bis 3600
- `enabled`: Schalter an oder aus
- `footer`: Text mit höchstens 1000 Zeichen
- `message`: Text mit höchstens 1900 Zeichen
- `min_account_days`: Zahl von 0 bis 3650
- `title`: Text mit höchstens 256 Zeichen

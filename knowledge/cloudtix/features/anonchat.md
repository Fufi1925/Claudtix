<!-- Erzeugt von tools/knowledge/build.py. Nicht von Hand ändern. -->

# Anonymer Chat

## Anonymer Chat

### Beschreibung

Wähle die Kanäle, in denen der Bot Beiträge ohne Namen veröffentlicht.

### Funktionsweise

In einem anonymen Kanal löscht der Bot jede Nachricht sofort und postet sie ohne Absender neu. Das Team sieht den Absender im Protokoll des Dashboards.

### Voraussetzungen

- CloudTIX ist auf dem Server.
- Du hast Zugriff auf das Dashboard dieses Servers, etwa über „Server verwalten“ oder eine Freigabe.

### Benötigte Berechtigungen

Der Bot nutzt je nach Einstellung diese Discord-Rechte:
- Kanal ansehen
- Nachrichten senden
- Links einbetten
- Nachrichten verwalten
- Webhooks verwalten

„Administrator“ deckt alle ab. Die Rollenposition zählt trotzdem.

### Einrichtung

1. Community → Mehr → Anonymer Chat öffnen.
2. Kanal hinzufügen.
3. Regeln für Rollen, Kontoalter, Links und Bilder festlegen.
4. Speichern und „In Discord testen“.

### Bedienung

Die Bedienung erfolgt im Dashboard.

### Dashboard-Navigationspfad

Dashboard → Server auswählen → Community → Mehr → Anonymer Chat

### Häufige Fehler

- Nachrichten bleiben mit Namen stehen.
- Anonymer Chat reagiert überhaupt nicht.

### Problemlösungen

- **Nachrichten bleiben mit Namen stehen.** Der Bot braucht im Kanal „Nachrichten verwalten“ und „Nachrichten senden“. Prüfe, ob „Kanal ist anonym“ eingeschaltet ist.
- **Anonymer Chat reagiert überhaupt nicht.** Prüfe im Dashboard, ob der Bereich eingeschaltet und gespeichert ist. Ein ausgeschalteter Bereich ignoriert Knöpfe, Befehle und Ereignisse.

### Einschränkungen

- Anonym nur gegenüber anderen Mitgliedern. Wer das Dashboard öffnen darf, sieht den Absender.

### Beispiele

- Community → Mehr → Anonymer Chat öffnen.

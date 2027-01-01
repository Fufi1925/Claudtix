<!-- Erzeugt von tools/knowledge/build.py. Nicht von Hand ändern. -->

# Discord Kontrolle

## Discord Kontrolle

### Beschreibung

Wähle den Kanal und die Teamrollen für die Prüfung von Roblox-Profilen.

### Funktionsweise

Mitglieder nennen ihren Roblox-Namen und bestätigen ihr Profil. Danach nimmt das Team die Karte an oder lehnt sie ab.

Mitglieder geben ihren Roblox-Namen im Kanal an und bestätigen ihr Profil. Das Team prüft die Karte und nimmt an oder lehnt ab.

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

1. Support & Team → Mehr → Discord Kontrolle öffnen.
2. Kanal und Teamrollen wählen.
3. Einschalten und speichern.

### Bedienung

Die Bedienung erfolgt im Dashboard.

### Dashboard-Navigationspfad

Dashboard → Server auswählen → Support & Team → Mehr → Discord Kontrolle

### Häufige Fehler

- Der Bot schreibt nicht in den gewählten Kanal.
- Discord Kontrolle reagiert überhaupt nicht.

### Problemlösungen

- **Der Bot schreibt nicht in den gewählten Kanal.** Öffne die Kanaleinstellungen → Berechtigungen und prüfe für die Bot-Rolle „Kanal ansehen“, „Nachrichten senden“ und „Links einbetten“. Ein rotes X bei einer anderen Rolle des Bots oder in der Kategorie kann das Senden verhindern. Wähle den Kanal danach im Dashboard erneut aus und speichere.
- **Discord Kontrolle reagiert überhaupt nicht.** Prüfe im Dashboard, ob der Bereich eingeschaltet und gespeichert ist. Ein ausgeschalteter Bereich ignoriert Knöpfe, Befehle und Ereignisse.

### Einschränkungen

Im Quellstand ist keine besondere Grenze dokumentiert.

### Beispiele

- Support & Team → Mehr → Discord Kontrolle öffnen.

## Discord Kontrolle: Discord-Kontrolle

### Anleitung

Mitglieder nennen in einem Kanal ihren Roblox-Namen und bestätigen ihr Profil. Danach prüft dein Team die Karte und nimmt an oder lehnt ab. Eingerichtet wird das unter **Support & Team → Mehr → Discord Kontrolle**.

## Discord Kontrolle: Felder und Grenzwerte

### Felder

- `channel`: vorhandener Kanal
- `enabled`: Schalter an oder aus
- `review_text`: Text mit höchstens 500 Zeichen
- `review_title`: Text mit höchstens 80 Zeichen
- `sticky_text`: Text mit höchstens 500 Zeichen
- `sticky_title`: Text mit höchstens 80 Zeichen
- `team_role_ids`: vorhandene Rollen

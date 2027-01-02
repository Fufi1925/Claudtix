<!-- Erzeugt von tools/knowledge/build.py. Nicht von Hand ändern. -->

# Booster

## Booster

> **Prüfbedürftig:** Der Quellcode hat sich seit der letzten Prüfung geändert.

### Beschreibung

CloudTIX bedankt sich für jeden Server-Boost und vergibt Belohnungs-Rollen.

### Funktionsweise

Boostet jemand den Server, sendet der Bot einmal eine Nachricht und vergibt auf Wunsch Rollen. Endet der Boost, nimmt er die Rollen wieder zurück.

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

1. Community → Mehr → Booster öffnen.
2. Kanal wählen und Text anpassen.
3. Optional Belohnungs-Rollen und einen Banner wählen.
4. „Testnachricht senden“ und speichern.

### Bedienung

Zugehörige Befehle: `boost`, `boost autodel`, `boost channel`, `boost channel add`, `boost channel remove`, `boost config`, `boost embed`, `boost image`, `boost message`, `boost ping`, `boost reset`, `boost test`, `boost thumbnail`, `boostrole`, `boostrole add`, `boostrole config`, `boostrole remove`, `boostrole reset`

### Dashboard-Navigationspfad

Dashboard → Server auswählen → Community → Mehr → Booster

### Häufige Fehler

- Die Rolle wird nicht vergeben oder entfernt.
- Der Bot schreibt nicht in den gewählten Kanal.
- Ein zweiter Boost derselben Person wird nicht gemeldet.
- Booster reagiert überhaupt nicht.

### Problemlösungen

- **Die Rolle wird nicht vergeben oder entfernt.** Öffne in Discord Servereinstellungen → Rollen und ziehe die Bot-Rolle über die Rolle, die der Bot vergeben soll. Prüfe außerdem, ob der Bot „Rollen verwalten“ hat. Rollen, die zu einer Integration gehören, kann niemand vergeben.
- **Der Bot schreibt nicht in den gewählten Kanal.** Öffne die Kanaleinstellungen → Berechtigungen und prüfe für die Bot-Rolle „Kanal ansehen“, „Nachrichten senden“ und „Links einbetten“. Ein rotes X bei einer anderen Rolle des Bots oder in der Kategorie kann das Senden verhindern. Wähle den Kanal danach im Dashboard erneut aus und speichere.
- **Ein zweiter Boost derselben Person wird nicht gemeldet.** In den Discord-Servereinstellungen muss die Systemnachricht bei Boosts eingeschaltet sein. Nur daran ist ein weiterer Boost erkennbar.
- **Booster reagiert überhaupt nicht.** Prüfe im Dashboard, ob der Bereich eingeschaltet und gespeichert ist. Ein ausgeschalteter Bereich ignoriert Knöpfe, Befehle und Ereignisse.

### Einschränkungen

- Eigener Banner bis 3 MB.
- Bis zu zehn Kanäle und 25 Belohnungs-Rollen.

### Beispiele

- >boost test

## Booster: Booster

> **Prüfbedürftig:** Der Quellcode hat sich seit der letzten Prüfung geändert.

### Anleitung

CloudTIX bedankt sich bei jedem, der deinen Server boostet.

1. **Dashboard → Booster** öffnen und einen Kanal wählen.
2. Text anpassen. Die Vorschau rechts zeigt sofort, wie die Nachricht in Discord aussieht.
3. Auf Wunsch **Belohnungs-Rollen** wählen. Auch Mitglieder, die schon boosten, bekommen sie.
4. **Testnachricht senden**, dann speichern.

- Jeder Boost wird einmal gemeldet. Mehrere Boosts derselben Person erkennt CloudTIX an der Systemnachricht von Discord. Dafür muss in den Servereinstellungen die Nachricht bei Boosts eingeschaltet sein.
- Endet ein Boost, nimmt CloudTIX die Belohnungs-Rollen zurück. Unter **Erweiterte Einstellungen** schaltest du das aus.
- Der Verlauf beginnt mit der Aktualisierung des Bots und reicht 180 Tage zurück.

> [!IMPORTANT]
> Für Rollen braucht der Bot **Rollen verwalten**, und seine Rolle muss über den Belohnungs-Rollen stehen.

## Booster: Banner der Nachrichten

> **Prüfbedürftig:** Der Quellcode hat sich seit der letzten Prüfung geändert.

### Anleitung

Booster und Einladungs-Log bieten dieselbe Auswahl:

| Auswahl | Ergebnis |
|---|---|
| **CloudTIX-Banner** | Offizieller Banner, Standard bei neuer Einrichtung |
| **Eigener Banner** | Dein Bild: PNG, JPEG, GIF oder WebP bis 3 MB, mindestens 300 × 60 Pixel |
| **Kein Banner** | Nur deine Nachricht |

Nachrichten, die schon vorher eingerichtet waren, bleiben ohne Banner. **Auf Standard zurücksetzen** löscht dein Bild. Ist der Banner unter **Server-Premium** ausgeschaltet, erscheint der CloudTIX-Banner auch hier nicht.

## Booster: Felder und Grenzwerte

> **Prüfbedürftig:** Der Quellcode hat sich seit der letzten Prüfung geändert.

### Felder

- `autodel`: Zahl von 0 bis 86400
- `banner`: Auswahl aus cloudtix, custom, none
- `banner_url`: öffentliche https-Adresse
- `channels`: eigener Aufbau, im Dashboard bearbeiten
- `color`: eigener Aufbau, im Dashboard bearbeiten
- `embed`: Schalter an oder aus
- `enabled`: Schalter an oder aus
- `footer`: eigener Aufbau, im Dashboard bearbeiten
- `image`: eigener Aufbau, im Dashboard bearbeiten
- `message`: eigener Aufbau, im Dashboard bearbeiten
- `ping`: Schalter an oder aus
- `ping_role`: eigener Aufbau, im Dashboard bearbeiten
- `remove_roles`: Schalter an oder aus
- `roles`: eigener Aufbau, im Dashboard bearbeiten
- `thumbnail`: eigener Aufbau, im Dashboard bearbeiten
- `title`: eigener Aufbau, im Dashboard bearbeiten

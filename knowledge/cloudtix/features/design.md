<!-- Erzeugt von tools/knowledge/build.py. Nicht von Hand ändern. -->

# Bot-Design

## Bot-Design

> **Prüfbedürftig:** Der Quellcode hat sich seit der letzten Prüfung geändert.

### Beschreibung

Passe Namen, Logo, Banner und Profiltext des Bots für diesen Server an.

### Funktionsweise

Du gibst dem Bot auf deinem Server einen eigenen Namen, eine Schrift aus Discord, einen Effekt, Profilbild, Banner und Profiltext. Auf allen anderen Servern bleibt er, wie er ist.

Design enthält Bot-Profil und Dashboard-Vorschau. Wähle im freigegebenen Editor Logo/Bilder, Profiltext, Schriftart, Effekt wie Farbverlauf oder Neon und Farben; prüfe die Vorschau und speichere. Schriftart und Effekte gestalten die Dashboard-Vorschau. Das getrennte Namensformat bestimmt den tatsächlichen Anzeigenamen in Discord. Beachte die angezeigte Freischaltung; Cloudy schaltet gesperrte Designfunktionen nicht frei.

### Voraussetzungen

- CloudTIX ist auf dem Server.
- Du hast Zugriff auf das Dashboard dieses Servers, etwa über „Server verwalten“ oder eine Freigabe.
- Benötigt Server-Premium. Ändern kann es der Inhaber des Servers.

### Benötigte Berechtigungen

Für die Ansicht reicht der Zugriff auf das Dashboard.

### Einrichtung

1. Allgemein → Bot-Design öffnen.
2. Name, Schrift und Bilder wählen, die Vorschau zeigt alles sofort.
3. Unten speichern.
4. Oben steht danach „Mit Discord abgeglichen“.

### Bedienung

Die Bedienung erfolgt im Dashboard.

### Dashboard-Navigationspfad

Dashboard → Server auswählen → Allgemein → Bot-Design

### Häufige Fehler

- Discord lehnt eine Schrift ab.
- Der Name lässt sich nicht ändern.
- Mein alter Name besteht aus Sonderzeichen.
- Ich sehe nur die Vorschau.

### Problemlösungen

- **Discord lehnt eine Schrift ab.** Wähle eine andere. Die abgelehnte ist einen Tag lang blass, dein übriges Design bleibt gespeichert.
- **Der Name lässt sich nicht ändern.** Der Bot braucht in Discord das Recht „Nickname ändern“.
- **Mein alter Name besteht aus Sonderzeichen.** Er bleibt, bis du eine echte Schrift wählst. Danach steht der Name in normalen Buchstaben mit der Schrift von Discord.
- **Ich sehe nur die Vorschau.** Dem Server fehlt Premium oder du bist nicht der Inhaber.

### Einschränkungen

- Name höchstens 32, Profiltext höchstens 190 Zeichen.
- Bilder bis 8 MB als PNG, JPEG, GIF oder WebP.

### Beispiele

- Allgemein → Bot-Design öffnen.

## Bot-Design: Bot-Design

> **Prüfbedürftig:** Der Quellcode hat sich seit der letzten Prüfung geändert.

### Anleitung

Öffne **Allgemein → Bot-Design**. Dafür brauchst du Server-Premium und musst Inhaber des Servers sein. Alles gilt nur auf diesem Server.

| Bereich | Hinweis |
|---|---|
| Name | Höchstens 32 Zeichen. Der Bot braucht das Recht „Nickname ändern“ |
| Schrift | Die zwölf Schriften aus Discord: gg sans, Tempo, Sakura, Jellybean, Modern, Medieval, 8Bit, Vampyre, Monkey Bars, Mainframe, Headbang und Journal |
| Effekt | Einfarbig, Verlauf, Neon, Toon, Pop, Gummy und Prism |
| Profilbild und Banner | PNG, JPEG, GIF oder WebP bis 8 MB |
| Über mich | Höchstens 190 Zeichen |

Die Vorschau zeigt Profil, Chat und Mitgliederliste, bevor du speicherst. Medieval ist dort mit einer ähnlichen Schrift gezeichnet.

**Mit Discord abgeglichen** heißt: Discord zeigt genau das gespeicherte Design. Hat jemand in Discord etwas geändert, steht es dort. Namen aus Sonderzeichen von früher bleiben, bis du eine echte Schrift wählst.

Discord beschreibt Schriften für Bots nicht öffentlich. CloudTIX speichert einen Stil deshalb nur, wenn Discord ihn bestätigt. Lehnt Discord eine Schrift ab, ist sie einen Tag lang blass.

## Bot-Design: Felder und Grenzwerte

> **Prüfbedürftig:** Der Quellcode hat sich seit der letzten Prüfung geändert.

### Felder

- `bio`: eigener Aufbau, im Dashboard bearbeiten
- `logo`: eigener Aufbau, im Dashboard bearbeiten
- `name_style`: eigener Aufbau, im Dashboard bearbeiten
- `nickname`: eigener Aufbau, im Dashboard bearbeiten

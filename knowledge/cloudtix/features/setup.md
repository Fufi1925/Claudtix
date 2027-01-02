<!-- Erzeugt von tools/knowledge/build.py. Nicht von Hand ändern. -->

# Einrichtung

## Einrichtung

> **Prüfbedürftig:** Der Quellcode hat sich seit der letzten Prüfung geändert.

### Beschreibung

Richte Sprache, Begrüßung, Schutz und Tickets Schritt für Schritt ein.

### Funktionsweise

Beim ersten Öffnen fragt das Dashboard einmal nach der Serversprache. Danach führt die Einrichtung in sechs Schritten durch Sprache, Begrüßung, Startrolle, Schutz, Protokoll und Tickets. Die Serversprache gilt für das Dashboard und alle Texte, die der Bot selbst schreibt.

Im Setup wählst du Deutsch oder Englisch und den Befehlspräfix. Die Sprache gilt auch für Standardnachrichten.

### Voraussetzungen

- CloudTIX ist auf dem Server.
- Du hast Zugriff auf das Dashboard dieses Servers, etwa über „Server verwalten“ oder eine Freigabe.

### Benötigte Berechtigungen

Für die Ansicht reicht der Zugriff auf das Dashboard.

### Einrichtung

1. Allgemein → Einrichtung öffnen.
2. Los geht’s wählen und jeden Schritt speichern oder überspringen.
3. Sprache und Präfix danach auf derselben Seite ändern, das Präfix unter Erweiterte Einstellungen.

### Bedienung

Die Bedienung erfolgt im Dashboard.

### Dashboard-Navigationspfad

Dashboard → Server auswählen → Allgemein → Einrichtung

### Häufige Fehler

- Eigene Texte bleiben in der alten Sprache.
- Ich kann die Sprache nicht ändern.
- Eine Rolle fehlt bei der Startrolle.
- Ich habe die Einrichtung abgebrochen.

### Problemlösungen

- **Eigene Texte bleiben in der alten Sprache.** Eigene Texte werden nie übersetzt.
- **Ich kann die Sprache nicht ändern.** Dafür brauchst du auf dem Server „Server verwalten“.
- **Eine Rolle fehlt bei der Startrolle.** Die Rolle CloudTIX muss in Discord über dieser Rolle stehen.
- **Ich habe die Einrichtung abgebrochen.** Der Stand ist gespeichert. Öffne Einrichtung und mach beim letzten Schritt weiter.

### Einschränkungen

- Deutsch und Englisch.
- Nur die Sprache ist Pflicht.

### Beispiele

- Sprache auf Deutsch stellen: Einrichtung öffnen, Deutsch wählen, speichern.

## Einrichtung: Felder und Grenzwerte

> **Prüfbedürftig:** Der Quellcode hat sich seit der letzten Prüfung geändert.

### Felder

- `language`: Auswahl aus en, de
- `prefix`: Text mit höchstens 10 Zeichen

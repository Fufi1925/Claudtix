<!-- Erzeugt von tools/knowledge/build.py. Nicht von Hand ändern. -->

# Team-Update

## Team-Update

> **Prüfbedürftig:** Der Quellcode hat sich seit der letzten Prüfung geändert.

### Beschreibung

Richte Rollenwechsel und Nachrichten für Änderungen im Team ein.

### Funktionsweise

Beförderung, Rückstufung, Verwarnung, Aufnahme und Austritt erscheinen als Karte im Kanal und auf Wunsch als Direktnachricht.

Team-Update verwaltet Aufnahme, Beförderung, Rückstufung, Verwarnung und Teamaustritt. Wähle oben eine Aktion und bearbeite unter Text der Ankündigung die Vorlage. Kleines Bild oben rechts und Großes Bild unten lassen sich unabhängig über Datei hochladen oder Bildlink einstellen: PNG, JPEG, GIF oder WebP bis 8 MiB pro Datei, oder ein direkter öffentlicher HTTPS-Bildlink. GIF-Animationen bleiben erhalten. Die Vorschau zeigt beide Bildpositionen. Vorlage speichern übernimmt Text und Bilder nur für diese Aktion; die Bilder erscheinen in der Kanalnachricht und ihrer optionalen DM. Ohne Bild oder Bild entfernen deaktiviert die jeweilige Position nach dem Speichern. Der Bot benötigt für Uploads Dateien anhängen im Ankündigungskanal.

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

1. Support & Team → Mehr → Team-Update öffnen.
2. Kanal und Rollen wählen.
3. Je Aktion Text und Bilder anpassen.
4. Vorlage speichern.

### Bedienung

Zugehörige Befehle: `downrank`, `teamanfang`, `teamkick`, `teamwarn`, `uprank`

### Dashboard-Navigationspfad

Dashboard → Server auswählen → Support & Team → Mehr → Team-Update

### Häufige Fehler

- Die Rolle wird nicht vergeben oder entfernt.
- Der Bot schreibt nicht in den gewählten Kanal.
- Team-Update reagiert überhaupt nicht.

### Problemlösungen

- **Die Rolle wird nicht vergeben oder entfernt.** Öffne in Discord Servereinstellungen → Rollen und ziehe die Bot-Rolle über die Rolle, die der Bot vergeben soll. Prüfe außerdem, ob der Bot „Rollen verwalten“ hat. Rollen, die zu einer Integration gehören, kann niemand vergeben.
- **Der Bot schreibt nicht in den gewählten Kanal.** Öffne die Kanaleinstellungen → Berechtigungen und prüfe für die Bot-Rolle „Kanal ansehen“, „Nachrichten senden“ und „Links einbetten“. Ein rotes X bei einer anderen Rolle des Bots oder in der Kategorie kann das Senden verhindern. Wähle den Kanal danach im Dashboard erneut aus und speichere.
- **Team-Update reagiert überhaupt nicht.** Prüfe im Dashboard, ob der Bereich eingeschaltet und gespeichert ist. Ein ausgeschalteter Bereich ignoriert Knöpfe, Befehle und Ereignisse.

### Einschränkungen

- Bilder bis 8 MiB pro Datei.

### Beispiele

- Support & Team → Mehr → Team-Update öffnen.

## Team-Update: Team-Update

> **Prüfbedürftig:** Der Quellcode hat sich seit der letzten Prüfung geändert.

### Anleitung

Eigene Karten für Beförderung, Rückstufung, Ausschluss, Verwarnung und Beitritt, jeweils im Kanal und als Direktnachricht. Texte, Farben und Bilder sind anpassbar, die Vorschau zeigt beides nebeneinander.

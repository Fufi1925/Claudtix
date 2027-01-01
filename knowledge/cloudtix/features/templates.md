<!-- Erzeugt von tools/knowledge/build.py. Nicht von Hand ändern. -->

# Community-Vorlagen

## Community-Vorlagen

> **Prüfbedürftig:** Der Quellcode hat sich seit der letzten Prüfung geändert.

### Beschreibung

Vergleiche Vorlagen und entscheide, was du auf deinen Server übernimmst.

### Funktionsweise

Community-Vorlagen übertragen Struktur, Rechte und Module eines anderen Servers. „Zusammenführen“ behält Vorhandenes, „Vollständig neu aufbauen“ löscht Kanäle und Rollen.

Community-Vorlagen bietet Suche, Sortierung nach Bewertung, Alter, Übernahmen oder Name sowie Filter für eigene und geschützte Vorlagen. Eine Vorlage übernehmen führt durch genau vier Schritte: Übersicht, Auswahl, Prüfung, Übernehmen. In Auswahl werden Struktur, Berechtigungen und Module einzeln gewählt. Zusammenführen behält bestehende Rollen und Kanäle und übernimmt die ausgewählten Einstellungen; gleichnamige Struktur wird wiederverwendet. Vollständig neu aufbauen löscht löschbare Kanäle samt Nachrichten und Rollen unwiderruflich; dafür sind Rollen und Kanäle, eine neue serverseitige Prüfung, zehn Sekunden Wartezeit und eine ausdrückliche Bestätigung nötig. Jede Änderung an der Auswahl macht eine neue Prüfung erforderlich. Schritt vier zeigt Live-Fortschritt, Abbrechen und den herunterladbaren Bericht. Während der Bot weiterläuft, kann man nach einem Browser-Reload zurückkehren. Bedienpanels werden anschließend im jeweiligen Modul-Tab veröffentlicht. Bewertungen und Zugangscodes bleiben unterstützt.

### Voraussetzungen

- CloudTIX ist auf dem Server.
- Du hast Zugriff auf das Dashboard dieses Servers, etwa über „Server verwalten“ oder eine Freigabe.

### Benötigte Berechtigungen

Der Bot nutzt je nach Einstellung diese Discord-Rechte:
- Rollen verwalten
- Kanäle verwalten

„Administrator“ deckt alle ab. Die Rollenposition zählt trotzdem.

### Einrichtung

1. Allgemein → Mehr → Community-Vorlagen öffnen und eine Vorlage ansehen.
2. Auswählen, was übernommen wird.
3. Die Prüfung lesen. Sie gilt 15 Minuten.
4. Bestätigen und starten.

### Bedienung

Die Bedienung erfolgt im Dashboard.

### Dashboard-Navigationspfad

Dashboard → Server auswählen → Allgemein → Mehr → Community-Vorlagen

### Häufige Fehler

- Die Prüfung ist abgelaufen.

### Problemlösungen

- **Die Prüfung ist abgelaufen.** Starte die Prüfung neu. Jede Änderung an der Auswahl macht ebenfalls eine neue Prüfung nötig.

### Einschränkungen

Im Quellstand ist keine besondere Grenze dokumentiert.

### Beispiele

- Allgemein → Mehr → Community-Vorlagen öffnen und eine Vorlage ansehen.

## Community-Vorlagen: Community-Vorlagen

> **Prüfbedürftig:** Der Quellcode hat sich seit der letzten Prüfung geändert.

### Anleitung

**Hochladen:** Server einlesen, Inhalte auswählen, Namen vergeben und Sichtbarkeit festlegen: öffentlich, mit Code oder privat.

**Übernehmen:**

1. Inhalt und Rechte ansehen.
2. Auswählen, was übernommen wird.
3. Prüfung lesen, sie gilt 15 Minuten.
4. Bestätigen und starten.

> [!CAUTION]
> **Vollständig neu aufbauen** löscht Kanäle samt Nachrichten und Rollen endgültig. Mach vorher ein Backup.

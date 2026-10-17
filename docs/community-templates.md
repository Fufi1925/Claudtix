# Community-Vorlagen und Hochladen

## Hochladen

1. **Server einlesen** lädt die aktuelle Struktur und vorhandene Konfiguration.
2. Kategorien und Kanäle, Rollen, Berechtigungen und einzelne Module auswählen.
   Die Funktionsauswahl ist gruppiert und durchsuchbar.
3. Name, Beschreibung und Freigabe festlegen: öffentlich, mit Zugangscode oder
   privat für den eigenen Server. **Veröffentlichen** speichert die Vorlage.

**Bilder und GIFs einschließen** ist eine ausdrückliche Freigabe für eigene
Teamliste- und Team-Update-Uploads. Animationen bleiben erhalten; die Grenzen
sind 8 MiB pro Datei und 16 MiB insgesamt. Öffentliche Bildlinks bleiben
erhalten. Support-Audiodateien müssen auf dem Zielserver erneut hochgeladen
oder verlinkt werden; die Öffnungszeiten werden übertragen.

Die Bibliothek zeigt eigene Vorlagen, Nutzung, Sperrhinweise und Zugang.
Eigene Zugangscodes können später erneut angezeigt und kopiert werden.
Das Löschen einer Vorlage löscht keine Discord-Kanäle oder Rollen.

## Übernehmen in vier Schritten

1. **Übersicht:** Inhalt, Struktur, Rollen und besondere Rechte ansehen.
2. **Auswahl:** Struktur und Module wählen; zusammenführen oder vollständig
   neu aufbauen. Beim Zusammenführen werden gleichnamige Rollen und Kanäle
   in derselben Kategorie wiederverwendet. Gewählte Einstellungen werden
   übernommen; dies kann vorhandene Moduleinstellungen ersetzen.
3. **Prüfung:** Auswahl, Bot-Rechte, Discord-Grenzen und gegebenenfalls die
   Löschliste prüfen. Eine geänderte Auswahl erfordert eine neue Prüfung.
4. **Übernehmen:** Bestätigen und starten. Fortschritt, Abbrechen und der
   herunterladbare Abschlussbericht erscheinen im selben Schritt.

Vollständiger Neuaufbau entfernt löschbare Kanäle samt Nachrichten und
löschbare Rollen unwiderruflich. Discord-Pflichtkanäle, verwaltete Rollen und
Rollen über dem Bot bleiben bestehen. Rollen und Kanäle müssen ausgewählt
sein; eine ausdrückliche Bestätigung sowie zehn Sekunden Wartezeit sind nötig.
Die Prüfung gilt 15 Minuten und wird serverseitig an Vorlage, Server und die
genaue Auswahl gebunden. Nur eine Übernahme pro Server kann gleichzeitig laufen.

Ein Browser-Reload beendet einen laufenden Umbau nicht. Der Fortschritt ist
abrufbar, solange derselbe Bot-Prozess weiterläuft; abgeschlossene Berichte
bleiben 15 Minuten verfügbar. Ein Bot-Neustart setzt einen Umbau nicht fort.
Bereits ausgeführte Änderungen bleiben erhalten, auch beim Abbrechen.

## Übertragene Einstellungen

Die bestehende Auswahl wurde um Sticky-Nachrichten einschließlich Components v2,
Aktivitäts-Check, Schichtsystem, eigene Rollen-Zähler, Custom Commands,
Auto-Antworten, Booster, Nachtmodus und Jail ergänzt. Tickets enthalten auch
aktuelle Panel- und Kategoriepräferenzen, Nutzerauswahl, Fragen und Automationen.
Die aktuelle Verify-Konfiguration einschließlich Sicherheitsoptionen geht mit.
Sprachrollen, Join to Create und Logging verwenden ihre aktuellen Speicherorte.

Kanal- und Rollenverweise werden auch innerhalb von JSON-Einstellungen und
Texten auf den Zielserver abgebildet. Kanalverweise neuer Vorlagen enthalten
ihre Kategorie, um gleichnamige Kanäle auseinanderzuhalten. Lokale Ticket- und
Bewerbungs-Panel-IDs werden neu zugeordnet; bestehende veröffentlichte Panels
behalten beim Aktualisieren ihre Nachrichtenreferenzen. Verwaltete Custom-Emojis
verwenden nach der Übernahme die Emoji-Sammlung des ausführenden Bots.

Premium-Funktionen benötigen Premium auf dem Zielserver. Eigene Rollen-Zähler
werden andernfalls übersprungen, Premium-Statistiken deaktiviert und das
Support-Fußbanner bleibt eingeschaltet. Die Kontingente für eigene Befehle und
Bewerbungs-Panels gelten weiterhin. Übersprungene Einstellungen stehen im
Bericht. Custom Commands werden im laufenden Bot aktualisiert, Slash-Befehle
anschließend im Hintergrund synchronisiert.

Nicht übertragen werden Mitgliederdaten, Schichtverläufe, Pausen, Wochenarchive,
Aktivitätsantworten, Ticketinhalte, Bewertungen, Teamakten, temporäre Räume,
versandte Panels oder Zugangsdaten. Bedienpanels werden nach der Übernahme im
jeweiligen Modul-Tab veröffentlicht. Alte gespeicherte Vorlagen bekommen neue
Funktionen erst durch erneutes Hochladen.

Die beiden Oberflächen verwenden Schwarz, Weiß und neutrale Grautöne ohne
grüne Akzente. Die vorhandene echte Hellmodus-Palette unterstützt die neuen
CSS-Komponenten. Texte und Bedienelemente sind Deutsch und Englisch verfügbar;
Cloudys Wissensbasis beschreibt die neuen Abläufe.

# Sticky Messages

Im Server-Dashboard unter **Sticky-Nachricht** kann pro Textkanal eine Nachricht
angelegt werden. Sie wird nach passenden neuen Kanalnachrichten erneut unten
veröffentlicht. CloudTIX ersetzt dabei seine bisherige Kopie.

## Editor

Unter **Vorlagen → Dizzy-Kontrolle** wird eine bearbeitbare Components-v2-
Nachricht nach der Bildvorlage eingefügt: Discord-Custom-Emoji, Überschrift,
Trennlinien, zitierter Roblox-Benutzername-Hinweis und violette CloudTIX-
Fußleiste. Die englische Dashboard-Sprache fügt eine englische Fassung ein.
Bestehende Entwürfe werden erst nach Bestätigung ersetzt. Kanalauswahl und
Verhaltenseinstellungen bleiben erhalten; veröffentlicht wird erst beim Speichern.
Alle Bausteine, Texte, Farbe und die Bild-URL können anschließend frei angepasst
werden. Die Vorlage selbst führt keine automatische Roblox-Kontoprüfung aus.
Discord bestimmt die Hintergrundfarbe seiner Karten; die Vorlage setzt die
unterstützte Akzentfarbe. Die Fußleiste ist ein öffentliches PNG der verwendeten
Dashboard-Domain und lässt sich mit `scripts/render_sticky_template_footer.py`
neu erzeugen. Für die Darstellung muss Discord diese Domain erreichen können.

- **Text**: freie Nachricht mit Markdown und bis zu 2.000 Zeichen.
- **Embed**: Titel, Beschreibung, Farbe, Bilder, Autor, Fußzeile, Zeitstempel
  und bis zu 25 Felder.
- **Components v2**: bis zu zwölf frei sortierbare und duplizierbare Bausteine
  für Text, Bilder, Trennlinien beziehungsweise Abstand und Link-Knöpfe.
  Insgesamt höchstens 4.000 Textzeichen und 40 Komponenten; pro Knopfreihe
  ein bis fünf Links mit eigener Beschriftung und optionalem Emoji.
- Die vorhandene Custom-Emoji-Bibliothek ist direkt erreichbar. Zusätzlich
  erscheinen verfügbare Emoji-Vorschläge an Textfeldern. Einfügen berücksichtigt
  Cursorposition und Zeichenlimit; die Vorschau zeichnet Custom-Emojis als Bilder.
- Die Live-Vorschau sendet keine Nachricht. Gespeichert wird über die Hauptaktion
  oder die Leiste für ungespeicherte Änderungen.

Der Editor bietet Deutsch und Englisch. Text, URLs und Emojis der eigenen
Nachricht bleiben in ihrer eingegebenen Sprache. Links benötigen gültige
HTTP(S)-Adressen. Erwähnungsbenachrichtigungen sind standardmäßig ausgeschaltet.
Link-Knöpfe öffnen URLs; sie behaupten keine serverseitigen Aktionen ohne Handler.

## Verhalten und Verwaltung

Unter **Verhalten einstellen** lassen sich einzelne Stickys aktivieren oder
pausieren, die Verzögerung (1–300 Sekunden), der Nachrichtenabstand (1–100), eine
optionale automatische Löschung (0–86.400 Sekunden) und das Ignorieren von Bots
und Präfix-Befehlen einstellen. Null bei der Löschung lässt die Kopie stehen.
Eigene Nachrichten des Bots lösen grundsätzlich keine weitere Sticky aus.

Aktive Konfigurationen werden beim Speichern direkt veröffentlicht, solange der
Modul-Hauptschalter aktiv ist. Bei ausgeschaltetem Modul wird die Einrichtung
vorbereitet und gespeichert. Pausieren stoppt das erneute Posten und behält die
aktuelle Kopie. Entfernen löscht die Einrichtung und versucht, die letzte Kopie
zu löschen. Bei einem Discord-Fehler wird dies ausdrücklich gemeldet.

Die Liste zeigt Format, Status, Kanalprobleme und letzte Laufzeitfehler.
Bearbeiten, Pausieren/Aktivieren, Jetzt aktualisieren, der Link zur aktuellen
Discord-Nachricht und Entfernen sind direkt erreichbar. Das Bearbeiten hält den
Kanal fest; für einen anderen Kanal wird eine neue Sticky angelegt.

## Effektive Rechte

Administrator wird ausdrücklich als vollständiger Kanalzugriff behandelt.
Ohne Administrator werden nur die benötigten Rechte geprüft: Kanal ansehen und
Nachrichten senden; für Embeds oder Bildbausteine zusätzlich Links einbetten.
CloudTIX löscht ausschließlich seine eigene bekannte Kopie über deren ID.
Dafür sind weder Nachrichten verwalten noch Nachrichtenverlauf anzeigen nötig.
Die bisherige pauschale Warnung wurde entfernt. Dashboard-Zugriffsprüfungen und
Rechte für die Administration fremder Nachrichten bleiben unverändert.

## Einheitlicher Speicher und Publisher

`bot/utils/sticky_messages.py` ergänzt beide bisherigen Datenbankvarianten
additiv. Bestehende Dashboard-Texte, Chat-Embeds, Kanal-IDs, letzte Nachrichten-IDs
und Verhaltenseinstellungen bleiben erhalten. Eine gemeinsame Payload speichert
Text, Embed oder v2. Alte Chat-Bearbeitungen verwerfen die entsprechende neue
Payload, damit beim nächsten Posten die tatsächliche Änderung verwendet wird.
Components-v2-Layouts werden über das Dashboard bearbeitet.

Es gibt nur einen Nachrichten-Listener. Pro Kanal werden Zählung und Posten
serialisiert. Neue Ereignisse während einer Wartephase erzeugen keinen weiteren
parallelen Timer. Speichern, manuelles Aktualisieren und Entfernen brechen nur
noch wartende Timer ab; eine bereits laufende Veröffentlichung darf ihre Kopie
und Datenbank-ID konsistent abschließen. Anfragen aus der API werden auf dem
Bot-Eventloop ausgeführt.

Eine neue Kopie wird zuerst gesendet, danach die bekannte alte entfernt. Scheitert
das Entfernen, wird die neue Kopie nach Möglichkeit zurückgenommen und ein Fehler
angezeigt. Fehler beim Speichern oder Veröffentlichen sind sichtbar; ein
Discord-Ausfall kann weiterhin verhindern, dass gesendete Nachrichten entfernt
werden. Ein Neustart bricht laufende Wartephasen ab; vorhandene Einrichtungen
reagieren auf die nächste passende Kanalnachricht.

Nicht eingerichtete Kanäle verursachen im Listener keine Datenbankabfrage. Ein
Kanalindex wird beim Start, nach Dashboard-/Chat-Änderungen und regelmäßig neu
abgeglichen. Die Schemamigration läuft einmal pro Bot-Prozess.

## Prüfungen der ursprünglichen Sticky-Erweiterung

Python-Kompilierung der geänderten Backend-Dateien, TypeScript-Prüfung,
Next.js-Produktionsbuild, Wörterbuchgenerierung und statische Quelltextdurchsicht.
Keine Tests ergänzt oder ausgeführt. Keine Produktionsdatenbank migriert und
keine angemeldete Browser-, Administrator- oder Discord-Nachrichtenprüfung
in dieser Umgebung durchgeführt.

## Prüfungen der Dizzy-Vorlage und des GitHub-Emojis

Dashboard-TypeScript (`tsc --noEmit --incremental false`), Ruff E9/F für vier
Grafik-/Paketwerkzeuge, Python-/JSON-Syntax und `git diff --check` erfolgreich
statisch geprüft. Die Fußleiste wurde erzeugt und als Bild angesehen; der
Dashboard-Emoji-Katalog samt ZIP wurde neu exportiert. Dateihash, Abmessungen
und Bytegleichheit des GitHub-Uploads in Bot, Dashboard und ZIP wurden geprüft.
Keine automatisierten Tests oder produktiven Emoji-Uploads ausgeführt; keine
angemeldete Browserprüfung, kein neuer Produktionsbuild und keine Veröffentlichung
der Vorlage in einem echten Discord-Kanal durchgeführt.

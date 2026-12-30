<!-- Von Hand gepflegt. Der Generator liest diese Datei, er überschreibt sie nicht. -->

# Kategorien und synchronisierte Rechte
keywords: kategorie, category, synchronisieren, sync, kanäle ordnen, berechtigungen übernehmen
english: Categories and synced permissions

## Beschreibung
Kategorien gruppieren Kanäle und geben ihre Berechtigungen an sie weiter.

## Funktionsweise
Ein neuer Kanal übernimmt die Rechte seiner Kategorie. Änderst du den Kanal einzeln, ist er nicht mehr synchronisiert und folgt der Kategorie nicht mehr.

## Voraussetzungen
„Kanäle verwalten“.

## Benötigte Berechtigungen
- Kanäle verwalten

## Einrichtung
1. Rechtsklick in die Kanalliste → Kategorie erstellen.
2. Rechte an der Kategorie festlegen.
3. Kanäle hineinziehen.

## Bedienung
In den Kanalberechtigungen steht, ob der Kanal synchronisiert ist. „Jetzt synchronisieren“ überschreibt seine eigenen Rechte.

## Häufige Fehler
Die Kategorie wurde geändert, ein Kanal verhält sich aber anders. Er ist nicht mehr synchronisiert.

## Problemlösungen
Kanal bearbeiten → Berechtigungen → Jetzt synchronisieren.

## Einschränkungen
Eine Kategorie fasst höchstens 50 Kanäle, ein Server 500 Kanäle samt Kategorien.

## Beispiele
Kategorie TEAM privat stellen, alle Teamkanäle darin synchronisieren.

# Textkanal, Forum oder Ankündigungskanal
keywords: kanal erstellen, forum, thread, ankündigungskanal, kanaltyp, create channel, text channel
english: Text channel, forum or announcement channel

## Beschreibung
Discord bietet verschiedene Kanalarten für Gespräche, Themen und Neuigkeiten.

## Funktionsweise
Textkanäle sind für laufende Gespräche. Foren sammeln einzelne Themen als Beiträge. Ankündigungskanäle lassen sich von anderen Servern abonnieren.

## Voraussetzungen
„Kanäle verwalten“. Foren und Ankündigungskanäle brauchen einen Community-Server.

## Benötigte Berechtigungen
- Kanäle verwalten

## Einrichtung
1. Neben einer Kategorie auf + klicken.
2. Kanalart und Name wählen.
3. Bei Bedarf „Privater Kanal“ einschalten.

## Bedienung
Bestehende Text- und Ankündigungskanäle lassen sich in den Kanaleinstellungen umwandeln.

## Häufige Fehler
Forum oder Ankündigung fehlt in der Auswahl, weil die Community-Funktion aus ist.

## Problemlösungen
Servereinstellungen → Community aktivieren.

## Einschränkungen
Nicht jede Bot-Funktion unterstützt jede Kanalart. In CloudTIX zeigt die Kanalauswahl nur passende Kanäle.

## Beispiele
#fragen als Forum, #news als Ankündigungskanal.

# Slowmode und Schreibrechte
keywords: slowmode, langsamer modus, spam bremsen, wartezeit nachrichten
english: Slow mode and sending rights

## Beschreibung
Der langsame Modus legt eine Wartezeit zwischen zwei Nachrichten einer Person fest.

## Funktionsweise
Die Zeit reicht von 5 Sekunden bis 6 Stunden. Wer „Nachrichten verwalten“, „Kanal verwalten“ oder das Recht zum Umgehen des langsamen Modus hat, ist ausgenommen.

## Voraussetzungen
„Kanäle verwalten“.

## Benötigte Berechtigungen
- Kanäle verwalten

## Einrichtung
1. Kanal bearbeiten → Übersicht.
2. Slowmode einstellen und speichern.

## Bedienung
Der Zähler steht für Mitglieder unter dem Textfeld.

## Häufige Fehler
Beim Testen mit dem eigenen Teamkonto wirkt der langsame Modus nicht.

## Problemlösungen
Mit einem normalen Mitgliedskonto prüfen.

## Einschränkungen
Höchstens sechs Stunden.

## Beispiele
30 Sekunden im Kanal #werbung.

# Sprachkanäle einrichten
keywords: sprachkanal, voice channel, sprechen, verbinden, stumm, user limit, bitrate, mikrofon, stage, bühne
english: Set up voice channels

## Beschreibung
Sprachkanäle verbinden Mitglieder per Ton und Video.

## Funktionsweise
„Verbinden“ erlaubt den Beitritt, „Sprechen“ das Reden. Ohne „Kanal ansehen“ bleibt der Kanal unsichtbar.

## Voraussetzungen
„Kanäle verwalten“.

## Benötigte Berechtigungen
- Kanal ansehen
- Verbinden
- Sprechen

## Einrichtung
1. Neuen Sprachkanal erstellen.
2. Unter Übersicht Nutzerlimit und Bitrate festlegen.
3. Unter Berechtigungen festlegen, wer verbinden darf.

## Bedienung
„Mitglieder verschieben“ erlaubt es, Personen zu verschieben und volle Kanäle zu betreten.

## Häufige Fehler
- Niemand hört dich: Das Mikrofon ist stumm, falsch ausgewählt oder „Sprechen“ fehlt.
- Der Bot tritt nicht bei: „Verbinden“ fehlt oder der Kanal ist voll.

## Problemlösungen
Benutzereinstellungen → Sprache & Video → Mikrofontest. Danach die Kanalrechte prüfen.

## Einschränkungen
Nutzerlimit von 1 bis 99, ohne Eintrag unbegrenzt.

## Beispiele
Warteraum: „Verbinden“ für alle, „Sprechen“ nur für das Team.

# Eigene Sprachkanäle für Mitglieder
keywords: temporärer sprachkanal, join to create, temp voice, eigener sprachkanal
english: Personal voice channels for members

## Beschreibung
Discord kann von selbst keine temporären Sprachkanäle anlegen. CloudTIX ergänzt das mit Join to Create.

## Funktionsweise
Beim Betreten eines Lobby-Kanals erstellt der Bot einen eigenen Kanal und verschiebt die Person hinein.

## Voraussetzungen
CloudTIX ist auf dem Server.

## Benötigte Berechtigungen
- Kanäle verwalten
- Mitglieder verschieben
- Verbinden

## Einrichtung
Dashboard → Server auswählen → Voice & Musik → Join to Create.

## Bedienung
Der Kanal verschwindet, wenn alle ihn verlassen.

## Häufige Fehler
Der Kanal wird nicht erstellt, weil der Bot in der Kategorie keine Rechte hat.

## Problemlösungen
Bot-Rolle in der Kategorie hinzufügen und die drei Rechte erlauben.

## Einschränkungen
Eine Kategorie fasst höchstens 50 Kanäle.

## Beispiele
Lobby „➕ Eigener Kanal“.

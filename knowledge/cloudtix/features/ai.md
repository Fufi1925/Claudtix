<!-- Erzeugt von tools/knowledge/build.py. Nicht von Hand ändern. -->

# KI-Assistent

## KI-Assistent

> **Prüfbedürftig:** Der Quellcode hat sich seit der letzten Prüfung geändert.

### Beschreibung

Plane Änderungen mit der KI und prüfe sie, bevor du sie übernimmst.

### Funktionsweise

Der KI-Assistent schlägt Änderungen an deinen Einstellungen vor. Übernommen wird erst, was du bestätigst. Über „KI verbinden“ im Konto kannst du auch einen externen KI-Assistenten koppeln.

Erstelle einen Vorschlag für Server-Einstellungen und prüfe die angezeigten Änderungen vor der Bestätigung.

### Voraussetzungen

- CloudTIX ist auf dem Server.
- Du hast Zugriff auf das Dashboard dieses Servers, etwa über „Server verwalten“ oder eine Freigabe.

### Benötigte Berechtigungen

Der Bot nutzt je nach Einstellung diese Discord-Rechte:
- Kanal ansehen
- Nachrichten senden
- Links einbetten
- Kanäle verwalten
- Mitglieder bannen
- Mitglieder kicken
- Mitglieder im Timeout

„Administrator“ deckt alle ab. Die Rollenposition zählt trotzdem.

### Einrichtung

1. Support & Team → Mehr → KI-Assistent öffnen.
2. Den Wunsch beschreiben.
3. Den Vorschlag prüfen und bestätigen.

### Bedienung

Die Bedienung erfolgt im Dashboard.

### Dashboard-Navigationspfad

Dashboard → Server auswählen → Support & Team → Mehr → KI-Assistent

### Häufige Fehler

- Der Bereich fehlt in der Navigation.

### Problemlösungen

- **Der Bereich fehlt in der Navigation.** Der KI-Assistent ist nur für freigegebene Konten sichtbar. Externe Assistenten koppelst du unter Mein Konto → KI verbinden.

### Einschränkungen

- Die Kopplung eines externen Assistenten gilt eine Stunde.

### Beispiele

- Zeig Mitglieder und Boosts als Server Stats in der Kategorie Infos.

## KI-Assistent: KI verbinden

> **Prüfbedürftig:** Der Quellcode hat sich seit der letzten Prüfung geändert.

### Anleitung

Verbinde einen KI-Assistenten mit CloudTIX und richte deinen Server per Chat ein.

1. Beim Assistenten die Adresse als Connector eintragen: `https://cloudtix.vercel.app/api/mcp`
2. Der Assistent zeigt einen Code, der fünf Minuten gilt.
3. Unter [Mein Konto](https://cloudtix.vercel.app/konto) nach „KI verbinden“ suchen. Nach dem Laden begrüßt dich Cloudy. Wähle **Tour beginnen** für sechs Schritte oder **Später**. Cloudy trägt dabei dein aktuelles Outfit. Über **Tour starten** kannst du die Tour wiederholen.
4. Den Server nach Name oder ID suchen, auswählen und den eigenen Code mit **Verbinden** bestätigen.

Die Kopplung gilt eine Stunde und endet bei Trennung oder Bot-Neustart. Der Assistent muss seine Sitzungskennung behalten. Bei einer erneuten Initialisierung kann er die Sitzung auch über sein privates Cookie fortsetzen. Für häufig wechselnde Sitzungen kannst du den privaten Connector-Schlüssel aus deinem Konto im Client hinterlegen.

Mit `change_history` siehst du die letzten 50 Aktionen für dein Konto auf diesem Server auch nach erneuter Kopplung. Nur Einträge mit einer Undo-ID lassen sich über `undo_change` zurücknehmen.

Bei Gewinnspielen kannst du zuerst eine Vorschau ohne Veröffentlichung anfordern. Gib Preis, Kanal, Gewinnerzahl und Laufzeit in Minuten an. Überschrift, Beschreibung, Buttontext, Emoji, Bild und Farbe sind optional. In `ask` und `auto` bestätigst du Änderungen im Konto. In `full` werden sie direkt ausgeführt. Verwende bei Wiederholungen dieselbe `request_id`. Ohne Schlüssel fasst CloudTIX identische Aufrufe eine Stunde lang zusammen.

Über den Teilnahmebutton zählt der Bot die Einträge und lost am Ende automatisch aus. Mit der Nachrichten-ID kannst du das Gewinnspiel abfragen, bearbeiten, vorzeitig beenden, neu auslosen oder abbrechen. Eine neue Laufzeit beginnt beim Speichern.

Bei Tickets kann der Assistent Panel, Kategorien, Eröffnungsfragen, Bilder und Erinnerungen bearbeiten. Eine Kategorie mit offenen Tickets lässt sich so nicht löschen. Gelöschte Kategorien kommen nicht zurück.

Zu Beginn fragt CloudTIX bei jeder Änderung nach. Ob der Assistent mehr selbst darf, bestimmst nur du im Konto. Gib Zugangsdaten nie in einen Chat ein.

## KI-Assistent: Nachrichten und Tickets per KI

> **Prüfbedürftig:** Der Quellcode hat sich seit der letzten Prüfung geändert.

### Anleitung

Schreib einfach, was du möchtest. Beispiele:

```text
Gestalte mein Ticket-Panel neu, mit Logo rechts und einem Regeln-Button.
Füge meinem Ticket-Panel die Themen Bewerbung und Partner hinzu.
Fasse meine drei Ticket-Panels zu einem zusammen.
Zeig Mitglieder und Boosts als Server Stats in der Kategorie Infos.
```

| Bereich | Was die KI einstellen kann |
|---|---|
| Nachrichten, Ticket-Panel, Begrüßung, Abschied, Sticky | Vollständige Components-V2-Designs aus Text, Bildern, Galerien, Abschnitten, Trennlinien und Link-Knöpfen |
| Ticket-Panel | Bis zu 25 Ticket-Arten in einem Panel, alle in derselben Discord-Kategorie |
| Server-Statistiken | Alles aus dem Dashboard: Zähler, eigene Statistiken mit Filtern, Kategorie, Reihenfolge, Abstand, Format und Verhalten. Es gelten dieselben Plätze |
| Anti-Nuke (`antinuke`) | Ein- und ausschalten, Stufe, Maßnahme, Bereiche mit Grenzen, Ausnahmen, Vertrauenspersonen und Meldungen ändern, Vorfälle lesen, Probleme finden |
| AutoMod (`automod`) | Ein- und ausschalten, Regeln ändern, Wortregeln anlegen, ändern und löschen, Ausnahmen, erlaubte Websites und Protokoll, Vorfälle und Zahlen lesen |
| Banner (`banner`) | CloudTIX-Banner, kein Banner oder ein eigenes per Link. Das eigene braucht Premium dieses Servers |
| Honeypot | Ein- und ausschalten, Kanal, Maßnahme, Warnung, Ausnahmen und Meldungen ändern, Zahlen lesen, Probleme finden, zurücksetzen |
| Mehrere Panels | Zusammenführen, offene Tickets und Teamrollen bleiben erhalten |

- Stickys unterstützen Text, Bilder, Trennlinien und Link-Knöpfe.
- Ein Design ersetzt Titel, Text und Bilder des Moduls. Mit **Klassisches Design nutzen** im Dashboard kehrst du zurück.
- Wird der Schutz schwächer, verlangt Anti-Nuke zuerst `confirm_weaker`, AutoMod beim Ausschalten `confirm_off`. Danach gibst du die Änderung im Dashboard frei, auch im Modus **Vollzugriff**. Sie steht im Protokoll.
- Anti-Nuke abschwächen können auch über die KI nur der Serverbesitz und Vertrauenspersonen.
- Beim Honeypot fragt die KI nach, bevor sie einen Kanal verwendet, in dem Mitglieder schreiben. Im Modus **Automatisch** gibst du jede Honeypot-Änderung selbst frei.
- Ein weiteres Panel legt die KI nur an, wenn du es ausdrücklich verlangst.

<!-- Erzeugt von tools/knowledge/build.py. Nicht von Hand ändern. -->

# Support-Warteraum

## Support-Warteraum

> **Prüfbedürftig:** Der Quellcode hat sich seit der letzten Prüfung geändert.

### Beschreibung

Richte deinen Empfang ein und sieh, wer gerade auf Hilfe wartet.

### Funktionsweise

Mitglieder betreten einen Sprachkanal und hören Wartemusik. Das Team bekommt eine Fallkarte und holt die Person ab.

Support-Warteraum: Sprachkanal wählen und einschalten; CloudTIX braucht Kanal ansehen, Verbinden und Sprechen. Öffnungszeiten, Zeitzone, Lautstärke und die zwei Standardspuren für geöffnet/geschlossen sind frei verfügbar. Eigene Audiodateien oder direkte HTTPS-Audiolinks benötigen Premium. Speichern übernimmt die Vorgaben. Wartende lösen den automatischen Beitritt aus; bei Problemen zeigt Live-Status den Fehler und Verbindung neu aufbauen startet neu. Ein Musik-/anderer Voice-Client kann denselben Bot auf diesem Server bereits belegen. Unter Benachrichtigungen wählst du den Benachrichtigungskanal, die Teamrolle und die Sprache neuer Fallnachrichten (Englisch oder Deutsch). Pro neuem Wartenden entsteht genau eine dauerhafte Components-v2-Fallkarte mit Fall-ID, Datum, Nutzer und animierter CloudTIX-Fußzeile. Übernehmen verschiebt den Nutzer in den Sprachkanal des Supporters; danach gibt es Schließen, Übertragen und Kommentar hinzufügen. Statusänderungen und Bewertungen bearbeiten dieselbe Fallnachricht, ohne zusätzliche Kanalnachrichten. Verlassen vor Übernahme bricht ab; Verlassen des Supportkanals nach Übernahme beendet. Nach Abschluss erhält der Nutzer eine Bewertungs-DM; Sterne und Feedback bearbeiten dieselbe DM. Niemand darf eigene Fälle übernehmen. Gelöschte Originalnachrichten werden nicht neu erstellt. Bestehende Voice- und Audiofunktionen bleiben erhalten. Neu in Einrichtung: Raumname, Support-Kanalpräfix, Support-Kategorie und Vorhandene Kanäle verwenden. Standardmäßig wird der Nutzer zum bestehenden Supporterkanal verschoben; optional nur in der gewählten Kategorie. Schaltet man vorhandene Kanäle aus, erstellt CloudTIX pro Fall einen privaten Sprachkanal mit Präfix und verschiebt beide Teilnehmer dorthin. Der selbst erstellte Kanal wird nach Fallende erst gelöscht, wenn er leer ist. In Benachrichtigungen sind Support-Team-Rolle (Fallberechtigung) und Ping-Rolle (Erwähnung) getrennt. Duty-Modus erwähnt nur Support-Teammitglieder mit aktiver, nicht pausierter Schicht, zusätzlich auf die Ping-Rolle begrenzt, falls ausgewählt. Keine passenden Schichten oder ausgeschaltetes Schichtsystem bedeuten keine Pings; der Fall wird trotzdem erstellt. Höchstens 75 Personen werden pro Fall erwähnt. Support-Notizen erstellen einen Thread direkt an der Fallnachricht; der Thread erbt die Sichtbarkeit des Benachrichtigungskanals und benötigt Öffentliche Threads erstellen sowie Nachrichten in Threads senden. Wähle für interne Notizen einen privaten Teamkanal. Die dauerhaften Fall- und Bewertungsbuttons werden jetzt als Discord-DynamicItems registriert, damit bestehende Fälle nach Neustart nicht fälschlich Panel expired melden. Unter Benachrichtigungen > Kleines Nachrichtenbanner > CloudTIX-Banner anzeigen können ausschließlich Premium-Server die animierte Fußzeile ein- oder ausschalten. Der Schalter ist sonst gesperrt und serverseitig geprüft; persönlicher Tester-/Owner-Zugriff allein genügt nicht. Speichern aktualisiert dieselben gespeicherten Fallnachrichten und Bewertungs-DMs einschließlich Bildanhang, ohne neue Nachrichten oder Pings. Ohne aktives Server-Premium bleibt das Banner sichtbar. Neu unter Fachgebiete & Termine: Fachgebiete mit Rollen anlegen und vor dem Warteraum im Dashboard oder mit /supportdesk specialty auswählen. Neue Fälle speichern die Auswahl und benachrichtigen passende Supporter; Duty-Filter gelten weiter. Supporttermine mit Fachgebiet, Supporter, Zeit und Kapazität sind buchbar und absagbar. Erinnerungen erfolgen im 15-Minuten-Fenster vor Beginn per DM, soweit Bot und DMs verfügbar sind.

### Voraussetzungen

- CloudTIX ist auf dem Server.
- Du hast Zugriff auf das Dashboard dieses Servers, etwa über „Server verwalten“ oder eine Freigabe.

### Benötigte Berechtigungen

Der Bot nutzt je nach Einstellung diese Discord-Rechte:
- Kanal ansehen
- Nachrichten senden
- Links einbetten
- Kanäle verwalten
- Verbinden

„Administrator“ deckt alle ab. Die Rollenposition zählt trotzdem.

### Einrichtung

1. Support & Team → Mehr → Support-Warteraum öffnen und einschalten.
2. Sprachkanal wählen.
3. Unter „Benachrichtigungen“ Textkanal und Teamrolle festlegen.
4. Optional Öffnungszeiten eintragen und speichern.

### Bedienung

Die Bedienung erfolgt im Dashboard.

### Dashboard-Navigationspfad

Dashboard → Server auswählen → Support & Team → Mehr → Support-Warteraum

### Häufige Fehler

- Es kommt keine Fallkarte.
- Übernehmen verschiebt die Person nicht.
- Der Bot betritt den Warteraum nicht.
- Support-Warteraum reagiert überhaupt nicht.

### Problemlösungen

- **Es kommt keine Fallkarte.** Unter „Benachrichtigungen“ steht im Dashboard, was fehlt. Der Bot braucht im Textkanal „Kanal ansehen“, „Nachrichten senden“, „Dateien anhängen“ und „Nachrichtenverlauf anzeigen“.
- **Übernehmen verschiebt die Person nicht.** Betritt zuerst selbst deinen Support-Kanal. Der Bot braucht dort „Mitglieder verschieben“.
- **Der Bot betritt den Warteraum nicht.** Er braucht „Verbinden“ und „Sprechen“. Spielt er gerade Musik in einem anderen Kanal, ist er belegt. „Verbindung neu aufbauen“ startet neu.
- **Support-Warteraum reagiert überhaupt nicht.** Prüfe im Dashboard, ob der Bereich eingeschaltet und gespeichert ist. Ein ausgeschalteter Bereich ignoriert Knöpfe, Befehle und Ereignisse.

### Einschränkungen

- Bis zu vier Zeitfenster pro Tag.
- Eigene Musik benötigt Premium.

### Beispiele

- Support & Team → Mehr → Support-Warteraum öffnen und einschalten.

## Support-Warteraum: Support-Warteraum

> **Prüfbedürftig:** Der Quellcode hat sich seit der letzten Prüfung geändert.

### Anleitung

Mitglieder betreten einen Sprachkanal, hören Wartemusik und werden vom Team abgeholt.

## Support-Warteraum: Einrichten

> **Prüfbedürftig:** Der Quellcode hat sich seit der letzten Prüfung geändert.

### Anleitung

1. **Dashboard → Support-Warteraum** einschalten und einen Sprachkanal wählen.
2. Unter **Benachrichtigungen** einen privaten Textkanal und die Teamrolle festlegen.
3. Bei Bedarf **Öffnungszeiten** eintragen, bis zu vier Zeitfenster pro Tag.
4. Speichern. Ein Neustart ist nicht nötig.

| Der Bot braucht | Wo |
|---|---|
| Kanal ansehen, Verbinden, Sprechen | Sprachkanal |
| Kanal ansehen, Nachrichten senden, Dateien anhängen, Verlauf lesen | Benachrichtigungskanal |
| Mitglieder verschieben | Sprachkanäle des Supports |

Mit der Berechtigung **Administrator** ist alles davon abgedeckt.

## Support-Warteraum: Einen Fall bearbeiten

> **Prüfbedürftig:** Der Quellcode hat sich seit der letzten Prüfung geändert.

### Anleitung

Für jede wartende Person entsteht genau eine Karte. Sie wird später nur noch bearbeitet, es gibt also keine weiteren Pings.

| Knopf | Wirkung |
|---|---|
| **Übernehmen** | Verschiebt die Person in deinen Support-Kanal. Betritt ihn vorher selbst |
| **Übertragen** | Gibt den Fall an ein anderes Teammitglied weiter |
| **Kommentar hinzufügen** | Bis zu 50 Notizen, auch nach Abschluss |
| **Schließen** | Beendet den Fall, trennt aber niemanden vom Kanal |

Verlässt jemand den Warteraum vorher, gilt der Fall als abgebrochen. Niemand kann seinen eigenen Fall übernehmen.

Danach bekommt die Person eine Nachricht und kann 1 bis 5 Sterne sowie einen Text hinterlassen.

## Support-Warteraum: Musik und Ansage

> **Prüfbedürftig:** Der Quellcode hat sich seit der letzten Prüfung geändert.

### Anleitung

- Während der Öffnungszeiten läuft Wartemusik, außerhalb eine kurze Ansage.
- Eigene Dateien und Links benötigen Premium.
- Das kleine Banner unter den Karten können Premium-Server ausschalten.

## Support-Warteraum: Wenn keine Karte ankommt

> **Prüfbedürftig:** Der Quellcode hat sich seit der letzten Prüfung geändert.

### Anleitung

Öffne im Dashboard den Bereich **Benachrichtigungen**. Dort steht, was fehlt. Nach einer Korrektur versucht der Bot die abgewiesene Nachricht erneut.

## Support-Warteraum: Felder und Grenzwerte

> **Prüfbedürftig:** Der Quellcode hat sich seit der letzten Prüfung geändert.

### Felder

- `audio_closed`: eigener Aufbau, im Dashboard bearbeiten
- `audio_open`: eigener Aufbau, im Dashboard bearbeiten
- `channel_id`: eigener Aufbau, im Dashboard bearbeiten
- `enabled`: Schalter an oder aus
- `notify_channel_id`: eigener Aufbau, im Dashboard bearbeiten
- `ping_role_id`: eigener Aufbau, im Dashboard bearbeiten
- `volume`: Zahl von 0 bis 100

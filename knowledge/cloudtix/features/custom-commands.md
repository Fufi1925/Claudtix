<!-- Erzeugt von tools/knowledge/build.py. Nicht von Hand ändern. -->

# Eigene Befehle

## Eigene Befehle

### Beschreibung

Erstelle bis zu drei Befehle und wähle, wie Mitglieder sie aufrufen.

### Funktionsweise

Eigene Befehle können antworten, eine Direktnachricht senden, Rollen vergeben und je nach Rolle unterschiedlich reagieren. Sie funktionieren mit Präfix, als Slash-Befehl oder über ein Schlüsselwort.

Custom Commands bestehen aus Antwort-, Rollen-, DM-, Kanal- und Bedingungsschritten. Unter Custom Commands einen Command bearbeiten, Buttons oder Auswahlleisten samt Antwortschritten einstellen und speichern. Sprach-Dropdowns und verschachtelte Antworten verwenden dieselben lokalen Aktionen. Neue Panels werden dauerhaft registriert und haben keine 15-Minuten-Laufzeit. Nach Neustarts funktionieren ihre Buttons und Dropdowns weiter; jeder Klick prüft die aktuelle Command-Konfiguration, Berechtigung und das aktive Modul. Änderungen aktualisieren veröffentlichte Panels automatisch im Hintergrund. Nach einem Deploy repariert der Bot gespeicherte Panels und sucht ältere Nachrichten im Kanalverlauf. Auch der erste Klick auf ein altes Panel versucht die Wiederherstellung. Alte Panels werden nur bei eindeutiger Zuordnung zu einer noch vorhandenen Command-Konfiguration übernommen; fremde Bot-Aktionen werden nie kopiert. Fehlende Kanalrechte werden mit späterem Wiederholungsversuch protokolliert. Gelöschte Nachrichten oder verlorene Konfigurationen kann CloudTIX nicht wiederherstellen. Linkknöpfe benötigen ohnehin keine Bot-Sitzung; die Erreichbarkeit ihrer externen Zielseiten hängt vom Anbieter ab.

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

1. Support & Team → Mehr → Eigene Befehle öffnen.
2. Befehl anlegen und Auslöser wählen.
3. Schritte hinzufügen, etwa Antwort oder Rolle.
4. Speichern.

### Bedienung

Die Bedienung erfolgt im Dashboard.

### Dashboard-Navigationspfad

Dashboard → Server auswählen → Support & Team → Mehr → Eigene Befehle

### Häufige Fehler

- Der Slash-Befehl erscheint nicht.
- Die Rolle wird nicht vergeben oder entfernt.
- Eigene Befehle reagiert überhaupt nicht.

### Problemlösungen

- **Der Slash-Befehl erscheint nicht.** Discord braucht manchmal einige Minuten. Starte Discord neu und prüfe, ob Mitglieder „Anwendungsbefehle verwenden“ dürfen.
- **Die Rolle wird nicht vergeben oder entfernt.** Öffne in Discord Servereinstellungen → Rollen und ziehe die Bot-Rolle über die Rolle, die der Bot vergeben soll. Prüfe außerdem, ob der Bot „Rollen verwalten“ hat. Rollen, die zu einer Integration gehören, kann niemand vergeben.
- **Eigene Befehle reagiert überhaupt nicht.** Prüfe im Dashboard, ob der Bereich eingeschaltet und gespeichert ist. Ein ausgeschalteter Bereich ignoriert Knöpfe, Befehle und Ereignisse.

### Einschränkungen

- 3 Befehle kostenlos, 20 mit Premium.
- Slash-Befehle haben bis zu zehn Optionen.

### Beispiele

- Support & Team → Mehr → Eigene Befehle öffnen.

## Eigene Befehle: Eigene Befehle

### Anleitung

| | Kostenlos | Premium |
|---|---|---|
| Befehle pro Server | 3 | 20 |

Ein Befehl kann antworten, eine Direktnachricht senden, Rollen vergeben oder nehmen und je nach Rolle unterschiedlich reagieren. Er funktioniert mit Präfix, als Slash-Befehl oder über ein Schlüsselwort. Slash-Befehle können bis zu zehn Optionen haben.

Im Marktplatz veröffentlichst du eigene Befehle oder übernimmst fertige.

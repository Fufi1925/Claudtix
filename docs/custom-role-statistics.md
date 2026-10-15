# Eigene Rollen-Zähler in Server Stats

## Benutzung

Im Server-Dashboard unter **Server Stats → Eigene Rollen-Zähler** lässt sich mit
Premium ein eigener Statistik-Sprachkanal anlegen:

1. **Rollen-Zähler hinzufügen** wählen.
2. Einen Namen eingeben, etwa `Teammitglieder`.
3. Ein normales Emoji auswählen oder eingeben, etwa `🛡️`.
4. Die gewünschte Serverrolle über die durchsuchbare Auswahl festlegen.
5. **Speichern** drücken.

Beispiel: Die Rolle `Support-Team` gehört zwölf Personen. Der Bot erstellt den
gesperrten Sprachkanal `🛡️ Teammitglieder: 12`. Gezählt werden menschliche
Mitglieder mit dieser Rolle; Bot-Accounts werden ausgeschlossen. Es werden
keine Rollen vergeben oder entfernt. `@everyone` ist keine eigene Auswahl.

Bis zu 20 eigene Zähler sind pro Server möglich. Name, Emoji und Rolle lassen
sich später bearbeiten. Pausieren entfernt den zugehörigen Statistikkanal und
behält die Konfiguration; Aktivieren legt ihn erneut an. Entfernen löscht nach
dem Speichern den eigenen Kanal und anschließend die Konfiguration. Verwerfen
setzt den gesamten Entwurf einschließlich eigener Zähler zurück. Der Editor ist
für Deutsch und Englisch sowie Desktop und schmale Ansichten aufgebaut.

Die Rollenwahl liefert eine Vorschau mit der aktuellen Personenanzahl. Ist die
Mitgliederliste vorübergehend unvollständig, zeigt die Vorschau einen Strich und
einen Hinweis statt einer erfundenen Null. Der Bot versucht vorher, die Liste
über den vorhandenen Members-Intent zu vervollständigen.

Discord stellt Custom-Emojis in Kanalnamen nicht als Bild dar. Deshalb sind hier
Unicode-Emojis vorgesehen; der Editor bietet Vorschläge und ein freies Eingabefeld.
Custom-Emoji-Codes werden serverseitig abgelehnt. Der Name ist auf 60 Zeichen
begrenzt. Der fertige Kanalname bleibt innerhalb der Discord-Grenze.

## Premium und Rechte

Hinzufügen, Umbenennen, Rollenwechsel und erneutes Aktivieren benötigen die
bestehende Premium-Freigabe. Die Prüfung erfolgt in API und Laufzeit; die bereits
vorhandenen Tester-/Owner-Ausnahmen des Projekts bleiben wirksam. Der konfigurierte
Sitzungsnutzer wird serverseitig durch den vorhandenen Dashboard-Proxy gesetzt.

Ohne Premium können vorhandene Konfigurationen noch deaktiviert oder entfernt
werden. Beim nächsten Abgleich werden nicht mehr freigegebene Statistikkanäle
entfernt; die Konfiguration bleibt für eine spätere Freischaltung erhalten.
Bei ausdrücklich gewählter endgültiger Premium-Datenlöschung werden eigene
Zähler zur Kanalbereinigung vorgemerkt, damit die Kanal-IDs nicht verloren gehen.

Der Bot benötigt **Kanäle verwalten**. Administrator umfasst dieses Recht bereits.
**Rollen verwalten** ist zum Zählen nicht erforderlich. Der bestehende
Server-Stats-Modulschalter bleibt wirksam. Die Kanäle verweigern `@everyone`
das Verbinden; Discord-Administratorrechte können solche Sperren übergehen.

## Aktualisierung und Speicherung

Rollenvergabe/-entzug sowie Serverbeitritte/-austritte lösen einen gebündelten
Abgleich nach ungefähr 15 Sekunden aus. Ereignisse während eines laufenden
Abgleichs werden vorgemerkt, statt die laufende Kanaloperation abzubrechen.
Zusätzlich gleicht die vorhandene Schleife alle zehn Minuten ab, einschließlich
versehentlich gelöschter Kanäle. Discord-Ratelimits können Aktualisierungen
verzögern. Der Dashboard-Entwurf bekommt seine Zahlen beim Laden und Speichern;
die Discord-Kanäle werden unabhängig davon automatisch gepflegt.

Wird die ausgewählte Rolle gelöscht, entfernt der Bot den zugehörigen Kanal.
Die Konfiguration bleibt sichtbar mit einem Hinweis zum Rollenwechsel oder
Entfernen. Eine fehlende Rolle erzeugt keinen falschen Null-Zähler.

`db/server_stats.db` bekommt die additive Tabelle `server_stats_custom`. Die
bisherige Tabelle und Standardzähler bleiben erhalten. Gespeichert werden eine
serverbezogene Zähler-ID, Name, Emoji, Rollen-ID, Aktivierung, der konfigurierte
Nutzer und die tatsächlich vom Bot erzeugte Kanal-ID. Kanal-IDs aus dem Browser
werden nicht übernommen. Abfragen und Änderungen sind auf den jeweiligen Server
begrenzt und verwenden SQL-Parameter.

Entfernte Einträge bleiben als Löschauftrag erhalten, bis der verwaltete Kanal
erfolgreich entfernt oder bereits verschwunden ist. Fehlgeschlagene Bereinigungen
können damit erneut versucht werden. Laufzeit und Dashboard-Speicherung sind pro
Server serialisiert. Discord-Aufrufe einschließlich Mitgliederlisten-Vervollständigung
laufen auf der Bot-Event-Loop statt der separaten API-Loop.

## Tatsächlich durchgeführte Prüfungen

- Python-Kompilierung der vier geänderten Backend-Dateien erfolgreich.
- TypeScript-Prüfung ohne Ausgabe erfolgreich.
- Next.js-Produktionsbuild mit der vorhandenen Node-18-Toolchain erfolgreich;
  vorhandene allgemeine Lint-Warnungen bleiben bestehen.
- Deutsch-/Englisch-Wörterbuch aus dem neuen Autoren-Batch generiert.
- `git diff --check` erfolgreich.
- Speicherung, Premium-Abfragen, Serverbindung, Kanalbesitz und Ereignisanbindung
  im Code geprüft.

Es wurden keine Testsuiten hinzugefügt oder ausgeführt. Keine Browser- oder
Live-Discord-Prüfung und keine Kanaloperation auf Produktionsservern ausgeführt.

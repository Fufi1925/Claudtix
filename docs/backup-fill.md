# Backups auffüllen

Unter **Backups → Wiederherstellen → Auffüllen** werden fehlende Rollen,
Kategorien und Kanäle ergänzt. Zusätzliche vorhandene Objekte bleiben erhalten;
dieser Modus ruft keine Discord-Löschoperation auf. Namen, Eigenschaften und
Anordnung bereits vorhandener Objekte werden nicht ausdrücklich zurückgesetzt.
Discord kann beim Einfügen die numerischen Positionen benachbarter Objekte
verschieben. „Neu aufbauen“ bleibt eine separate, ausdrücklich löschende Option.

**Berechtigungen auffrischen** gleicht zusätzlich die gesicherten allgemeinen
Rollenrechte sowie Kategorie- und Kanalüberschreibungen ab. Bei einem gesicherten
Überschreibungsziel gelten wieder die gespeicherten Erlauben/Verweigern/Neutral-
Werte. Zusätzliche heutige Überschreibungsziele bleiben erhalten. Ohne diesen
Schalter werden vorhandene Rechte nicht angefasst. Neu angelegte Kanäle bekommen
ihre Rechte bereits beim Erstellen; fehlende oder uneindeutige Rechteziele führen
zu einem Hinweis statt zu einem Kanal mit unvollständiger Zugriffssperre.

Neue private Sicherungen speichern Quell-IDs, exakte Berechtigungsmasken und
Mitgliedsüberschreibungen einschließlich nicht gecachter Mitglieder. Die private
Erweiterung läuft vor dem ersten asynchronen Einstellungsscan. Öffentliche
Vorlagen erhalten diese Zusatzdaten nicht. Gleichnamige Objekte werden anhand
der IDs und Kanaltypen zugeordnet, bei älteren Sicherungen nur über eindeutige
Namen und Kategorien. Unklare alte Zuordnungen werden gemeldet.

Die Zuordnung neu erstellter Discord-IDs wird pro Server und Sicherung getrennt
im Feld `backups.restore_ids` gespeichert. Die ursprünglichen Sicherungsdaten
bleiben unverändert. Weitere Durchläufe erkennen diese Objekte auch nach einem
Neustart. Die Schemaergänzung ist additiv und verwendet den bestehenden
Backup-Speicher. Beim Entfernen einer Sicherung entfällt damit auch ihre Zuordnung.
Kann die Zuordnung nicht gespeichert werden, wird der Lauf abgebrochen.

Die optionale Einstellungsergänzung fügt fehlende Datenbankzeilen ein; vorhandene
Konfigurationszeilen gewinnen vollständig. Rollen- und Kanalverweise werden auf
die neuen IDs umgesetzt, auch in JSON. Nicht auflösbare Verweise werden gemeldet.
Logging-Konfigurationen verwenden den bestehenden Cog-Speicher und ergänzen nur
fehlende Schlüssel. Bereits konfigurierte Werte und Listen bleiben erhalten.
Es werden nur die bereits vom Backup-Scanner erlaubten Konfigurationstabellen
berücksichtigt, keine Mitgliedshistorien oder Rollenzuordnungen.

Optional wiederhergestellte Premium-Nachrichten gehen beim Auffüllen nur in neu
angelegte Kanäle. Vorhandene Kanäle erhalten keine doppelte Nachrichtenhistorie.
Es sind neue Webhook-Beiträge mit neuem Datum, keine Originalnachrichten.

Discord erlaubt keine Änderung von Rollen auf oder über der höchsten Bot-Rolle
und keine Wiederherstellung verwalteter Integrationsrollen. Solche Grenzen
erscheinen im Ergebnis; andere auflösbare Objekte werden weiter bearbeitet.
Fehlgeschlagene Kategorien erzeugen keine verwaisten Unterkanäle am Serveranfang.
Neue Rollen werden maximal unterhalb der Bot-Rolle einsortiert. Alte Backups
können nur die Informationen zurückbringen, die sie tatsächlich enthalten.

Der Dialog zeigt Fortschritt und nach Abschluss die ergänzten Objekte,
aufgefrischten Rechte und Hinweise. Die letzte Ergebnisanzeige liegt begrenzt im
Prozessspeicher und wird beim Bot-Neustart zurückgesetzt. Die ID-Zuordnung bleibt
gespeichert. Discord-Arbeit läuft auf dem Ereignisloop des Bots; die vorhandenen
Pausen zwischen Schreiboperationen bleiben erhalten.

## Aktivierung und Prüfung

Frontend und Bot gehören zusammen: Bot aus dem aktuellen `main` aktualisieren
und neu starten. Bis der Bot die neuen Fähigkeiten meldet, sperrt das Dashboard
„Auffüllen“ mit einem Updatehinweis. Ein alter, gepinnter Starter darf keinen
Hash-Konflikt umgehen; gegebenenfalls das passende aktuelle Startpaket verwenden.

Geprüft mit synthetischen Discord-Objekten und temporären SQLite-Datenbanken:
24 Tests in `bot/tests/test_backup_fill.py`, bestehendes Backup-Testskript,
echter Scanner-Datenfluss, Rechte einschließlich ungecachter Mitglieder,
gleichnamige Objekte, wiederholte Läufe und dauerhafte ID-Zuordnung,
Hierarchiegrenzen, unauflösbare Ziele, private/öffentliche Trennung,
Logging-Ergänzung und Nachrichten ohne Wiederholungen. Zusätzlich Dashboard-
Produktionsbuild und funktionaler Browserlauf des Dialogs mit Test-API.
Kein echtes Discord-Backup wurde zu Testzwecken zurückgespielt. Keine Bilder
oder HTML-Vorschauen erstellt. Eine Frontend-Veröffentlichung aktualisiert
nicht automatisch den auf dem Bot-Host laufenden Python-Prozess.

# Export / Import im Nutzer-Dashboard

Unter **Server → Übersicht → Export / Import** stehen zwei geführte Dialoge und eine Dateiliste zur Verfügung. Admin-Dashboard und öffentliche Website bleiben unverändert.

## Exportieren

1. „Exportieren“ öffnen und Bereiche mit Ja/Nein auswählen. „Erweitern“ zeigt einzelne Einstellungsfelder. Identitätsfelder für die sichere Zeilenzuordnung bleiben erforderlich.
2. Mitgliederdaten sind standardmäßig aus. Optional können XP, Warnungen und Ticketzähler mitgenommen werden. Offene Tickets, Nachrichteninhalte, Laufzeitprotokolle, globale Rechte und Zugangsdaten sind kein Konfigurationsexport.
3. Eine Bezeichnung und optional einen Import-Code wählen. „Export erstellen“ legt die Datei in der serverbezogenen Liste ab. Dort bleiben Download, Code kopieren und Löschen erreichbar.

Pro Server sind bis zu 25 aktive Dateien mit jeweils höchstens 2 MiB Konfiguration möglich. Ein Code ist ein geheimer Weitergabeschlüssel: Wer ihn kennt und Einstellungszugriff auf einen Zielserver hat, kann die enthaltenen Werte dort übernehmen. Codes nicht öffentlich teilen.

## Importieren

JSON-Datei auswählen oder Code eingeben. Anschließend die gewünschten Bereiche/Felder auswählen. Mitgliederdaten werden auch beim Import zunächst abgewählt. Nicht ausgewählte Zielwerte und zusätzliche Zielzeilen bleiben erhalten; der Import leert keine Tabellen.

„Auto AI Fix“ ist optional. Vorhandene identische IDs, eindeutig gleiche Kanalnamen und die Standardrolle werden zunächst ohne KI zugeordnet. Für offene Kanalverweise verwendet Auto AI Fix direkt den Anbieterclient der Ticket-KI. Er liest denselben vorhandenen `GROQ_TICKET_AI_KEY` und dieselbe Modellauswahl. Dafür ist keine zusätzliche Variable nötig. Der Client kann die Namen, Typen, Kategorien, kurzen Kanalthemen und Modul-/Feldbezüge vergleichen. Nachrichteninhalte und sonstige Konfigurationswerte gehen dabei nicht an die KI. Auto-Fix sendet pro Quellkanal höchstens acht typgleiche oder kompatible Kandidaten. Anfragen werden in kleine Gruppen aufgeteilt und zeitlich begrenzt. Bei einem Fehler bleiben bereits erhaltene Vorschläge sichtbar. Jeder Vorschlag muss auf einen der Kandidaten verweisen. Alle Zuordnungen sind vor dem Schreiben sichtbar und änderbar. Unklare Treffer, unpassende Kanaltypen oder eine nicht verfügbare KI bleiben zur manuellen Auswahl offen. Ohne vollständige Zuordnung startet der Import nicht.

Der Import legt keine Discord-Kanäle, Rollen oder Nachrichten an und verändert keine Discord-Berechtigungen. Gespeicherte Einstellungen können selbstverständlich das normale Verhalten der ausgewählten Botmodule ändern. Interne Panel-/Kategoriekennungen werden bei einem anderen Server neu zugeordnet; Wiederholungen derselben Datei erstellen keine zusätzlichen Zeilen. Eindeutig benannte vorhandene Panels/Kategorien werden wiederverwendet. Jede betroffene Datenbank wird einzeln transaktional geschrieben. Scheitert sie, werden ihre Änderungen zurückgerollt; erfolgreiche andere Datenbanken und Fehler werden getrennt angezeigt. Es besteht keine globale Transaktion über alle Datenbankdateien.

## Löschen und bisherige Dateien

Neue verwaltete Dateien werden mit Prüfsumme und Signatur gespeichert. „Löschen“ entfernt den gespeicherten Inhalt und sperrt Datei und Code dauerhaft im CloudTIX-Import. Auch eine frühere Importvorschau hebt diese Sperre nicht auf: Der Status wird vor Plan und Import erneut geprüft. Eine gelöschte Datei erzeugt den eigenen Hinweisdialog. Bereits importierte Einstellungen bleiben bestehen. Heruntergeladene Inhalte können nicht von fremden Geräten gelöscht werden.

Bisherige JSON-Konfigurationsexporte bleiben importierbar und werden gegen die vorhandenen lokalen Tabellen, sicheren Dateipfade und erlaubten Felder geprüft. Diese alten Dateien besitzen keine verwaltete Kennung und können deshalb nicht nachträglich über die neue Dateiliste widerrufen werden. Quellkanalnamen fehlen darin häufig; dann ist eine manuelle Zuordnung nötig. Eine veränderte verwaltete Datei wird nicht als Altdatei akzeptiert.

## Zugriff und Speicherung

Alle neuen Endpunkte benötigen eine bestätigte, signierte BFF-Sitzung und serverbezogenen Einstellungszugriff, auch für Dateiliste und Download. Eine eingeschränkte Dashboard-Teamrolle ohne `settings.edit` erhält keinen Zugriff. Änderungen benötigen die Website-Origin; Codes oder Actor-Header ersetzen keine Anmeldung. Dateien können nur vom Quellserver heruntergeladen oder gelöscht werden. Auf einem Zielserver erlaubt der bewusst weitergegebene Code beziehungsweise die signierte Datei die Importvorschau.

`config_export_files` und `config_import_links` werden additiv in der bestehenden `db/guild_dashboard_access.db` geführt und nicht erneut in Konfigurationsexporte aufgenommen. Bestehende Datenbank-/Speichersicherung bleibt zuständig. Dateien und ihre Codes stehen dadurch nach einem Neustart wieder zur Verfügung. Die vorhandene Sicherungs-Signierkonfiguration wird verwendet; es wird kein privater Schlüssel mit dem Starter ausgeliefert.

## Auslieferung und Prüfgrenzen

Der neue Hauptbot-Code muss zusätzlich zur Website aktualisiert werden. Bei alter Botversion weist der Tab auf das aktuelle Startpaket hin. Das Paket behält die 2-MiB-/4-MiB-Grenzen und alle Quellhashprüfungen. Das kompaktere Manifest lässt nur das redundante einzelne `before`-Feld weg; die vollständige Liste `accepted_before` bleibt erhalten. Alte Manifestformate funktionieren weiter. Reine Kommentar-/Leerzeilenbereinigung in zwei Python-Dateien wurde über identische ASTs überprüft.

Lange Discord-IDs werden in neuen Dateien als Zeichenfolgen exportiert. Hochgeladene Dateien werden als Text an den Server übertragen und dort eingelesen; dadurch verlieren auch bisherige numerische IDs im Browser keine Ziffern.

Die Tests verwenden temporäre SQLite-Datenbanken, echte HTTP-Routen und reale Browserkomponenten mit synthetischen API-Daten. KI-Ergebnisse, Discord-Server und Nutzer sind dabei simuliert. Es werden keine Produktionskonfigurationen importiert und keine echten Discord-Kanäle oder Rollen geändert. Die Verfügbarkeit und Treffergenauigkeit des produktiven KI-Anbieters bleiben vom jeweiligen Dienst und der Kanalstruktur abhängig.

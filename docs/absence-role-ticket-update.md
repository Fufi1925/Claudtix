# Abwesenheitsrolle und neutrale Ticketnachrichten

## Abwesenheitsrolle

Im Server-Dashboard unter Abmeldung → Konfiguration → Abwesenheitsrolle eine
Rolle wählen und speichern. Die Funktion ist kostenlos und standardmäßig aus.
Der Bot benötigt Rollen verwalten; seine höchste Rolle muss über der gewählten
Rolle stehen. @everyone, verwaltete Rollen und Rollen mit Verwaltungs- oder
Moderationsrechten sind ausgeschlossen. Die Rollenliste zeigt geeignete Rollen.

Abmelden vergibt die Rolle, Wieder da und Ablauf entfernen sie. Bereits
vorhandene Rollen werden nicht als eigene Vergabe behandelt und bleiben erhalten.
Die Einstellung greift auch für bereits aktive Abmeldungen. Rollenwechsel nimmt
die eigene alte Vergabe zurück und vergibt die neue Rolle. Ausschalten nimmt die
eigene Vergabe zurück. Andere Rollen werden nicht verändert.

Aufträge und Eigentümerschaft werden in absence_role_jobs und
absence_role_assignments in der vorhandenen Abmelde-Datenbank gespeichert.
Die Absicht zur eigenen Vergabe wird vor dem Discord-Aufruf gespeichert, damit
ein Timeout nach erfolgreicher Vergabe keine verwaiste Rolle hinterlässt.
Wiederholungen sind idempotent. Rückkehr vor der ersten Verarbeitung vergibt
keine veraltete Rolle. Ein zwischenzeitlich geänderter Auftrag wird nicht als
erledigt gelöscht. Rollen-Sperren gelten pro Server/Nutzer und funktionieren
über API-/Discord-Threads hinweg; unbenutzte Sperren werden freigegeben.

Direkte Abmelden-/Rückkehr-Aktionen bearbeiten die eigene Rolle vor der
Bestätigung. Gespeicherte Aufträge werden durch die bestehende Wartung alle
30 Sekunden erneut geprüft. Fehlende Bot-Rechte, Rollenhierarchie, gelöschte
Rollen und unbestätigte Discord-Antworten bleiben im Dashboard erkennbar.
Ein fehlgeschlagener Rollenaufruf verwirft die gültige Abmeldung nicht.
Ein bereits ausgeschiedenes Mitglied hinterlässt keinen unerfüllbaren Auftrag.

Ältere Dashboard-Clients können Einstellungen speichern, ohne die neue Rolle
versehentlich zurückzusetzen. Ein neuer Client gegen einen alten Bot blendet die
Rollenauswahl deaktiviert mit Updatehinweis ein und sendet das neue Feld nicht.
Servereigene Bot-Zuordnung, bestehende Schichtverknüpfung und Premium-Grenzen
anderer Optionen bleiben erhalten.

## Ticketnachrichten

Standardkarten für Begrüßung, Status, Übernehmen/Freigeben, Optionen, Schließen,
Wiederöffnen, Transkript und Feedback verwenden Grau und eigene neutrale Emojis.
Die Begrüßung ist kürzer; Standard-Metadaten sind kompakter gruppiert. Explizite
eigene Panel-Farben, Texte, Formularantworten, Bilder und Buttons werden erhalten.
Nur der bekannte frühere Standard-Begrüßungstext wird zur neuen knappen Fassung.
Bereits gepostete alte Nachrichten werden nicht massenhaft umgeschrieben.

„Endgültig löschen“ fragt ausdrücklich nach der Transkript-DM. Beide Optionen
benutzen eine einzige Components-v2-Karte. Auswahl, Fortschritt und Fehler
aktualisieren dieselbe Nachricht. Bei einer langsamen Berechtigungsprüfung wird
die ursprüngliche Auswahl aktualisiert und der zusätzliche Warteplatzhalter
entfernt. Es entsteht keine zusätzliche Plain-Text-Transkriptbestätigung.

„Ohne Transkript-DM“ versendet keine Transkript-DM. Falls das Server-Archiv
aktiviert ist, wird es weiterhin gespeichert/zugestellt; die Karte erklärt das.
Ist auch das Archiv aus, wird kein Transkript erstellt und das Ergebnis sagt dies.
Erfolgreiche DMs werden gezählt, gesperrte DMs verständlich angezeigt. Bei einem
gespeicherten Transkript bleibt der private Link in der Ergebnis-Karte verfügbar.
Speicherfehler oder fehlende Dashboard-Adresse erhalten den Ticketkanal.

Löschen bleibt nach zehn Sekunden endgültig. Gleiche Auswahl und konkurrierende
Bestätigungen führen nicht zu mehrfacher Zustellung/Löschung. Schlägt Discords
Löschen fehl, bleiben die Ticketdaten erhalten und dieselbe Karte zeigt den Fehler.
Berechtigungen, Legacy-/V2-Button-IDs, Modalabläufe, erneute Prüfung und private
Transkript-Zugriffe samt 90-Tage-Frist bleiben erhalten.

Neue serverbezogene Transkript- und Feedback-DMs tragen die Server-ID für die
globale Werbebanner-Einstellung. Persönliche DM-Sprache und bestehende gemeinsame
Transportschichten bleiben zuständig; keine optionalen Cloudy-Motive ersetzt.

## Installation und Prüfgrenzen

Main-Starter-ZIP entpacken, start.py auf dem MAIN-BOT-SERVER unter
/home/container/start.py ersetzen und neu starten. MAIN_FILE bleibt start.py.
Keine neuen Variablen, kein Update am Musik-/Lavalink-Server notwendig.
Das vollständige Quellenpaket benötigt rund 1,1 MiB komprimiert: Grenze gezielt
von 1 auf 2 MiB erweitert, entpackt weiterhin höchstens 4 MiB. SHA-256, zugelassene
Dateipfade, Symlinkschutz, bekannte Vorstände und Wiederholungsprüfung bleiben.
Ein zusätzlicher Test verwirft ein eingebettetes Paket über 2 MiB vor Änderungen.

Die Prüfungen verwenden echte SQLite-Datenbanken und echte discord.py-V2-
Komponenten mit synthetischen Discord-/HTTP-Fixtures. Keine tatsächlichen Rollen,
DMs, Kanäle oder produktiven Tickets wurden für Tests verändert. Browserprüfungen verwenden echte React-Komponenten mit synthetischen Daten.
HTML-Vorschauen und Bildpakete werden nur auf ausdrücklichen Wunsch veröffentlicht.

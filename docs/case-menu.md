# Server-Beta und Case-Menü (Notruf Hamburg)

## Einrichtung

1. Hauptbot mit der zu diesem Release gehörenden `start.py` aktualisieren und neu starten. Bestehende Secrets bleiben erhalten; keine neue KI- oder Beta-Variable ist nötig.
2. Admin-Dashboard → Beta: die Discord-Server-ID hinzufügen. Die Freigabe vergibt **kein** Premium. Bewerbungen für die neue Server-Beta sind noch **Coming soon**.
3. Der Server benötigt aktives **Server-Premium**. Persönliches Premium, Owner-/Tester-Status und globale Beta-Flags ersetzen keine der beiden Voraussetzungen.
4. Im Server-Dashboard den RP-Assistenten einschalten, Teamrollen, Kontrollkanal bzw. manuelle Roblox-/Discord-Zuordnungen und eine lesbare, vertrauenswürdige Logquelle einrichten. Dessen konfigurierte Felder `Action`, `Author` und `Target` werden wiederverwendet.
5. Team-Alltag → Case-Menü · Beta: separaten Textkanal auswählen, Kick und/oder Ban auswählen und die automatische Erfassung speichern. RP-Fragekanal und RP-Quellkanäle sind als Case-Ziel ausgeschlossen. Der Bot berücksichtigt Administrator-Rechte über den gemeinsamen effektiven Rechteprüfer.

Die frühere persönliche Premium-Beta-Bewerbung bleibt zur Bearbeitung bestehender Anträge im aufklappbaren Altbereich erhalten. Ihre Annahme verleiht **keinen** offiziellen Server-Beta-Status.

## Verarbeitung

- Ausschließlich bereits ausgeführte Spielaktionen werden dokumentiert. CloudTIX führt über diese Funktion keine Discord- oder Roblox-Strafen aus.
- Bekannte exakte Aktionsnamen `Kicked a player` und `Banned a player` sowie `Kick`, `Ban`, `Spieler gekickt`, `Spieler gebannt` werden erkannt. Unban, Warn und freie Texte mit dem Wort „ban“ werden nicht als Strafe interpretiert.
- Quelle und Absender müssen zur freigegebenen RP-Logkonfiguration gehören. Titel, Farbe und Discord-Webhook-Anzeigename bestimmen niemals die ausführende Person.
- **Author ist der ausführende Moderator und erhält die DM**; Target ist der betroffene Roblox-Spieler. Der Target benötigt keine eigene Discord-Verknüpfung.
- Die Zuordnung des Authors erfolgt ausschließlich über eine eindeutige, nicht gelöschte oder konfliktbehaftete RP-Zuordnung auf demselben Server. Roblox-ID hat Vorrang. Ohne ID ist nur der exakte Roblox-Benutzername erlaubt, keine Anzeigenamen oder unscharfen Suchen. Bestehende Eigenangaben sind wie im RP-Assistenten keine bestätigten Roblox-Besitznachweise.
- Ohne eindeutige Discord-Zuordnung zum Author wird **überhaupt kein Case angelegt**.
- Unveränderlicher Schlüssel: Server, Quellkanal, Log-Nachricht und Embed-Position. Parallelverarbeitung, Neustarts, erneut eingelesene oder bearbeitete Logs erzeugen keinen zweiten Case mit demselben Schlüssel und schreiben keinen bestehenden Case auf eine andere Person um.
- Nur Ereignisse ab Aktivierungszeitpunkt werden importiert. Erneutes Einschalten und Wechsel des Case-Zielkanals setzen einen neuen Startzeitpunkt; alte Fälle bleiben erhalten.
- Grund und Ban-Dauer bleiben unbekannt (`NULL`), bis der Moderator seine DM beantwortet. Kick fragt nur den Grund. Ban bietet erst „Permanent“ oder „Anzahl Tage“ und anschließend das passende Formular. Ganze Tage von 1 bis 1.000.000.000 werden als Zahl gespeichert; kein überlaufender Zeitstempel wird berechnet.
- Ein leerer Grund wird ausdrücklich als „Kein Grund vorhanden“ gespeichert. Die Entscheidung wird einmalig, transaktional und ausschließlich für den ursprünglichen Moderator übernommen. Jeder Button und jedes Formular prüft Freigabe, Premium, RP-Assistent und Modulschalter erneut.

## Nachrichten und Betrieb

Neue Cases und Moderator-DMs verwenden Components V2, vorhandene neutrale Custom-Emojis und das eigene animierte CloudTIX-Wolkenfooter. Texte für Kick und Ban sind separat im Dashboard anpassbar. Die Standardtexte folgen der Server-Sprache (Deutsch/Englisch). Erwähnungen lösen keine Pings aus. Grund und Dauer erscheinen öffentlich im konfigurierten Case-Kanal; dessen Sichtbarkeit bestimmt der Server-Verwalter.

Die persistente Outbox liegt gemeinsam mit den RP-Daten in `db/rp_assistant.db` und nutzt den vorhandenen verbindlichen Speicher. Ausstehende Zustellungen und Panel-Änderungen werden nach Neustarts fortgesetzt. Vorhandene Panels werden editiert; gelöschte Panels werden ersetzt. Wiederholte kurzfristige Sends verwenden feste Discord-Nonces. Ein Prozessabbruch genau zwischen erfolgreichem Discord-Senden und lokaler Bestätigung kann außerhalb des Discord-Nonce-Zeitfensters eine erneute Nachricht erzeugen; der Case-Datensatz bleibt eindeutig.

Geschlossene DMs erscheinen als `DMs geschlossen` in der Fallübersicht und werden nicht in jeder Schleife erneut gesendet. Discord-Fehler bleiben sichtbar und werden mit Verzögerung erneut geprüft. Die Verarbeitung hängt nicht von einem KI-Anbieter ab und verbraucht keine KI-Credits. Historische Logs, deren Author damals noch nicht verknüpft war, werden nicht automatisch nachträglich als neue Cases angekündigt; ein erneuter expliziter RP-Scan kann die weiterhin im Aktivierungszeitraum liegenden Logs erneut prüfen.

## Weitere Beta-Funktionen

Alle neuen als Beta markierten Funktionen verwenden `utils.server_beta.access(guild_id)` beim Einrichten **und** bei jeder Ausführung. `eligible` ist nur bei Server-Freigabe **und** aktivem Server-Premium wahr. Neue Beta-Befehle tragen sich zusätzlich in `feature_gates.BETA_COMMANDS` ein; auch dort gibt es keine Owner-/Tester-Ausnahme. Oberflächen allein sind keine Zugriffssperre.

Neue Endpunkte: `/case-menu/admin/servers` (GET/POST, globales `premium.manage`) und `/case-menu/{guild_id}` (GET/PUT, signierter Zugriff auf genau dieses Server-Dashboard). Der BFF begrenzt Nutzlasten, prüft Origin/Sitzung und ersetzt frei eingegebene Actor-IDs durch die angemeldete Identität. Sperrseiten liefern keine Case-Datensätze oder Konfiguration.

Server mit eigenem Premium-Bot verwenden dieselben geschützten Endpunkte; die bestehende Supervisor-Weiterleitung wählt den zuständigen Bot. Ein Worker bedient ausschließlich seine eigene Server-ID und keine globalen Beta-Freigaben. Die API setzt den Sprachkontext des tatsächlichen Servers, ohne selbst verfasste Case-/DM-Texte durch allgemeine Standardtext-Übersetzungen zu verändern.

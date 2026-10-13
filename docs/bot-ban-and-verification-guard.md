# Server-Blacklist nach der Verifizierung und Bot Ban

## Laufende Verifizierungsprüfung

Im Server-Dashboard unter **Verifizierung → Server-Blacklist** aktiviert das
Serverteam die Liste und trägt Discord-Server-IDs ein. Neue erfolgreiche
OAuth-Verifizierungen mit aktiver, nicht leerer Liste speichern eine
verschlüsselte Refresh-Freigabe für die bereits autorisierte Berechtigung
`guilds`. Access-Tokens werden ausschließlich vorübergehend im Prozessspeicher
verwendet. Die laufende Prüfung wird vor dem OAuth-Knopf im Discord-Panel und
in der Datenschutzerklärung beschrieben.

Bei einem späteren Blacklist-Treffer nimmt CloudTIX die Verifiziert-Rollen ab,
setzt eine eingerichtete Unverifiziert-Rolle und protokolliert das Ergebnis im
Blacklist-Logkanal oder normalen Verifizierungs-Logkanal. Eine neue Verifizierung
bleibt bei aktueller Blacklist-Mitgliedschaft abgelehnt. Nach dem Austritt werden
Rollen erst durch eine neue erfolgreiche OAuth-Verifizierung vergeben.

Discord-Beitrittsereignisse lösen diese Aktion direkt aus, wenn CloudTIX selbst
auf dem Blacklist-Server ist. Für andere Server läuft eine OAuth-Warteschlange:
bis zu 24 fällige Personen je Schleifendurchlauf, Durchläufe frühestens alle
15 Sekunden und erneute Prüfung einer Person frühestens nach 60 Sekunden.
Größere Warteschlangen und Discord-Rate-Limits können dies verzögern. Alle Seiten
der Discord-Serverliste werden gelesen; ein unvollständiger Abruf gilt als Fehler.
Netzwerkprobleme und falsche Client-Konfiguration werden nicht als Blacklist-Treffer
oder Widerruf behandelt. Ein von Discord bestätigtes `invalid_grant` oder fehlende
`guilds`-Freigabe erfordert neue Verifizierung. Rollenprobleme und Prüfprobleme
werden im Dashboard getrennt gezählt.

Bereits erfolgte Verifizierungen ohne gespeicherte Nachprüfungsfreigabe benötigen
eine einmalige neue OAuth-Verifizierung. Das Dashboard zeigt die Zahl älterer
Einträge; darin können inzwischen ausgetretene Personen enthalten sein. Es werden
keine alten Freigaben heimlich um zusätzliche Scopes erweitert.

Die Umsetzung nutzt `DISCORD_CLIENT_ID`, `DISCORD_CLIENT_SECRET` und die bestehende
Token-Verschlüsselung mit `OAUTH_TOKEN_SECRET` oder `DASHBOARD_API_KEY`. Token-Werte
werden weder an den Browser noch in Logs oder Datenexporte ausgegeben. Rotierende
Refresh-Tokens werden mit dem vorhandenen User Pull abgestimmt, damit dessen
Autorisierungen nicht durch die Nachprüfung veralten. Die Tabellen
`verification_oauth_grants` und `verification_membership_watch` liegen in
`db/verification.db`. Beim Ende aktiver Prüfungen werden nicht mehr benötigte
Grants entfernt; ein separat autorisierter User Pull kann sie weiter benötigen.
Beim Verlassen eines geschützten Servers bleibt nur die Anforderung zur erneuten
Verifizierung für mögliche Rollenwiederherstellung erhalten. Die Kontolöschung
entfernt Nachprüfungsdaten, verschlüsselte Grants und Pull-Autorisierungen.

## Bot Ban

Globale Dashboard-Admins öffnen **Admin → Bot & Automationen → Bot Ban** und geben
die Discord-ID eines Bot-Kontos ein. Menschenkonten und CloudTIX selbst werden
abgewiesen. **Sperren & bereinigen** speichert die globale Sperre und startet einen
Hintergrundauftrag. Der Bot wird auf CloudTIX-Servern gebannt, sobald er dort
erkannt wird; weitere Beitritte werden ebenfalls verarbeitet. Ein regelmäßiger
Abgleich versucht ausstehende Bans erneut. Auf neu verbundenen Servern gilt
dieselbe Liste. Solange der Eintrag besteht, wird auch eine manuelle Entbannung
erneut gesperrt.

Neue erreichbare Nachrichten des gesperrten Bot-Autors oder seiner Discord-App
werden gelöscht. Die Zuordnung nutzt ausschließlich von Discord gelieferte
Autor- und Application-IDs, keine Namen oder Suchwörter. Auch Änderungen an
Nachrichten werden geprüft. Der Hintergrundauftrag liest erreichbare Kanal- und
Thread-Historien einschließlich zugänglicher archivierter Threads und entfernt
passende ältere Nachrichten ohne eigene Zeitgrenze. Während des Banns entfernt
Discord zusätzlich bis zu sieben Tage Bot-Nachrichten. Die Übersicht zeigt
gelöschte Nachrichten, bearbeitete Kanäle, Fehler und die letzten Aktionen.
Nachrichteninhalte werden im Bot-Ban-Protokoll nicht gespeichert; Aktionsdaten
werden höchstens 30 Tage aufbewahrt.

Benötigt werden `ban_members`, ausreichende Rollenhierarchie, `manage_messages`,
`view_channel`, `read_message_history` und für alle privaten archivierten Threads
gegebenenfalls `manage_threads`. Fehlende Rechte werden als unvollständige Aktion
angezeigt. CloudTIX kann ephemere Antworten, Direktnachrichten und unzugängliche
Kanäle nicht lesen oder entfernen. Das Löschen erfolgt nach Zustellung des
Discord-Ereignisses; eine App-Antwort kann kurz sichtbar sein. Die App selbst oder
ihre Installation kann ein anderer Bot nicht pauschal über Discord deaktivieren.

**Entfernen** beendet die automatische Sperre und stoppt laufende Bereinigung.
Bestehende Discord-Bans und bereits gelöschte Nachrichten werden dadurch nicht
rückgängig gemacht. Ein unterbrochener Bereinigungsauftrag wird nach einem
Bot-Neustart von vorne erneut gestartet; bereits gelöschte Nachrichten sind
im neuen Durchlauf nicht mehr vorhanden. Die Verwaltung ist im Next.js-Proxy und in
der Bot-API auf globale Admins begrenzt. Die Daten liegen in `db/bot_bans.db`.

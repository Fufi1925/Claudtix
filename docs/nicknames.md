# Nicknames: kostenlose Roblox-Zuordnungen

Nicknames ist für jeden Server freigegeben. Premium, offizielle Server-Beta und ein eingeschalteter RP-Assistent sind für diese Funktion nicht nötig. Die bisherigen Discord-Nickname-Regeln bleiben ein eigenes System und werden nicht verändert. Nicknames ändert selbst keine Discord-Spitznamen oder Rollen.

## Einrichtung

1. Hauptbot mit der zu diesem Release gehörenden `start.py` aktualisieren und neu starten. Keine neuen Secrets erforderlich.
2. Server-Dashboard → Team-Alltag → **Nicknames** öffnen.
3. Nicknames einschalten, einen Textkanal auswählen und optional **Zuordnungsliste über dem Panel anzeigen** einschalten.
4. **Speichern & Panel aktualisieren** veröffentlicht beziehungsweise aktualisiert das Panel. Der Bot benötigt effektive Rechte zum Ansehen und Senden sowie Links einbetten; Administrator wird vom gemeinsamen Rechteprüfer berücksichtigt.

Das Dashboard verlangt nur den bestehenden Zugriff auf dieses Server-Dashboard, keine zusätzliche Discord-Verwaltungsrolle. Die Registrierung am Discord-Panel ist für alle menschlichen Mitglieder des eingerichteten Servers offen.

## Registrierung

Der Button **Nickname angeben** öffnet ein Roblox-@Benutzernamen-Formular. Gemeint ist der eindeutige Benutzername, kein beliebiger Anzeigename. Ein optionales führendes `@` wird entfernt. Nur das zulässige Roblox-Namensformat wird an die offiziellen Roblox-APIs gesendet.

Die Antwort mit Avatar, kanonischem @Namen, Anzeigenamen und Profil-Link ist **ephemeral**, also nur für die Person sichtbar. Avatar-Adressen stammen ausschließlich aus der offiziellen Thumbnail-API und dem HTTPS-CDN `rbxcdn.com`; fremde Bildadressen werden nicht verwendet. Bei einem Thumbnail-Ausfall steht ausdrücklich dabei, dass der Avatar momentan fehlt. Die Profilbestätigung bleibt drei Minuten gültig.

- **Ja, das bin ich:** speichert die Zuordnung für das tatsächliche Discord-Konto des klickenden Mitglieds und zeigt eine private Bestätigung.
- **Nein, abbrechen:** beendet den Vorgang ohne gespeicherte Zuordnung; eine bereits vorhandene Zuordnung bleibt unverändert.
- Eine Person kann ihren eigenen Eintrag erneut bestätigen und damit ersetzen. Dasselbe Roblox-Konto kann innerhalb eines Servers nicht gleichzeitig an zwei Discord-Konten vergeben werden. Andere Server haben unabhängige Zuordnungen.
- Die Bestätigung ist eine **Eigenangabe**, keine Anmeldung bei Roblox und kein Beweis über den Besitz des Roblox-Kontos. Diese Kennzeichnung steht in der Bestätigung und der öffentlichen Liste.

Die Bestätigung ist an Discord-Nutzer, Server, aktuellen Kanal und Panel-Token gebunden. Ein veraltetes oder verschobenes Panel sowie zwischenzeitlich geänderte Listen-Sichtbarkeit lassen keine alte Bestätigung speichern. Bis zum Ja-Klick werden keine Identitätszuordnungen oder RP-Profile angelegt.

## Panel und öffentliche Liste

Bei aktivierter Liste wird zuerst die Liste und darunter das Eingabepanel gesendet. Die Liste zeigt Discord-Mitglied, Discord-@Namen und verlinkten Roblox-@Namen. Acht Einträge pro Seite halten Discord-Nachrichten kurz; Vor/Zurück blättert durch die registrierten Zuordnungen desselben Servers. Banner, Buttons und Texte verwenden Components V2, bestehende neutrale Custom-Emojis und das eigene animierte CloudTIX-Werbebanner.

Wird die Liste nachträglich eingeschaltet, entsteht ein neues Paar in der richtigen Reihenfolge. Alte eigene Panel-Nachrichten werden ohne alte Zuordnungsdaten deaktiviert. Bei Kanalwechsel gilt dasselbe. Beim Ausschalten werden vorhandene Nachrichten deaktiviert. Die Datensätze bleiben im Dashboard erhalten. Entfernen im Dashboard und Verlassen des Servers entfernen den betreffenden Listeneintrag. Änderungen an Discord-@Namen aktualisieren die gespeicherte Liste.

Persistente Eingabe- und Listenbuttons funktionieren nach Neustarts. Publikationsfortschritt, Nachrichten-IDs, Versionen und Wiederholungen liegen im bestehenden `db/rp_assistant.db`; es ist keine zusätzliche Datenbank-Verbindung nötig. Teilweise zugestellte Listen/Panel-Paare werden fortgesetzt. Wiederholte kurzfristige Sends verwenden feste Discord-Nonces; ein Absturz genau zwischen erfolgreichem Send und lokaler Bestätigung kann außerhalb des Discord-Nonce-Zeitfensters weiterhin eine Nachricht wiederholen. Nach Discord-Fehlern wird verzögert erneut versucht. Die Hintergrundwartung bleibt nach vorübergehenden Fehlern aktiv und berücksichtigt nur die Server des zuständigen Bots.

## Case-Menü

Kick-/Ban-Cases zeigen neben dem Moderator sowohl den Discord-@Namen als auch den Roblox-@Namen mit Profil-Link. Beim Anlegen wird der tatsächliche Discord-Benutzername aus dem Server-Mitglied beziehungsweise der bestätigten Zuordnung übernommen; alte Einträge werden beim nächsten Panel-Update aus dem Bot-Cache oder der Discord-API ergänzt. Sind Kontodaten nicht mehr abrufbar, bleibt die vorhandene Discord-ID sichtbar, ohne einen Namen zu erfinden.

Bestätigte Nicknames-Zuordnungen stehen auch der bestehenden Case-Erkennung zur Verfügung. Sie werden nicht stillschweigend zu administrativen RP-Zuordnungen oder verifizierten Roblox-Konten umgeschrieben. Widersprechen sich Nicknames- und RP-Daten bezüglich der Discord-Person, wird kein Case falsch zugeordnet; zuerst müssen die widersprüchlichen Einträge korrigiert werden. Das Case-Menü selbst behält seine Premium-, Beta- und RP-Voraussetzungen.

Endpunkte: `/nicknames/{guild_id}` (GET/PUT) und `/nicknames/{guild_id}/links/{user_id}` (DELETE). Der BFF prüft Sitzung, Ban-Status, exakten Server-Dashboard-Zugriff, Origin, JSON und Nutzlastgröße und signiert den tatsächlichen Actor. Die API prüft die signierte Server-Zuordnung erneut. Eigene Premium-Bots erhalten ihre eigenen Server-Anfragen über die bestehende Supervisor-Weiterleitung; fremde Server sind gesperrt.

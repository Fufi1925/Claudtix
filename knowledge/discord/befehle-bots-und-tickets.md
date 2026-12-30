<!-- Von Hand gepflegt. Der Generator liest diese Datei, er überschreibt sie nicht. -->

# Slash-Befehle benutzen und reparieren
keywords: slash command, slash befehle, befehle fehlen, commands not showing, anwendung reagiert nicht, application did not respond, befehl nicht gefunden
english: Use and fix slash commands

## Beschreibung
Slash-Befehle beginnen mit / und zeigen ihre Felder direkt in Discord an.

## Funktionsweise
Tippe / und den Namen. Discord zeigt nur Befehle, die du im Kanal benutzen darfst.

## Voraussetzungen
„Anwendungsbefehle verwenden“ im Kanal.

## Benötigte Berechtigungen
- Anwendungsbefehle verwenden

## Einrichtung
Servereinstellungen → Integrationen → Bot. Dort legst du je Befehl fest, welche Rollen und Kanäle ihn benutzen dürfen.

## Bedienung
Pflichtfelder zeigt Discord zuerst, freiwillige über „weitere Optionen“.

## Häufige Fehler
- Befehl erscheint nicht: Recht fehlt, Integration gesperrt oder die Discord-App ist veraltet.
- „Die Anwendung reagiert nicht“: Der Bot war kurz nicht erreichbar oder hat zu lange gebraucht.

## Problemlösungen
1. Discord mit Strg + R neu laden, am Handy die App schließen und öffnen.
2. „Anwendungsbefehle verwenden“ prüfen.
3. Servereinstellungen → Integrationen → Bot prüfen.
4. Den CloudTIX-Status unter cloudtix.vercel.app/status ansehen.

## Einschränkungen
Neue Befehle erscheinen manchmal mit Verzögerung.

## Beispiele
/shift on, /ticket close

# Präfix-Befehle reagieren nicht
keywords: prefix, präfix, bot antwortet nicht, message content, befehl geht nicht, no response
english: Prefix commands do not respond

## Beschreibung
Präfix-Befehle beginnen mit einem Zeichen, bei CloudTIX standardmäßig >.

## Funktionsweise
Der Bot liest die Nachricht und antwortet im selben Kanal.

## Voraussetzungen
Der Bot sieht den Kanal und darf dort schreiben.

## Benötigte Berechtigungen
- Kanal ansehen
- Nachrichten senden

## Einrichtung
Das Präfix änderst du im CloudTIX-Dashboard unter Server → Setup.

## Bedienung
Erwähne den Bot, um das aktuelle Präfix zu erfahren.

## Häufige Fehler
Falsches Präfix, ausgeschalteter Bereich im Dashboard oder ein gesperrter Kanal.

## Problemlösungen
Präfix prüfen, Bereich im Dashboard einschalten, Kanalrechte des Bots prüfen.

## Einschränkungen
Manche Funktionen gibt es nur als Slash-Befehl.

## Beispiele
>help

# Bot offline oder langsam
keywords: bot offline, bot down, bot reagiert langsam, status, störung, ausfall
english: Bot is offline or slow

## Beschreibung
Zeigt Discord den Bot als offline, startet er gerade neu oder es gibt eine Störung.

## Funktionsweise
Nach einem Neustart dauert es kurz, bis alle Bereiche geladen sind.

## Voraussetzungen
Keine.

## Benötigte Berechtigungen
Keine.

## Einrichtung
Nicht nötig.

## Bedienung
Den aktuellen Stand zeigt cloudtix.vercel.app/status.

## Häufige Fehler
Der Bot ist online, reagiert aber nur auf einem Server nicht. Dann liegt es an den Rechten dort.

## Problemlösungen
Status ansehen, einige Minuten warten und erneut versuchen. Bleibt es dabei, im Ticket Server, Befehl und Uhrzeit nennen.

## Einschränkungen
Auch Discord selbst kann gestört sein, siehe discordstatus.com.

## Beispiele
„Die Anwendung reagiert nicht“ bei allen Bots deutet auf Discord hin.

# Rollenrechte für ein Ticket-System
keywords: ticket rechte, support rolle, ticket kategorie, wer sieht tickets, ticket privat, ticket permissions
english: Role permissions for a ticket system

## Beschreibung
Ein Ticket ist ein privater Kanal. Sichtbar ist er nur für die eröffnende Person, das Team und Administratoren.

## Funktionsweise
CloudTIX legt den Kanal in der gewählten Discord-Kategorie an und setzt die Rechte dabei selbst.

## Voraussetzungen
Eine Teamrolle und eine Discord-Kategorie.

## Benötigte Berechtigungen
- Kanäle verwalten
- Rollen verwalten
- Kanal ansehen
- Nachrichten senden

## Einrichtung
1. Discord-Kategorie „Tickets“ erstellen.
2. „Kanal ansehen“ für @everyone verbieten.
3. Bot-Rolle hinzufügen und die Rechte erlauben.
4. Im CloudTIX-Dashboard unter Support → Tickets Teamrollen und Kategorie wählen.

## Bedienung
Weitere Personen fügt das Team über „Ticket options“ hinzu, wenn Teilnehmer erlaubt sind.

## Häufige Fehler
Das Team sieht neue Tickets nicht. Die Teamrolle fehlt im Panel oder in der Ticket-Kategorie.

## Problemlösungen
Teamrollen unter „Basis und Rechte“ prüfen und speichern. Bestehende Tickets ändern sich dadurch nicht.

## Einschränkungen
Höchstens 50 Kanäle je Kategorie. Geschlossene Tickets ins Archiv verschieben oder löschen.

## Beispiele
Beschwerden nur für die Rolle Leitung sichtbar machen.

# Direktnachrichten kommen nicht an
keywords: dm, direktnachricht, pn, keine dm, dms geschlossen, private nachricht, dm blocked
english: Direct messages do not arrive

## Beschreibung
Bots können nur schreiben, wenn die Person Direktnachrichten erlaubt.

## Funktionsweise
Discord blockiert die Zustellung, wenn DMs vom gemeinsamen Server aus sind oder der Bot blockiert wurde.

## Voraussetzungen
Bot und Person teilen einen Server.

## Benötigte Berechtigungen
Keine.

## Einrichtung
1. Rechtsklick auf den Server → Privatsphäre-Einstellungen.
2. „Direktnachrichten“ einschalten.

## Bedienung
Am Handy: Servername antippen → Direktnachrichten erlauben.

## Häufige Fehler
Der Bot ist blockiert.

## Problemlösungen
Bot entblocken und die Aktion erneut auslösen.

## Einschränkungen
Kein Bot kann diese Sperre umgehen.

## Beispiele
Bewerbungsfragen kommen nicht an: DMs öffnen, Menü erneut benutzen.

# Entwicklermodus und IDs kopieren
keywords: id kopieren, server id, nutzer id, nachrichten id, developer mode, entwicklermodus, copy id
english: Developer mode and copying IDs

## Beschreibung
Manche Einstellungen brauchen die ID eines Servers, Kanals, Mitglieds oder einer Nachricht.

## Funktionsweise
Der Entwicklermodus ergänzt „ID kopieren“ in den Menüs.

## Voraussetzungen
Keine.

## Benötigte Berechtigungen
Keine.

## Einrichtung
1. Benutzereinstellungen → Erweitert öffnen.
2. Entwicklermodus einschalten.

## Bedienung
Rechtsklick auf Server, Kanal, Person oder Nachricht → ID kopieren. Am Handy lange tippen.

## Häufige Fehler
Kanal-ID und Nachrichten-ID verwechselt.

## Problemlösungen
Direkt auf die Nachricht klicken, nicht auf den Kanal.

## Einschränkungen
IDs sind keine Passwörter. Bot-Token dagegen niemals weitergeben.

## Beispiele
Reaktions-Rollen brauchen die Nachrichten-ID.

# Konto sichern und Betrug erkennen
keywords: gehackt, account sicher, 2fa, zwei faktor, betrug, scam, phishing, nitro gratis, token
english: Secure your account and spot scams

## Beschreibung
Übernommene Konten verschicken oft Links zu angeblichem Gratis-Nitro oder QR-Codes.

## Funktionsweise
Wer einen fremden QR-Code scannt oder seinen Token weitergibt, verliert das Konto.

## Voraussetzungen
Keine.

## Benötigte Berechtigungen
Keine.

## Einrichtung
1. Benutzereinstellungen → Mein Konto → Zwei-Faktor-Authentifizierung aktivieren.
2. Passwort ändern, wenn du etwas Verdächtiges geöffnet hast. Das beendet alle Sitzungen.
3. Unter „Autorisierte Apps“ unbekannte Einträge entfernen.

## Bedienung
Das CloudTIX-Team fragt nie nach Passwort, Token oder Code.

## Häufige Fehler
Einen „Testspiel“-Download oder eine fremde Anmeldeseite geöffnet.

## Problemlösungen
Bei verlorenem Zugriff hilft nur der Discord-Support unter support.discord.com.

## Einschränkungen
CloudTIX kann keine Discord-Konten wiederherstellen.

## Beispiele
„Hab dir Nitro geschenkt“ mit einem unbekannten Link: nicht öffnen.

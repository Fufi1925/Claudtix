# Teamliste, Aktivitäts-Checks, Schichten und KI-Chat

Die vollständigen Funktionen sind in den vorhandenen CloudTIX-Bot integriert.
Die neuen Python-Dateien enthalten kurze Kommentare zu Speicherung, Limits und
Wiederaufnahme. Zum Betrieb gelten die bestehenden Bot- und Dashboard-Anleitungen
und Docker-Dateien. Es ist kein separater zweiter Bot erforderlich.

## 1. Teamliste und Nickname-Anzeige

Unter **Dashboard → Server → Teamliste** sind jetzt zwei weitere Optionen aktiv:

- **Server-Nickname rechts anzeigen**: Neben der Erwähnung steht der tatsächliche
  Server-Nickname als Code. Ohne eigenen Nickname wird der aktuelle Anzeigename
  verwendet. Ein abweichender globaler Benutzername kann zusätzlich erscheinen.
- **CloudTIX-Bild am Ende**: Das vorhandene animierte Wolkenbanner wird einmalig
  unter der letzten Karte eingebunden, einschließlich Dashboard-Vorschau.

Die neuen Optionen gelten auch für bestehende Einrichtungen. Sie lassen sich
abschalten. **Jetzt aktualisieren** übernimmt den Entwurf sofort. Die automatische
Aktualisierung berücksichtigt weiterhin Rollen- und Namensänderungen.

**Fehlerursache:** Das Zusatzfeld rechts verwendete bisher `member.name`, also den
accountweiten Benutzernamen. Es wurde zudem ausgeblendet, wenn dieser gleich dem
Anzeigenamen war. Der Server-Nickname `member.nick` wurde dort nicht explizit
ausgegeben. Nun ist er ein eigenes Datenfeld und wird unabhängig davon angezeigt.
Discord legt die endgültige Position und Zeilenumbrüche fest; eine feste
Rechtsausrichtung lässt sich in Discord-Nachrichten nicht erzwingen.

Zusätzlich war der Nickname-Cog nur in einer Liste für Logausgaben aufgeführt.
Diese Liste lädt keine Cogs. Der tatsächliche `bot.add_cog(NicknameRules(bot))`
Aufruf ist jetzt im Loader ergänzt. Damit laufen seine Listener und der
Wiederholungsabgleich tatsächlich. Administratoren unterhalb der Bot-Rolle werden
berücksichtigt; Server-Inhaber und gleiche/höhere Rollen bleiben durch Discord
vor Änderungen geschützt.

## 2. Aktivitäts-Check

Beispiel in Discord:

```text
/activity start minutes:1440 role:@Support title:Wöchentlicher Aktivitäts-Check
/activity list
/activity report check_id:<ID aus der Liste oder Nachrichten-Fußzeile>
/activity end check_id:<ID>
/activity cancel check_id:<ID>
```

`role` ist optional. Ohne Rolle nutzt der Bot die Teamrollen aus Teamliste und
Team-Update. Der Start erstellt eine feste Liste menschlicher Teammitglieder;
spätere Rollenänderungen verändern diesen Schnappschuss nicht. Es können maximal
1000 Menschen pro Check und drei offene/noch abzuschließende Checks pro Server
teilnehmen. Die Dauer beträgt 1 bis 10080 Minuten.

Der Button **Bestätigen / Confirm** speichert eine Bestätigung je Person. Andere
Mitglieder können niemanden vertreten und nicht für eine andere Person abstimmen.
Doppelte Bestätigungen werden erkannt. Nach Ablauf der Frist oder manuellem Ende
werden keine weiteren Bestätigungen angenommen.

Der Bot ersetzt die Check-Nachricht durch die Auswertung. Die Embed-Felder sind
nach **Reagiert** und **Nicht reagiert** getrennt. Große Teilnehmerlisten werden
innerhalb der Discord-Grenzen auf zusätzliche Embeds/Nachrichten verteilt;
Teilnehmer werden nicht still abgeschnitten. Alle Erwähnungen bleiben ohne Ping.
Die Sprache richtet sich beim Start nach der Discord-Sprache des Ausführenden
und bleibt für den Check gespeichert. `/activity report` zeigt einen aktuellen
Zwischenstand bzw. ein gespeichertes Endergebnis privat an.

Start, Ende, Abbruch und Auswertung benötigen Server-verwalten-Rechte oder die
bei aktiviertem Team-Update freigegebene Teamleitung. Bestätigen dürfen nur die
zum Start aufgenommenen Personen. Das Dashboard-Modul **Team-Update** muss aktiv
sein. Die ursprünglichen Team-Update-Befehle bleiben erhalten.

Roster, Frist, Bestätigungen, Bearbeitungszustand und Ergebnisnachrichten stehen
in `db/team_operations.db`. Ein Neustart setzt laufende Checks nicht zurück.
Persistente Button-IDs werden beim Laden des Cogs registriert. Die Wartung prüft
alle 15 Sekunden auf abgelaufene Checks. Discord-Fehler lassen die Auswertung
als ausstehend gespeichert; bekannte Ergebnisnachrichten werden beim nächsten
Versuch weiterverwendet. Kanal und Bot-Verfasserschaft werden überprüft. Fehlt
der Ergebniskanal dauerhaft, kann die Teamleitung den Check über seine ID
abbrechen. Bei deaktiviertem Modul wird die Veröffentlichung nach Aktivierung
nachgeholt; die ursprüngliche Antwortfrist wird dadurch nicht verlängert.

## 3. Schichtsystem

Ein separat konfigurierbarer Kanal protokolliert Schichten, Pausen und Planung.
Einrichtung und Umfang: [Separates Schichtprotokoll](shift-logging.md).

```text
/shift panel role:@Support
/shift on
/shift off
/shift list
```

`/shift panel` veröffentlicht ein dauerhaftes Components-v2-Panel mit allen
Schicht-, Pausen-, Statistik- und Übersichtsbuttons innerhalb des Kastens. Jeder
Button verwendet ein passendes Custom-Emoji aus der aktuellen Anwendungssammlung. Seine Übersicht zeigt aktive Personen mit relativem Startzeitpunkt.
Die zusätzliche Rolle ist optional. Wird sie angegeben, ist sie die gespeicherte
Schichtrolle; andernfalls gelten vorhandene Schichtrollen bzw. die Teamrollen aus
Teamliste und Team-Update. Nur berechtigte Teammitglieder können eine Schicht
starten. Ein Nutzer beendet immer nur seine eigene Schicht. Er kann sie auch
beenden, wenn seine Teamrolle inzwischen entfernt wurde.

`/shift list` und **Teamübersicht** zeigen aktive Mitglieder einschließlich Pausen
in einer privaten Components-v2-Karte mit zehn Personen pro Seite. Das öffentliche
Panel zeigt abhängig von der Textlänge höchstens vierzig Personen und verweist auf
die Teamübersicht. Es gibt ein verwaltetes Schichtpanel je Server. Ein vorhandenes Panel
wird beim erneuten Aufruf in seinem Kanal bearbeitet. Panel erstellen/konfigurieren
benötigt die gleichen Leitungsrechte wie der Aktivitäts-Check.

Aktive Schichten und Start-/Endzeitpunkte bleiben in SQLite erhalten. Der
Datenbankindex verhindert mehrere aktive Schichten derselben Person. Nach einer
Änderung wird das Panel aktualisiert; zusätzlich wird es alle 15 Sekunden erneuert.
Serveraustritte und Rollenentzug beenden aktive Schichten. Nach Neustart und
anschließend ungefähr alle fünf Minuten wird die Mitgliedschaft abgeglichen.
Kann die Mitgliederliste nicht vollständig geladen werden, erfolgt keine
angenommene Abmeldung auf Basis eines unvollständigen Caches. Bot-Accounts werden
nicht in Schichten aufgenommen. Für funktionierende Panels braucht der Bot
Kanalzugriff, Nachrichten senden, Links einbetten und Nachrichtenverlauf anzeigen.

## 4. KI-Chat

```text
/chat text:Hallo, ich heiße Alex.
/chat text:Wie heiße ich?
/chat-clear
/chat-channel channel:#ki-chat enabled:True
/chat-channel enabled:False
```

Die drei Chat-Befehle unterstützen auch den bestehenden Bot-Prefix, zum Beispiel
`>chat Hallo`. Der tatsächliche Prefix ist die Server-Einstellung. Bestehendes
`ai ask`, `ai activate`, `ai deactivate` und automatische Antworten im KI-Kanal
verwenden denselben Chat-Dienst. Roleplay-Chats nutzen ebenfalls dessen Limit.
Erkannte Bot-Befehle lösen im Chatkanal keine zweite KI-Anfrage aus.

Eine Unterhaltung ist nach **Nutzer, Server und Kanal** getrennt. Der Bot liest
keine Nachrichten anderer Personen für diesen Kontext. Erfolgreiche Frage und
Antwort werden zusammen gespeichert; fehlgeschlagene Anbieteraufrufe erzeugen
keine halben Gesprächspaare. Pro Gespräch bleiben bis zu zwanzig Nachrichten
(zehn Frage-/Antwortpaare). Der an das Modell übergebene Kontext wird zusätzlich
auf die jüngsten vollständigen Paare innerhalb von 18000 Zeichen begrenzt.
Nachrichten älter als dreißig Tage werden beim Benutzen bereinigt.

Es gelten 2000 Zeichen pro Eingabe, **zehn Sekunden Cooldown je Nutzer** über alle
Server/Kanäle hinweg, nur eine laufende Anfrage je Nutzer und höchstens vier
parallele Anbieteraufrufe insgesamt. Der Cooldown wird gespeichert und kann nicht
über einen Neustart umgangen werden. Automatische Fehlermeldungen im KI-Kanal
werden ebenfalls gebremst. Lange Antworten werden auf gültige Discord-Nachrichten
verteilt; generierte Erwähnungen lösen keine Pings aus. Der KI-Chat hat keine
Werkzeuge zum Ausführen von Bot- oder Dashboard-Aktionen.

Der Owner setzt einen dieser bereits vorhandenen serverseitigen Schlüssel:

```dotenv
GROQ_API_KEY=<im Hosting setzen>
# oder:
GOOGLE_API_KEY=<im Hosting setzen>
```

Groq wird bevorzugt, wenn beide konfiguriert sind. Optional sind `AI_CHAT_MODEL`
(Standard `llama-3.3-70b-versatile`) und `AI_CHAT_GEMINI_MODEL` (Standard
`gemini-2.5-flash`). Modellverfügbarkeit und Anbieter-Kontingent hängen vom eigenen
Anbieterkonto ab. Schlüssel gehören in die Hosting-Variablen, nicht in den Code
oder in `NEXT_PUBLIC_`-Variablen. Anbieteraufrufe haben ein Zeitlimit; rohe
Anbieterantworten und Schlüssel werden nicht in Discord-Fehlermeldungen angezeigt.

Verläufe und Cooldowns stehen in `db/ai_chat.db`, Kanal-Konfiguration weiterhin in
`db/ai_data.db`. `/chat-clear` entfernt die eigenen neuen Verläufe auf dem aktuellen
Server. Die bestehenden Löschbefehle leeren ebenfalls diesen neuen Speicher.
Kontodatenexport und Kontolöschung sind ergänzt. Historische Chats im bisherigen
Speicher bleiben erhalten; sie werden wegen fehlender eindeutiger Kanalzuordnung
nicht automatisch in neue Gesprächskontexte übernommen. Der bestehende
Datenschutzhinweis erklärt Anbieterübermittlung, Trennung und Speicherdauer.

## Betrieb und geprüfter Umfang

- Das vorhandene persistente Datenbank-Volume weiterverwenden.
- Members Intent für vollständige Teamlisten/Rollenprüfungen und Message Content
  Intent für automatische Antworten im KI-Kanal aktivieren.
- Neue Slash-Befehle werden über den bestehenden Command-Sync angemeldet.
- Keine neuen Python- oder JavaScript-Abhängigkeiten hinzugefügt.
- Vollständige neue Dateien: `bot/utils/team_operations.py`,
  `bot/cogs/commands/team_operations.py`, `bot/utils/ai_chat.py` und
  `bot/cogs/commands/ai_chat.py`.

Python-Kompilierung der betroffenen Backend-Dateien und TypeScript-Prüfung wurden
ausgeführt. Der Next.js-Produktionsbuild mit der vorhandenen Node-18-Toolchain
ist erfolgreich; allgemeine bestehende Lint-Warnungen bleiben bestehen.
`git diff --check` ist erfolgreich. Die Änderungen an Registrierung, Datenbankzugriffen, Rollen-/Nutzerbindung,
Zeitfristen, Ergebnisgrenzen und Anbieterlimits wurden im Code durchgesehen.
Die genutzten Discord-UI-Schnittstellen sind in der installierten discord.py 2.7.1
vorhanden.

Keine Testsuiten hinzugefügt oder ausgeführt. Keine Live-Discord-Veröffentlichung,
kein Geräte-/Browserlauf und kein Live-KI-Aufruf durchgeführt. In dieser
Arbeitsumgebung sind GROQ_API_KEY und GOOGLE_API_KEY nicht gesetzt; die
Anbieterfunktion muss mit dem im Hosting hinterlegten Schlüssel verwendet werden.

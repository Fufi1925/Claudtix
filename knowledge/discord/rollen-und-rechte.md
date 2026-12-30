<!-- Von Hand gepflegt. Der Generator liest diese Datei, er überschreibt sie nicht. -->

# Rollen anlegen und vergeben
keywords: rolle erstellen, rollen, rang, role, create role, assign role, vergeben
english: Create and assign roles

## Beschreibung
Rollen bündeln Berechtigungen und Farbe. Ein Mitglied kann mehrere Rollen haben, ihre Rechte addieren sich.

## Funktionsweise
Jede Rolle erlaubt Rechte auf dem ganzen Server. Was keine Rolle erlaubt, ist nicht erlaubt. Kanäle können davon mit eigenen Überschreibungen abweichen.

## Voraussetzungen
Du brauchst „Rollen verwalten“ oder bist Serverinhaber.

## Benötigte Berechtigungen
- Rollen verwalten

## Einrichtung
1. Servereinstellungen → Rollen öffnen und „Rolle erstellen“ wählen.
2. Name und Farbe festlegen.
3. Unter „Berechtigungen“ nur einschalten, was die Rolle wirklich braucht.
4. Unter „Mitglieder verwalten“ Personen hinzufügen.

## Bedienung
Am schnellsten vergibst du eine Rolle per Rechtsklick auf das Mitglied → Rollen. Am Handy: Mitglied antippen → Verwalten → Rollen.

## Häufige Fehler
Du kannst nur Rollen vergeben, die unter deiner eigenen höchsten Rolle stehen.

## Problemlösungen
- Rolle lässt sich nicht auswählen: Sie steht über deiner höchsten Rolle oder gehört zu einer Integration.
- Farbe stimmt nicht: Es zählt die höchste Rolle, die eine Farbe hat.

## Einschränkungen
Ein Server hat höchstens 250 Rollen.

## Beispiele
Rolle „Supporter“ ohne besondere Serverrechte, nur in den Ticket-Kanälen erlaubt.

# Rollenhierarchie verstehen
keywords: hierarchie, reihenfolge, bot rolle, rolle zu niedrig, role hierarchy, higher role, missing permissions, rolle über
english: Understand the role hierarchy

## Beschreibung
Die Reihenfolge der Rollen entscheidet, wer wen verwalten darf. Das gilt für Menschen und für Bots.

## Funktionsweise
Wer eine Person kicken, bannen, umbenennen oder ihre Rollen ändern will, muss mit seiner höchsten Rolle über der höchsten Rolle der Person stehen. Eine Rolle vergeben kann nur, wer selbst eine höhere hat. Administrator hebt diese Reihenfolge nicht auf. Der Serverinhaber steht über allen.

## Voraussetzungen
Zum Verschieben brauchst du „Rollen verwalten“. Du kannst nur Rollen unter deiner eigenen höchsten Rolle bewegen.

## Benötigte Berechtigungen
- Rollen verwalten

## Einrichtung
1. Servereinstellungen → Rollen öffnen.
2. Die Rolle des Bots mit der Maus nach oben ziehen, über alle Rollen, die er vergeben oder moderieren soll.
3. Änderungen speichern.

## Bedienung
Am Handy: Servereinstellungen → Rollen → Bearbeiten, dann die Rolle am Griff verschieben.

## Häufige Fehler
Der Bot hat „Administrator“, kann aber eine Rolle trotzdem nicht vergeben. Ursache ist fast immer die Position seiner Rolle.

## Problemlösungen
- „Missing Permissions“ trotz richtiger Rechte: Bot-Rolle höher schieben.
- Ein Teammitglied lässt sich nicht bannen: Seine höchste Rolle ist gleich hoch oder höher.

## Einschränkungen
Der Serverinhaber kann von niemandem gekickt, gebannt oder umbenannt werden. Rollen, die Discord für Bots oder Integrationen anlegt, lassen sich niemandem von Hand geben.

## Beispiele
CloudTIX soll „Verifiziert“ vergeben: Die Rolle „CloudTIX“ muss in der Liste über „Verifiziert“ stehen.

# Kanal für normale Mitglieder verstecken
keywords: kanal verstecken, kanal unsichtbar, privater kanal, nicht sehen, hide channel, private channel, everyone, kanal ansehen
english: Hide a channel from regular members

## Beschreibung
Ein Kanal ist unsichtbar, wenn @everyone ihn nicht ansehen darf und nur ausgewählte Rollen eine Ausnahme haben.

## Funktionsweise
„Kanal ansehen“ steuert, ob ein Kanal in der Liste erscheint. Du verbietest es für @everyone und erlaubst es für die Rollen, die den Kanal sehen sollen. Bei Rollen gewinnt im Kanal ein Haken gegen ein Kreuz einer anderen Rolle.

## Voraussetzungen
„Kanäle verwalten“ und „Berechtigungen verwalten“ im Kanal.

## Benötigte Berechtigungen
- Kanäle verwalten
- Rollen verwalten

## Einrichtung
1. Kanal bearbeiten (Zahnrad) → Berechtigungen öffnen.
2. „Privater Kanal“ einschalten. Das setzt „Kanal ansehen“ für @everyone auf Nein.
3. Unter „Mitglieder oder Rollen hinzufügen“ die gewünschten Rollen wählen.
4. Änderungen speichern.

## Bedienung
Prüfe das Ergebnis mit Servereinstellungen → Rollen → Rolle → „Server als Rolle ansehen“.

## Häufige Fehler
Manche Mitglieder sehen den Kanal weiterhin, weil eine andere Rolle „Kanal ansehen“ mit Haken hat oder weil sie Administrator sind.

## Problemlösungen
- Alle Rollen in der Liste links durchgehen und bei „Kanal ansehen“ den Haken entfernen.
- Prüfen, ob einzelne Mitglieder eine eigene Ausnahme haben.
- Administratoren und der Serverinhaber sehen jeden Kanal. Das lässt sich nicht verhindern.
- Soll CloudTIX dort schreiben, die Bot-Rolle ebenfalls hinzufügen.

## Einschränkungen
Verborgene Kanäle lassen sich vor Administratoren nicht verstecken.

## Beispiele
#team: @everyone „Kanal ansehen“ auf Nein, Rolle Team auf Ja.

# Kanalberechtigungen und Überschreibungen
keywords: überschreibung, overwrite, override, kanalrechte, rotes x, grüner haken, grauer schrägstrich, channel permissions, warum darf
english: Channel permissions and overrides

## Beschreibung
Kanäle können Serverrechte für Rollen und einzelne Mitglieder erlauben, verbieten oder unverändert lassen.

## Funktionsweise
Discord rechnet in dieser Reihenfolge:
1. Rechte aller Rollen auf Serverebene zusammenzählen. „Administrator“ erlaubt sofort alles.
2. Überschreibung für @everyone im Kanal.
3. Überschreibungen der Rollen: zuerst alle Verbote, danach alle Erlaubnisse. Ein Haken gewinnt also gegen ein Kreuz einer anderen Rolle.
4. Überschreibung für das einzelne Mitglied. Sie gewinnt immer.

## Voraussetzungen
„Rollen verwalten“ im Kanal, dort „Berechtigungen verwalten“ genannt.

## Benötigte Berechtigungen
- Rollen verwalten

## Einrichtung
1. Kanal bearbeiten → Berechtigungen → Erweiterte Berechtigungen.
2. Links Rolle oder Mitglied wählen.
3. Kreuz verbietet, Schrägstrich übernimmt den Serverwert, Haken erlaubt.
4. Speichern.

## Bedienung
In CloudTIX zeigt der Berechtigungssimulator unter Werkzeuge → Prüfen & Freigeben, welche Regel für ein Mitglied entscheidet.

## Häufige Fehler
- Ein Recht ist auf Serverebene erlaubt, im Kanal aber für @everyone verboten.
- Ohne „Kanal ansehen“ wirken alle anderen Rechte im Kanal nicht.

## Problemlösungen
- Von unten nach oben prüfen: Mitglied, Rollen, @everyone, Serverrechte.
- Beim Bot dessen Rolle einzeln hinzufügen und die nötigen Rechte mit Haken erlauben.

## Einschränkungen
Du kannst im Kanal nur Rechte vergeben, die du selbst hast.

## Beispiele
Nur lesen: @everyone „Kanal ansehen“ Haken, „Nachrichten senden“ Kreuz. Rolle News „Nachrichten senden“ Haken.

# Nur lesen: Ankündigungskanal einrichten
keywords: nur lesen, read only, schreiben verbieten, ankündigung, news kanal, regeln kanal, nicht schreiben, keine nachrichten senden
english: Make a channel read-only

## Beschreibung
Alle sehen den Kanal, schreiben darf nur das Team.

## Funktionsweise
„Nachrichten senden“ wird für @everyone im Kanal verboten und für die Teamrolle erlaubt.

## Voraussetzungen
„Kanäle verwalten“ und „Berechtigungen verwalten“.

## Benötigte Berechtigungen
- Kanäle verwalten
- Rollen verwalten

## Einrichtung
1. Kanal bearbeiten → Berechtigungen → Erweiterte Berechtigungen.
2. @everyone: „Nachrichten senden“, „Öffentliche Threads erstellen“ und „Private Threads erstellen“ auf Kreuz.
3. Teamrolle hinzufügen: „Nachrichten senden“ auf Haken.
4. Bot-Rolle hinzufügen, wenn CloudTIX dort posten soll: „Kanal ansehen“, „Nachrichten senden“ und „Links einbetten“ auf Haken.

## Bedienung
Ob Mitglieder Reaktionen hinzufügen dürfen, entscheidet „Reaktionen hinzufügen“ getrennt davon.

## Häufige Fehler
Eine andere Rolle erlaubt das Schreiben ausdrücklich. Dann gewinnt ihr Haken.

## Problemlösungen
Alle Rollen im Kanal prüfen und „Nachrichten senden“ auf den Schrägstrich setzen.

## Einschränkungen
Administratoren können immer schreiben.

## Beispiele
#regeln, #ankündigungen

# Administrator-Berechtigung richtig einsetzen
keywords: administrator, admin rechte, alle rechte, gefährlich, admin permission
english: Use the Administrator permission safely

## Beschreibung
„Administrator“ erlaubt alles und ignoriert alle Kanalüberschreibungen.

## Funktionsweise
Die Berechtigung steht über Kreuzen in Kanälen. Sie steht nicht über der Rollenhierarchie.

## Voraussetzungen
Vergeben können sie der Serverinhaber und Personen, die selbst Administrator sind.

## Benötigte Berechtigungen
- Administrator

## Einrichtung
Gib „Administrator“ nur Personen, denen du den ganzen Server anvertrauen würdest. Für Moderatoren reichen meist „Nachrichten verwalten“, „Mitglieder im Timeout“, „Mitglieder kicken“ und „Mitglieder bannen“.

## Bedienung
Servereinstellungen → Rollen → Rolle → Berechtigungen, ganz unten.

## Häufige Fehler
Ein Bot mit Administrator kann trotzdem keine höhere Rolle vergeben.

## Problemlösungen
Bot-Rolle nach oben ziehen.

## Einschränkungen
CloudTIX lädt sich mit Administrator ein, damit alle Bereiche funktionieren. Du kannst ihm stattdessen einzelne Rechte geben. Dann musst du sie je Kanal prüfen.

## Beispiele
Moderationsrolle ohne Administrator, dafür mit den vier Moderationsrechten.

# Bot-Berechtigungen prüfen
keywords: bot rechte, bot berechtigung, bot kann nicht, bot antwortet nicht, bot sieht kanal nicht, bot permissions, missing access, missing permissions
english: Check bot permissions

## Beschreibung
Reagiert ein Bot nicht, fehlt ihm meistens ein Recht im Kanal oder seine Rolle steht zu niedrig.

## Funktionsweise
Der Bot hat eine eigene Rolle mit seinem Namen. Für sie gelten dieselben Regeln wie für Menschen.

## Voraussetzungen
Zugriff auf Servereinstellungen und Kanalberechtigungen.

## Benötigte Berechtigungen
- Kanal ansehen
- Nachrichten senden
- Links einbetten
- Nachrichtenverlauf anzeigen

## Einrichtung
1. Servereinstellungen → Rollen → Bot-Rolle öffnen und die Rechte prüfen.
2. Den betroffenen Kanal öffnen → Berechtigungen → Erweitert.
3. Bot-Rolle hinzufügen und „Kanal ansehen“, „Nachrichten senden“, „Links einbetten“ und „Nachrichtenverlauf anzeigen“ erlauben.
4. Die Kategorie genauso prüfen, wenn der Kanal mit ihr synchronisiert ist.

## Bedienung
Sieht der Bot in der Mitgliederliste des Kanals nicht auf, fehlt „Kanal ansehen“.

## Häufige Fehler
- „Missing Access“: Der Bot sieht den Kanal nicht.
- „Missing Permissions“: Ihm fehlt ein bestimmtes Recht oder die Rolle steht zu niedrig.

## Problemlösungen
- Rolle hochschieben, Rechte im Kanal erlauben, Aktion erneut versuchen.
- Wird ein Bild nicht gesendet: „Dateien anhängen“ erlauben.

## Einschränkungen
Ein Bot kann sich fehlende Rechte nicht selbst geben.

## Beispiele
Tickets: zusätzlich „Kanäle verwalten“. Moderation: „Mitglieder bannen“, „Mitglieder kicken“, „Mitglieder im Timeout“.

# Bot erneut einladen oder Rechte ergänzen
keywords: bot einladen, invite bot, bot hinzufügen, neu einladen, reinvite, oauth
english: Invite a bot again or add permissions

## Beschreibung
Ein Bot lässt sich erneut einladen, ohne dass Einstellungen verloren gehen.

## Funktionsweise
Der Einladungslink öffnet eine Discord-Seite. Dort wählst du den Server und bestätigst die Rechte.

## Voraussetzungen
Du brauchst auf dem Server „Server verwalten“.

## Benötigte Berechtigungen
- Server verwalten

## Einrichtung
1. Im CloudTIX-Dashboard „Bot einladen“ wählen.
2. Den Server auswählen.
3. Die angefragten Rechte prüfen und „Autorisieren“.

## Bedienung
Danach die Serverliste im Dashboard neu laden.

## Häufige Fehler
Der Server erscheint nicht in der Auswahl: Dir fehlt „Server verwalten“ oder du bist mit einem anderen Discord-Konto angemeldet.

## Problemlösungen
Auf discord.com prüfen, welches Konto angemeldet ist, abmelden und mit dem richtigen Konto anmelden.

## Einschränkungen
Ein normaler Server erlaubt höchstens 50 Integrationen.

## Beispiele
Slash-Befehle fehlen nach langer Zeit: Bot mit dem aktuellen Link erneut autorisieren.

<!-- Von Hand gepflegt. Der Generator liest diese Datei, er überschreibt sie nicht. -->

# Servereinstellungen im Überblick
keywords: servereinstellungen, server settings, servername, server icon, inhaber, übertragen, server verwalten
english: Server settings overview

## Beschreibung
In den Servereinstellungen stehen Name, Rollen, Moderation, Integrationen und Mitglieder.

## Funktionsweise
Du siehst nur Bereiche, für die du Rechte hast. „Server verwalten“ öffnet die meisten Einstellungen.

## Voraussetzungen
„Server verwalten“.

## Benötigte Berechtigungen
- Server verwalten

## Einrichtung
1. Oben links auf den Servernamen klicken.
2. Servereinstellungen wählen. Am Handy: Servername antippen → Einstellungen.

## Bedienung
Den Besitz überträgst du unter Servereinstellungen → Mitglieder → drei Punkte bei der Person → Eigentum übertragen.

## Häufige Fehler
„Servereinstellungen“ fehlt im Menü. Dir fehlt das Recht.

## Problemlösungen
Den Serverinhaber um eine Rolle mit „Server verwalten“ bitten.

## Einschränkungen
Den Server löschen und übertragen kann nur der Inhaber.

## Beispiele
Icon ändern: Servereinstellungen → Serverprofil.

# Mitglieder kicken, bannen oder in den Timeout setzen
keywords: kick, ban, bann, timeout, stummschalten, mute, entbannen, unban, moderation, bestrafen
english: Kick, ban or time out members

## Beschreibung
Discord kennt drei abgestufte Maßnahmen: Timeout, Kick und Bann.

## Funktionsweise
Timeout verhindert Schreiben, Reagieren und Sprechen für bis zu 28 Tage. Kick entfernt die Person, sie kann mit Einladung zurückkommen. Bann verhindert die Rückkehr.

## Voraussetzungen
Deine höchste Rolle steht über der des Mitglieds.

## Benötigte Berechtigungen
- Mitglieder im Timeout
- Mitglieder kicken
- Mitglieder bannen

## Einrichtung
Rechtsklick auf das Mitglied und die Maßnahme wählen. Entbannen: Servereinstellungen → Banns.

## Bedienung
Mit CloudTIX geht es auch per Befehl und mit Begründung. Betroffene erhalten dann eine Nachricht.

## Häufige Fehler
Die Option fehlt, weil dir das Recht fehlt oder die Person höher steht.

## Problemlösungen
Rollenreihenfolge prüfen.

## Einschränkungen
Administratoren und der Serverinhaber können nicht in den Timeout gesetzt werden.

## Beispiele
Timeout für 10 Minuten bei Spam, Bann bei Betrug.

# Discord AutoMod und CloudTIX AutoMod
keywords: discord automod, automod regeln, wörter blockieren, spam blockieren, unterschied automod
english: Discord AutoMod and CloudTIX AutoMod

## Beschreibung
Discord hat eine eigene AutoMod-Funktion. CloudTIX hat zusätzlich eine eigene. Beide können gleichzeitig laufen.

## Funktionsweise
Discords AutoMod blockiert Nachrichten vor dem Senden. CloudTIX prüft Nachrichten danach, löscht sie und kann Strafen vergeben.

## Voraussetzungen
„Server verwalten“ für beide.

## Benötigte Berechtigungen
- Server verwalten
- Nachrichten verwalten

## Einrichtung
Discord: Servereinstellungen → AutoMod. CloudTIX: Dashboard → Server auswählen → Sicherheit → AutoMod.

## Bedienung
Lege fest, welches System welche Regel übernimmt. Doppelte Regeln machen die Ursache schwer erkennbar.

## Häufige Fehler
Eine Nachricht wird blockiert, obwohl CloudTIX-AutoMod aus ist. Dann war es Discords AutoMod.

## Problemlösungen
Beide Einstellungen und ihre Protokollkanäle prüfen.

## Einschränkungen
Personen mit „Server verwalten“ oder Administrator sind bei Discord ausgenommen.

## Beispiele
Wortfilter in Discord, Link- und Spamfilter in CloudTIX.

# Community, Regeln und Verifizierungsstufe
keywords: community server, regeln, onboarding, verifizierungsstufe, raid, server sicher machen, membership screening
english: Community, rules and verification level

## Beschreibung
Discord bringt Schutzfunktionen für neue Mitglieder mit.

## Funktionsweise
Die Verifizierungsstufe verlangt zum Beispiel eine bestätigte E-Mail oder Wartezeit. Die Regel-Zustimmung lässt Mitglieder erst nach Bestätigung schreiben.

## Voraussetzungen
„Server verwalten“.

## Benötigte Berechtigungen
- Server verwalten

## Einrichtung
1. Servereinstellungen → Sicherheitseinrichtung öffnen.
2. Verifizierungsstufe wählen.
3. Für Regel-Zustimmung und Onboarding die Community-Funktion aktivieren.

## Bedienung
CloudTIX-Verifizierung ergänzt das um eine Rolle nach Anmeldung und Zusatzprüfungen.

## Häufige Fehler
Auto-Rollen erscheinen verspätet, weil die Regel-Zustimmung noch fehlt.

## Problemlösungen
Regeln annehmen, danach vergibt Discord die Rolle.

## Einschränkungen
Kein Schutz verhindert jeden Raid.

## Beispiele
Stufe „Mittel“ zusammen mit der CloudTIX-Verifizierung.

# Audit-Log lesen
keywords: audit log, wer hat gelöscht, protokoll, wer war das, änderungen nachvollziehen
english: Read the audit log

## Beschreibung
Das Audit-Log zeigt, wer Änderungen am Server vorgenommen hat.

## Funktionsweise
Discord speichert Verwaltungsaktionen 45 Tage lang.

## Voraussetzungen
„Audit-Log einsehen“.

## Benötigte Berechtigungen
- Audit-Log einsehen

## Einrichtung
Servereinstellungen → Audit-Log öffnen und nach Person oder Aktion filtern.

## Bedienung
Für ein dauerhaftes Protokoll richtest du in CloudTIX Statistik & Logs → Logs ein.

## Häufige Fehler
Gelöschte eigene Nachrichten stehen nicht im Audit-Log.

## Problemlösungen
Das CloudTIX-Nachrichtenprotokoll einschalten.

## Einschränkungen
Einträge älter als 45 Tage sind nicht mehr abrufbar.

## Beispiele
Wer hat den Kanal gelöscht? Nach „Kanal löschen“ filtern.

# Einladungen erstellen und reparieren
keywords: einladung, invite, einladungslink, link abgelaufen, ungültige einladung, permanent, dauerhaft
english: Create and fix invites

## Beschreibung
Einladungen führen neue Mitglieder auf den Server.

## Funktionsweise
Jede Einladung hat Ablaufzeit und optional eine maximale Nutzung.

## Voraussetzungen
„Einladung erstellen“ im Kanal.

## Benötigte Berechtigungen
- Einladung erstellen

## Einrichtung
1. Rechtsklick auf den Kanal → Leute einladen.
2. „Einladungslink bearbeiten“.
3. „Läuft ab nach“ auf „Nie“ stellen.

## Bedienung
Alle Einladungen stehen unter Servereinstellungen → Einladungen.

## Häufige Fehler
„Ungültige Einladung“: abgelaufen, gelöscht oder die Person ist gebannt.

## Problemlösungen
Neuen Link erstellen und Bannliste prüfen.

## Einschränkungen
Gebannte Personen sehen die Einladung als ungültig.

## Beispiele
Dauerhafter Link für die Website.

# Benachrichtigungen und Erwähnungen
keywords: ping, erwähnung, everyone, here, benachrichtigung, mention, rolle pingen, stumm schalten
english: Notifications and mentions

## Beschreibung
Erwähnungen benachrichtigen Personen, Rollen oder alle.

## Funktionsweise
@everyone erreicht alle, @here nur aktive Mitglieder. Rollen lassen sich pingen, wenn sie erwähnbar sind oder die Person das Recht dazu hat.

## Voraussetzungen
Für @everyone das Recht „@everyone, @here und alle Rollen erwähnen“.

## Benötigte Berechtigungen
- @everyone, @here und alle Rollen erwähnen

## Einrichtung
Rolle erwähnbar machen: Servereinstellungen → Rollen → Rolle → „Jedem erlauben, diese Rolle zu erwähnen“.

## Bedienung
Mitglieder stellen Benachrichtigungen selbst ein: Rechtsklick auf den Server → Benachrichtigungseinstellungen.

## Häufige Fehler
Der Bot schreibt die Rolle, niemand wird benachrichtigt. Die Rolle ist nicht erwähnbar oder dem Bot fehlt das Recht.

## Problemlösungen
Rolle erwähnbar machen oder dem Bot das Recht im Kanal geben.

## Einschränkungen
Wer den Server stummgeschaltet hat, bekommt eventuell keinen Hinweis.

## Beispiele
Teamrolle für Tickets erwähnbar machen.

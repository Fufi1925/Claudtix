# RP-Assistent / RP assistant

Im Server-Dashboard unter **RP-Assistent**.

## Einrichtung

1. Dem Server einen aktiven Premium-Platz zuweisen. Persönliches Premium allein reicht nicht.
2. Server verwalten → RP-Assistent → Einrichtung öffnen. Direkt oben zuerst die Quellen verbinden; darunter Teamrollen und einen ausschließlich für diese Rollen sichtbaren Textkanal auswählen. Administratoren sehen Kanäle gemäß Discord-Rechten, benötigen für Fragen trotzdem eine eingestellte Teamrolle. CloudTIX ändert keine Kanalrechte.
3. Datenquellen hinzufügen: Roblox-Kontrolle, Serverwissen oder Spiel-/Team-/Schichtlogs. Alle gewählten Teamrollen und der Bot benötigen Quellzugriff und Nachrichtenverlauf. Der Fragekanal darf keine Quelle sein.
4. Mit **Notruf-Hamburg-Logs** eine Quelle hinzufügen und den Serverlog-Textkanal wählen. Dieser Modus liest ausschließlich Webhook-Nachrichten im ausgewählten Kanal. Für andere Bots oder eine engere Freigabe **Nur festgelegte Bot-/Webhook-IDs** wählen und deren IDs eintragen. Bestehende Quellen behalten ihre ID-Freigabe. Die Voreinstellung liest Embedfelder `Author`, `Target`, `Action`. Nach dem Speichern mit **Gespeicherte Quelle prüfen** kontrollieren. Fremde Schicht-/Teamaktionen lassen sich anhand ihres exakten Action-Texts zuordnen.
5. Gewünschte CloudTIX-Module einschalten, Einstellungen speichern und aktivieren. Der bestehende `GROQ_TICKET_AI_KEY` und die Ticket-KI-Modellkonfiguration werden verwendet. Keine zusätzlichen Zugangsdaten erforderlich. Discord Message Content Intent muss aktiviert sein.

Die Oberfläche ist in Deutsch und Englisch verfasst. Die Serversprache bestimmt auch die Discord-Karten. Ohne Server-Premium liefert die API nur den Sperrzustand, keine Einstellungen oder Nutzerdaten.

## Roblox und Logs

Im freigegebenen Kontrollkanal gilt ein Benutzername oder ein Roblox-Profil-Link als **Eigenangabe des Discord-Absenders**. Erkannt werden auch die typischen Team-Einträge `@Name: Paul_123`, `Name: Paul_123`, `@Paul_123 Anzeige name: Paul` und `Roblox: Paul_123`, jeweils mit optionalem separatem Anzeigenamen. `Anzeigename`, `Anzeige Name`, `Anzeige` und englisches `Display Name` dürfen in einer oder mehreren Zeilen stehen; Discord-Überschriften und fette Formatierung werden berücksichtigt. Auch `Paul_123 @name` vor dem Anzeigenamen wird verstanden.

Nur der eindeutige Benutzername beziehungsweise die numerische Profil-ID wird über die offizielle öffentliche Roblox-API aufgelöst. Gespeichert werden der kanonische Benutzername, Roblox-ID, aktueller öffentlicher Anzeigename und getrennt davon der im Kanal genannte Anzeigename. Der Profil-Link ergibt sich aus der stabilen ID. Die Discord-Zuordnung verweist weiterhin auf Absender, Quellkanal, Nachricht und Zeitpunkt. Anzeigenamen allein, mehrere konkurrierende Benutzernamen, freier Text und Discord-Erwähnungen ergeben keine automatische Zuordnung. Der genannte Anzeigename wird nie ersatzweise als Benutzername gesucht. Cookies oder weitere Roblox-Secrets werden nicht benötigt.

Neue Nachrichten und Bearbeitungen laufen durch dieselbe Erkennung. Nach dieser Parser-Aktualisierung werden bestehende Kontrollquellen einmalig innerhalb des erlaubten 90-Tage-Fensters erneut gelesen, damit zuvor übersehene Team-Einträge erfasst werden. Ein pausierter Scan bleibt pausiert; er setzt nach ausdrücklichem Fortsetzen mit der neuen Erkennung fort. Wissensquellen werden dafür nicht zurückgesetzt. Logquellen werden mit der erweiterten Log-Erkennung einmalig innerhalb der 90 Tage erneut gelesen, um vollständige Inhalte zu ergänzen; pausierte Quellen bleiben pausiert. Die bisherigen Rechte-, Premium- und Quellenprüfungen bleiben bestehen.

Discord-Faktenkarten und Dashboard-Profile zeigen den öffentlichen Roblox-Anzeigenamen zusätzlich zu Benutzername, ID und Profil-Link. Weicht die ursprüngliche Eigenangabe ab, wird sie separat als angegebener Anzeigename dargestellt. Die Profilanzeige kann nach dem öffentlichen Roblox-Anzeigenamen und der Eigenangabe durchsucht werden; die Rückwärtssuche nach Konten verwendet weiterhin die eindeutige ID oder den Benutzernamen.

Konflikte zwischen Angaben und mehreren Discord-Konten sind im Dashboard sichtbar. Konfliktbehaftete Konten werden nicht für personenbezogene Spielauswertungen verwendet. Manager können eine Zuordnung korrigieren; auch eine manuelle Zuordnung ist kein Besitznachweis. Ein bereits anders zugeordnetes Roblox-Konto muss erst freigegeben werden. Regelmäßige Prüfungen aktualisieren bekannte Roblox-Namen anhand der stabilen ID.

Bei Notruf-Hamburg-Embeds ist `Author` der Ausführende und `Target` der betroffene Spieler. Titel wie Vehicle, Package, Time change und Moderation action bleiben als Ereignistypen erhalten. Farben und der Discord-Absender werden nicht als handelnder Spieler interpretiert. Profil-Links werden als Roblox-IDs ausgewertet, keine beliebigen URLs abgerufen. Im Webhook-Modus werden auch neue oder unvollständige Embedformate gespeichert: Titel, Beschreibung, sämtliche Discord-Embedfelder, Autoren-/Fußzeilentext, sichere Medienlinks, Zeit/Farbe und begleitender Nachrichtentext. Nachricht und Embedposition verhindern Duplikate. Bearbeitungen ersetzen die gespeicherte Meldung; Löschungen entfernen sie. **Wissen und Logs** bietet zusätzlich den vollständigen Log-Inhalt zum Aufklappen. Nicht freigegebene Absender werden weiter ignoriert. Geheimnisse werden redigiert.

Das Speichern wartet nicht auf Roblox. Profil-Links liefern die ID direkt. Reine Benutzernamen werden anschließend gesammelt über die offizielle Roblox-API aufgelöst, mit begrenzten Zeitlimits und Wiederholungen. Bei Roblox-Ausfällen bleibt der Logeintrag erhalten. Eine fehlende Roblox-ID wird keiner beliebigen Discord-Person zugeordnet; Webhook-Absender sind niemals der handelnde Spieler. Fehlende Daten werden nicht erfunden.

## Fragen und Auswertungen

Beispiele: `Wie heißt @Paul auf Roblox?`, `Wer ist im Dienst?`, `Welche Aktionen hatte @Paul gestern?`, `Zeige die Upranks der letzten Woche`, `Was besagen unsere Regeln zur Discord-Kontrolle?`.

Die Suche funktioniert in beide Richtungen: `Wem gehört Police_123?`, ein Roblox-Profil-Link oder eine Roblox-ID liefert die gespeicherte Discord-Zuordnung mit dessen bekannten Daten; `@Paul, wer ist das?` zeigt das Discord-Profil mit Roblox-Zuordnung. Groß-/Kleinschreibung wird normalisiert. Eindeutige ähnliche Schreibweisen und vertauschte Buchstaben werden nur unter bereits bekannten Namen gesucht und sichtbar als ähnliche Treffer markiert. Mehrere passende Personen, Konflikte zwischen Discord- und Roblox-Namen sowie nicht verknüpfte reale Roblox-Konten führen zu einer Rückfrage beziehungsweise einem Hinweis, nicht zu einer erfundenen Zuordnung. Ein Profil-Link bezeichnet ausschließlich seine Roblox-ID und wird nicht mit gleichlautenden numerischen Benutzernamen verwechselt.

Kurze persönliche Rückfragen wie `und seine Schicht?` oder `wem gehört der?` können auf das zuletzt besprochene Mitglied zurückgreifen. Dafür wird lediglich dessen Discord-ID höchstens fünf Minuten im Arbeitsspeicher gehalten, getrennt nach Server, fragendem Nutzer und Fragekanal. Es werden keine Fragen, Antworten oder privaten Fakten als Gesprächsverlauf gespeichert. Rechte und aktuelle Zuordnungen werden auch für diese Rückfragen erneut geprüft. Nach einem Neustart oder Ablauf ist wieder eine eindeutige Nennung nötig.

Jede zulässige Textnachricht im Fragekanal wird bis zu Discords Textlänge von 4.000 Zeichen zur Anliegenserkennung an die vorhandene KI-Anbindung gegeben; bekannte Bot-Befehle behalten ihren normalen Ablauf. Zugangsdaten werden vorher redigiert. Begrüßungen und Hilfefragen erhalten eine Erklärung des Assistenten ohne ungefragte Team-/Schichtlisten. Werden Fragen zu schnell hintereinander gesendet, erscheint ein begrenzter Wartehinweis. Die Wissenssuche verwendet zweisprachige Suchbegriffe und priorisiert passende freigegebene Einträge vor neueren, weniger passenden Nachrichten.

Die KI erkennt das Anliegen und kann passende Fakten erläutern. Rollen, Zahlen, Zeiträume und Zustände stammen aus begrenzten Backend-Abfragen; das Modell erhält keinen SQL-Zugang und führt keine Aktionen aus. Unklare Namen führen zu einer Rückfrage nach einer eindeutigen Erwähnung oder einem genauen Roblox-Profil-Link. Ein Roblox-Nutzername allein beweist keine Discord-Identität.

Components-v2-Antworten enthalten bekannte Profilinformationen, Roblox-Link, ID in Codeformatierung, Teamstatus, CloudTIX-Schicht/Pause, Abmeldestatus ohne persönliche Gründe, relevante Teamänderungen und beobachtete Spielaktionen samt Quellen. Ein externer Schichtstatus wird gesondert als letzte Log-Beobachtung ausgewiesen. Ein Logeintrag beweist keine aktuelle Anwesenheit im Spiel. Optionale unbekannte Angaben, pauschale Unvollständigkeitshinweise und Wissensquellenlinks werden in Discord ausgeblendet. Jede Faktenkarte enthält genau einen Stand am Ende. Für ausdrücklich angefragte, nicht belegte Antworten und widersprüchliche Zuordnungen bleibt ein sachlicher Hinweis erhalten. Kalenderwörter und Datumsangaben verwenden wie das Schichtsystem Europe/Berlin; Discord-Zeitstempel zeigen Besuchern ihre lokale Zeit.

KI-Aufrufe haben feste Zeitlimits. Bei Providerproblemen bleiben Faktenkarten für eindeutig erwähnte Nutzer möglich. Rollen, Premium, Quellrechte und Kanalrechte werden vor der Ausgabe erneut geprüft. Fragen und ihre Antworten werden nicht dauerhaft als Chatverlauf gespeichert.

## Betrieb und Aufbewahrung

- Eigene Datenbank `db/rp_assistant.db` über den vorhandenen Datenbankadapter. Serverdaten und Custom-Bot-Zuständigkeiten bleiben getrennt.
- Erstscan ab 90 Tagen vor Aktivierung, in kleinen Seiten mit dauerhaften Cursors. Neue Quellen starten automatisch; Neustarts setzen fort. Der Fortschritt zeigt verarbeitete Nachrichten, nicht behauptete Vollständigkeit. Fehlgeschlagene Seiten werden erneut versucht.
- Historischen Scan pausieren/fortsetzen oder 90 Tage erneut lesen. Pause stoppt nicht die laufende Erfassung neuer Nachrichten; das Deaktivieren des Moduls stoppt Erfassung und Antworten.
- Fragen und Live-Erfassung haben getrennte, begrenzte Warteschlangen. Zwei Frage-Worker, zwei Erfassungs-Worker, zwei Roblox-Verbindungen; pro Nutzer mindestens zehn Sekunden Abstand. Bei Überlastung erscheint eine Meldung. Historische Scans laufen unabhängig von Fragen.
- Live empfangene Änderungen/Löschungen aktualisieren Quellen. Während einer vollständigen Bot-Ausfallzeit verpasste Löschereignisse können nicht unmittelbar erkannt werden. Ein Quellenlink ist kein Beleg dafür, dass eine alte Nachricht weiterhin existiert.
- Eingelesene Logs, Wissen, Claims und Audit-Metadaten werden nach 90 Tagen bereinigt; Abfragen begrenzen den Zeitraum auch vor dem nächsten Bereinigungslauf. Bestehende Originaldaten anderer Module werden nicht gelöscht.
- Aktuelle Roblox-Zuordnungen bleiben bis zur Löschung oder zum Serveraustritt. Mitgliedschaft wird nach Neustarts schrittweise nachgeprüft. Entfernte Zuordnungen und gelöschte eigene Wissenseinträge werden durch eine minimale, serverbezogene Sperre vor erneutem Einlesen geschützt. Eine ausdrückliche manuelle Zuordnung hebt diese Sperre auf.
- Konto-Datenexport und die bestehende geprüfte Kontolöschung umfassen RP-Daten und verknüpfte Ereignisse. Server-Templates dürfen die privaten RP-Tabellen nicht klonen. Bestehende Backups können die Datenbank für Neustarts sichern.
- Bei Premium-Ablauf stoppen Erfassung und Antworten; Einstellungen bleiben erhalten. Bereinigung läuft weiter. Keine automatischen DMs oder Moderationsmaßnahmen.

## Schnittstellen und lokale Prüfungen

Serverseitig `/api/v1/rp-assistant/{guild_id}`, browserseitig über `/api/bot/rp-assistant/{guild_id}`. Authentifizierte Server-Verwalter und konfigurierte `OWNER_IDS` können Einstellungen und Datensätze abrufen und bearbeiten. Owner benötigen dafür keine Mitgliedschaft oder Discord-Verwaltungsrechte auf dem betreffenden Server; der Bot muss den Server kennen. Die Bot-API prüft Owner-IDs selbst. Falls die Dashboard-Umgebung keine Owner-Liste hat, darf nur die vertrauenswürdige Owner-Auskunft des Bots als Ersatz dienen. Allgemeine Admin-/Dashboard-Rollen erhalten keine zusätzliche Berechtigung. Der Proxy setzt die Actor-ID aus der Sitzung; Body- und Browserheader werden dafür nicht vertraut. Audit-Einträge behalten diese tatsächliche Identität.

Die Ausnahme gilt ausschließlich für die Verwaltung des RP-Assistenten. Server-Premium, zulässige Quellen, private Fragekanäle und die Teamrollenpflicht für Discord-Fragen bleiben bestehen. Partnerschaften und Abmeldungen behalten ihre bisherigen Berechtigungen.

- `GET /`: Sperrzustand oder Konfiguration und paginierte `profiles`, `events`, `knowledge`, `audit` mit `section`, `offset`, `query`.
- `PUT /`: Konfiguration, Quellen, Teamrollen und native Datenquellen.
- `POST /scan`: `pause`, `resume`, `restart`.
- `PUT /profiles/{user_id}`: administrative Roblox-Zuordnung; `POST /profiles/{user_id}/remove`: Zuordnung entfernen und Wiedereinlesen sperren.
- `GET /sources/{channel_id}/sample`: begrenzte Vorschau ausschließlich einer gespeicherten, freigegebenen Logquelle.

Prüfkommandos aus dem Repository:

```sh
python bot/tests/test_rp_assistant.py
node --test dashboard/tests/rp-assistant-access.test.cjs
node dashboard/tests/rp-assistant-browser.cjs
```

Browserprüfung benötigt Chromium (`CHROME_BIN` optional) und vorhandene Dashboard-Abhängigkeiten. Sie rendert die tatsächliche Komponente mit künstlichen Daten, bedient alle fünf Bereiche, prüft Deutsch/Englisch, Desktop/Mobil, Speichern, Logvorschau und Premium-Sperre. Screenshots landen unter `/tmp/cloudtix-rp-preview-*`. Es werden keine echten Discord-Nachrichten oder Provideranfragen gesendet. Ein produktiver Verbindungstest bleibt nach späterer Freigabe erforderlich.

## Aktivierung und Kanalrechte

Der allgemeine Modul-Schalter und Speichern im RP-Assistenten verwenden dieselbe Serververwalter-/OWNER_IDS-Prüfung, einschließlich der vertrauenswürdigen Bot-Owner-Auskunft. Die Bot-API prüft auch den einzelnen RP-Modulstatus selbst. Einschalten erfordert Server-Premium; Ausschalten bleibt nach Premium-Ablauf möglich.

Discord kombiniert mehrere Rollen eines Mitglieds. Bei vollständig geladenem Mitgliederbestand akzeptiert die Kanalprüfung zusätzliche Rangrollen, wenn jeder tatsächliche menschliche Leser bereits eine ausgewählte Teamrolle besitzt oder Discord-Administrator ist. Quellenrechte können ebenfalls über die tatsächliche Rollenkombination aller Mitglieder einer ausgewählten Rolle bestätigt werden. Bei unvollständigem Cache wird daraus keine Berechtigung geraten. @everyone-Zugriff sowie tatsächliche Leser ohne Teamrolle blockieren weiterhin Antworten. Vor jeder Antwort und bei den bestehenden Nachprüfungen werden die aktuellen Rechte erneut geprüft; Rollenverlust beendet den Zugriff.

Gespeicherte Warnungen werden nicht auf geänderte, noch ungeprüfte Entwürfe übertragen. Beim Speichern wird die neue Konfiguration geprüft. Fehlende Bot-Rechte, öffentliche Fragekanäle, zusätzliche lesende Rollen, unlesbare Quellen, fehlende erlaubte Log-Absender, fehlende KI-Anbindung und fehlender Message-Content-Intent werden getrennt auf Deutsch oder Englisch benannt. Ein deaktivierter Entwurf kann weiterhin vor vollständiger Einrichtung gespeichert werden. CloudTIX ändert keine Discord-Kanalrechte automatisch.

## Server-Scan starten und Fortschritt verfolgen

Unter **Scan und Status** gibt es **Server-Scan starten**, **Pausieren**, **Fortsetzen** und **90 Tage erneut lesen**. Quellen und aktive Einrichtung zuerst speichern. Der Start wird sofort als Hintergrundauftrag angenommen; lange Leseblöcke blockieren die Steuerung nicht. Der allgemeine Modul-Schalter, Server-Premium und lesbare Quellen bleiben Voraussetzung. Ein neuer Start nach einem abgeschlossenen Lauf liest neue Nachrichten; der ausdrückliche 90-Tage-Neustart setzt Leseposition und Laufzähler zurück, löscht aber keine vorhandenen Fakten oder manuellen Zuordnungen.

Die Anzeige aktualisiert sich im sichtbaren Scan-Tab alle zwei Sekunden ohne überlappende regelmäßige Abfragen. Sie zeigt abgeschlossene Quellen, insgesamt verarbeitete Nachrichten, gelesene Blöcke, Zeit seit Start, letzten Fortschritt, Leseposition und Lauf-ID je Quelle. Der Fortschrittsbalken zählt abgeschlossene Quellen; eine unbekannte Gesamtzahl von Discord-Nachrichten wird nicht als erfundener Prozentwert dargestellt. Die Zeit seit Start enthält Pausen. Fehler und nächste Wiederholung sind sichtbar.

Jeder historische Durchlauf hat eine feste obere Nachrichtengrenze. Neue Live-Nachrichten verlängern ihn nicht endlos und werden weiterhin über die Live-Worker verarbeitet. Nach dem Abschluss werden neue Nachrichten zusätzlich in begrenzten Hintergrundabgleichen nachgelesen. Es gibt höchstens einen Scanauftrag je Server und zwei gleichzeitig lesende Aufträge insgesamt. Pause beendet nur den historischen Auftrag dieses Servers. Gespeicherte Leseposition, Zähler, Lauf-ID, Zeitraum und Wiederholungsstatus bleiben bei Neustarts erhalten. Unterbrochene laufende Quellen werden wieder eingereiht; bewusst pausierte Quellen bleiben pausiert. Fehler wiederholen sich mit begrenztem Abstand von fünf Sekunden bis fünf Minuten.

Der Scanstatus ist über `GET /rp-assistant/{guild_id}?section=scan` abrufbar, ohne gleichzeitig Profile zu laden. `POST /rp-assistant/{guild_id}/scan` akzeptiert jetzt auch `start`; Antworten enthalten die aktuellen Quellen und die Gesamtübersicht. Zugang bleibt auf authentifizierte Serververwalter und konfigurierte Owner beschränkt. Fortschrittserweiterungen werden rückwärtskompatibel in bestehenden Cursorzeilen ergänzt; alte Lesepositionen bleiben erhalten.

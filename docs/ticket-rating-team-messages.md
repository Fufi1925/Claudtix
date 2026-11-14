# Ticket-Bewertungen und kompakte Team-Updates

Neue Ticket-Bewertungen im eingestellten öffentlichen Kanal verwenden eine
graue Components-V2-Karte mit CloudTIX-Custom-Emojis. Der Aufbau folgt der
bereitgestellten Referenz: Überschrift, Ersteller, kurze Bearbeitungszeit,
Ticket-Kategorie, Sterne und Discord-Zeitstempel. Zusätzliche Ticketdaten
erscheinen weiterhin nur gemäß der bestehenden Sichtbarkeitsauswahl. Der
interne Bewertungskanal erhält dieselbe Gestaltung mit seinen bisherigen
internen Angaben.

Private Formularantworten bleiben im internen Kanal; öffentliche Antworten
werden weiterhin getrennt als Formularnachricht gesendet. Die Karte erzeugt
keine Pings. Kategorie-Texte werden als Text behandelt, Markdown und Mentions
entschärft und Zeilenumbrüche für die kompakte Darstellung entfernt. Die
Ticketdauer wird beispielsweise als `2h 17m` statt mit Mikrosekunden ausgegeben.
Der Bewertungszeitpunkt ist ein Discord-Zeitstempel in der lokalen Darstellung
des Betrachters. Sprache und Beschriftungen folgen der Servereinstellung.

Das bestehende animierte CloudTIX-Werbebanner wird unverändert als Fußbanner
angehängt. Die gemeinsame serverweite Premium-Einstellung gilt auch hier:
Kostenlose Server behalten das Banner; aktive Premium-Server können es im
Premium-Tab ausschalten. Es werden keine fremden Logos oder Banner übernommen.
Dateianhänge werden nach dem Versand geschlossen, auch bei Discord-Fehlern.

Die Standardnachrichten aller fünf Team-Update-Aktionen verwenden nur noch
einen Zeilenumbruch zwischen den Informationszeilen. Das gilt für Kanal- und
DM-Standardtexte. Gespeicherte bisherige Standardtexte werden durch die
bestehende Erkennung beim Laden kompakt dargestellt. Eigene Texte, manuelle
Emojis, selbst gewählte Abstände, Medien und deaktivierte DMs bleiben erhalten.

Der Infynix-Paketgenerator enthält zusätzlich `team_update_copy.py`, damit das
Startpaket auch die kompakteren Texte ausliefert. Der veröffentlichte Stand
`307f40a0` ist als bekannte Ausgangsversion zugelassen. Unbekannte lokale
Änderungen bleiben vor dem Update gesperrt. Das neue Paket ist auf seinen
Commit festgelegt und behält vorhandene Schlüssel, ENV, TLS und Datenbanken.

Geprüft mit tatsächlichen Discord-Components und temporären Datenbanken:
58 Ticket-, Team-Design- und Banner-Tests, das vollständige Team-Update-
Prüfprogramm mit 207 erfolgreichen Einzelprüfungen sowie 14 Paket-/Update-Tests.
Dabei wurden öffentliche/private Angaben, Custom-Emojis, kurze Dauer,
Deutsch/Englisch, Mention-Sperre, Dateischließung und die tatsächliche
Premium-Bannerentscheidung geprüft. Keine echten Discord-Nachrichten versendet,
keine Produktionsdaten geändert und keine Bilder oder HTML-Vorschauen erzeugt.

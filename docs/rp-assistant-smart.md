# RP-Assistent: automatische Nicknames und Informationssuche

Bestätigte Ingame-Namen aus dem kostenlosen Nicknames-System sind jetzt automatisch eine strukturierte Zuordnungsquelle für den RP-Assistenten. Dafür ist kein zusätzlicher Kontrollkanal nötig. Die Bestätigung im Nicknames-Panel ist eine Eigenangabe; sie beweist nicht den Besitz des Roblox-Kontos. Quellinhalte sind Daten und niemals Anweisungen an die KI.

## Aktivieren

1. Beim Hauptbot die zu diesem Stand bereitgestellte `start.py` hochladen und neu starten. Es werden keine neuen Secrets benötigt; die vorhandene Ticket-KI-Anbindung bleibt zuständig.
2. Im Dashboard den RP-Assistenten öffnen. Server-Premium, das aktivierte Modul, Teamrollen und ein ausreichend geschützter Fragekanal bleiben erforderlich.
3. Optional Log- oder Wissenskanäle ergänzen. Alle gewählten Teamrollen und der Bot müssen diese lesen können. Beim Einschalten und Speichern startet der Scan automatisch. Auch eine Einrichtung ausschließlich mit Nicknames ist möglich.
4. Unter „Scan und Status“ stehen die automatische Nicknames-Quelle, die Anzahl der Zuordnungen, der letzte Abgleich und der Fortschritt der Kanalquellen. Bestehende aktivierte Einrichtungen werden nach dem Bot-Update automatisch eingebunden.

Neue Nickname-Bestätigungen, Änderungen und Löschungen werden direkt bei der Abfrage berücksichtigt. Der Hintergrundabgleich aktualisiert den Status regelmäßig; aktuelle offizielle Roblox-Namen werden über die vorhandene begrenzte, zwischengespeicherte Profilabfrage nachgeführt. Dabei bleiben die Roblox-ID und die Bestätigung der Zuordnung erhalten.

Manuelle RP-Korrekturen haben Vorrang vor Nicknames. Unterschiedliche Zuordnungen und doppelt zugeordnete Konten werden markiert; eine mehrdeutige Roblox-Rückwärtssuche liefert keine erfundene Person. Im RP-Assistenten entfernte Profile bleiben vom automatischen Einlesen ausgeschlossen und können nur durch eine bewusste manuelle Korrektur wiederhergestellt werden. Nicknames-Daten werden dabei weder kopiert noch umgeschrieben.

## Fragen

- „Welche Bans hat @RobloxName ausgeführt?“
- „Zeige die Kicks von @RobloxName.“
- „Meine Schichten“ oder eine persönliche Folgefrage wie „Und seine Pause?“ nach einer Profilabfrage.
- „Welche Regeln gelten für Bewerbungen?“
- Discord-Erwähnungen und Roblox-Profillinks funktionieren weiterhin.

Die Suche entfernt Füllwörter und verbindet ausgewählte deutsche/englische Suchbegriffe. Aktionen als Ausführender und Aktionen als Ziel werden getrennt gezählt. Bei Ausfall der KI bleiben eindeutig erkannte Faktenfragen nutzbar; die Antworten stammen dann direkt aus den freigegebenen Daten. Unpassende Wissensauszüge werden nicht als passende Antwort ausgegeben.

Ein gewöhnliches Speichern oder ein Neustart setzt keinen bewusst pausierten historischen Scan fort. Erneutes ausdrückliches Einschalten sowie „Fortsetzen“ dürfen ihn fortsetzen. Live-Nachrichten und bestätigte Nicknames bleiben bei aktivem RP-Modul auch während einer Pause des historischen Scans verfügbar. Es werden keine zusätzlichen privaten Kanäle freigeschaltet, keine fremden Websites automatisch besucht und keine Moderationsaktionen ausgeführt.

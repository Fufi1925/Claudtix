# Nickname-Regeln tatsächlich in Discord anwenden

Im Dashboard unter **Nickname** eine vorhandene Rolle, Prefix und/oder Suffix
hinzufügen und die Regeln speichern. Die Speicherung startet einen Abgleich aller
menschlichen Servermitglieder auf der Discord-Event-Loop. Es werden nicht mehr
unbeobachtete Discord-Aufrufe auf der separaten API-Loop gestartet.

Der Bereich **Übernahme in Discord** zeigt den Fortschritt sowie die Anzahl der
geänderten, unveränderten, blockierten und fehlgeschlagenen Mitglieder. Während
der Übernahme werden weitere Änderungen gesperrt. Der Status wird regelmäßig
abgefragt, ohne den lokalen Entwurf zu ersetzen. Nach Ende lässt sich der Abgleich
über **Erneut anwenden** wiederholen. Eine abgeschlossene Speicherung bedeutet,
dass die Regeln gespeichert sind; die tatsächlichen Änderungen folgen im sichtbaren
Hintergrundauftrag. Discord-Ratelimits können große Server verzögern.

## Namensbildung und Wiederherstellung

Die höchste passende aktivierte Rolle bestimmt die Regel. Prefix und Suffix dürfen
jeweils maximal 16, zusammen maximal 31 Zeichen haben. Discord-Nicknames bleiben
höchstens 32 Zeichen lang; bei Platzmangel wird der Basisname gekürzt und der
Suffix erhalten. Doppelte/gelöschte Rollen und ungültige Eingaben werden abgelehnt,
statt still entfernt oder abgeschnitten gespeichert zu werden.

Basis ist der bisherige Server-Nickname, ansonsten der globale Anzeigename bzw.
Benutzername. Die neue Tabelle `nickname_members` in `db/nickname.db` merkt sich
für jeden tatsächlich verwalteten Menschen ursprünglichen und angewendeten
Nickname sowie ein noch nicht abgeschlossenes Ziel. Änderungen an Prefix/Suffix
bauen damit auf dem Basisnamen auf und hängen keine alte Kennzeichnung an die
neue. Auch ein Prozessabbruch zwischen Discord-Antwort und lokaler Bestätigung
kann anhand des vorgemerkten Ziels erkannt werden.

Nach Rollenentzug, Deaktivierung oder Entfernen der Regel wird der gespeicherte
ursprüngliche Nickname wiederhergestellt, sofern der aktuelle Name noch der
verwalteten Ausgabe entspricht. Ein inzwischen manuell geänderter Name wird
beim Entfernen erhalten. Bei weiterhin aktiver Regel wird eine manuelle Änderung
als neuer Basisname verarbeitet; bekannte Kennzeichnungen werden dabei einmalig
abgenommen, damit sie nicht verdoppelt werden.

Für vor diesem Update erzeugte Namen gab es keine gespeicherten Originale.
Beim ersten vollständigen Abgleich werden passende bekannte alte Kennzeichnungen
am Anfang/Ende als solche behandelt. Der Basisname lässt sich daraus ableiten;
ein historisch abgeschnittener ursprünglicher Name kann nicht rekonstruiert werden.
Die neue Speicherung erhält Originale ab dieser Umstellung.

## Rechte, Ereignisse und Wiederholungen

Der Bot benötigt **Nicknames verwalten**; Administrator schließt dies ein.
Administratoren unterhalb der höchsten Bot-Rolle werden ebenfalls berücksichtigt
und nicht mehr pauschal übersprungen. Discord verhindert weiterhin Änderungen am
Server-Inhaber und an Mitgliedern mit gleicher oder höherer Rolle als der Bot.
Die Bot-Rolle muss deshalb oberhalb der betroffenen Mitglieder stehen. Bot-Accounts
werden ausgelassen. Die Rollen der Mitglieder selbst werden nicht verändert.

Beim Speichern werden fehlende Bot-Rechte bereits als Fehler gemeldet. Individuelle
Discord-Ablehnungen werden als blockiert bzw. fehlgeschlagen gezählt. Fehlende
Mitgliederdaten werden vor einem vollständigen Abgleich über den Members Intent
nachgeladen. Schlägt dies fehl, meldet der Auftrag einen Fehler; es wird kein
vollständiger Erfolg behauptet. Bei deaktiviertem Nickname-Modul bleibt die
Anwendung pausiert.

Rollen- und Nickname-Änderungen, globale Namensänderungen und Beitritte rufen den
Dienst auf. Änderungen an Rollenreihenfolge/-rechten und gelöschte Rollen lösen
bei eingerichteten Servern einen vollständigen Abgleich aus. Nach dem Start und
zusätzlich alle fünfzehn Minuten werden vorhandene Konfigurationen erneut
abgeglichen. Die bisherige doppelte Event-Implementierung im Hauptskript wurde
durch den registrierten Nickname-Cog ersetzt; der alte Aufruf-Hook delegiert zur
Kompatibilität an den gemeinsamen Dienst.

Vollständige Abgleiche und Einzeländerungen sind je Server serialisiert.
Konfiguration und Originalnamen verwenden eigene SQLite-Verbindungen. Die
vorhandene Tabelle `nickname_rules` und der Konfigurationstransfer bleiben
kompatibel. Für die neuen Originalnamen ist weiterhin das persistente
Datenbank-Volume erforderlich. Auftragsfortschritt liegt im Speicher und startet
nach einem Bot-Neustart mit dem erneuten Abgleich neu. Die neuen Meldungen sind
auf Deutsch und Englisch verfügbar.

## Tatsächlich durchgeführte Prüfungen

- Python-Kompilierung von Dienst, Nickname-Cog, Cog-Registrierung, Guild-API und
  Hauptskript erfolgreich.
- TypeScript-Prüfung erfolgreich.
- Next.js-Produktionsbuild mit der vorhandenen Node-18-Toolchain erfolgreich;
  bestehende allgemeine Lint-Warnungen bleiben bestehen.
- Übersetzungswörterbuch aus Autoren-Batch 042 erzeugt.
- `git diff --check` erfolgreich.
- Rollenpriorität, Administratorbehandlung, Bot-Loop-Anbindung, Wiederherstellung,
  Auftragsstatus, Mitgliederabruf und Fehlerpfade im Code durchgesehen.

Keine Testsuiten hinzugefügt oder ausgeführt. Keine Browserprüfung, keine
Live-Discord-Änderung und kein Produktivserver-Abgleich durchgeführt.

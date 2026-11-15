# CloudTIX-Serverzuständigkeit übertragen

Im Nutzer-Dashboard steht „Übertragung“ für konfigurierte `OWNER_IDS` ganz oben
in der Navigation. Der persönliche Tab bietet eine Serverauswahl; im Server-Tab
ist der Server vorausgewählt. Angezeigt werden der aktuelle CloudTIX-Inhaber und
separat der tatsächliche Discord-Serverinhaber. Mitglied auswählen oder ID
einfügen, dann die Übertragung im eigenen Bestätigungsdialog bestätigen.

Nur die signierte Sitzung einer konfigurierten Owner-ID darf den Zustand lesen
oder ändern. Discord-Administratoren, Dashboard-Admins, Rollenfreigaben und ein
zugewiesener CloudTIX-Inhaber erhalten dadurch kein Übertragungsrecht. Die
Zielperson muss ein echtes, nicht gesperrtes Servermitglied sein. Der Bot prüft
die Mitgliedschaft frisch bei Discord. Ein Versionskonflikt verlangt ein Neuladen.

Die Zuweisung gilt für die Dashboard-Verwaltung dieses Servers, die gemeinsamen
Anti-Nuke-/AutoMod-Ausnahmen und bestehende Inhaber-Benachrichtigungen
(Anti-Nuke, Claudex-Störungen, Partnerschaften, Betreiber-Mitteilungen und
Mitgliederhinweise). Die Person erhält eine eigene Bestätigungs-DM mit
Dashboard-Link. Ist die DM geschlossen, bleibt die Zuweisung gespeichert und
das Dashboard meldet die fehlgeschlagene Zustellung. Ein identischer erneuter
Aufruf erzeugt keine zweite Zuweisung oder DM.

Der vorher zugewiesene Nutzer verliert diese zusätzliche Freigabe. Bereits
anderweitig vorhandene Discord-/Dashboard-Berechtigungen bleiben gültig.
Der tatsächliche Discord-Inhaber behält seine unvermeidlichen Discord-Rechte;
der Discord-Serverbesitz wird nicht geändert. Globale Bot-Owner-Rechte und
kostenpflichtige Berechtigungen werden nicht vergeben. Ein vorhandener
servergebundener Custom-Bot-Vertrag kann verwaltet werden, ohne den zugehörigen
Abrechnungsnutzer zu ändern oder neue Verträge zu erzeugen. Persönliche DMs wie
Ticket-Transkripte bleiben bei ihrem ursprünglichen Empfänger.

Die Daten liegen mit Versionsnummer und Änderungsverlauf in
`guild_dashboard_access.db`. Die Initialisierung ist additiv. Prozesse laden
Zuweisungen beim Start und regelmäßig neu; Zugangsprüfungen und
Inhaber-Benachrichtigungen lesen den aktuellen Speicher. Verlässt der zugewiesene
Nutzer den Server, fällt die Zuständigkeit auf den Discord-Inhaber zurück.
Portable Konfigurationen und öffentliche Vorlagen dürfen die beiden
Berechtigungstabellen weder exportieren noch importieren. Geschützte vollständige
Datenbanksicherungen bleiben erhalten.

Die Verifikation nutzt synthetische Discord-Mitglieder und temporäre echte
SQLite-Dateien. Geprüft werden die HTTP-Routen, Rollenabgrenzung, persistente
Zuweisung, konkurrierende Änderungen, Mitgliedschaft, Austritt, gesperrte Konten,
geschlossene DMs, ein echter Anti-Nuke-Meldeablauf mit simuliertem Versand sowie
die Abgrenzung persönlicher Nachrichten und portabler Importe. Es wird keine
Produktionszuweisung vorgenommen und keine echte DM versandt. Frontend-Prüfungen
verwenden die tatsächlichen Komponenten mit synthetischen APIs; kein Bildexport.

Für bestehende Infynix-Installationen muss der geprüfte neue Starter auf dem
Hauptbot-Server eingerichtet und der Bot neu gestartet werden. Die Website
allein aktualisiert keine dort laufenden Python-Prozesse. Lavalink benötigt
für diese Funktion keine Änderung.

## Durchgeführte Prüfungen

- Elf lokale HTTP-/SQLite-Integrationstests für die Zuständigkeitsübertragung.
- 56 bestehende Python-Prüfungen und 15 Unterprüfungen für Sicherheitsbasis,
  Teamkarten, Partnerschaften und Claudex.
- Bestehende Anti-Nuke-, Team-Update-/Acknowledgement- und Broadcast-Prüfungen.
- Node-Prüfungen für BFF, direkte Server-Seiten, Owner-Abgrenzung und bestehende
  Dashboard-Berechtigungen.
- Vollständiger funktionaler Dashboard-Browserdurchlauf ohne Browserfehler:
  Owner-Tab sichtbar/oben, normale Navigation ohne Tab, Abbrechen ohne Änderung,
  Bestätigen mit Versionsnummer, aktualisierter Inhaber, DM-Fehlerhinweis,
  persönliche Serverauswahl sowie bestehende Module und mobile Navigation.
- Erfolgreicher Next.js-Produktionsbuild und 14 Starter-/Quellprüfungen.

Kein Test hat tatsächlichen Discord-Serverbesitz geändert oder echte DMs gesendet.

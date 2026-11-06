# Abwesenheitsrolle und Ticketstandardkarten

Ausgang: f7bee8539a80345ec320e2f3b52a09125f540a12.
Bedienung und tatsächliche Grenzen: [Dokumentation](../../docs/absence-role-ticket-update.md).

18 neue Rollenfälle mit realem SQLite: Hinzufügen/Rückkehr, bereits bestehende
Rolle, Ablauf, Rollenwechsel/Ausschalten, laufende Abmeldungen, deaktivierte
Option, unbestätigter erfolgreicher Aufruf, Neustart, früheres Zurückkehren,
neue Abmeldung nach Ablauf, verlorene Hierarchie, privilegiert gewordene oder
gelöschte Rolle, ausgeschiedene Mitglieder, neue Konfiguration während Discord-
Aufruf, Nutzer-/Serverisolation und parallele API-/Discord-Eventloops, freie
Dashboard-Einstellung, alter Client und Ausschluss ungeeigneter Rollen.

12 neue Ticketfälle prüfen den tatsächlichen Lösch-/Zustellablauf: keine DM und
kein Transkript, unabhängiges Server-Archiv, gebundene private DMs mit Links,
gesperrte DMs, Speicher-/Linkfehler, Löschfehler und erhaltene Daten, langsame
Interaktionsbestätigung, konkurrierende und wiederholte Auswahl, Legacy-Notizen
als V2 sowie weiter funktionsfähige Schließen-/Wiederöffnen-Buttons. Kein bloßer
Screenshotvergleich und keine Nachbildung der Produktionsentscheidungen.

Bestehende Abmelde-, Schicht-, Ticket-, Formular-, Legacy-Dispatch-, Neustart-,
Berechtigungs- und Startertests zusätzlich geprüft. TypeScript und bestehende
BFF-Zugriffstests ohne Fehler. React-Prüfliste angewendet: Rollen-Capability aus
Serverantwort abgeleitet, beschriftete gemeinsame WebsiteSelect-Komponente,
bestehender Entwurf-/Speichern-Fluss, keine zusätzlichen Render-Anfragen oder
Frontend-Abhängigkeiten.

Browser prüft kostenlose Rollenauswahl, Speicherung/Reload, englisches
Ausschalten und einen alten Bot ohne neue Einstellung mit synthetischer API.
Keine produktive Browsersitzung oder Discord-Mutation. HTML-Vorschauen und
Bildpakete werden entsprechend der Nutzerpräferenz nicht veröffentlicht.

Gesamter Abschlusslauf: 165 Tests und 15 Untertests erfolgreich in 72,33 Sekunden.
Keine produktiven Discord-Aktionen ausgeführt.

# Claudex: Persönlichkeit, kurze Antworten und 24-Stunden-Kontext

Ausgangsstand: bc1e4e4645e40a2ccc22d7100601090e2ea97f9d.
Verhalten und Bedienung: [Dokumentation](../../docs/claudex/CONVERSATIONS.md).

72 Python-Tests erfolgreich: 61 Chat-/Provider-/Kontextfälle und 11 Hostingtests,
zusätzlich 29 Untertests. 19 neue Kontextfälle prüfen automatische Sprache gegen
eine abweichende Serversprache, kurze Anschlüsse, Stilregeln und Validierung,
einmalige Migration, erneutes Lesen älterer Fakten, Nutzer-/Kanal-/Servertrennung,
exakte 24-Stunden-Grenze bei neuer Aktivität, Wartung ohne weitere Nachrichten,
Speicher-/Promptbudget, gezielte Suche, deaktivierten Kontext, Kanalwechsel,
Neustart, gleichzeitiges Löschen sowie Versandfehler und unveränderte Refunds.

TypeScript-Prüfung ohne Fehler. Sechs BFF-Zugriffs-/Sicherheitstests erfolgreich.
Browser mit echten Vorher-/Nachher-React-Komponenten und synthetischer API:
Stile auswählbar, Bayerisch gespeichert und nach Reload erhalten, Englisch mit
Schweizerdeutsch gespeichert, alte Bots kompatibel und Premium-Sperre erhalten.
PC-Vergleich: 1440 × 1050, Deutsch, derselbe synthetische Datensatz, obere
Scrollposition; vollständige Originalbilder und Komponentenprüfsummen erhalten.
Kein erfundenes Vorher, keine produktive Sitzung oder personenbezogenen Daten.

React-Prüfliste: beschriftete native Selects, Capability direkt aus Serverantwort
abgeleitet, keine weiteren Render-Anfragen oder Abhängigkeiten, bestehender
Speichern-/Entwurfsfluss erhalten. Kein Vercel AI SDK eingeführt; die vorhandene
Python-/Ticket-KI-Pipeline bleibt zuständig.

Die Tests verwenden echte SQLite-Datenbanken und die tatsächliche Prompt-,
Provider- und Discord-Zustelllogik mit kontrollierten HTTP-/Discord-Fixtures.
Es wurden keine produktiven Modellanfragen, DMs, Nachrichtenlöschungen oder
Discord-Einstellungsänderungen vorgenommen. Die Tests belegen die übergebenen
Kontexttexte und Sprach-/Stilvorgaben, keine garantierte Modellqualität.

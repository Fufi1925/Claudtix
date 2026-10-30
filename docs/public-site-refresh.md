# Öffentliche Website: Stand 30. Oktober 2026

Die öffentliche Website beschreibt die tatsächlich vorhandenen Funktionen und
deren Voraussetzungen. Grundlage sind die vorhandenen Fachanleitungen im
Repository und die bestehenden Datenquellen des Bots. Dashboard-Funktionen und
Freigaben werden durch diese Überarbeitung nicht neu implementiert oder erweitert.

## Inhalte und Bedienung

- Die Homepage erklärt das aktuelle Ticket- und Teamangebot, Cloudy und
  Partnerschaften. Ihre Animationen bleiben erhalten.
- Die Dokumentation ergänzt die sechs vorhandenen Abschnitte um 14 Anleitungen:
  Support-Warteraum, Selbstabmeldung, Schichten, Aktivitäts-Check, Tickets/Ticket-KI,
  Cloudy, Premium, Backups/Vorlagen, Partnerschaften, RP-Assistent, Teamlisten,
  Nickname-Regeln, Sticky-Nachrichten und Verifizierung. Neue Anleitungen sind
  direkt über `/docs#thema` erreichbar und auf Deutsch und Englisch durchsuchbar.
- Die Premium-Seite beschreibt die bestehenden Boost-Angebote (2 beziehungsweise
  5 Kalendermonate), Prüfung, 28 Tage Haltefrist, drei Serverplätze, Cooldown und
  festen Ablauf. Sie verspricht keine automatische Prämienverlängerung oder
  unbegrenzte Verlängerung durch Einfrieren.
- Das Befehlsverzeichnis verwendet weiter die Live-Liste des Bots. Es bietet
  manuelle Aktualisierung, Fehlerwiederholung und einen Slash-Filter. Reine
  Slash-Befehle erscheinen mit `/`.
- Status verwendet bevorzugt den separaten Monitor. Fehlt dieser oder antwortet
  er fehlerhaft, wird eine klar bezeichnete aktuelle Direktprüfung angezeigt.
  Aus dieser Prüfung werden keine historische Verfügbarkeit und keine
  vergangenen Störungen erfunden. Unbestätigter Zustand bleibt unbekannt.
- Öffentliche Navigation, Footer, Linkvorschauen und Cloudys Website-Hilfetexte
  verweisen auf die aktuellen Angebote und Anleitungen.
- Datenschutztexte nennen Vercel, Infynix und den verbindlichen Aiven-Speicher;
  überholte Aussagen zu ausschließlich lokalen SQLite-Dateien und täglichem
  Überschreiben aller Sicherungen sind berichtigt. Betreiberangaben bleiben
  erhalten; vertragliche Zusicherungen werden nicht erfunden.
- Teamdaten und private Tickettranskripte verwenden denselben überprüften
  Backend-TLS-Transport wie das Dashboard. Transkripte bleiben an die tatsächliche
  angemeldete Identität und die Backend-Zugriffsprüfung gebunden.
- Login-Fehlertexte enthalten verständliche nächste Schritte statt interner
  Hosting-Konfiguration. Die vorhandene freundliche Abbruchbehandlung bleibt.
- Honeypot-Statistiken behalten ihre echte Datenquelle, verständliche
  Fehleranzeige und Wiederholung; neue Beschriftungen sind zweisprachig.
- Auf kleinen Bildschirmen darf der Ideen-Statusfilter innerhalb seines Bereichs
  scrollen, ohne die gesamte Seite horizontal zu verbreitern.

## Umfang der Prüfung

Die zwölf anonym erreichbaren Hauptseiten `/`, `/docs`, `/commands`, `/premium`,
`/status`, `/privacy`, `/terms`, `/imprint`, `/team`, `/growth`, `/ideas` und
`/honeypot/stats` werden in einem echten Chromium gegen den echten Next-Build
mit synthetischem HTTPS-Backend geprüft. Weitere Nicht-Dashboard-Routen sind
Login-/Konto-Seiten, geschützte Bewerbungen oder kundenspezifische Detailseiten,
Verifizierung, Wartung und Weiterleitungen. Deren Authentifizierung wird nicht
für eine öffentliche Inhaltsüberarbeitung entfernt.

Die lokalen Funktionsprüfungen arbeiten mit synthetischen Daten und Konten.
Sie senden keine Discord-Nachrichten, führen keine echte OAuth-Anmeldung aus
und verändern keine produktiven Serverdaten. Ein erfolgreicher Build ist keine
Zusage, jede Seite lade unabhängig von Netzwerk und Datenquelle in 50 ms.

Die ausgeführten Prüfungen und ihre Ergebnisse werden im begleitenden Bericht
unter `analysis/public-site-refresh-verification-2026-10-30.json` festgehalten.
Die Veröffentlichung erfolgt ausschließlich vom Branch `kostenlos` als zuvor
geprüfter Vercel-Produktionsbuild; der Branch `main` bleibt unverändert.

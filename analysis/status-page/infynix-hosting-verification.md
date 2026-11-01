# Unabhaengiger Statushost auf Infynix

Ein eigenes, kleines Upload-Paket startet den Statusdienst ueber start.py auf
einem zweiten Python-Server. Das persoenliche Paket wird fuer die vom Nutzer
genannte oeffentliche Adresse https://server.infynix.de:40277 vorbereitet.
Es enthaelt weder Hauptbot noch Node/FFmpeg/Lavalink und benoetigt kein Root.

## Lokale Daten und erste Einrichtung

Der Starter legt status-config.json mit den vorbereiteten Werten an und
installiert nur bei Bedarf eine eigene .venv-status. Abhaengigkeiten werden
gegen den vorhandenen Release-Lock eingeschraenkt; binaere Wheels vermeiden
eine Compiler-/Root-Installation. Laufzeitdaten liegen neben dem Starter unter
status-data/status_history.db. Das ist eine lokale SQLite-Datei, kein externer
Datenbankdienst. Updates enthalten weder Datenordner noch echte Benutzerkonfiguration
und behalten beide bei. Lokaler Speicher ist explizit als solcher gekennzeichnet.

Der Webmonitor beginnt vor der optionalen Discord-Anmeldung und arbeitet auch
ohne Token oder waehrend Discord-Loginfehlern weiter. Ohne MAIN_BOT_URL nutzt er
die bestehende oeffentliche Readiness-Pruefung der Website. Bei Ausfall der
Website bleiben die dahinterliegenden Bot-Zustaende unbekannt. Optional kann
der Hauptbot direkt mit eigenem CA-Vertrauen geprueft werden.

## HTTPS und private Installation

Fuer den vorkonfigurierten Erststart werden private TLS-Startdateien ausschliesslich
im persoenlichen Download-Artefakt ausserhalb des Git-Repositorys abgelegt.
Quellcode und generische Pakete enthalten keine privaten Schluessel. Der Starter
uebernimmt sie nur bei der ersten Einrichtung; bestehende TLS-Dateien haben
immer Vorrang. CA und Schluessel bleiben bei Neustarts erhalten; der Starter
kann Serverzertifikate erneuern, ohne den CA-Vertrauensanker zu wechseln.

Vercel erhaelt nur STATUS_BOT_URL und das oeffentliche CA-Zertifikat als
STATUS_BOT_TLS_CA_CERT. Der eigene Undici-Agent prueft Zertifikate und Hostnamen,
nutzt das lokale Vertrauen ausschliesslich fuer die konfigurierte Status-Origin,
folgt keinen Redirects und veraendert nicht das globale Backend-Vertrauen.
Anfaengliche Nichterreichbarkeit faellt auf die bisherige Direktpruefung zurueck.

## Tatsaechliche Pruefungen

- Acht Unit-Tests: Konfiguration/Portvalidierung, private Dateirechte,
  TLS-/CA-Erhalt, Hostwechsel, Paketinhalt, Erhalt bestehender lokaler Daten,
  Tagesmessungen und Messluecken erfolgreich.
- Tatsachliches ZIP in ein leeres Temp-Serververzeichnis entpackt. Echter erster
  Dependency-Install, automatischer Erststart aus vorbereiteter Konfiguration,
  HTTPS-Start ohne Discord-Token und vier gemessene Komponenten erfolgreich.
- Echter lokaler HTTPS-Readiness-Dienst als Messquelle; danach /status.json und
  /history.json ueber TLS gelesen. Verlauf ist geschrieben und lokal gespeichert.
- Prozess beendet und denselben Server neu gestartet: Verlauf, CA und private
  Schluessel erhalten; keine zweite Installation. Keine Produktionszugangsdaten.
- Unguetige CA und falscher Hostname abgelehnt. Echter Node/Undici-Pfad gegen
  den lokalen TLS-Dienst mit konfigurierter CA erfolgreich; Standardvertrauen
  lehnt dasselbe Zertifikat weiterhin ab und globaler Dispatcher bleibt gleich.
- Bestehende Statusbot-Suite und Verlauf-Suite erfolgreich. Gemeinsamer
  Message-Builder sowohl als Hauptbot-Paket als auch im Standalone-Paket
  importiert; die Farbbedeutung none/schwarz bleibt erhalten.
- TypeScript ohne Fehler, relevante Node-Tests und Ruff F/E9 erfolgreich.
  Keine produktive Bot-Anmeldung oder Datenbankverbindung in den Tests.

Detaillierte Ergebnisse und das persoenliche Installationspaket liegen lokal
unter output/infynix-status. Der echte zweite Server wird erst nach Upload und
Start durch den Nutzer als live verifiziert gemeldet.

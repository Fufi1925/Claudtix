# Infynix und Vercel: Website, HTTPS und Warteraum

Die Website bleibt unter https://cloudtix.vercel.app. Der Bot läuft unabhängig auf Infynix; Next.js wird nicht im Bot-Container gebaut. Vercel-Funktionen laufen in Frankfurt (`fra1`). Die bestehende Discord-Anmeldung und alle geheimen Werte bleiben erhalten.

## Einrichtung

Die veröffentlichte generische `start.py` enthält keine privaten TLS-Schlüssel. Für diesen Server wird mit `hosting/cpu_fix/prepare_tls_entry.py` außerhalb des Repositories eine private Startdatei erstellt. Nur diese persönliche Datei direkt nach `/home/container/start.py` hochladen und den Bot neu starten. Python 3.11 und MAIN FILE `start.py` bleiben bestehen. REQUIREMENTS FILE bleibt `requirements-host-unused.txt`; das vorhandene native Paket übernimmt die Abhängigkeiten. Projektquellen werden vor Änderungen geprüft und unter `.cpu-source-backups` gesichert. Unbekannte Änderungen werden nicht überschrieben. Bestehende ENV, Datenbanken, Speicher-Scope und native Laufzeit bleiben erhalten.

Die private Datei richtet das HTTPS-Schlüsselpaar im Projekt unter `.infynix-https` ein. Sie gehört nicht in GitHub oder einen öffentlichen Download. Für eine erneute Erstellung dasselbe lokale Ausgabeverzeichnis verwenden, damit Vercel und Server weiterhin dasselbe Zertifikat verwenden. Zertifikatsverlängerung vor Ablauf gesondert vornehmen; die Gültigkeit beträgt zwei Jahre.

In Vercel Production:

- `API_BASE_URL=https://server.infynix.de:40254/api/v1`
- `BACKEND_TLS_CA_CERT`: ausschließlich das öffentliche PEM-Zertifikat aus dem persönlichen Paket.
- `NEXTAUTH_URL=https://cloudtix.vercel.app` unverändert.
- Bestehende API-Schlüssel, NextAuth- und Discord-Secrets unverändert behalten.

Die zusätzliche CA gilt im Node-Fetch nur für den konfigurierten Backend-Host und Port. Zertifikat, Hostname und Gültigkeit werden überprüft. Andere Ziele behalten die normale Zertifikatsprüfung. Louckup behält seinen Python-Login, Cookies und Weiterleitungen über einen festen Next-Proxy. Keine geheimen Schlüssel werden dem Browser übergeben.

`/api/health` prüft nur den Website-Prozess. `/api/health?backend=1` prüft zusätzlich die Bot-Bereitschaft und authentifizierten API-Zugriff. Nur wenn beide erfolgreich sind, antwortet die erweiterte Prüfung mit HTTP 200. Gleichzeitige Prüfungen werden gebündelt und fünf Sekunden wiederverwendet; private Nutzerdaten erscheinen nicht in der Antwort.

## Flüssigere Navigation

Menüs laden keine komplette Sammlung von Dashboard-Seiten vor. Eine gezielt mindestens 90 ms angesteuerte Seite wird vorgeladen; schnelles Überqueren, Ausblenden, Datensparmodus und schwache Verbindungen lösen keine Arbeit aus. Die vorhandenen Animationen und Ladeansichten bleiben erhalten. Geschützte Seiten und Berechtigungsprüfungen werden nicht öffentlich gecacht. Eine vollständige Internet-Seitenladung unter 50 ms ist nicht zugesagt.

## Warteraum

Fehlt der Meldekanal oder ist er nicht sichtbar, bleibt die erste Zustellung ausstehend und das Dashboard zeigt den Fehler. Nach Reparatur kann die Benachrichtigung gesendet werden. Neue Anfragen bekommen neben ihrer bearbeitbaren Fallkarte genau eine separate Textnachricht mit der konfigurierten Rolle oder den gespeicherten verfügbaren Dienstmitgliedern. Änderungen der Fallkarte pingen nicht erneut. Die Datenbank reserviert den Versand atomar. Alte Fälle lösen beim Update keinen Massen-Ping aus. Bei fehlenden Rollenrechten zeigt das Dashboard den Fehler und versucht nach Reparatur erneut; unklar zugestellte HTTP-Antworten werden nicht blind wiederholt.

Die konfigurierten Discord-Rechte bleiben erforderlich. Es gibt keinen automatischen @everyone-Ping. Eine veraltete Custom-Bot-Zuordnung wird vor der Warteraum-API-Abfrage frisch geprüft; eine unlesbare Zuordnung führt zu HTTP 503, fremde Zuordnungen bleiben gesperrt.

## Tatsächlich geprüfte Grenzen

- 37 Python-Tests: Ping, Parallelzugriff, Migration, Warteraum, Zuordnung, Wiederanlauf, TLS-Dateien und geschütztes Quellupdate.
- 20 Node-Tests: Vorladen, TLS-Host/Port-Bindung, falsche Zertifikate, Probe-Bündelung, Louckup und bestehende Authentifizierung.
- Echter Next-Produktionsbuild, signierte synthetische Sessions und 40 getrennte Testkonten: keine Datenfreigabe zwischen Konten, ETag-Isolation, Backend-Ausfall und Erholung, bestehende Animationen unverändert.
- Echter Python/API-Start unter musl mit lokalem TLS-PostgreSQL, 172 Funktionen, 130 synthetischen Servern und 6500 Cache-Mitgliedern; 120/120 HTTPS-Anfragen erfolgreich, sauberes Herunterfahren ohne OOM. Discord-Login und fremde Dienste wurden im Test ersetzt; keine Produktionsdaten verwendet.

Diese lokalen Tests sind weder eine Kapazitätsgarantie für 130 aktive Discord-Server noch ein gemessener Live-Ping. Die echte Vercel-Verbindung ist erst nach Installation der persönlichen Startdatei und erfolgreicher erweiterter Health-Prüfung bestätigt.

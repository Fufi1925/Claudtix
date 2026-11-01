# Statusbot direkt aus GitHub starten

## Umfang

Eine einzelne `start.py` aus `hosting/infynix-status/github_start.py` ersetzt den
bisherigen ZIP-Einstieg. Bei jedem Start wird der aktuelle Commit des Branches
kostenlos aus Fufi1925/Claudtix abgefragt. Anschliessend wird der vollstaendige
GitHub-Quellstand fuer genau diesen Commit geladen und getrennt unter
.status-source/releases abgelegt. Der eigentliche Statusbot wird direkt aus
diesem Checkout gestartet; seine Python-Dateien, gemeinsamen Helfer und
Emoji-Dateien werden nicht in eine reduzierte Runtime kopiert oder veraendert.
Ein Git-Programm ist nicht erforderlich. Das Repository wurde beim echten
Downloadtest als privat erkannt; auf dem Statusserver wird deshalb ein eigener
GITHUB_TOKEN mit Contents-/Metadata-Leserechten benoetigt. Der Token kann im
Panel oder der bestehenden Konfigurationsdatei liegen, wird nicht protokolliert
und bei Weiterleitungen zu Archivhosts entfernt.

status-config.json, status-data samt SQLite-Verlauf und HTTPS-Schluesseln sowie
.venv-status bleiben im bisherigen Serververzeichnis. Auch die optionalen
Partner-/Prefix-/Emoji- und sonstigen Statusbot-Einstellungen bleiben nutzbar.
Normaler Emoji-Abgleich ist beim GitHub-Einstieg aktiv; eine bewusste Abschaltung
per Konfiguration wird weiterhin respektiert. Vorhandene private TLS-Dateien
werden nicht ersetzt und auch nicht nach GitHub uebertragen.

Das Archiv ist an die abgefragte Commit-ID gebunden. Pfade, Dateitypen,
Doppeleintraege und Groessenlimits werden vor dem Aktivieren geprueft. Ein
Manifest ermoeglicht den Nachweis unveraenderter Dateien bei spaeteren Starts.
Der aktive Commit wird atomar umgestellt. Alte Quellstaende bleiben erhalten;
veraenderte Cachedateien werden nicht als gepruefte Offline-Version gestartet.
Bei GitHub-Ausfall kann ausschliesslich ein zuvor gepruefter lokaler Stand
verwendet werden, mit entsprechendem Hinweis. Ohne solchen Stand wird der
Start abgebrochen. Der laufende Bot wird nicht im Hintergrund ausgetauscht;
der naechste Serverneustart holt die aktuelle Version.

Die irrefuehrende Logmeldung ueber angeblich fehlende Ueberwachung ohne
MAIN_BOT_URL wurde korrigiert. Die Website-Readiness-Pruefung funktioniert
bereits; direkte Statistiken/Lookup benoetigen weiterhin ihre passenden
Hauptbot-Verbindungsdaten. Vor der Aenderung wurde die echte Website bereits
mit source=monitor und vier betriebsbereiten Komponenten gelesen.

## Ausgefuehrte Pruefungen vor dem Push

- Fuenf neue Update-Tests: exakte Quell-/Artwork-Bytes, Wechsel von Commit A
  nach B, Erhalt lokaler Konfiguration/Dateien, unveraenderter Commit ohne
  erneuten Download, Offline-Fallback und Ablehnung manipulierter Caches.
- Fehlerhafte Archive, falsche Root-/Branchangaben, Traversal und Symlinks
  werden verworfen; ein vorhandener gepruefter Stand bleibt verfuegbar.
- Zusammen mit den bisherigen Hosting-/Tagesmessungs-Tests 13 Tests bestanden.
- Vorhandene Statusbot- und Verlauf-Suiten mit 0 Fehlern, Ruff F/E9 und
  Python-Kompilierung erfolgreich. git diff --check erfolgreich.
- Tatsaechliche GitHub-API-Abfrage fuer kostenlos erfolgreich. Vollstaendiger
  Download und zwei echte HTTPS-Starts aus dem veroeffentlichten GitHub-Commit
  werden nach dem Push ueber hosting/tests/status_github_probe.py geprueft;
  dessen Ergebnis wird lokal unter output/status-github protokolliert.

Keine Produktionszugangsdaten oder produktive Discord-Anmeldung in den Tests.
Die neue Datei wird vom Nutzer auf dem zweiten Server eingesetzt; dieser
Server wird durch diese Quellarbeiten nicht selbst neu gestartet.

## Korrektur nach dem ersten veroeffentlichten Downloadtest

Der direkte Codeload-Abruf antwortete mit 404. Die Repository-Abfrage bestaetigte
private=true. Der authentifizierte GitHub-API-Zipball-Abruf funktioniert fuer
das private Repository; dessen Commitgebundene Rootverzeichnisse werden ebenfalls
validiert. Der Starter unterstuetzt nun einen lokalen Read-only-Token, sichere
GitHub-Weiterleitungen ohne Weitergabe des Authorization-Headers an andere
Origins und die Entfernung des Tokens aus der gestarteten Bot-Umgebung.
Ein zusaetzlicher Test deckt diese Grenze und das API-Archivformat ab.

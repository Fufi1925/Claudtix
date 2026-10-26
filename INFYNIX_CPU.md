# Durchschnittliche CPU-Last senken und messen

Die kleine Quellaktualisierung vermeidet wiederholte Datenbank-Strukturarbeit.
Freigegebene PRAGMA-Leseabfragen behalten die aktuelle PostgreSQL-Metadaten-
und SHA-Prüfung. Schreibzugriffe bleiben gesperrt und verbindlich gespeichert.
Timer und Aufgaben behalten ihre bisherigen Intervalle und Funktionen.

## Einrichten

1. Bot im Panel stoppen.
2. Die veröffentlichte `start.py` aus dem CPU-Release direkt als
   `/home/container/start.py` hochladen und die bisherige Startdatei ersetzen.
3. Python 3.11 und MAIN FILE `start.py` behalten. REQUIREMENTS FILE bleibt
   `requirements-host-unused.txt`; die bestehende Installation wird verwendet.
4. Bot starten. Die neue Startdatei prüft den kleinen Download und alle
   vorhandenen Quelldateien vor der Aktualisierung. Abweichende eigene Quellen
   führen zum Abbruch statt zum Überschreiben.

Originalquellen bleiben unter `.cpu-source-backups/<Commit>/` im Projektordner.
ENV, Datenbanken, Schlüssel und Funktionen werden nicht gelöscht. Die vorhandene
native Node-/FFmpeg-/Opus-Laufzeit bleibt auf ihrer veröffentlichten Prüfsumme.
Der bestehende Tester-Changelog erhält beim Bot-Start den vollständigen
Commit-Text der geprüften Aktualisierung.

## Einmaliger Bericht

Nach der Discord-Bereitschaft und fünf Sekunden Wartezeit misst der Bot einmal
60 Sekunden. Der Bericht liegt im Projektordner unter `.cpu-reports/`.
Er enthält CPU-Zeiten des Python-Prozesses und seiner Kinder sowie ungefähre
Code-Positionen. Er liest keine Frame-Lokalvariablen, Nachrichten, Secrets,
Prozessargumente oder fremden Host-Prozesse. Der Hauptprozess meldet nur den
Berichtspfad und den gemessenen Mittelwert.

Optional deaktiviert `CLOUDTIX_CPU_REPORT_SECONDS=0` die Diagnose. Sie ist kein
Dauerprofil und erzwingt keine künstliche CPU-Grenze. Die Messung der Code-
Positionen ist statistisch; sie ersetzt keine exakte Funktions-Zeitmessung.

## Geprüfte Grenzen

132 Speicher-/TLS-Integrationstests bestanden in Python 3.11.14 unter musl mit
einer echten, kurzlebigen PostgreSQL-Instanz. In je einem synthetischen
Vorher-/Nachher-Lauf mit 130 gecachten Servern und 120 HTTP-Anfragen sank die
60-Sekunden-Leerlaufmessung von 3,31 auf 2,92 Prozent eines Kerns. Beide Läufe
lieferten 120 erfolgreiche Antworten und beendeten sich ohne Speicherabbruch.
Die Testumgebung hatte keine echten Discord-Ereignisse oder Produktionsdaten.
Die gemeldeten 36 Prozent im echten Betrieb sind damit nicht reproduziert;
eine bestimmte Produktionslast unter 35 Prozent ist nicht zugesichert.

Updater-Tests prüfen Prüfsummen, Pfade, Sicherungen, Wiederholung, Rollback und
den Erhalt synthetischer privater Dateien. Der erzeugte Starter wird zusätzlich
mit einem simuliert bereiten Bot und dem echten Diagnose-Hook geprüft; dabei
findet keine Discord-Anmeldung statt.

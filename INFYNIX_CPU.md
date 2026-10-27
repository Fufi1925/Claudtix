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

## Betriebsfehler vom 27. Oktober 2026

Der Starter enthält jetzt auch die Korrekturen zum hochgeladenen Fehlerprotokoll:

- Maximal acht unabhängige, kurzlebige Datenbank-Arbeiten gleichzeitig. Jede
  Verbindung behält ihren eigenen aiosqlite-Thread und ihre Transaktionen.
  Verschachtelte Aufrufe und zugehörige Kindaufgaben teilen den Eintritt;
  langlebige Cog-Verbindungen bleiben erhalten. Bei Abbruch wird der Worker
  beendet, bevor der Platz wieder frei wird. Das ist eine Begrenzung des
  unabhängigen Arbeitsanfalls, keine pauschale Zusage über alle Prozess-Threads.
- Gleichzeitige Teamlisten-Ereignisse teilen nur eine laufende Leseabfrage.
  Spätere Ereignisse lesen wieder frisch; `show_status` wird weiter beachtet.
  Die erfolgreiche Schemaeinrichtung verwendet eine schleifenübergreifende
  Sperre und wird bei geänderter Schemaversion erneut ausgeführt.
- Schichtpanels halten keine Datenbankverbindung während Discord-HTTP-Aufrufen.
  Bei HTTP 403/404 warten automatische Wiederholungen fünf Minuten, bei anderen
  HTTP-Fehlern 30 Sekunden. Manuelles Aktualisieren prüft sofort erneut.
  Nachrichtenbesitz wird nach einem fehlgeschlagenen Edit erneut geprüft.
- Unveränderte Support-/Zähler-/Panelprobleme werden einmal pro betroffenem Ziel
  gemeldet. Ein neuer Fehler oder derselbe Fehler nach zwischenzeitlicher
  erfolgreicher Wiederherstellung wird wieder gemeldet. Zugriffsprüfungen und
  normale Wiederholungsversuche bleiben erhalten.
- Die zeitlich begrenzte Panel-Referenzsuche setzt beim nächsten Datenbanknamen
  fort, statt bei jeder Runde erneut am Anfang zu beginnen.
- Beim Entladen werden die General-HTTP-Sitzung sowie alle eigenen Lavalink-
  Sitzungen und Verbindungs-/Nachladetasks beendet. Das umfasst auch erfolglose
  Lavalink-Kandidaten, die noch nicht in `Pool.nodes` registriert sind.

Update unterstützt die veröffentlichten Quellstände `4e30506d` und `8f2786cf`.
Abweichende eigene Änderungen werden vor jeglicher Ersetzung abgelehnt.
Alle geänderten Originalquellen bleiben in der Sicherung; keine gespeicherten
Fälle, Panels oder Einstellungen werden entfernt.

Das Repository ist privat. Der Build ruft Quellstände mit dem kurzlebigen
GitHub-Actions-Token ab. Die ausgegebene `start.py` enthält das geprüfte kleine
Quellupdate direkt; Infynix benötigt dafür weder einen GitHub-Schlüssel noch
einen anonymen GitHub-Download. Die bereits eingerichtete native Laufzeit im
Projektordner wird weiterverwendet. Diese kleine Datei ersetzt keinen neuen
Download der vollständigen nativen Laufzeit bei einer kompletten Neuinstallation.

Nachgestellt in Python 3.11.14/musl mit einem Container-Limit von 128 Prozessen/
Threads, 80 bestehenden Verbindungen und 320 zusätzlichen Zugriffen: vorher
302 `RuntimeError`-Abbrüche, danach 320 erfolgreiche Zugriffe mit maximal 97
Threads. Es wurden getrennte SQLite-Testdatenbanken verwendet, keine Anmeldung
an Discord und keine Produktionsdaten. Fehlende Discord-Rechte müssen weiterhin
von einer berechtigten Person im betroffenen Server vergeben werden.

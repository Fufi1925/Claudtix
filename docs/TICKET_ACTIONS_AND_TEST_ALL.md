# Ticket-Aktionen und privater Gesamtcheck

## Ticket-Reparatur

Die Berechtigungsprüfung wurde sowohl vom Components-v2-Panel als auch vom
übernommenen Knopf ausgeführt. Jede Prüfung las Ticket, Einstellungen und
Teamrollen mehrfach separat aus PostgreSQL. Damit konnte Discord vor der
ersten Antwort sein Zeitlimit erreichen. Alte Nachrichten benutzen außerdem
den Wiederherstellungs-Listener statt eines noch registrierten Views.

Jetzt liest eine kurze, gemeinsame Transaktion den Berechtigungsstand.
Dasselbe Discord-Ereignis verwendet dieses Ergebnis erneut; ein neuer Klick
prüft neu. Langsame Datenzugriffe und Aktionen erhalten nach einer Sekunde
eine Bestätigung. Antworten danach benutzen Followups. Ein Antwort-Lock
verhindert doppelte Bestätigungen. Benötigte Formulare bleiben nach einer
Bestätigung über einen persönlichen Knopf erreichbar.

Das gilt für die alten Ticket-Knöpfe und neue Components-v2-Nachrichten.
Auch alte Auswahlfelder für Priorität, Antworten und Teilnehmer können nach
einem Neustart wieder zugeordnet werden. Teamrollen, Erstellerrechte,
Ticket-/Server-Zuordnung und Modulschalter bleiben Voraussetzung. Vor dem
endgültigen Löschen werden Rechte und geschlossener Zustand erneut geprüft.
V2-Nachrichten behalten beim Stilllegen ihre Inhalte und deaktivieren ihre
Knöpfe. Wiederöffnen liefert ausdrücklich eine Abschlussantwort.

Zusätzlich fehlte der gemeinsame Dispatcher für `ticket close`, `claim`,
`lock` und `unlock`. Prefix- und Slash-Aufrufe benutzen jetzt denselben
geprüften Aktionsweg. Prefix-Befehle antworten regulär im Kanal; benötigte
Formulare öffnen einen echten Discord-Knopf statt einer nachgebildeten
Modal-Interaktion.

## Nachtrag: fehlende Alt-Ticket-Einträge und Stillstand bei Schritt 0

Der bisherige Startabgleich löschte offene Ticket-Zeilen bereits bei einem
Cache-Miss. Hauptbot und Custom-Bots teilen den Speicher, haben aber
unterschiedliche Server-Caches. Jetzt bleiben unbekannte, nicht erreichbare
und vorübergehend nicht verfügbare Kanäle erhalten. Nur ein bestätigtes
Discord-404 für einen Server dieses Bot-Prozesses erlaubt die Bereinigung;
Löschung und Neuberechnung des Nutzerzählers erfolgen gemeinsam.

Fehlt ein Ticket-Eintrag bereits, wird er beim nächsten Knopf- oder
Ticket-Befehlsaufruf vor der eigentlichen Aktion wiederhergestellt. Dazu
liest der Bot höchstens die ersten 50 und letzten 100 Nachrichten sowie die
Quellnachricht des Klicks. Nur eigene Bot-Nachrichten mit echten
Ticket-Aktionskomponenten zählen als Beleg. Ersteller, Fallnummer und
Kategorie stammen aus der ursprünglichen Karte; bei älteren Karten kann
der erhaltene Benachrichtigungsdatensatz den Ersteller belegen. Die neueste
Aktionskarte bestimmt den offenen/geschlossenen Zustand. Unbekannte frühere
Claim-Daten werden nicht erfunden. Die reguläre Team-/Erstellerprüfung gilt
auch nach der Reparatur. Ohne ausreichende Belege bleibt der Kanal erhalten
und eine verständliche Meldung erklärt den fehlenden Eintrag.

Beim Gesamtcheck erfasste das bisherige Datei-Zeitlimit nur den gestarteten
Testprozess. Quellkopie, Prozessvorbereitung und Dateibereinigung waren
ungeschützt; Fortschritt wurde außerdem nur zwischen Arbeitsschritten
aktualisiert. Jetzt umfasst die Zeitgrenze auch die Vorbereitung. Kopien
sind auf bekannte Quellverzeichnisse und 128 MiB begrenzt; Datenvolumes,
Logs und Abhängigkeiten werden nicht rekursiv durchsucht. Dateibereinigung
läuft außerhalb des Discord-Loops. Quellinventar und Speicheraudit erhalten
je 20 Sekunden. Ein unabhängiger Gesamtwächter beendet die Prüfung nach
sechs Minuten und liefert auch dann einen Fehlerbericht. Die Statuskarte
zeigt alle acht Sekunden die Laufzeit; Discord-Anfragen haben eigene
Zeitgrenzen. Nach einem Deploy muss ein zuvor hängen gebliebener Check mit
`>test-all` neu gestartet werden.

## `>test-all`

Ausschließlich das Discord-Konto **1303627964734246944** darf den Befehl
aufrufen. Andere Owner-/Admin-Rollen schalten ihn nicht frei. Schreibe genau
`>test-all` in einen Kanal oder eine DM mit dem zuständigen Bot. Der Trigger
funktioniert auch bei abweichendem Serverpräfix. Es läuft höchstens ein
Check je Bot-Prozess; direkt danach gilt eine kurze Wiederholsperre.

Der Bot zeigt Fortschritt und anschließend eine Components-v2-Auswertung
mit sichtbarem Dateianhang `cloudtix-test-all.json`; sehr große Berichte
werden als `.json.gz` angehängt. Falls im Kanal die Senderechte fehlen,
wird die Zustellung per DM versucht.

Der Bericht enthält:

- alle geladenen Cogs, Listener, Hintergrundschleifen, registrierten
  Prefix-/Slash-Befehle und Komponenten;
- Syntax und Funktionsinventar der Python-Quellmodule;
- Integritätsprüfung der autoritativen Datenbankabbilder, ohne Änderungen;
- gespeicherte Panels und offene/geschlossene Ticket-Aktionsnachrichten
  **im aufrufenden Server**, mit Zugriff und Callback-Zuordnung;
- automatisch entdeckte Testdateien, deren Ergebnisse, Zeitüberschreitungen
  und begrenzte Diagnoseausgaben;
- beobachtete Funktionsaufrufe pro Testdatei. Ein Aufruf belegt Ausführung,
  nicht automatisch korrektes Verhalten oder vollständige Zweigabdeckung.

Funktionstests laufen in separaten Python-Prozessen mit kopiertem Quellcode,
eigenem Datenverzeichnis und bereinigter Umgebung. Produktivdaten,
Dotenv-Dateien, Schlüssel und Laufzeit-Symlinks werden nicht kopiert.
Python-Netzwerkverbindungen werden gesperrt; untergeordnete Prozesse müssen
Python mit derselben Schutzinitialisierung benutzen. Es gibt keinen
automatischen Aufruf echter Bann-/Lösch-/Rollenaktionen an Benutzern.

Die Testphase hat vier Minuten Gesamtbudget und höchstens 15 Sekunden pro
Datei. Panel-Prüfungen haben ebenfalls ein Budget; bei Ticket-Verläufen
werden höchstens 50 passende frühe beziehungsweise späte Nachrichten
untersucht. Nicht ausführbare Fixtures, nicht erreichte Tests und nicht
geprüfte Funktionen werden ausgewiesen. Registrierung/Syntax und ein
bestandener Testprozess sind **keine pauschale Zusage, dass jede Funktion
in jeder produktiven Situation geprüft wurde**.

## Durchgeführte Prüfungen

47 gezielte Python-Tests bestehen, einschließlich Prefix-/Slash-Ticket-Befehlen, echter SDK-V2-Dispatches
und SQLite-Zustandsänderungen für alte und neue Ticket-Nachrichten:
Übernehmen/Freigeben, Schließanfragen, Sperren/Entsperren, Optionen,
Priorität, gespeicherte Antworten, Teilnehmer, Schließen, Wiederöffnen,
verzögerte Formulare und erneute Rechteprüfung vor Löschbestätigungen.
Die Tests prüfen außerdem die exakte Nutzerbindung, den V2-Dateianhang,
entfernte Zugangsdaten, gesperrte Netzwerkaufrufe in Kindprozessen,
Zeitüberschreitungen und die Zuordnung beobachteter Funktionsaufrufe.

121 PostgreSQL-TLS-Tests bestehen. Eine Prüfung verlangt genau einen Remote-Zugriff für die doppelt
aufgerufene V2-Berechtigungsprüfung und unveränderte Revisionen/Hashes nach
dem Speicheraudit. Die vollständigen PostgreSQL-TLS-Prüfungen umfassen
weiterhin den echten Cog-/API-Start und 117 simulierte Server nach Login.
Zusätzlich wird ein verlorenes Ticket über den tatsächlichen Dispatcher
wiederhergestellt und übernommen; Ersteller, Kategorie, Claim und Zähler
bleiben nach dem Schließen und erneuten Öffnen der Datenbankverbindung
erhalten.

Die neun Gesamtcheck-Tests prüfen außerdem blockierte Kopiervorbereitung,
einen tatsächlich gestarteten und anschließend beendeten Timeout-Prozess,
laufende Statusaktualisierung, den unabhängigen Gesamtwächter und das
Weiterlaufen nach einem Speicheraudit-Timeout. Ein echter isolierter
Probelauf mit 45 Sekunden Testbudget endete nach 46,91 Sekunden, führte
16 Dateien aus und wies alle übrigen Dateien ausdrücklich als nicht
ausgeführt aus. Der erste Test war nach 9,28 Sekunden abgeschlossen.

Fünf ausgewählte Testdateien wurden zusätzlich über den neuen isolierten
Runner ausgeführt. Bestehende drei Feedback-Fixture-Fehler aus
`test_ticket_workflow.py` und eine ältere Seitenleisten-Quelltextprüfung
bleiben separat sichtbar; sie werden nicht als erfolgreiche Tests gezählt.
Echte Live-Discord-Klicks wurden ohne Nutzerzugang nicht ausgeführt.

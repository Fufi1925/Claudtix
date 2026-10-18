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

43 gezielte Python-Tests bestehen, einschließlich Prefix-/Slash-Ticket-Befehlen, echter SDK-V2-Dispatches
und SQLite-Zustandsänderungen für alte und neue Ticket-Nachrichten:
Übernehmen/Freigeben, Schließanfragen, Sperren/Entsperren, Optionen,
Priorität, gespeicherte Antworten, Teilnehmer, Schließen, Wiederöffnen,
verzögerte Formulare und erneute Rechteprüfung vor Löschbestätigungen.
Die Tests prüfen außerdem die exakte Nutzerbindung, den V2-Dateianhang,
entfernte Zugangsdaten, gesperrte Netzwerkaufrufe in Kindprozessen,
Zeitüberschreitungen und die Zuordnung beobachteter Funktionsaufrufe.

120 PostgreSQL-TLS-Tests bestehen. Der neue Test verlangt genau einen Remote-Zugriff für die doppelt
aufgerufene V2-Berechtigungsprüfung und unveränderte Revisionen/Hashes nach
dem Speicheraudit. Die vollständigen PostgreSQL-TLS-Prüfungen umfassen
weiterhin den echten Cog-/API-Start und 117 simulierte Server nach Login.

Fünf ausgewählte Testdateien wurden zusätzlich über den neuen isolierten
Runner ausgeführt. Bestehende drei Feedback-Fixture-Fehler aus
`test_ticket_workflow.py` und eine ältere Seitenleisten-Quelltextprüfung
bleiben separat sichtbar; sie werden nicht als erfolgreiche Tests gezählt.
Echte Live-Discord-Klicks wurden ohne Nutzerzugang nicht ausgeführt.

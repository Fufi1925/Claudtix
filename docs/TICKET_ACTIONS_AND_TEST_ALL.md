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

## Nachtrag: Lebensdauer und zuverlässiger Abschluss des Gesamtchecks

Die lokal geprüfte Vorgängerversion ließ sich über 58 Sekunden hinaus
ausführen und beendete einen vollständigen Lauf nach 242,41 Sekunden mit
einer Ergebnisdatei. Ein produktiver Abbruch genau bei 58 Sekunden wurde
ohne Zugriff auf die betreffenden Railway-Laufzeitlogs nicht reproduziert.
Es gab jedoch unbehandelte Abschlussfehler: Die Fortschrittsaktualisierung
wurde vor der Dateierstellung abgeschaltet, und fehlgeschlagene Antworten
auf eine inzwischen gelöschte Auslöser-Nachricht wurden nicht aufgefangen.
Dadurch konnte eine alte Laufzeitanzeige ohne sichtbaren Abschluss stehen
bleiben.

Der Trigger startet jetzt einen vom Gateway-Ereignis unabhängigen,
überwachten Hintergrundjob. Doppelstarts bleiben gesperrt und nur das
festgelegte Nutzerkonto darf ihn starten. Statusaktualisierung läuft auch
während Dateierstellung und Zustellung weiter; ein gelöschter Status kann
neu gesendet werden. Die Berichterstellung erfolgt außerhalb des
Discord-Loops. Jede Prüfung erhält eine kurze Kennung, die auch im Bericht
und bei protokollierten Phasen, Abschlüssen oder Fehlern steht.

Wenn die Antwort auf die Auslöser-Nachricht scheitert, versucht der Bot die
Zustellung direkt im Kanal und anschließend per DM an denselben Nutzer.
Jeder Upload-Versuch verwendet einen frischen Dateistream. Schlagen alle
Zustellwege fehl, zeigt die Statuskarte den Fehler und der fertige Bericht
bleibt bis zum nächsten Abruf im laufenden Bot-Prozess erhalten. Ein
erneutes `>test-all` versucht dann denselben Bericht zuzustellen, ohne die
Tests nochmals auszuführen. Ein Neustart verwirft diesen Zustellcache.
Abbrüche und Fehler bei der Berichterstellung erhalten eine sichtbare
Abschlussmeldung mit letzter Phase statt einer dauerhaft laufenden Karte.

Für diese Änderung bestanden 54 gezielte Python-Tests einschließlich acht
Untertests. Sieben neue Regressionstests prüfen gelöschte Auslöser-Nachrichten,
fehlgeschlagene Uploads und erneuten Abruf ohne neue Tests, langsame oder
fehlerhafte Berichterstellung, die unabhängige Job-Lebensdauer mit
Doppelstartschutz, vorübergehende Fehler der Statusanzeige, den Ersatz
gelöschter Statuskarten und einen sichtbaren Abbruch beim Entladen des Cogs. Drei gezielte
PostgreSQL-TLS-Prüfungen bestätigen den echten Cog-/API-Start bei normaler
und verzögerter Verbindung sowie den unveränderten Ticket-Leseweg.
Ein anschließender Gesamtlauf des neuen Hintergrundjobs mit vollständigem
240-Sekunden-Testbudget endete nach 242,58 Sekunden und lieferte den
JSON-Dateianhang an die simulierte Discord-Zustellung. Der auslösende
Gateway-Aufruf war bereits am Anfang zurückgekehrt; der Job und die
Statusanzeige liefen über die Minutengrenze hinaus bis zum Abschluss.
Produktiv-Datenbank- und Live-Panelzugriffe wurden in diesem Probelauf
ersetzt. Budgetbedingt nicht erreichte Dateien und vorhandene
Fixture-Fehler blieben im Bericht ausdrücklich sichtbar. Dies war kein
Live-Aufruf über das Discord-Nutzerkonto.

## Nachtrag: Stillstand bei Routing-Test 2/172

Beim gemeldeten Lauf `0eac61585f` stand die Anzeige beim dritten
Testprozess (`test_custom_bot_routing_responsiveness.py`) auf 1:15.
Die bisherigen asyncio-Zeitgrenzen wurden auf demselben Loop wie Start
und Überwachung der Kindprozesse ausgeführt. Ein dort blockierender
nativer Aufruf konnte deshalb auch Status und Zeitgrenzen aufhalten.
Ein bloß zusätzlicher asyncio-Hintergrundtask löst diese Kopplung nicht.

Jetzt übernimmt ein eigener begrenzter Worker Quellkopie, nativen
Prozessstart, Warten, Ergebnislesen und Aufräumen. Linux startet die
Python-Kinder über `posix_spawn` mit eigener Prozessgruppe; asyncio-
Child-Watcher und Fork-Callbacks werden dafür nicht benutzt. Der Bot-Loop
wartet ausschließlich auf das Ergebnis einer benachrichtigten Future.
Ein gesondertes Limit liefert spätestens nach Datei-Zeitbudget plus einer
Sekunde Überwachungsreserve einen Timeout mit Phase, selbst wenn Start
oder Aufräumen noch blockieren. Ein einzelner Worker-Slot verhindert,
dass hängen gebliebene native Arbeit weitere Testprozesse anhäuft.
Quellinventar, Speicheraudit und Berichtserstellung benutzen ebenfalls
eigene begrenzte Diagnose-Threads statt des gemeinsamen App-Executors.

Im Kindprozess läuft zusätzlich ein nativer Faulthandler-Wächter mit
Thread-Diagnose und Prozessende. Prozessgruppen und eine Linux-
Elternprozess-Todessignal-Regel beenden auch Test-Kinder in neuen Sessions.
Anwendungskanäle und zusätzlich vererbbare Dateideskriptoren werden nicht
an die Tests weitergegeben. Zugangsdatenbereinigung und Python-
Netzwerksperre gelten auch beim nativen Start weiterer Test-Kinder.
Das bleibt eine Schutzschicht für vertrauenswürdige Repository-Tests und
ist keine vollständige Betriebssystem-Sandbox für fremden Code.

Ein Testprozess samt Nachkommen erhält 256 MiB RSS-Budget, begrenzte
Diagnoseausgabe und eine niedrigere CPU-Priorität. Soweit cgroup-v2-Werte
verfügbar sind, wird außerdem Speicherreserve für den Bot geprüft.
Speicherabbrüche werden als Warnung und nicht als bestandener Test
ausgewiesen; bei fehlender Startreserve bleibt der Test ungeprüft.

Acht neue Prozessprüfungen decken blockierten bzw. fehlerhaften nativen
Start, blockiertes Warten, einen ausgelasteten App-Executor, native
Deadlock-Abbrüche mit Trace, Nachkommen in eigener Session, Speicherlimit
und das Schließen vererbbarer Anwendungsdeskriptoren ab. Sie bestehen
auch unter Python 3.11.17 mit den produktiven Python-Abhängigkeiten.
Die drei gezielten PostgreSQL-TLS-Start-/Ticket-Prüfungen bestehen weiter.

Ein Probelauf mit genau den vier priorisierten Testdateien setzte vor die
Tests eine 60-Sekunden-Panelphase und blockierte den gesamten gemeinsamen
App-Executor. Der Routing-Test startete bei 73,97 Sekunden, bestand in
2,499 Sekunden und wurde vom nächsten Test abgelöst. Alle vier Dateien
bestanden; der Dateibericht wurde nach 82,6 Sekunden an die simulierte
Discord-Zustellung geliefert. Die größte gemessene Loop-Lücke betrug
0,119 Sekunden. Produktive Discord-/Datenbankzugriffe waren in diesem
Probelauf ersetzt; es wurde kein Live-Nutzeraufruf ausgeführt.

## Nachtrag: Leerlauf-Prüfung b61539a801 und Speicherbedarf

Der hochgeladene Live-Bericht enthielt 173 wegen fehlender Speicherreserve
übersprungene Dateien. Die 94 Datenbankabbilder und 449 Quellmodule bestanden
ihre Integritäts- beziehungsweise Syntaxprüfung; daraus folgt keine
Funktionsfreigabe. Im anschließenden Railway-Log endete der Bot mit Exitcode
137 (`Killed`). Das ist mit Speicherdruck vereinbar; ein Kernel-OOM-Ereignis
ist im bereitgestellten Log nicht enthalten.

Funktionstests laufen jetzt vor dem Datenbank- und Panelcheck. Der
Datenbankcheck lädt und verwirft jeweils ein einzelnes verifiziertes Abbild
im selben schreibgeschützten PostgreSQL-Snapshot. Er hält nicht mehr sämtliche
Abbilder gleichzeitig im Bot. Das Budget je Abbild beträgt höchstens 16 MiB
und wird bei wenig freiem Speicher weiter reduziert. Überschrittene Speicher-
und Zeitbudgets werden als nicht ausgeführt mit Grund ausgewiesen.
Freigegebene native Puffer werden unter glibc ans Betriebssystem zurückgegeben;
eine vollständige Garbage Collection erfolgt nur an Phasengrenzen.

Die Speichermessung berücksichtigt sichtbare verschachtelte cgroup-v2-Limits,
Dateicache und weiterhin belasteten tmpfs-Speicher. Ungültige beziehungsweise
unbegrenzte Limits gelten nicht als null Byte verfügbarer RAM. Messwerte stehen
an Phasengrenzen und beim Teststart im JSON. Bei fehlender Startreserve wird
ein eindeutiger Ressourcenfehler gemeldet, statt hunderte aussichtslose
Startversuche zu protokollieren. Die vorhandenen Speicher- und Zeitgrenzen
für Testprozesse bleiben wirksam.

Das bisherige Inventar behandelte auch normale Anonchat-Protokolle,
Versandbestätigungen und historische Custom-Command-Importreferenzen als
interaktive Panels. Jetzt werden gespeicherte Funktionspanels und Tickets
zuerst geprüft. Ergänzend gibt es höchstens 20 eindeutige aktuelle Referenzen
aus dem allgemeinen Nachrichtenregister; weitere Referenzen bleiben
ausdrücklich ungeprüft. Dynamische Discord-Callbacks zählen zur registrierten
Zuordnung. Bei einem fehlenden Kanal im Cache erfolgt eine begrenzte
Discord-Abfrage. Gelöschte oder unzugängliche konfigurierte Nachrichten
bleiben mit verständlichem Discord-404-Hinweis sichtbar; vorhandene
Konfigurationen und Ticketdaten werden vom Check nicht verändert.

Die Ergebnisnachricht zählt tatsächlich geprüfte Panels und übersprungene
Prüfungen getrennt. Ein Lauf ohne ausgeführte Tests heißt jetzt ausdrücklich
„Gesamtcheck unvollständig“. Ein registrierter Callback oder beobachteter
Funktionsaufruf ersetzt weiterhin keinen Verhaltenstest.

Geprüft: 72 gezielte Python-Tests und acht Untertests bestanden, darunter zehn
neue Regressionen für Speicherwerte, einzelne Datenbankabbilder, Inventar,
Prüfreihenfolge, Ressourcenabbruch, historische Stichproben, dynamische
Callbacks, Cache-Misses und die Ergebnisanzeige. Drei PostgreSQL-TLS-Prüfungen
bestätigten den Cog-/API-Start sowie Ticketzugriff und unveränderte Revisionen
nach dem schreibgeschützten Audit; Abbildabrufe erfolgten einzeln. Ein Probelauf
unter Python 3.11.17 mit produktiven Python-Abhängigkeiten und vollständig
blockiertem gemeinsamem App-Executor bestand die vier priorisierten Dateien
sowie die neue Audit-Datei. Der JSON-Anhang wurde nach 25,72 Sekunden an die
simulierte Zustellung übergeben; die größte gemessene Loop-Lücke betrug
0,139 Sekunden. Produktive Discord-/Datenbankabfragen waren in diesem Probelauf
ersetzt. Eine erfolgreiche Vollprüfung sämtlicher Bot-Funktionen wird damit
nicht behauptet.

## Schnellcheck auf dem CloudTIX-Testserver

Der Serverinhaber startet den Schnellcheck mit `>test-server` auf dem
Testserver `1577417570686992404`. Der Bot meldet Gateway-Latenz,
geladene Module, PostgreSQL-Bereitschaft, Lavalink-Status und einen
vorhandenen Sprachkanal, in dem er sehen, verbinden und sprechen darf.
Der Check verbindet sich mit keinem Sprachkanal. Für einen Hörtest
im vorgeschlagenen Sprachkanal die normale Musikwiedergabe starten.

## `>test-all`

Der Befehl ist für die Schnittmenge aus `OWNER_IDS` und
`SELF_TEST_OWNER_IDS` freigegeben. Schreibe genau
`>test-all` in einen Kanal oder eine DM mit dem zuständigen Bot. Der Trigger
funktioniert auch bei abweichendem Serverpräfix. Es läuft höchstens ein
Check je Bot-Prozess; direkt danach gilt eine kurze Wiederholsperre.

Jede entdeckte Datei bekommt ihr eigenes Zeitlimit. Der Bot zeigt Anzahl und
Laufzeit der bearbeiteten Dateien und danach getrennte Ergebnisse für Tests,
Datenbank und Server-Panels. Die Components-v2-Auswertung enthält den Dateianhang `cloudtix-test-all.json`; sehr große Berichte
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

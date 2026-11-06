# Kurze Gespräche mit persönlichem Kontext

Im Server-Dashboard unter KI-Chat stehen Neutral, Freundlich, Locker, Bayerisch,
Österreichisch, Schweizerdeutsch, Berlinerisch und ein eigener Stil zur Wahl.
Dialekte sind lesbare Textstile, keine Sprachausgabe. Sie gelten für deutsche
Antworten; eine englische Frage erhält weiterhin eine englische Antwort.

Kurze Antworten sind Standard: bevorzugt 1–3 Sätze und 15–45 Wörter. Eine
Ausgabebegrenzung hält auch zu lange Modellantworten unter 60 Wörtern bzw.
600 Zeichen. Die Option „Etwas ausführlicher“ erlaubt bis 110 Wörter bzw.
1.100 Zeichen. Vor dem Kürzen wird die gesamte Ausgabe auf ausgeschlossene
Inhalte geprüft. Bestehende Server wechseln einmalig auf Kurz; danach bleibt
eine bewusste Auswahl erhalten.

Die aktuelle Nachricht bestimmt die Antwortsprache. Bei einem mehrdeutigen
kurzen Anschluss werden frühere eigene Nachrichten herangezogen, anschließend
die Serversprache. Eine ausdrückliche Übersetzungs-/Sprachbitte ist im Prompt
vorrangig. Die bestehende langdetect-Abhängigkeit nutzt eine eigene deterministische
Factory, ohne globale Einstellungen oder zusätzliche externe Dienste.

Für „Was habe ich heute gemacht?“ liest Claudex jüngere eigene Nachrichten
wieder aus dem begrenzten Chatkontext. Es entsteht kein dauerhaftes Wissensprofil.
Je Kombination aus Server-ID, Kanal-ID und Nutzer-ID werden bis zu 40 erfolgreich
zugestellte Gesprächspaare vorgehalten. Für eine Anfrage werden die eingestellte
Anzahl jüngster Gesprächspaare und passende ältere Nutzernachrichten mit einem
Gesamtbudget von 12.000 Zeichen ausgewählt. Fremde Nutzer, Kanäle und Server
werden nicht gelesen. Es gibt keinen Scan der übrigen Discord-Kanäle.

Jede Nachricht wird nach 24 Stunden vom Kontext ausgeschlossen, unabhängig von
weiterer Aktivität. Beim nächsten Zugriff wird sie gelöscht. Die bestehende
Wartung entfernt abgelaufene Texte zusätzlich spätestens im nächsten Fünf-Minuten-
Durchlauf, auch wenn niemand erneut schreibt und auch bei deaktiviertem Chat.
Ein Kanalwechsel löscht den Kontext des bisherigen KI-Kanals. Die ursprünglichen
Discord-Nachrichten werden nicht gelöscht. Die separate Server-Wissenssammlung
ist hiervon unabhängig.

„Aktuelle Gesprächspaare pro Person“ auf 0 deaktiviert den Kontext und löscht
vorhandene Texte im gewählten Kanal. /chat-clear löscht den eigenen Kontext
sofort für diesen Server. Eine Versionssperre verhindert, dass eine laufende
Antwort mit altem Kontext ihn anschließend wiederherstellt. Wird vor dem Versand
gelöscht, verfällt diese Antwort ohne Creditverbrauch. Neue Gespräche sind möglich.

Premium-Bedingung, Credits, FIFO bis einschließlich Discord-Zustellung,
Sicherheitsgrenzen und der bestehende Ticket-KI-Zugang bleiben erhalten.
Neue Variablen sind nicht notwendig. Der Hauptbot benötigt die neue Startdatei;
der Musikserver benötigt keine Änderung. Ein älterer Bot zeigt im neuen
Dashboard einen Updatehinweis und bietet nur seine bisherigen Stile an.

# Claudex KI — Premium-Chat

Im Server-Dashboard unter KI-Chat einen Textkanal wählen, den Gesprächsstil und die Verlaufslänge einstellen und speichern. Nur tatsächliches aktives **Server-Premium** schaltet Claudex frei; persönliche Premium-Konten, Tester und Owner-IDs ersetzen das nicht. Ein bisheriger KI-Kanal wird beim Update nicht automatisch aktiviert: Die neue Regel zur Kanal-Löschung muss zunächst ausdrücklich bestätigt werden.

## Slowmode und Kanal-Löschung

Claudex setzt mindestens fünf Sekunden Slowmode. Änderungen unter fünf Sekunden werden wiederhergestellt. Beim fünften solchen Wechsel in einem rollierenden 60-Sekunden-Fenster deaktiviert Claudex den KI-Chat **vor** dem Löschversuch und löscht ausschließlich den zuvor ausgewählten Kanal. Der Serverinhaber erhält eine Nachricht in der Server-Sprache (Deutsch/Englisch). Bei fehlenden Discord-Rechten bleibt der Chat deaktiviert. Geschlossene DMs verhindern die Zustellung; der Bot versucht die Benachrichtigung später erneut. Eine erneute Einrichtung benötigt eine neue Bestätigung.

## Nutzung und Credits

Jeder Premium-Server bekommt **400 Antworten pro UTC-Tag und 12.000 pro UTC-Monat**. Eine zugestellte normale Antwort bzw. Claudex-Identitätsantwort kostet einen Credit. Fehler und Richtlinien-Ablehnungen kosten nichts. Reservierungen verhindern, dass parallele Zugriffe das Limit überschreiten; nach einem abgebrochenen Prozess werden sie nach zehn Minuten freigegeben. Eine einzige FIFO-Warteschlange umfasst KI-Anfrage und Discord-Zustellung. Höchstens acht Nachrichten warten; weitere erhalten eine begrenzte Auslastungsmeldung und kosten keine Credits.

Zusatzcredits im Dialog beantragen: Bedarf, Feedback und gewünschte Anzahl angeben. Pro Server eine offene Anfrage und höchstens eine Einreichung innerhalb von 24 Stunden. Unter **Admin → Premium & Produkte → Claudex KI** entscheiden globale Premium-Verwalter. Die bewilligte Anzahl erhöht das Monatskontingent und die Tagesgrenze; sie gilt bis zum Ende des aktuellen UTC-Monats. Eine Entscheidung ist transaktional und kann nicht doppelt gutgeschrieben werden.

## Wissen und Datenschutz

Fünf Quellen, insgesamt 60.000 Zeichen; pro Quelle maximal 256 KiB und 20.000 Zeichen. Unterstützt werden öffentliche HTTPS-Textwebseiten sowie UTF-8 TXT/MD/CSV und einfache PDFs bis 20 Seiten. Jeder Redirect und jede DNS-Auflösung wird gegen interne/ungültige Adressen geprüft; Scripts, Bilder und ausführbare Inhalte werden nicht übernommen. PDFs werden getrennt mit Speicher-, Zeit- und Seitenbegrenzung extrahiert. Weder Webseite noch Datei wird ausgeführt.

Gesprächsverläufe sind nach Server, Nutzer und Kanal getrennt und höchstens sieben Tage verwendbar. Mit Verlaufslänge null wird nichts Neues gespeichert. `/chat-clear` löscht den eigenen Verlauf. Datenschutzexport und Löschablauf erfassen Claudex-Verläufe, Anfragen und persönliche Verknüpfungen. Für die Antwort werden Gespräch und relevante Textauszüge an den bereits eingerichteten KI-Anbieter übertragen; der KI stehen keine Repository-, Dateisystem- oder Secret-Werkzeuge zur Verfügung. Die öffentlich verwendete Identität lautet Claudex KI. Textfilter und Systemregeln begrenzen die Ausgabe; keine Medien-, Datei- oder Codegenerierung wird angeboten.

## Ausrollen

Dashboard und Hauptbot müssen denselben neuen Quellstand verwenden. Der Infynix-Starter ist versionsgebunden: Ein Neustart mit einer alten eingebetteten `start.py` lädt diesen Commit nicht automatisch. Die zusammen mit diesem Update erzeugte `start.py` ersetzt die bisherige Startdatei. Bestehende Secret-, Zertifikats-, Daten- und native Laufzeitdateien bleiben erhalten. Das Paket kann ohne weitere GitHub-Zugangsdaten aktualisieren. Claudex verwendet ausschließlich den vorhandenen Ticket-KI-Secret `GROQ_TICKET_AI_KEY`. Es werden keine separaten `GROQ_API_KEY`-/`GOOGLE_API_KEY`-Variablen für Claudex benötigt; sie werden auch nicht als Fallback verwendet. Die Bereitschaftsanzeige nutzt dieselbe Schlüsselprüfung wie die Ticket-KI. Ist dieser nicht eingerichtet, meldet das Dashboard den fehlenden Betriebszustand, ohne Schlüsselwerte anzuzeigen.

## Tatsächliche Prüfungen

Die Tests verwenden lokale temporäre SQLite-Dateien und synthetische Discord-/KI-Objekte. Es wurden dabei keine realen Kanäle gelöscht und keine produktiven DMs oder KI-Anfragen versendet. Die Desktop-Vergleiche zeigen echte Komponenten aus dem vorherigen und neuen Quellstand in einer isolierten Vorschau mit identischen Testdaten, 1440 × 1000 Pixel, Deutsch. Der neue Admin-Tab existierte vorher nicht; deshalb zeigt sein Vorher-Bild die damalige Admin-Übersicht. Prüfungsergebnisse und Bilder liegen im zugehörigen Review-Ordner. Ein erfolgreicher Build ersetzt keinen Live-Test nach Aktualisierung des Hauptbots.

## KI-Test und eindeutige Diagnosen

Unter **Admin → Premium & Produkte → Claudex KI** steht „KI testen“. Der Test sendet eine feste harmlose Begrüßungsfrage über denselben Ticket-KI-Zugang, dieselben Modelle und dieselbe Systemrichtlinie wie der Chat. Er überspringt die lokale Identitätsantwort, verwendet tatsächlich den Anbieter und kostet keine Server-Credits. Eine Anbieteranfrage findet statt; der Test ist alle 15 Sekunden möglich und prüft den KI-Zugang, nicht Discord-Kanalrechte oder die Server-Premium-Einrichtung.

Claudex verwendet jetzt die gemeinsame Ticket-KI-Anfragelogik einschließlich Modellausweichung und Reasoning-Budget. Die separate Einstellung AI_CHAT_MODEL wird dafür nicht mehr verwendet; die bestehende Ticket-KI-Modellkonfiguration gilt. Die System-, Nutzer- und Assistentenrollen bleiben erhalten. Ein einzelner Claudex-Aufruf ist insgesamt auf 20 Sekunden begrenzt; Anbieter-Ratenlimits werden direkt angezeigt, statt im Hintergrund lange weiterzuwarten. Das bisherige Retry-Verhalten der Ticket-KI bleibt für deren normale Aufrufe bestehen.

Der Admin-Test unterscheidet fehlenden/falsch formatierten/abgelehnten Ticket-Schlüssel, verweigerten Zugriff, Anbieter-Ratenlimit und Kontingent, nicht verfügbare Modelle, zu großen Kontext, Verbindungs-, Zertifikats- und Zeitfehler sowie leere/ungültige Antworten. Angezeigt werden Fehlercode, HTTP-Status soweit vorhanden, Wartezeit, Dauer und ein konkreter nächster Schritt. Keine Rohantworten des Fehlerendpunkts, Prompts oder Secret-Werte werden angezeigt. Auch Discord nennt einen passenden öffentlichen Fehlercode; fehlgeschlagene Antworten werden weiter nicht berechnet.

Die zehn letzten Fehler aus Discord und Tests sind im Admin-Tab sichtbar. Es werden ausschließlich Code, HTTP-Status, optionale Wartezeit, Zeitpunkt, zufällige Referenz und Server-ID gespeichert, höchstens 200 Einträge und drei Tage. Gesprächsinhalte, Provider-Fehlertexte, Nutzer-IDs und Secrets werden nicht in den Diagnoseverlauf übernommen. Der Test setzt globales premium.manage voraus; Serverzugang allein reicht nicht.

Die neue Oberfläche benötigt das neue Hauptbot-Paket. Wenn der Hauptbot noch den alten Quellstand verwendet, nennt die Oberfläche dies ausdrücklich und fordert dessen Aktualisierung, statt nur „Not Found“ anzuzeigen.

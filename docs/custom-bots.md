# Custom Bot

## Einrichten

1. Im Hauptbot-Service einen dauerhaften `DASHBOARD_API_KEY` setzen.
   Optional einen separaten `CUSTOM_BOT_ENCRYPTION_KEY` mit mindestens 32
   zufälligen Zeichen setzen. Sonst wird `OAUTH_TOKEN_SECRET`, danach der
   Dashboard-API-Schlüssel verwendet. Der Schlüssel muss bei Deploys erhalten
   bleiben. Bestehendes `DATA_DIR` mit persistentem Volume weiterverwenden.
2. Admin-Dashboard → **Bot & Automationen → Custom Bot** öffnen. Gemeinsam
   Discord-Nutzer-ID und Server-ID freischalten. Der Hauptbot muss auf diesem
   Server bleiben. Ein Server hat genau einen freigeschalteten Nutzer.
3. Der freigeschaltete Nutzer findet **Custom Bot** ganz oben in der
   Server-Sidebar. Zum Verbinden und Entfernen benötigt er weiterhin die
   Discord-Berechtigung „Server verwalten“.
4. Im Nutzer-Tab durch die fünf Schritte gehen:
   - **Anwendung:** Discord Developer Portal öffnen, „New Application“ wählen,
     Name/Avatar gestalten und die Application ID unter „General Information“
     kopieren.
   - **Verbinden:** Application ID eingeben, unter „Bot“ die drei Privileged
     Gateway Intents Presence, Server Members und Message Content aktivieren.
     Falls Discord dafür eine Freigabe verlangt, diese zuerst einholen.
     Über den erstellten Link mit `bot`, `applications.commands` und
     Administrator einladen. Bot-Rolle über die verwalteten Rollen setzen.
   - **Bot-Token:** Unter „Bot → Reset Token“ kopieren, ohne `Bot ` eingeben
     und „Weiter · Bot installieren“ wählen.
   - **Installation:** Haken und Ladeindikatoren zeigen die tatsächlichen,
     persistent gespeicherten Startphasen. Keine Terminal-/CMD-Ausgaben.
     Nach bestätigter Betriebsbereitschaft wird „Weiter“ freigegeben.
   - **Fertig:** „Einrichtung beginnen“ öffnet die Serverübersicht mit einem
     vollständigen Seitenaufruf, damit alle Dashboard-Daten neu geladen werden.

Die Seite ist deutsch/englisch, mobil nutzbar und verwendet leicht transparente
Karten ohne Glow. Bei einem späteren Aufruf wird eine bestehende Verbindung
erkannt; die Token-Eingabe muss nicht wiederholt werden. Die erste Emoji-
Synchronisierung kann einige Minuten dauern. Bei Discord-Limits werden
fehlende Emojis später im Hintergrund nachgeladen. Ein Haken bestätigt den
abgeschlossenen Startschritt, nicht den Upload jedes einzelnen Emojis.

Application ID und Token müssen zur selben Bot-Anwendung gehören. Der Server
und die wirksamen Administratorrechte werden vor dem Speichern über Discord
geprüft. Der Hauptbot-Token und bereits einem anderen Server
zugeordnete Bot-Anwendungen werden abgelehnt. Ein bestehender Token wird
nicht überschrieben; zum Wechseln zuerst entfernen.

## Railway: Schlüssel wird nicht erkannt

Die Diagnose kommt vom **laufenden Hauptbot-Service**, nicht vom Browser oder
dem Dashboard-Service. Dort die Variable exakt `CUSTOM_BOT_ENCRYPTION_KEY`
nennen und nach einer Änderung diesen Service neu deployen. Einen zufälligen
Wert beispielsweise lokal mit `openssl rand -hex 32` erzeugen; die Ausgabe
eintragen, nicht den Befehl. Kurz eingetippte Zahlen genügen nicht.

Das Dashboard unterscheidet jetzt einen fehlenden `DASHBOARD_API_KEY` und
einen vorhandenen, aber zu kurzen Verschlüsselungsschlüssel. Es nennt die
betroffene Variable, zeigt aber niemals ihren Wert. Ein nichtleerer zu kurzer
dedizierter Schlüssel überschattet absichtlich weiterhin die Fallbacks:
CloudTIX wechselt nicht unbemerkt die Verschlüsselungsidentität. Leere oder
nur aus Leerzeichen bestehende Werte überspringen dagegen korrekt zum
nächsten Fallback. Für gültige vorhandene Schlüssel bleibt die Ableitung
unverändert; bereits gespeicherte Tokens müssen nicht neu verschlüsselt werden.
Einen bestehenden Schlüssel mit gespeicherten Tokens nicht einfach ersetzen.

## Betrieb und Einstellungen

Pro freigeschaltetem Server startet der Hauptbot einen eigenen Python-Prozess
mit demselben Bot-Code und den Server-Funktionen. Das benötigt entsprechend
zusätzlichen Arbeitsspeicher und CPU. Das Hosting muss das Starten von
Unterprozessen und lokale Unix-Sockets erlauben; das vorhandene Linux-Docker-
Deployment unterstützt diese Architektur. Es entsteht kein separater
Discord-Server: die Freigabe bezieht sich auf die angegebene Server-ID.

Den Hauptbot weiterhin mit einer Replik betreiben. Eine Prozesssperre auf
dem gemeinsamen Volume verhindert zwei gleichzeitige Custom-Bot-Supervisoren
während eines Neustarts. Der Nachfolger wartet auf die Freigabe der Sperre;
die Server-API kann während dieses kurzen Übergangs 503 zurückgeben.
Eine Laufzeitkennung sperrt alte Worker auch bei einem Neustart im selben
Prozess und beendet überholte Worker unabhängig vom Discord-Token.

Alle Einstellungen bleiben nach Server-ID in den bisherigen Datenbanken.
Die normalen Dashboard-Tabs werden weiter genutzt. Server-API-Aufrufe werden
vom Hauptprozess über einen privaten Unix-Socket an den zuständigen Bot
weitergereicht. Der Worker stellt keine eigene öffentliche API bereit.
Whitelist und normales Dashboard-Zugriffsrecht werden unabhängig geprüft;
die Whitelist erteilt keine globalen Admin-, Premium- oder Modulrechte.

Der eigene Bot behält seinen Discord-Namen, Avatar und seine Application Icon.
Die aktiven gebündelten CloudTIX-Emojis werden automatisch in seine Anwendung
hochgeladen und im Code verwendet. Jeder Worker hat einen eigenen Emoji-Cache.
Discord-Limits oder fehlgeschlagene Uploads werden durch den vorhandenen
Emoji-Abgleich später erneut bearbeitet; vorübergehend gelten die Fallbacks.
Der Worker verändert keine Emoji-Konstanten im gemeinsamen Quellcode und
führt keine historische Emoji-Löschaktion in der Kunden-Anwendung aus.

Globale Administration, Abrechnung, Datenschutz-Worker und öffentliche
Gesamtstatistiken bleiben im Hauptprozess. **Discord-Anmeldung und User Pull
bleiben bei der zentralen OAuth-Anwendung und ihrem Hauptbot.** Discord bindet
`guilds.join`-Freigaben an die ausstellende Anwendung; der Token eines anderen
Bots kann diese Freigaben nicht übernehmen. Bestehende Owner-Prüfungen,
Bestätigungscodes und autorisierte Freigaben bleiben dabei bestehen. Eine
eigene OAuth-Anwendung würde zusätzlich Client-ID, Client-Secret und separate
Nutzer-Autorisierungen benötigen; diese werden hier nicht abgefragt.

## Neustart, Entfernen und Ausfall

Gespeicherte Verbindungen starten nach Deploys automatisch. Nur der aktuell
zuständige Bot bearbeitet Server-Ereignisse und normale Server-Aktionen.
Leases, Prozessüberwachung und Schutz vor veralteten HTTP-Schreibaktionen
begrenzen Überschneidungen beim Wechsel. Abgelaufene Timer, Gewinnspiele,
Ticket-Erinnerungen und Verifizierungsprüfungen anderer Zuständigkeiten werden
nicht vom falschen Prozess abgeschlossen oder als „Server verlassen“ gelöscht.
Die verbleibenden JSON-Einstellungen für Counting und Ignore werden mit
Prozesssperren und atomaren Schreibvorgängen gespeichert.

**Token entfernen & Hauptbot nutzen** löscht den aktiv gespeicherten Token,
beendet den Worker und schaltet auf den Hauptbot zurück. Die Admin-Freigabe
kann unabhängig davon vollständig widerrufen werden. Bei nicht erreichbarem
Worker, fehlgeschlagenem Login oder ungültigem Token übernimmt der Hauptbot;
ein automatischer Neustartversuch erfolgt mit mindestens fünf Minuten Abstand
nach einem Fehler. Die Statusanzeige zeigt die Verbindung und Panel-Probleme.
Entfernt jemand den Hauptbot vom Server, wird der Custom Bot angehalten.

### Startüberwachung und Fehlerbehebung

Die ersten nicht erreichbaren Statusabfragen brechen einen noch startenden
Worker nicht mehr nach drei Versuchen ab. Vor API-Bereitschaft gelten die
Startgrenzen: maximal 180 Sekunden ohne gemeldeten Phasen-/Panel-Fortschritt
und höchstens zehn Minuten insgesamt. Nach bestätigter Betriebsbereitschaft
werden wiederholte Verbindungsfehler weiterhin zeitnah erkannt. Der erste
Emoji-Abgleich eines Custom Bots hat ein kurzes Budget von 20 Sekunden;
einzelne laufende HTTP-Anfragen können noch bis zu ihrem Request-Limit dauern.
Die übrigen Uploads werden nach dem Login im Hintergrund fortgesetzt.

Panel-Übernahmen erhalten pro Durchlauf höchstens 90 Sekunden, damit große
Nachrichtenbestände oder Discord-Limits den Gateway-Start beziehungsweise
Rückwechsel nicht endlos blockieren. Bereits gespeicherte Umzüge bleiben im
Journal erhalten. Wird die Frist erreicht, zeigt das Dashboard eine unvollständige
Übernahme an; betroffene Panels lassen sich im jeweiligen Dashboard-Tab neu
senden. Fallback-Caches erhalten insgesamt 30 Sekunden. Ihre Fehler machen
einen bereits erfolgten Rückwechsel zum Hauptbot nicht nachträglich ungültig.

Ein eigener Worker-Einstieg erfasst auch Fehler während Import und Discord-
Login. Fehlende Privileged Intents, ungültige Tokens, Discord-Rate-Limits,
fehlgeschlagene Funktionsinitialisierung, Start-Timeouts und Verschlüsselungs-
beziehungsweise Hosting-Probleme werden mit festen Fehlercodes dargestellt.
Die Seite zeigt dazu konkrete deutsche/englische Hilfetexte und den nächsten
automatischen Versuch. **Erneut starten** verwendet den gespeicherten Token
für einen neuen Startversuch. Die Freigabe und „Server verwalten“ werden
erneut geprüft. Von Discord angeforderte Wartezeiten dürfen damit nicht
umgangen werden. Nach dem Entfernen/Neuverknüpfen bleibt kein alter
Wiederholungs-Timer zurück.

Der Worker gibt keine rohen Tracebacks oder Terminal-Ausgaben an das Dashboard
weiter. Der Supervisor protokolliert nur Fehlercode, Exception-Klasse und
Code-Datei/Zeile ohne Exception-Nachricht, Quelltext, lokale Variablen oder
Zugangsdaten. Die internen Ursprungsangaben erscheinen nicht in der öffentlichen
Statusantwort. Browser-Statusabfragen und Aktionen haben eigene Zeitlimits;
nach verlorenen Verbindungs-/Entfernungsantworten wird der gespeicherte
Serverstand erneut gelesen, bevor ein Fehler angezeigt wird.

Die Custom-Bot-Routen verwenden nun die vorhandene Audit-Funktion
`feature_audit.log_action`. Der vorherige Aufruf der nicht existierenden
Funktion `record` konnte nach erfolgreichem Speichern oder Entfernen einen
HTTP-500-Fehler verursachen.

## Bestehende Nachrichten

Discord erlaubt keinen Absenderwechsel einer Nachricht. Erreichbare,
gespeicherte Bedienpanels sowie Teamlisten und Sticky-Anzeigen werden deshalb
unter dem neuen Bot neu gesendet. Anwendungs-Emojis werden auf seine IDs
umgestellt. Eigene Discord-Anhänge bis insgesamt 25 MiB werden erneut
hochgeladen. Komponenten-IDs und Konfiguration bleiben erhalten; explizite
Nachrichtenverweise werden aktualisiert. Erst danach wird die alte Nachricht
entfernt. Ein Journal erlaubt das Fortsetzen unterbrochener Übernahmen.

Nicht übertragbar sind private/ephemere Nachrichten, gelöschte Nachrichten,
fremde Absender oder nicht gespeicherte vorübergehende Ansichten. Historische
Nachrichten werden nicht pauschal neu versendet. Fehlende Kanal-/Löschrechte,
nicht mehr abrufbare Anhänge oder Discord-Limits können einzelne Übernahmen
verhindern. Die Statusanzeige nennt die Anzahl. In diesem Fall die Rechte
korrigieren und das betreffende Panel über seinen Dashboard-Tab neu senden.
Durch neue Nachricht-IDs und neue Versandzeitpunkte ändern sich Permalinks
und die Position im Kanal; bestehende Reaktionen lassen sich nicht auf einen
anderen Absender kopieren. Reaktionsrollen-Zuordnungen werden soweit vorhanden
über die expliziten Nachrichten-ID-Spalten mitgeführt.

## Zugangsdaten und Sicherungen

Tokens werden mit Fernet authentifiziert verschlüsselt in
`db/custom_bots.db` gespeichert. Sie erscheinen weder in API-Antworten noch im
Admin-Tab, persönlichen Datenexporten oder im Commit. Übergabe an Worker erfolgt
über eine private Pipe; der Token steht nicht in Prozessargumenten. Das
Passwortfeld wird nach Absenden geleert und nicht im Browser-Speicher abgelegt.
Worker-Ausgaben werden nicht in öffentliche Dashboard-/Bot-Logs übernommen.

Portable Server-/Template-Exporte enthalten keine Hosting-Freigaben,
Credentials, Laufzeitzuordnungen oder Übernahme-Journale. Vollständige interne
Datenbanksicherungen enthalten die verschlüsselten Credentials; deren
Wiederherstellung benötigt denselben extern gespeicherten Schlüssel.
Verschlüsselte alte Sicherungskopien verschwinden mit der jeweiligen
Sicherungsaufbewahrung. Schlüsselwechsel erfordern eine Migration oder die
erneute Eingabe der betroffenen Tokens. Persönliche Datenlöschung entfernt
die eigene Freigabe und den aktiv gespeicherten Token; der Supervisor beendet
den Worker und stellt den Hauptbot wieder her.

## Entwicklungsstand dieser Änderung

Syntax-, gezielte statische Python-Prüfung und TypeScript-Prüfung werden vor
dem Commit protokolliert. Es wurden keine automatischen Tests hinzugefügt
oder ausgeführt. Ein echter Discord-Login, Emoji-Upload, Panel-Wechsel und
Live-Failover müssen mit einer freigeschalteten Anwendung und den
Produktionsberechtigungen beobachtet werden; diese Live-Prüfung wurde in der
Entwicklungsumgebung nicht durchgeführt.

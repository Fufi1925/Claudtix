# Owner-Befehle und privater Voice-Zugriff

Die IDs in `OWNER_IDS` dürfen die Bot-Befehle unabhängig von ihren eigenen
Discord-Rollen und Kanalrechten ausführen. Das gilt für die Benutzerprüfungen
der Prefix-, Hybrid- und Slash-Befehle sowie zusätzliche Rollenprüfungen in den
Moderationsbefehlen. `ADMIN_IDS`, Discord-Anwendungsinhaber und Serverinhaber
erhalten dadurch keine neue Bot-Owner-Berechtigung.

Discord prüft weiterhin die tatsächlichen Rechte und die Rollenhöhe des Bots.
Die Änderung gibt dem Bot keine zusätzlichen Discord-Rechte. Bestätigungen,
Argumentprüfung, Zustandsprüfungen und gesondert konfigurierte globale
Owner-Ausnahmen bleiben bestehen. Discord kann Slash-Befehle außerdem durch
serverseitige Integrationsrechte ausblenden; in diesem Fall den Prefix benutzen.

## `voice-all-unlock`

Auf einem Server den dort eingestellten Prefix voranstellen, beispielsweise:

```text
>voice-all-unlock
```

Nur eine ID aus `OWNER_IDS` kann diesen privaten Befehl ausführen. Er erlaubt
**ausschließlich dem Aufrufenden** in den vorhandenen Voice- und Stage-Kanälen
Kanalansicht, Verbinden, Sprechen, Sprachaktivierung, Soundboard und externe
Sounds; auf Stages kommt Wortmeldung hinzu. Bestehende andere Overwrites bleiben
erhalten. Der Bot benötigt selbst die Rechte zum Bearbeiten der Kanalrechte.
Die Sprecherfreigabe durch einen Stage-Moderator und Discord-Timeouts bleiben
Discord-Funktionen und werden nicht umgangen.

Nach vollständigem Erfolg setzt der Bot nur eine ✅-Reaktion auf die Nachricht.
Andere Nutzer erhalten keinerlei Bot-Antwort oder Reaktion; zusätzliche
Nachrichten-Listener werden für diesen privaten Aufruf ebenfalls unterdrückt.
Bei einem Discord-Fehler gibt es keinen irreführenden Erfolgshaken. Bereits
gesetzte Overwrites bleiben erhalten; ein erneuter Aufruf kann die restlichen
Kanäle bearbeiten. Nachträgliche Nachrichtenänderungen führen den Befehl nicht
aus. Neu angelegte Kanäle erfordern einen neuen Aufruf.

## Vorhandenen Infynix-Hauptbot aktualisieren

Bei einer Installation mit eingebettetem Quellupdate reicht ein Neustart mit
der alten `start.py` nicht aus. Die für diesen Stand erzeugte neue `start.py`
ersetzt die vorhandene `/home/container/start.py`; `MAIN_FILE=start.py` bleibt.
Danach den Hauptbot neu starten. Der Starter enthält das geprüfte Quellupdate
und benötigt keinen separaten ZIP-Upload. Sicherheitsvariablen, private
TLS-Dateien, Datenbanken und vorhandene Nutzerkonfiguration bleiben erhalten.
Eine bereits eingerichtete private Sicherheitskonfiguration unter
`.security-start/active.json` wird auch mit dem allgemeinen Update-Starter
wieder geladen. Dafür werden keine neuen Schlüssel erzeugt und bestehende
Schlüssel nicht rotiert. Die Schlüssel werden vor der Pflichtvariablenprüfung,
aber erst nach erfolgreichem Quellupdate und erfolgreicher Abhängigkeitsprüfung
in den Prozess übernommen.
Falls keine solche Konfiguration existiert, gelten weiterhin die bestehenden
Pflichtvariablen; der Starter erfindet keinen Ersatzschlüssel.
Unbekannt veränderte Quellen werden vor dem Schreiben abgewiesen und bekannte
Originalquellen vorher unter `.cpu-source-backups` gesichert.

Der unabhängige Statusbot und dessen Startdatei werden nicht ersetzt.

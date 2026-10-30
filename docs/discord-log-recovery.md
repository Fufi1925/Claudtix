# Discord- und Einrichtungsfehler aus dem Startlog

## Supportkarten: HTTP 403, Discord-Code 400001

Discord beschreibt `400001` als **Access to file uploads has been limited for this
guild**. Quelle: [Discord API – JSON Error Codes](https://github.com/discord/discord-api-docs/blob/main/developers/topics/opcodes-and-status-codes.mdx).
Das ist eine Upload-Einschränkung des Servers, kein Beleg für fehlende
Administrator- oder Kanalrechte.

Der gemeinsame Discord-Transport verwendet bei dieser konkreten Ablehnung für
das mitgelieferte `support-footer.gif` die bereits öffentlich bereitgestellte
animierte HTTPS-Datei. Die Nachricht bleibt dieselbe vollständige Karte mit
denselben Buttons, erlaubten Erwähnungen und derselben Nonce. Bearbeitungen
bleiben Bearbeitungen derselben Nachrichten-ID. Eine beobachtete Einschränkung
wird zehn Minuten berücksichtigt; danach können Uploads wieder versucht werden.

Der Ersatz gilt ausschließlich für die bekannte lokale CloudTIX-Bannerdatei.
Andere Dateien werden weder entfernt noch extern veröffentlicht. Andere
Discord-Fehler, etwa fehlender Zugriff oder fremde Nachrichtenbesitzer, werden
nicht als erfolgreiche Zustellung behandelt. Die Animation bleibt erhalten;
es wird kein Standbild eingesetzt. Vorhandene Ansagen im Warteraum laufen über
FFmpeg und benötigen keinen Lavalink-Server.

## HTTP 429 bei Nachrichtenbearbeitungen

Alle über den Bot-HTTP-Transport laufenden Kanalnachrichten-Bearbeitungen teilen
dieselbe kanalbezogene Begrenzung. Bereits vorhandene äußere Begrenzungen
verschachteln sich ohne zusätzlichen Lock oder Deadlock. Ein neuer Task darf
den Lock seines Erstellers nicht übernehmen. Auch nach einer langen HTTP-Wartezeit
bleibt ein Abstand zum nächsten Versuch bestehen. Neue Nachrichten und
Interaktionsbestätigungen warten nicht hinter dieser Hintergrund-PATCH-Schranke.

Die Verarbeitung bleibt asynchron. Discord.py berücksichtigt weiterhin die von
Discord gelieferten Wartezeiten. Andere Programme, Instanzen und geänderte
Discord-Grenzen können weiterhin 429 verursachen; die Änderung verspricht keine
Abschaffung externer Limits.

## Schichtpanel: HTTP 404, Code 10008

Die gespeicherte Nachricht existiert nicht mehr. Ihr Verweis wird nur dann als
fehlend markiert, wenn Server, Kanal und Nachrichten-ID noch übereinstimmen.
Ein verspätetes Löschereignis kann ein neu veröffentlichtes Panel nicht
ungültig machen. Kanalwahl, Einstellungen, Schichten und Protokolle bleiben
erhalten. Der fehlende Verweis führt auch nach Neustart nicht zu weiteren
automatischen Abrufen. Ein neues Panel wird über die vorhandene ausdrückliche
Veröffentlichung erstellt, statt eine möglicherweise beabsichtigte Löschung
automatisch rückgängig zu machen.

## Zwei Einrichtungsprobleme, die keine zufällige Ersatzwahl erlauben

- **Teamliste:** Für Server `1555236814661623899` muss im Teamlisten-Dashboard
  ein vorhandener Textkanal gewählt und gespeichert werden. Der Bot wählt keinen
  beliebigen anderen Kanal für möglicherweise interne Teaminformationen aus.
- **Musik:** Die protokollierte Lavalink-Konfiguration ist ungültig oder
  unvollständig. `LAVALINK_HOST` benötigt einen eigenen, zulässigen TLS-Endpunkt;
  `LAVALINK_PASSWORD` ein privates, unvorhersagbares Passwort mit mindestens
  16 Zeichen. Es gibt keinen automatischen Rückfall auf öffentliche Knoten oder
  bekannte öffentliche Passwörter. Zugangswerte gehören in die Hosting-Secrets,
  nicht in Chatlogs. Das hat keine Auswirkung auf die nativen Warteraum-Ansagen.

Die persönliche Infynix-Startdatei enthält das geprüfte Quellupdate. Wie bisher
ersetzt sie `/home/container/start.py`; danach den Bot neu starten. Bestehende
Schlüssel, das bestehende TLS-Zertifikat, Konfiguration und Nutzerdaten bleiben
erhalten. Ihre lokale Erstellung und Tests sind kein Nachweis einer direkten
Remote-Installation oder einer echten Discord-Zustellung.

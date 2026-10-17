# Support-Warteraum

Der Tab **Support-Warteraum** richtet einen normalen Discord-Sprachkanal als
Empfang ein. Öffnungszeiten, beide Standardspuren und Lautstärke stehen allen
Servern zur Verfügung. Eigene Dateien und Audiolinks benötigen Premium;
Tester- und Owner-Ausnahmen folgen den bestehenden Premium-Rechten.

## Einrichtung

1. Warteraum einschalten und einen Sprachkanal wählen. CloudTIX benötigt dort
   **Kanal ansehen**, **Verbinden** und **Sprechen**.
2. Unter Benachrichtigungen einen privaten Textkanal und eine Team-Rolle wählen.
   Der Bot benötigt dort Kanal ansehen, Nachrichten senden, Dateien anhängen
   und zum Bearbeiten der Fallkarte Nachrichtenverlauf lesen. Eine Rollen-Erwähnung setzt eine
   erwähnbare Rolle oder die passende Discord-Berechtigung voraus.
3. Im Bereich **Öffnungszeiten** eine IANA-Zeitzone wie `Europe/Berlin` und bis
   zu vier Zeitfenster pro Wochentag festlegen. `22:00–02:00` endet am Folgetag;
   `00:00–24:00` öffnet ganztägig. Ohne Fenster ist ein Tag geschlossen.
   Ohne aktivierten Zeitplan ist der Support immer geöffnet. Überlappende
   Fenster gelten gemeinsam; Sommer- und Winterzeit folgen der Zeitzone.
4. Änderungen speichern. Das System übernimmt sie ohne Bot-Neustart. Audioimporte
   und das Zurücksetzen einer Audiospur werden dagegen direkt gespeichert.

Während der Öffnungszeiten läuft die bisherige, unveränderte Wartemusik
(`warteraum.mp3`, rund 85 Sekunden) in voller Länge. Außerhalb der Zeiten läuft
stattdessen eine kurze englische Schließungsansage; es gibt dann keine Team-Pings.
Die Ansage wurde lokal mit der Flite-Stimme `slt` über FFmpeg erzeugt.
`bash tools/build_support_audio.sh` baut die mitgelieferten Audiodateien erneut;
dafür benötigt die lokale FFmpeg-Installation den Flite-Filter.

## Supportfälle und Benachrichtigungen

Unter **Support-Warteraum → Benachrichtigungen** einen **Benachrichtigungskanal**,
die optionale Teamrolle und die Sprache neuer Fallnachrichten (Englisch als
Standard oder Deutsch) festlegen und speichern. Bestehende Kanal-/Rollenwerte
bleiben erhalten. Der Kanal benötigt **Kanal ansehen**, **Nachrichten senden**,
**Nachrichtenverlauf lesen** und **Dateien anhängen**. Ohne Benachrichtigungskanal
bleibt die Voice-/Audiofunktion nutzbar, es entstehen jedoch keine Fallnachrichten.

Während geöffneter Zeiten erhält jeder neue Wartende genau eine schwarze
Components-v2-Karte mit Supportüberschrift, Fall-ID, Erstellungsdatum, Nutzer,
Profilverweis und einer kompakten animierten CloudTIX-Fußzeile. Die vorhandenen
Custom Emojis werden wiederverwendet. Der Aufbau folgt den Referenzbildern;
Discord selbst bestimmt Schriftgröße, Umbruch und Datumsformat.

- **Übernehmen:** Ein Support-Teammitglied betritt zuerst seinen eigenen
  Support-Sprachkanal außerhalb des Warteraums. Der Bot verschiebt den wartenden
  Nutzer dorthin. Derselbe Fall zeigt danach Supporter und Sprachkanal.
- **Schließen:** Der zuständige Supporter oder die Serverleitung beendet den
  Fall. Die Dauer zählt ab Übernahme, nicht ab Beginn der Wartezeit. Schließen
  trennt die Teilnehmer nicht aus dem Sprachkanal.
- **Übertragen:** Der zuständige Supporter oder die Serverleitung wählt ein
  anderes berechtigtes Teammitglied. Dieses muss bereits in einem eigenen
  Support-Sprachkanal sein; der Nutzer wird dorthin verschoben. Die ursprüngliche
  Startzeit und Fall-ID bleiben bestehen.
- **Kommentar hinzufügen:** Das Support-Team kann bis zu 50 Kommentare mit
  jeweils höchstens 500 Zeichen speichern. Die letzten drei stehen in der
  Fallkarte. Kommentieren bleibt nach Abschluss möglich.
- Verlassen des Warteraums vor Übernahme setzt den Fall auf **abgebrochen**.
  Verlassen des übernommenen Supportkanals beendet den Fall automatisch, auch
  beim Wechsel in einen anderen Kanal. Das Deaktivieren des Moduls beendet
  aktive und bricht wartende Fälle ab. Bei Rückkehr in den Warteraum entsteht
  während geöffneter Zeiten ein neuer Fall.
- Niemand kann den eigenen Fall übernehmen, übertragen oder kommentieren.
  Die konfigurierte Supportrolle oder Administrator/Server-verwalten-Rechte
  erlauben Teamaktionen. Rechte, aktueller Status und Sprachkanal werden bei
  jeder endgültigen Aktion erneut geprüft. Gleichzeitige Aktionen laufen pro
  Server nacheinander.

Übernahme, Übertragung, Abschluss, Abbruch, Kommentare und Bewertungen
**bearbeiten dieselbe gespeicherte Fallnachricht**. Die bisherigen zusätzlichen
Ping-/Erinnerungsnachrichten entfallen. Nur die erste neue Fallnachricht darf
die konfigurierte Teamrolle erwähnen. Die frühere Sammelübersicht wird beim
Start einmal in einen Hinweis ohne Übernahmebutton umgewandelt.

Nach Abschluss bekommt der Nutzer eine einzelne Components-v2-DM mit Sternen
1–5 und **Feedback schreiben**. Sie verwendet seine persönliche Bot-Sprache,
standardmäßig Englisch. Neue oder geänderte Sterne und Texte bearbeiten diese
ursprüngliche DM; es wird keine neue Bewertungs-DM gesendet. Nur der ursprüngliche
Nutzer darf bewerten. Die Fallkarte zeigt die Sternezahl, der geschriebene
Bewertungstext bleibt in der DM. Sind DMs gesperrt, bleibt der Fall abgeschlossen.

Fälle, Nachrichten-IDs, Zuweisung, Start-/Endzeiten, Kommentare und Bewertungen
liegen in `support_cases` in der bestehenden `db/support_queue.db`. Ein partieller
Unique-Index verhindert parallele aktive Fälle desselben Nutzers auf einem Server.
Die dauerhaft gerouteten Fall-/Bewertungsbuttons benötigen keine kurzlebigen
Collector. Nur der vorübergehende Übertragungsdialog (3 Minuten) und der
Kommentareingabedialog (5 Minuten) laufen ab; sie lassen sich erneut öffnen.

Pro Fall wird nur der erste Versand versucht; danach wird ausschließlich die
bekannte Nachricht bearbeitet. Ein eindeutig abgewiesener Erstversand wegen
fehlender Rechte wird nach einer Minute erneut versucht. Gelöschte Originale
werden **nicht** ersetzt. Auch bei einem nicht eindeutig bestätigten Erstversand
wird zur Vermeidung von Duplikaten kein Ersatz gesendet. Die Diagnose im
Benachrichtigungsbereich meldet solche Probleme. Die atomare Bestätigung zwischen
Discord und SQLite kann bei einem Prozessabbruch nicht garantiert werden.
Ein geänderter Benachrichtigungskanal gilt für neue Fälle, bestehende Nachrichten
werden an ihrem ursprünglichen Ort bearbeitet. Nachrichten eines anderen
Bot-Kontos können wegen Discord-Eigentumsrechten nicht nachträglich bearbeitet
werden. Betriebsdaten werden nicht über Servervorlagen in andere Server kopiert. Der
bestehende Kontodatenexport enthält eigene Fälle, Bewertungen und selbst
verfasste Kommentare; die vorhandene bestätigte Datenlöschung entfernt diese
Daten ebenfalls aus der Datenbank.

Die Fußzeile ist als `bot/assets/support-footer.gif` enthalten. Nur für Änderungen
an der Grafik: `python tools/build_support_footer.py` mit Pillow und DejaVuSans
baut sie lokal neu. Beim Botstart wird nichts generiert oder heruntergeladen.

## Discord-Voice und Deployment

Der Warteraum verwendet `discord.VoiceClient`, lokale FFmpeg-Wiedergabe und die
offiziellen Voice-Extras von discord.py einschließlich PyNaCl und DAVE.
**Lavalink ist für den Warteraum nicht erforderlich.** Die Musikfunktion nutzt
weiterhin ihren bisherigen Lavalink-Player.

Das Docker-Image installiert FFmpeg, libopus und Zeitzonendaten und kopiert die
zwei Standardspuren unter `bot/assets/audio/`. Den Container nach dem Update neu
bauen; nur das Python-Skript im alten Image auszutauschen reicht nicht aus.
Es sind keine neuen API-Schlüssel nötig. Ausgehender Discord-Voice-Verkehr
(inklusive UDP) muss beim Hoster möglich sein.

Discord erlaubt pro Bot und Server eine Voice-Verbindung. Der Warteraum
übernimmt keine bestehende Musiksitzung. Solange der Bot anderweitig verbunden
ist, zeigt die Diagnose dies an und versucht es später erneut. Die Musiksteuerung
wiederum behandelt einen nativen Support-Client nicht als Lavalink-Player.

Der Bot erkennt Wartende beim Start und regelmäßig alle zehn Sekunden, verbindet
sich automatisch und verlässt leere Warteräume. Verbindungsfehler werden nach
30 Sekunden erneut versucht. **Live-Status → Verbindung neu aufbauen** erlaubt
einen manuellen Neustart der Verbindung. Zeitplanwechsel und Audioänderungen
werden während laufender Wiedergabe ungefähr im Sekundentakt übernommen.
Wartezeiten stehen im Arbeitsspeicher und beginnen nach einem Bot-Neustart neu.

Einstellungen liegen weiterhin additiv migriert in `db/support_queue.db`.
Eigene Audios liegen unter `${DATA_DIR}/support_audio/<guild-id>/`; ohne
`DATA_DIR` unter `db/support_audio/`. Für Railway das vorhandene `/data`-Volume
beibehalten. Ohne persistentes Volume überleben eigene Audios keinen Deploy.

## Eigene Audios: Verarbeitung und Grenzen

- Premium wird im Bot-Backend vor dem Import und nochmals vor der Aktivierung
  geprüft. Die Actor-ID stammt aus der angemeldeten Dashboard-Sitzung.
- Datei oder direkter HTTPS-Link: höchstens 8 MiB Eingabe, maximal zehn Minuten.
  Unterstützt werden MP3, WAV, OGG, FLAC, AAC, M4A und WebM mit echtem Audioinhalt.
- Keine Shell-Aufrufe: Dateinamen sind reine Anzeigenamen. Lokale Pfade werden
  ausschließlich aus Server-ID und zufälliger Import-ID erstellt.
- Links erlauben nur HTTPS auf Port 443, ohne URL-Zugangsdaten. Private,
  Loopback-, Link-local- und reservierte IP-Adressen werden abgewiesen. DNS wird
  vor der Verbindung auf öffentliche Adressen geprüft und auf diese Adressen
  festgelegt. Auch Weiterleitungen werden geprüft. Numerische Sonderformen und
  IPv6-Zonen sind gesperrt. Umgebungsproxies und Cookies werden nicht übernommen.
- Der Download ist zeit- und größenbegrenzt. FFmpeg bekommt ausschließlich die
  lokale Eingabedatei, nie einen vom Nutzer angegebenen Link. Ein- und Ausgabe
  werden mit festen Argumentlisten verarbeitet, begrenzten Formaten und
  `file,pipe` als einzigen Protokollen. Playlists und Netzwerkprotokolle sind
  nicht freigeschaltet. Bild-/Videospuren und Metadaten werden verworfen;
  Ausgabe ist eine neu kodierte lokale Opus-Datei.
- Zwei Verarbeitungen gleichzeitig, maximal acht laufende/wartende Importe
  insgesamt und ein Import je Server. Prozesslaufzeit, Threads, einzelne
  Speicherallokationen und Ausgabegröße sind begrenzt. Dies ist keine separate
  Betriebssystem-Sandbox; FFmpeg und die Container-Abhängigkeiten aktuell halten.
- Importe laufen als Hintergrundauftrag. Fehler lassen die bisherige Audiospur
  bestehen. Ein Neustart bricht laufende Importe ab; dann neu hochladen. Der
  ursprüngliche Link wird nicht dauerhaft gespeichert oder im Fehlertext ausgegeben.
- Entfällt Premium, bleibt die Datei gespeichert, während der Bot automatisch
  auf die Standardspur zurückfällt. **Standard wiederherstellen** ist auch ohne
  Premium möglich und entfernt die eigene Datei. Vorschauen eigener Audios sind
  nur über die angemeldete, berechtigte Dashboard-API abrufbar.

## Ruhige Dashboard-Oberfläche

Der Warteraum verwendet eigene, lokal begrenzte CSS-Module. Karten haben den
Hintergrund `#1b1b1b` der Serverübersicht, einfache Rahmen und keine äußeren
Schatten, Glows, Verläufe oder schwebenden Hover-Effekte. Die Diagrammfarben
werden gemeinsam über `dashboard/lib/server-activity-palette.ts` gepflegt:
Grün markiert aktive Zustände und Speichern, Blau unterstützt Audio und Diagnose,
Amber kennzeichnet Hinweise. Der übrige Dashboard-Stil wird nicht geändert.

Vier kompakte Statuskarten ersetzen den großen Einleitungsbereich. Darunter
führen Einrichtung, Öffnungszeiten, Audio und Live-Status zu den vorhandenen
Funktionen. Die Tabs unterstützen Pfeiltasten, Pos1 und Ende. Die Einrichtung
zeigt daneben konkrete nächste Schritte; zusätzliche Erklärungen lassen sich
aufklappen. Öffnungszeiten sind nach Wochentagen geordnet. Auf kleinen Displays
stehen Tag und Hinzufügen-Aktion über den Zeitfeldern, sodass Start, Ende und
Entfernen ausreichend Platz behalten.

Beide Audiospuren haben eine Vorschau und einen klar getrennten Premium-Import.
Dateiauswahl und der Hinweis auf eine noch fehlende Datei werden von der Website
auf Deutsch beziehungsweise Englisch beschriftet. Audioimporte speichern wie
bisher sofort; Lautstärke, Zeitplan und Kanäle werden gemeinsam gespeichert.
Ungespeicherte Änderungen bleiben über eine kompakte Leiste erreichbar. Die
serverseitige Audio-Prüfung, Rechteprüfung und Discord-Verbindung wurden für
diese Gestaltung nicht geändert.

## Prüfung dieser Erweiterung

Python-Syntax/Lint, TypeScript-Typprüfung und Tailwind-Kompilierung wurden
lokal erfolgreich geprüft. Die neue Übersetzungsdatei wurde in den vorhandenen
DOM-Katalog generiert; die JSON-Dateien sind syntaktisch gültig. Die vorhandenen
Konflikthinweise des Übersetzungsgenerators und die veraltete Browserslist-Datenbank
wurden dabei nicht verändert.
Es wurden keine automatisierten Tests ausgeführt. Ein echter Discord-Fall,
Voice-Verschieben, DM-Zustellung, Bewertung nach Neustart sowie die Darstellung
in Discord Desktop/Mobil wurden in dieser Umgebung nicht live geprüft.

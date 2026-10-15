# Support-Warteraum

Der Tab **Support-Warteraum** richtet einen normalen Discord-Sprachkanal als
Empfang ein. Öffnungszeiten, beide Standardspuren und Lautstärke stehen allen
Servern zur Verfügung. Eigene Dateien und Audiolinks benötigen Premium;
Tester- und Owner-Ausnahmen folgen den bestehenden Premium-Rechten.

## Einrichtung

1. Warteraum einschalten und einen Sprachkanal wählen. CloudTIX benötigt dort
   **Kanal ansehen**, **Verbinden** und **Sprechen**.
2. Optional einen privaten Team-Textkanal und eine Team-Rolle wählen. Der Bot
   benötigt dort Kanal ansehen, Nachrichten senden und zum Bearbeiten des
   Überblicks Nachrichtenverlauf lesen. Eine Rollen-Erwähnung setzt eine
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

Im Teamkanal entsteht ein dauerhafter Components-v2-Überblick mit Öffnungsstatus,
nächstem Zeitwechsel und Wartenden. **Support übernehmen** holt die älteste
wartende Person in den Sprachkanal des klickenden Teammitglieds. Der Klickende
benötigt die konfigurierte Team-Rolle oder Server verwalten. Der Bot benötigt
Mitglieder verschieben sowie Zugang zu den beteiligten Sprachkanälen. Ein leerer,
deaktivierter oder geschlossener Warteraum erlaubt keine Übernahme.

CloudTIX meldet neue Wartende, wenn kein Teammitglied bereits im Warteraum sitzt.
Rollen-Pings haben zwei Minuten Abstand. Nach fünf Minuten gibt es eine
Erinnerung, höchstens dreimal. Status-Updates selbst pingen niemanden.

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

# Musiksteuerung: Kanalstatus, unterstes Panel und Anfragesperre

Ausgangsstand: `bc342d036447e9ac5ff32b074d0da6b98a146edf`.
Die funktionierende Lavalink-/Cipher-Konfiguration wird nicht verändert.

## Verhalten

- Pause/Fortsetzen aktualisieren den tatsächlichen Kanalstatus und das
  vorhandene Panel. Das gilt für Knöpfe, Prefix-Befehle, Dashboard und die
  vorhandene automatische Pause bei leeren Kanälen.
- Beim Titelwechsel verschwindet der bisherige Status sofort. Der nächste
  Track-Start zeigt den neuen Titel als „Startet“, bestätigter Audiofortschritt
  als „Spielt“ beziehungsweise „Pausiert“. Verzögerte Statusantworten werden
  serialisiert; überholte wartende Änderungen entfallen. Gleiche Statuswerte
  werden nicht ständig erneut geschrieben, Titel auf 500 Zeichen begrenzt.
- Ende, Stopp, Verlassen und Source-Cleanup entfernen den Kanalstatus mit
  `status=None`, auch wenn der Bot für 24/7 im Kanal bleibt.
- Ein aktives Musikpanel wird aktualisiert, solange es unten steht. Nach neuen
  Nachrichten wird es unten neu gesendet und die vorherige Version entfernt.
  Ein Hintergrundauftrag pro Player fasst Nachrichten innerhalb einer Sekunde
  zusammen und wird beim Entladen abgebrochen. Eigene Panelnachrichten lösen
  keine Wiederholungsschleife aus. Stoppen verhindert spätes Wiedererscheinen.
  Ein fehlgeschlagener neuer Versand erhält das bisherige Panel.
- Pro Server gilt eine gemeinsame Zehn-Sekunden-Sperre für Play, Titelauswahl,
  Skip, vorherigen Titel, Replay, Sprünge ans Titelende und manuelle Dashboard-Playliststarts.
  Abgewiesene Anfragen werden nicht nachträglich ausgeführt. Pause, Fortsetzen,
  Stoppen und natürliche Titelwechsel erhalten keine zusätzliche Wartezeit.
  Dashboard-Ablehnungen antworten mit HTTP 429 und `Retry-After`.
- Der frühere Kopfhörer-Emoji `<a:music:1530375370006593779>` wird ausschließlich
  im Kanalstatus wieder verwendet. Er ist im alten Quellstand `f382b36c`
  nachgewiesen; sein CDN-GIF wurde erfolgreich geladen und visuell als Figur
  mit Kopfhörern geprüft: HTTP 200, 20 Animationsframes. Globale Emoji-Zuordnung
  und die sieben ausschließlich manuellen Cloudy-Emojis bleiben unverändert.
- Panel-Knöpfe bestätigen Interaktionen vor den asynchronen Änderungen mit
  `await interaction.response.defer()`. Das neue Panel behält die Guild-ID für
  den gemeinsamen Premium-Werbebanner-Schalter.

## Tatsächlich geprüft

157 Backend-Regressionstests mit 27 Untertests erfolgreich. Darunter 21 neue
Fälle: Pause/Fortsetzen, Zehn-Sekunden-Grenze, gleichzeitige Anfragen, gemeinsames
Limit von Knöpfen und Dashboard, Skip mit echtem Ablauf der synthetischen
Track-Ereignisse, 24/7-Ende, Cleanup, verzögerte Statusantworten, fehlende
Discord-Rechte, Panel-Nachrichtenfolgen, Versandfehler und Stopp während eines
ausstehenden Panel-Auftrags. Die bestehenden Wiedergabeprüfungen warten weiter
auf Audiofortschritt; der neue „Startet“-Status behauptet keinen fertigen Start.

25 Hosting-Tests mit drei Untertests erfolgreich. Das Startpaket akzeptiert
zusätzlich die ausgelieferten Stände `4361a29e` und `bc342d03` und behält die
bisherigen nativen Laufzeit-Pins. Paketintegrität und Offline-Updates werden
nach Erstellung des endgültigen Starters zusätzlich geprüft.

Keine Live-Steuerung in Discord und keine Live-Spotify-Playlistprüfung
durchgeführt. Alle Control-/Track-Ereignisse der Regressionstests sind lokale
synthetische Fixtures. Bestätigt ist der öffentliche Abruf des alten Emoji-GIFs.
Discord-Rechte und tatsächliche Discord-Rate-Limits bleiben Voraussetzung für
Statusänderungen und Panelversand.

## Einspielen

Die neue `start.py` auf dem Main-Bot-Server hochladen, `MAIN_FILE=start.py`
beibehalten und den Main-Bot neu starten. Der bisherige Starter enthält einen
festen alten Quellstand und lädt diese Änderungen durch Neustart allein nicht.
Am funktionierenden Musikserver sind keine neuen Variablen, Plugins oder
Änderungen der `application.yml` nötig.

# Eigene Emojis für Musik und Support

Der Musikplayer verwendet eigene CloudTIX-Symbole für Abspielen, Pause,
Überspringen, Stopp, Schleife, Autoplay, vorherigen Titel, Zufallsreihenfolge,
Zurückspulen, Vorspulen und Titelneustart. Die zweite Tastenreihe ist zusätzlich
beschriftet. Titel, Interpret, Dauer und anfragendes Mitglied haben passende
Symbole. Die Supportfallkarte verwendet dasselbe eindeutige Mitgliedssymbol
anstelle des bisherigen Erwähnungszeichens sowie ein eigenes Kanalsymbol.

Die 16 Originalmotive verwenden wie die vorhandenen neutralen Emojis
abgerundete graue Kacheln und helle Symbole mit transparenten Ecken. Sie liegen
mit SVG-Quellen und geprüften 128×128-PNGs unter
`bot/assets/emojis/cloudtix/playback/`. `python tools/build_playback_emojis.py`
erzeugt ausschließlich diese Sammlung neu. Kein anderes Emoji wird geändert.

Beim Start lädt der vorhandene Anwendungsemoji-Abgleich fehlende Motive mit
dem bestehenden Bot-Token in die eigene Discord-Anwendung. Die tatsächlichen
Discord-IDs werden an die Anwendung gebunden gespeichert und vor dem Laden
der Funktionen übernommen. Ein weiterer Start verwendet dieselben IDs ohne
erneuten Upload. Die vorhandene Hintergrundsynchronisierung setzt einen
unterbrochenen Upload fort und übernimmt nachgelieferte IDs zur Laufzeit.
Discord-Wartezeiten und bewusst deaktiviertes `CLOUDTIX_EMOJI_SYNC` werden
weiter respektiert. Bis zum erfolgreichen Abgleich bleiben lesbare
Ersatzsymbole verfügbar; es werden keine Discord-IDs erfunden.

Das persönliche Infynix-Update enthält zusätzlich zur Laufzeit den neuen
Manifest, alle 16 PNG-Dateien und das vollständige animierte Werbebanner.
Die am 30.10. erneut hochgeladene `support-footer.gif` stimmt bytegenau mit
dem bereits verwendeten GIF überein (SHA256
`3bf8bd889c75a334143ad39379759ba1b5daa06ccfbaf5144dedc432285141bd`;
20 Bilder zu je 100 ms, 1000×64 Pixel). Sie wird unverändert ausgeliefert.
Die Startdatei gehört nach `/home/container/start.py`;
`MAIN FILE` bleibt `start.py`. Vorhandene Daten, Secrets, TLS-Schlüssel,
Support-Pings, Übernehmen-Buttons und animierte Banner bleiben erhalten.
Es werden keine bestehenden Discord-Emojis gelöscht. Bereits versendete
Musiknachrichten sind kein Live-Nachweis für die neue Version. Der Player
verwendet die Motive beim nächsten Erstellen einer Karte. Bekannte frühere
Namen dieser Sammlung werden bei der vorhandenen, gedrosselten
Panel-Aktualisierung auf die neue Zeichnung umgesetzt. Nur in eindeutig
erkannten Supportfallkarten werden außerdem die erzeugten Nutzer-/Kanalzeilen
mit bisherigen Standardzeichen ergänzt. Andere Nachrichten und bewusst
ausgewählte fremde Custom-Emojis bleiben erhalten; Aktualisierungen senden
keine neuen Pings.

Geprüft werden echte Discord-Komponenten und Rückrufe, vollständige
Supportkarten, PNG-Prüfsummen/Transparenz/Größe, erstmaliger Upload,
Wiederholungsstart ohne Duplikate, Fortsetzung nach HTTP 429 und der sichere
Umgang mit einem Cache einer anderen Anwendung. Die Prüfung verwendet
synthetische Discord-Antworten und sendet keine echten Nachrichten.

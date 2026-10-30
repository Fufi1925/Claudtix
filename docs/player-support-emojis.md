# Eigene Emojis für Musik und Support

Der Musikplayer verwendet eigene CloudTIX-Symbole für Abspielen, Pause,
Überspringen, Stopp, Schleife, Autoplay, vorherigen Titel, Zufallsreihenfolge,
Zurückspulen, Vorspulen und Titelneustart. Die zweite Tastenreihe ist zusätzlich
beschriftet. Titel, Interpret, Dauer und anfragendes Mitglied haben passende
Symbole. Die Supportfallkarte verwendet dasselbe eindeutige Mitgliedssymbol
anstelle des bisherigen Erwähnungszeichens.

Die 15 Originalmotive liegen mit SVG-Quellen und geprüften 128×128-PNGs unter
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
Manifest und alle 15 PNG-Dateien. Die Datei gehört nach `/home/container/start.py`;
`MAIN FILE` bleibt `start.py`. Vorhandene Daten, Secrets, TLS-Schlüssel,
Support-Pings, Übernehmen-Buttons und animierte Banner bleiben erhalten.
Es werden keine bestehenden Discord-Emojis gelöscht. Bereits versendete
Musiknachrichten sind kein Live-Nachweis für die neue Version; der Player
verwendet die Motive beim nächsten Erstellen einer Karte.

Geprüft werden echte Discord-Komponenten und Rückrufe, vollständige
Supportkarten, PNG-Prüfsummen/Transparenz/Größe, erstmaliger Upload,
Wiederholungsstart ohne Duplikate, Fortsetzung nach HTTP 429 und der sichere
Umgang mit einem Cache einer anderen Anwendung. Die Prüfung verwendet
synthetische Discord-Antworten und sendet keine echten Nachrichten.

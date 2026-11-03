# Minispiele: Funktionsprüfung

Ausgangsstand: `a184d82dc9e49e1fdcb1d32efbf8ee013820bac6`. Der begleitende Commit enthält Implementierung und Prüfprotokolle.

20 Spieltests, 219 Backend-Regressionsprüfungen, 42 Tests für Nachrichten, Lokalisierung und Panel-Rechte sowie vier Infynix-Startertests erfolgreich: insgesamt 285.

Getestet wurden echte Spielcontroller und die echte Discord-V2-/Multipart-Serialisierung mit simuliertem Transport: RPS solo und mit zwei Spielern, fremde/mehrfache Auswahl, Tic-Tac-Toe bis zur Gewinnlinie, vollständiges Memory, Vier Gewinnt bis zum Sieg, gültige/ungültige/veraltete Schachzüge, Wordle-Sieg und ungültige Wörter, beide Schiffe-DM-Bretter und erster Zug, vollständiges eigenes Schiffe-Setup, Zahlenpuzzle-/Lights-Out-Raster, deklarierte Buttons, 30 wiederholte V2-Renderzyklen ohne verlorene IDs/Spielzustände, Timeouts, private Fehlerantworten und Kanalrechte.

Keine echten Discord-Nachrichten oder DMs zum Testen versendet. Kein Website-Umbau; deshalb keine erfundenen Vorher-/Nachher-Bilder. Anleitung: `docs/minigames.md`. Zum Aktivieren neue Hauptbot-start.py einsetzen, neu starten und neue Spiele öffnen. Keine neuen Variablen.

Der Quellupdater enthält die zusätzlichen Spielmodule. Die Grenze für entpackten, streng aufgelisteten Quellcode wurde von 3 auf 4 MiB erhöht; Prüfsummen, Positivliste, Pfadprüfung und die Grenze von 1 MiB für das komprimierte Update bleiben bestehen.

Die Spielansichten behalten für DMs die ID ihres auslösenden Servers; ein zusätzlicher Isolationstest prüft getrennte Serverkontexte.

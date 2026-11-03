# Slash-Minispiele: Reparatur der Spielsteuerung

Die vorhandenen sieben Slash-Befehle bleiben registriert:
`/chess`, `/rps`, `/tic-tac-toe`, `/wordle`, `/memory-game`, `/battleship`
und `/connectfour`. Die bisherigen Prefix-Befehle bleiben ebenfalls erhalten.
2048, Zahlenpuzzle und Lights Out werden nicht zusätzlich als neue Slash-Befehle
registriert.

Die Spielansicht ist jetzt selbst eine native Components-V2-Ansicht. Spielzustand,
Buttons, Modals, Berechtigungsprüfung und wait/stop/timeout gehören damit zur
selben Instanz. Das frühere Verschieben der Buttons in ein fremdes Panel ließ
`button.view.game` verschwinden, leerte die ursprüngliche Ansicht und trennte
das Spielende vom wartenden Spielprozess.

Weitere behobene Fehler:

- Slash-Befehle werden vor Bildberechnung, DM-Vorbereitung und Spielereingaben
  bestätigt. Fehlende Kanalrechte und Ausführungsfehler erhalten eine Antwort.
- Wordle und Vier Gewinnt verwenden ihre vorhandenen Button-Varianten.
- Text für V2-Nachrichten steht innerhalb der Komponenten, auch bei Vier Gewinnt,
  Memory-Spielende und Schiffe-Updates. Kein nichtleerer Content neben V2.
- Zahlenpuzzle-, Lights-Out- und Schiffe-Buttons behalten die Steuerung, wenn
  ein Zug das Buttonraster neu aufbaut. Zahlenlabels werden als Text gesendet.
- Wordle- und Schiffe-Modals bestätigen vor dem Rendern von Bildern. Alte Modals
  abgelaufener Spiele antworten mit einem Hinweis. Fremde und veraltete
  Schach-/Schiffe-Züge werden abgewiesen.
- Schiffe-Setup wartet auf beide Spieler, statt nicht erwartete Coroutines
  zurückzugeben. Die y/n-Orientierung entspricht der Eingabe; beide Spielbretter
  und ihre eigenen Nachrichten bleiben zugeordnet.
- Spielende beendet den tatsächlich laufenden Controller. Bei Zeitablauf werden
  die Buttons auf der vorhandenen Nachricht deaktiviert. Übrige Hilfs-Wartetasks
  werden beendet, statt nach Spielende unbegrenzt weiterzulaufen.

Zum Einspielen die zu diesem Stand bereitgestellte neue Hauptbot-`start.py`
verwenden und neu starten. Keine neuen Variablen erforderlich. Anschließend
neue Spiele starten; Spielstände alter, vor dem Neustart gesendeter Panels
werden nicht aus Discord-Nachrichten rekonstruiert.

Die Prüfung verwendet echte Spielklassen, lokale Brett-/Wortbilder und die echte
Discord-Serialisierung mit simuliertem Transport. Es werden keine echten
Discord-Nachrichten oder DMs als Test versendet. Dies ist eine Bot-Änderung,
keine Änderung an Website-Seiten.

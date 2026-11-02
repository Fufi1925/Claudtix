# Case-Menü: PC-Vergleich und Prüfungen

Vorher: `395fe67f78364db12c244c695e6aa885b8eaf0b7`. Implementierung: `b935537faed6dc577ede3c85825f681363f114c6`.

Ausschließlich Desktop, 1440 × 1000, Deutsch, dunkles Design, gleiche synthetische API-Ausgangsdaten und Scrollposition. Echte alte und neue Komponenten in einer isolierten Vorschau-Shell; keine privaten Sitzungen, realen Nutzerinformationen oder Handyaufnahmen.

`index.html` bettet alle Bilder offline ein. `pc-review.zip` enthält dieselben Bilder, HTML, diese Hinweise und Prüfprotokolle. Zusätzlich ist der neue Zustand mit getrennten Kanälen enthalten. Die sichtbare Website ändert sich auf der Case-Menü-Seite; andere Dashboard-Seiten werden nicht umgestaltet.

154 Backend-Tests, 17 BFF-Zugriffstests und vier Startertests erfolgreich (175 insgesamt). Produktionsbuild und abschließende TypeScript-Prüfung erfolgreich. Browser: getrennte Ziele speichern, gemeinsamen Kanal wieder auswählen, englische Bedienung und klarer Hinweis für einen alten Hauptbot. Keine echten Discord-Nachrichten oder Spielaktionen zum Testen ausgelöst. DM-Änderungen, Speichern, Retry, fehlende/gelöschte DMs und Bestandsmigration wurden mit echten SQLite-Transaktionen und Discord-Test-Doubles geprüft.

Funktion: Die ursprüngliche Moderator-DM zeigt nach dem Absenden Erfolg, Aktion, Grund und bei Ban die Dauer; der Eingabebutton entfällt. Mehr vorhandene Custom-Emojis und kurze Abschnitte in DM und Case-Kanal; Farbe bleibt fest. Gemeinsame oder getrennte Ziele gelten für neue Cases, bestehende Einträge bleiben im ursprünglichen Kanal. Bestehende Einstellungen werden übernommen.

Für den Hauptbot ist die separat bereitgestellte neue `start.py` nötig; danach neu starten. Keine neuen Secrets. Weitere Einzelheiten: `docs/case-menu.md`.

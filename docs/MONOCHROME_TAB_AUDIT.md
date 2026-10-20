# Browser-Audit des Studio-Dashboards

Stand: 20. Oktober 2026. Ausschließlich Server `1558791919444697191`.

Geprüft wurden die tatsächlichen React-Seiten mit expliziten lokalen API- und
Sitzungsdaten in Chromium: Desktop 1440 × 1000 und Mobilgerät 390 × 844 Pixel.
Die produktive CSS-Basis einschließlich der Theme- und Bewegungsregeln wurde
mitgeladen. Breakpoint-Animationen dürfen vor der Messung abschließen.
Unbekannte API-Fixtures, Laufzeitfehler, unerwartete Weiterleitungen und
Seitenüberläufe lassen den strikten Audit fehlschlagen.

Ergebnis: **63 Seiten und 63 Unteransichten ohne Fehler**.
Zusätzlich wurden **9 Seiten und 28 Unteransichten auf Deutsch** geprüft.
Im Ticket-Editor misst der mobile Titelbereich 314 Pixel; die Aktionsbuttons
quetschen den Titel nicht mehr in eine schmale Spalte. Verifizierung und
geöffnete Ticket-Einstellungen passen auf den Bildschirm. Absichtlich intern
scrollbare Kalender und Tabellen bleiben bedienbar.

Weitere Prüfungen: 92 Dashboard-Tests bestanden, TypeScript-Prüfung und
Produktionsbuild erfolgreich. Der separate Browsercheck bestätigt die genaue
Serverabgrenzung, unveränderte berechnete Layout-Stile des Vergleichsservers,
mobiles Fokusverhalten, reale lokale Team-Editor-Speicherung, Farbauswahl,
Sprachwechsel und Bewegungsrichtlinie einschließlich des 3D-Mauszeigereffekts.
Der Build meldet bestehende Lint-Hinweise, keine Buildfehler.

Die Prüfungen lösen keine Discord-Aktionen aus und schreiben keine
produktiven Serverdaten. Rollen-, Premium- und Zugriffsgrenzen bleiben erhalten.
`owner-operations` leitet auf diesem Testserver absichtlich um, da es nur für
den Supportserver freigegeben ist. Dies wird als erwartete Zugriffssperre erfasst.
Die Tabelle bestätigt gerenderte Ansichten, keine produktiven Discord-Abläufe.

Reproduktion und Referenzen: [MONOCHROME_WORKSPACE.md](MONOCHROME_WORKSPACE.md).
Der Audit schreibt `report.json`, vollständige Desktop-/Mobilaufnahmen und
Übersichtsbögen in den ausgegebenen temporären Ordner.

| Seite | Desktop / Mobil | Geprüfte Unteransichten |
| --- | --- | ---: |
| `activity-check` | OK / OK | 0 |
| `admin-dashboard` | OK / OK | 6 |
| `ai` | OK / OK | 0 |
| `ai-chat` | OK / OK | 0 |
| `anonchat` | OK / OK | 3 |
| `antinuke` | OK / OK | 4 |
| `appeals` | OK / OK | 0 |
| `applications` | OK / OK | 2 |
| `automod` | OK / OK | 3 |
| `autoreact` | OK / OK | 0 |
| `autoresponder` | OK / OK | 0 |
| `autorole` | OK / OK | 0 |
| `backup` | OK / OK | 3 |
| `booster` | OK / OK | 0 |
| `botlogs` | OK / OK | 0 |
| `compose` | OK / OK | 0 |
| `counting` | OK / OK | 0 |
| `custom-bot` | OK / OK | 1 |
| `custom-commands` | OK / OK | 0 |
| `customroles` | OK / OK | 0 |
| `dashboard-access` | OK / OK | 0 |
| `design` | OK / OK | 0 |
| `emergency` | OK / OK | 0 |
| `giveaways` | OK / OK | 0 |
| `help` | OK / OK | 2 |
| `honeypot` | OK / OK | 3 |
| `invcrole` | OK / OK | 0 |
| `invites` | OK / OK | 0 |
| `j2c` | OK / OK | 0 |
| `jail` | OK / OK | 0 |
| `joindm` | OK / OK | 0 |
| `leave` | OK / OK | 0 |
| `leveling/leaderboard` | OK / OK | 0 |
| `leveling` | OK / OK | 5 |
| `logging` | OK / OK | 0 |
| `music` | OK / OK | 0 |
| `nickname` | OK / OK | 0 |
| `nightmode` | OK / OK | 0 |
| `noprefix` | OK / OK | 0 |
| `notify` | OK / OK | 0 |
| `owner-operations` | Erwartete Weiterleitung | 0 |
| `Übersicht` | OK / OK | 0 |
| `premium` | OK / OK | 0 |
| `reactionroles` | OK / OK | 0 |
| `review` | OK / OK | 0 |
| `server-stats` | OK / OK | 0 |
| `settings` | OK / OK | 0 |
| `setup` | OK / OK | 0 |
| `shifts` | OK / OK | 5 |
| `speedrun` | OK / OK | 0 |
| `sticky` | OK / OK | 0 |
| `supportqueue` | OK / OK | 5 |
| `teamlist` | OK / OK | 0 |
| `teamupdate` | OK / OK | 0 |
| `template-upload` | OK / OK | 0 |
| `templates` | OK / OK | 0 |
| `tickets` | OK / OK | 16 |
| `todo` | OK / OK | 0 |
| `tracking` | OK / OK | 0 |
| `vanityroles` | OK / OK | 0 |
| `verification` | OK / OK | 5 |
| `verification/pull` | OK / OK | 0 |
| `welcome` | OK / OK | 0 |

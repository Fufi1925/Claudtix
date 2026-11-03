# Premium-Banner und reine Statistikkanäle: PC-Vergleich

Ausgangsstand: `533cb5e7f9baac63e6663d74e06bdc554d8ef05e`. Implementierung: `1061a2cbdd64ec4635e21b7e4a58499412801839`.

`index.html` enthält vollständige eingebettete PC-Bilder; `pc-review.zip` enthält HTML, Einzelbilder und Prüfprotokolle. Fenster 1440 × 1000, Deutsch, dunkles Design, identische synthetische Ausgangsdaten und vergleichbare Scrollposition. Tatsächliche vorherige und neue Komponenten in derselben isolierten Vorschau-Shell. Keine private Produktionssitzung und keine realen Discord-Screenshots.

Premium: derselbe synthetische Premium-Server mit aktivierter Werbung. Nachher enthält die vorhandene Premium-Seite den serverweiten Banner-Schalter. Browsertests schalten ihn aus/an, prüfen die Premium-Sperre und die englische Bannerkarte.

Server Stats: derselbe synthetische Zähler mit fehlendem Mitglieder-verschieben-Recht. Die API-Fixtures berücksichtigen das jeweilige alte/neue Verhalten: Nachher wird die fehlende Berechtigung für die automatische Administrator-Trennung erklärt. Kategorien, Positionen und normale Sprachkanäle werden durch die Backend-Reparatur nicht verändert.

283 Tests erfolgreich: 219 Backend-Unittests, 22 Voice-Zähler-Tests, 16 Transport-/Banner-Tests, 22 Dashboard-BFF-Tests und vier Infynix-Startertests. TypeScript und vollständiger lokaler Produktionsbuild erfolgreich, Browser ohne Laufzeit-Ausnahmen. Die vorhandene ESLint-Projektkonfiguration ist nicht Teil dieser erfolgreichen Prüfungen.

Echte SQLite-Transaktionen, echte Discord-Multipart-Serialisierung sowie gemockte Discord-/HTTP-Grenzen. Getestet wurden unter anderem Pflichtrolle/Kanal, Rollen-/Presence-Zählung, keine erfundenen Zahlen bei fehlenden Intents, stündliche Bearbeitung derselben Nachricht, Neustart und gelöschte Panels, Premium-Ablauf trotz weiterlaufender Module, gemischte Benutzerdateien, fremde Banner-URLs, Interaktionsdaten, Nonces, konkrete Rollen-/Mitgliederrechte, Administrator-Beitritte und veraltete Voice-Ereignisse. Keine echten Discord-Nachrichten, DMs oder Voice-Moves zum Testen ausgelöst.

Zum Aktivieren beim Hauptbot die separat bereitgestellte neue `start.py` einsetzen und neu starten. Keine neuen Variablen. Für Administrator-Trennung ist „Mitglieder verschieben“ erforderlich. Der neue Befehl lautet `/team-stats team-rolle:@Team kanal:#statistik`. Einrichten: Server verwalten oder konfigurierte Bot-Owner-ID; kein Premium erforderlich.

Banneränderungen gelten für neue und aktualisierte Nachrichten. Historische Nachrichten werden nicht durchsucht oder neu gesendet. Anleitungen: `docs/team-stats.md` und `docs/advertising-banner.md`.

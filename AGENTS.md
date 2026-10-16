# Tester-Changelog pflegen

Der Nutzer möchte jede abgeschlossene Änderung im Tester-Bereich dauerhaft
nachlesen können.

- Beschreibe jede abgeschlossene Änderung im Commit-Text vollständig und
  verständlich auf Deutsch: was sich geändert hat, wie es benutzt wird und
  welche Prüfungen tatsächlich durchgeführt wurden. Keine erfundenen
  Testergebnisse oder Live-Bestätigungen eintragen.
- Aktualisiere vor dem Commit das bestehende Archiv mit
  `python tools/freeze_history.py`. Der aktuelle Commit wird beim Docker-Build
  beziehungsweise beim Bot-Start übernommen.
- Historische Einträge und vollständige Beschreibungstexte erhalten. Die
  Übersicht im Tester-Tab zeigt fünf Einträge; das vollständige Archiv bleibt
  über seine eigene Seite und die Einzelberichte erreichbar.

# Sprachgebrauch des Nutzers

- Wenn der Nutzer „aleks“ schreibt, meint er „alles“.

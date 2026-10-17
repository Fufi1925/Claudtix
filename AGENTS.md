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

# Optionale Cloudy-Emojis

- Die sieben Emojis `cloudy_on_duty`, `cloudy_break`, `cloudy_swap`,
  `cloudy_handover`, `cloudy_goal`, `cloudy_review` und `cloudy_booking`
  sind ausschließlich zusätzliche, manuell im Dashboard auswählbare Emojis.
- Sie dürfen niemals bestehende Emojis ersetzen oder automatisch in
  Standardnachrichten, Panels, Buttons oder Statusanzeigen eingesetzt werden.
- Automatischer Upload und Anzeige in der Emoji-Auswahl bleiben erlaubt.
  Explizit vom Nutzer ausgewählte Motive bei späteren Panel-Updates erhalten.
- Die Kennzeichnung `manual_only` und diese Regel auch beim Neuerzeugen der
  Sammlung beibehalten.

# Cloudy-Animationsvorschau im Dashboard

- Vorhangkarte zur Ersteinrichtung und Wolkenübergang am Servernamen sind
  vorerst ausschließlich für die authentifizierte Discord-Nutzer-ID
  `1303627964734246944` freigegeben.
- Keine Freigabe über URL-Parameter, Browser-Speicher oder allgemeine
  Admin-/Premiumrechte. Andere Nutzer behalten ihre bisherige Oberfläche.
- Der Wolkenübergang bleibt auf den Servernamen begrenzt; er verdeckt und
  blockiert niemals die gesamte Website.

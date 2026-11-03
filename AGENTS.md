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

# Changelog bei jedem Push

- Zu jedem zukünftigen Push einen verständlichen deutschen Changelog im
  Markdown-Codeblock mit Sprache `diff` im Commit-Text und in der
  Abschlussnachricht angeben.
- Zuerst sämtliche bisherigen Zustände als Zeilen mit `-` aufführen.
  Danach sämtliche neuen Zustände als Zeilen mit `+` aufführen.
  Minus- und Pluszeilen niemals abwechselnd oder paarweise verschachteln.
- Konkrete Änderungen beschreiben; keine erfundenen früheren Fehler oder
  neuen Funktionen nennen. Die vollständige Änderungsbeschreibung und
  tatsächlich ausgeführte Prüfungen zusätzlich erhalten.

Beispiel:

```diff
- Bisheriger Zustand A
- Bisheriger Zustand B
+ Neuer Zustand A
+ Neuer Zustand B
```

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

# Cloudy-Animationen im Dashboard

- Vorhangkarte zur Ersteinrichtung und Wolkenübergang am Servernamen sind
  für alle angemeldeten Nutzer freigegeben. Die frühere Beschränkung auf
  eine einzelne Nutzer-ID wurde auf Nutzerwunsch aufgehoben.
- Den Ersteinrichtungshinweis weiterhin je tatsächlicher Nutzer-ID und
  Server speichern; kein gemeinsam genutzter Fortschritt zwischen Konten.
- Der Wolkenübergang bleibt auf den Servernamen begrenzt; er verdeckt und
  blockiert niemals die gesamte Website.
- Auf Desktop sind die vorhandenen Website-Animationen ausdrücklich auch
  bei reduzierter Systembewegung aktiv. Gemeinsame Regeln stehen in
  `dashboard/lib/website-motion-policy.json`; CSS und JavaScript verwenden
  diese übereinstimmend. Auf kleinen Touch-Geräten wird reduzierte Bewegung
  weiter berücksichtigt. Bewusst pausierte/deaktivierte Funktionen und
  versteckte Browser-Tabs dürfen nicht wieder gestartet werden.

# CloudTIX-Banner in Discord-Nachrichten

- Neue Nachrichtenbanner verwenden die eigenen CloudTIX-Farben Schwarz,
  Grau und Weiß sowie das vorhandene CloudTIX-Logo.
- Als Hintergrund das vorhandene animierte Wolkenbanner
  `dashboard/public/banner_cloudtix_nur_wolken_weiss.gif` verwenden und seine
  Bewegung erhalten. Ein Standbild ersetzt diese Animation nicht.
- Aufbau und Texte fremder Nachrichtenvorlagen an CloudTIX anpassen; die
  Markenfarben, Logos und Banner-Hintergründe der Vorlage nicht übernehmen.
- Diese Vorgabe betrifft Banner. Separat gewünschte farbige Custom-Emojis
  dürfen die Farben ihrer jeweiligen Motivvorlage verwenden.

# Vorher-/Nachher-Bilder bei Website-Änderungen

- Bei künftigen sichtbaren Änderungen an der Website für jede betroffene Seite
  Vorher-/Nachher-Bilder erstellen und dem Nutzer zugänglich machen.
- Standardmäßig ausschließlich PC-/Desktop-Bildschirmfotos erstellen: ein
  Vorher-Bild und ein Nachher-Bild. Handyaufnahmen nur bei ausdrücklicher
  Nutzeranweisung oder wenn der Auftrag ausschließlich die Handy-UI betrifft.
- Vorher und Nachher mit gleicher Fenstergröße, Sprache, Testdaten und
  vergleichbarer Scrollposition aufnehmen. Den tatsächlichen vorherigen
  Quellstand verwenden; kein nachgebautes oder erfundenes Vorher-Bild.
- Vergleichsbilder eindeutig mit Seite, Gerät und Vorher/Nachher beschriften;
  vollständige Einzelbilder ebenfalls aufbewahren. Ausgangs- und Ziel-Commit
  dokumentieren und lokale Testdaten als solche kennzeichnen.
- Keine Tokens, Passwörter, privaten Sitzungen oder nicht öffentlichen personenbezogenen
  Produktionsdaten in Screenshots oder herunterladbare Bildpakete aufnehmen.
- Dashboard-Seiten nur aufnehmen bzw. ändern, wenn sie zum jeweiligen Auftrag
  gehören. Falls ein vorheriger Stand nicht ausführbar ist, die Lücke offen
  benennen, statt einen Vergleich zu erfinden.

# Serverweite Werbebanner-Einstellung

- Der globale Banner-Schalter im Server-Premium-Tab gilt für alle Module über
  die gemeinsame Discord-Transportschicht. Neue Module dürfen ihn nicht umgehen.
- Bei serverbezogenen DMs `_cloudtix_guild_id` an der Ansicht setzen. Nur eigene
  CloudTIX-Werbemedien entfernen; Benutzerbilder, Anhänge und Callback-IDs erhalten.
- Nur aktives Server-Premium erlaubt das Abschalten. Einzelne Modulwünsche und
  historische Nachrichten ohne gespeicherte Referenz nicht eigenmächtig ersetzen.

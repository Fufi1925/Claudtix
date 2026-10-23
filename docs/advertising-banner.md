# Gemeinsames Werbebanner

Support-Warteraum, Team-Updates und Abmeldepanels verwenden dieselbe transparente,
animierte Datei `bot/assets/support-footer.gif`. Die gemeinsame Quelle und
Anhangadresse stehen in `bot/utils/advertising_banner.py`; das jeweilige Modul
entscheidet weiterhin anhand seiner Premium-Einstellungen, ob das Banner
angezeigt wird. Eine ausgeblendete Werbung wird durch Bildaktualisierungen nicht
wieder eingeschaltet.

`python tools/build_support_footer.py` erzeugt Bot- und Dashboard-Datei identisch
und schreibt die Inhaltsversion nach `dashboard/lib/advertising-banner.json`.
Alle Dashboard-Vorschauen verwenden die gemeinsame URL aus
`dashboard/lib/advertising-banner.ts` mit dieser Version als Cache-Parameter.
Dadurch wird ein bisher im Browser gespeichertes schwarzes Banner abgelöst.

Gespeicherte Supportfall-Nachrichten und Bewertungs-DMs werden bei der regulären
Wartung anhand ihrer gespeicherten Bildversion aktualisiert. Bestehende
Abmeldepanels berücksichtigen die Inhaltsversion in ihrem Fingerabdruck und
werden bei einer neuen Version erneut bearbeitet. Die ursprünglichen
Nachrichten-IDs bleiben erhalten; dafür werden keine neuen Nachrichten oder
Pings gesendet. Die Aktualisierung ist nach erfolgreicher Bearbeitung erledigt;
bei fehlenden Rechten greift die bestehende Wiederholungslogik. Historische
Supportkarten werden in kleinen Gruppen von höchstens drei Fällen je
Wartungsdurchlauf nachgezogen; reguläre Statusänderungen haben Vorrang.

Neu gesendete Team-Updates und ihre DMs verwenden direkt die gemeinsame Datei.
Historische Team-Update-Nachrichten speichern bisher keine Discord-Nachrichten-ID
und können deshalb nicht zuverlässig nachträglich ersetzt werden. Dafür werden
keine Kanal- oder DM-Verläufe durchsucht und keine alten Meldungen erneut gesendet.

Die Animation behält 20 unterschiedliche Bilder mit je 100 ms und Endlosschleife;
nur der Hintergrund ist transparent. Logo, Schrift und animierte Linien bleiben
sichtbar. Die Akzentfarben anderer Module werden dadurch nicht verändert.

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

## Globaler Premium-Schalter

Unter **Server → Premium → CloudTIX-Werbebanner** gibt es einen übergeordneten
Schalter. Nur aktives Premium dieses Servers erlaubt das Abschalten; ein
Dashboard-Testerzugang ohne Server-Freischaltung reicht nicht. Bei Ablauf wird
die Werbung wieder eingeblendet, auch wenn eingefrorene Module weiterlaufen.

„Aus“ entfernt ausschließlich die ausgelieferten CloudTIX-Werbebilder aus neuen
und aktualisierten Modulnachrichten, einschließlich zugehöriger DMs. Eigene
Bilder, Dateien, Buttons, Erwähnungsregeln und Nachrichten-IDs bleiben erhalten.
„An“ erlaubt die Banner wieder; einzelne Modul-Einstellungen werden nicht
überschrieben. Historische Nachrichten werden dafür nicht durchsucht oder neu
gesendet. Sie behalten ihren Inhalt, bis das jeweilige Modul sie aktualisiert.

Die gemeinsame Discord-Transportschicht berücksichtigt den Schalter auch bei
Components V2, Embeds, Interaktionsantworten, Webhooks und gemischten Uploads.
Nur die eigene Bannerdatei wird entfernt; übrige Upload-Indices werden korrekt
neu zugeordnet. Eigene Benutzerdateien mit demselben Dateinamen bleiben erhalten.
Bei serverbezogenen DMs muss die Ansicht `_cloudtix_guild_id` setzen, damit die
Einstellung des auslösenden Servers greift. Der Premium- und Konfigurationscache
wird beim Speichern sofort erneuert und ansonsten höchstens 30 Sekunden benutzt.

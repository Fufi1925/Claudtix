# Normal und Weihnachten

Unter **Mein Konto → Persönliche Einstellungen → Website-Design** kann jeder
angemeldete Nutzer zwischen **Normal** und **Weihnachten** wechseln. Die Auswahl
wirkt sofort auf öffentliche Website und alle Dashboard-Schalen. Sie wird
automatisch **pro tatsächlicher Nutzer-ID in diesem Browser** gespeichert;
eine zusätzliche Betätigung von „Einstellungen speichern“ ist nicht nötig.
Diese lokale Designauswahl wird nicht als geräteübergreifend synchronisiert
ausgegeben. Bei gesperrtem Browserspeicher bleibt sie für den Besuch aktiv und
die Oberfläche zeigt den fehlenden Speichervorgang an.

Normal ist der Standard und behält das zuvor wiederhergestellte Design.
Ein anderes Konto und abgemeldete Besucher übernehmen die Auswahl nicht.
Gleichzeitige Tabs desselben Kontos synchronisieren die Auswahl über das
Storage-Ereignis. Es gibt keine Premium-Sperre oder automatische Umschaltung
nach Datum. Hell/Dunkel und die bisherigen Konto-/Cloudy-Einstellungen bleiben
unabhängig bedienbar.

Weihnachten verwendet Tannengrün, warme Goldakzente und frostige Kartenkanten.
Ein einziges dekoratives Canvas lässt je nach Fensterbreite ungefähr 0,7 bis
1,65 Flocken pro Sekunde langsam von oben fallen. Höchstens 48 normale Flocken
und 36 kurzlebige Partikel nach Cloudys Schütteln existieren gleichzeitig.
Nur echte Kollisionen mit sichtbaren Kartenkanten erzeugen Ansammlungen.
Die Schneehöhe ist auf sieben Pixel begrenzt; auf Cloudy auf 4,5 Pixel. Ihre
Kontur wird während der Bewegung verfolgt. Nach sechs gelandeten Flocken
schüttelt sie sich, die Ansammlung verschwindet und etwas Schnee rieselt seitlich
weg. Zwischen zwei Reaktionen liegen mindestens 28 Sekunden. Ihre bisherigen
Accessoires und Verhaltensweisen werden nicht umkonfiguriert.

„Schneefall pausieren“ stoppt neue Flocken; die Winterfarben bleiben erhalten.
Versteckte Tabs und bewusst pausierte Seiten stoppen die Simulation ebenfalls.
Beim Fortsetzen wird keine verstrichene Zeit nachgeholt. Die vorhandene
Website-Bewegungsregel gilt: Desktop bleibt animiert, kleine Touch-Geräte mit
reduzierter Systembewegung erhalten die ruhige, unbewegte Variante.

Das Canvas nimmt keinen Fokus und keine Maus-/Touch-Ereignisse an und wird
von Screenreadern ignoriert. Karten behalten beim Scrollen ihre echte Position.
Popovers, Dialoge und nutzereigene Discord-Nachrichtenvorschauen sind keine
Schnee-Ablageflächen. Neue geeignete Karten können `data-snow-surface` tragen;
`data-snow-exclude` schließt eine Fläche aus. Normal schaltet das Canvas ab und
entfernt alle saisonalen Animationen und Listener der Schneeszene.

## Prüfen

`dashboard/tests/christmas-snow.test.cjs` prüft mit deterministischen Flocken
langsamen Start, tatsächliche Kollisionen, verdeckte untere Karten, Höhengrenzen,
Cloudys Reaktion, begrenzte Partikel und Schutz gegen Zeitsprünge. Weitere
Prüfungen betreffen ungültigen Browserspeicher und getrennte Nutzer-IDs.

`tools/check_christmas_theme.cjs` verwendet die echten React-Komponenten und
beide CSS-Transformationen in Chromium. Konten und API-Antworten sind synthetisch.
Er prüft Auswahl und Tastatur, Neuladen, Kontowechsel, Abmeldung, verschiedene
Seiten/Schalen und Hell/Dunkel, Pause, Bewegungspräferenzen, echte Schneeablage
und Cloudys Reaktion mit vorgespulter Zeit. Canvas-Pixel werden ausschließlich
als Anzahl ausgewertet; keine Bildschirmfotos oder HTML-Exporte entstehen.

Es sind keine neuen Servervariablen, Backend-Routen oder Bot-Starter nötig.

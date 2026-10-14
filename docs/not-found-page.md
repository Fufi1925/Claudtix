# CloudTIX-404-Seite

Ungültige Seitenadressen zeigen eine kompakte, mittig ausgerichtete Karte auf
schwarzem Hintergrund mit weißen Punkten. Auf der oberen Kartenkante sitzt
Cloudy mit dem bereits vorhandenen CloudTIX-Vektorbild. Eine lokale Überlagerung
zeigt animierte Spiralaugen, Blinzeln und einen verwirrten Mund. Die Figur wackelt
leicht; über dem Kopf schweben ein Fragezeichen und zwei kleine Sterne. Die normale
Cloudy-Figur auf anderen Seiten wird dadurch nicht verändert.

Die Karte erklärt kurz, dass die Seite fehlt oder verschoben wurde. „Zurück“ nutzt
den vorhandenen Browserverlauf; ohne vorherigen Verlauf führt der Knopf zur
Startseite. „Zur Startseite“ ist immer als direkter Link verfügbar. Texte wechseln
entsprechend der bestehenden Sprachwahl zwischen Deutsch und Englisch.

Auf der tatsächlichen 404-Seite werden die öffentliche Navigationsleiste, ihre
Fußzeile und der frei schwebende Theme-Schalter ausgeblendet. Die Selektoren sind
auf den 404-Marker begrenzt. Der Hauptbereich bleibt auch bei eingeschaltetem
Hellmodus schwarz. Die beiden Schaltflächen haben mindestens 46 Pixel Höhe;
Kartenbreite und Schriftgrößen passen sich schmalen Bildschirmen an. Bei
`prefers-reduced-motion` entfallen die Animationen, die Illustration bleibt sichtbar.

Next.js verwendet weiterhin seine normale Not-Found-Behandlung. Die Seite besitzt
den Titel „Seite nicht gefunden“ und eine Noindex-Angabe. Es gibt keine Weiterleitung
zu einer künstlichen Erfolgsseite und keine neuen externen Medien oder Abhängigkeiten.

Dateien: `dashboard/app/not-found.tsx`,
`dashboard/components/not-found-page.tsx` und `not-found-page.css`.
`public-footer.tsx` erhält nur einen Marker zur gezielten Gestaltung der 404-Seite.

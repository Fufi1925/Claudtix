# Mobile Startansicht nach der Bildvorlage

Die Reihenfolge des mobilen Einstiegs wurde entsprechend 470027.jpg korrigiert:
Navigation, Überschrift, Beschreibung und zwei Aktionsbuttons; darunter Logo,
drei schwebende Funktionskarten und der große CloudTIX-Schriftzug mit dem
ursprünglichen dunklen Verlauf. Die zusätzliche Badge und der Scrollhinweis
werden auf Handys ausgeblendet. Die Buttons stehen auch bei 320 Pixel Breite
nebeneinander und haben mindestens 45 Pixel hohe Berührungsflächen.

Die Anpassung betrifft ausschließlich die CSS-Regeln bis 700 Pixel Breite.
Die kompakte Handyvorschau, automatische Vergleichsanimation und Zahlenanimation
bleiben erhalten. Es wurden keine Pakete oder Secrets geändert.

Prüfungen: Produktionsbuild einschließlich TypeScript erfolgreich; git diff
--check erfolgreich. Chromium bei 320x568, 360x740, 390x844, 430x932, 768x1024
und 1440x1000; Deutsch/Englisch und zusätzlich reduzierte Bewegung auf 390x844.
Die Überschrift beginnt mobil bei y=92 direkt unter der Navigation; beide
Buttons sind in allen geprüften Handygrößen beim Einstieg sichtbar. Bei
390x844 endet die gesamte Logo-Grafik bei y=673,5; Schriftzug und alle drei
Karten sind sichtbar. Auf kurzen 320x568-Geräten folgt die Grafik regulär
unterhalb des ersten Bildschirms, ohne sie zu stauchen.

Alle vier Vorschaukapitel, die automatische Vergleichsanimation, die manuelle
Auswahl und die einmalige Zahlenanimation über den echten lokalen BFF mit
isoliertem Testbackend weiterhin erfolgreich geprüft. Kein horizontales
Überlaufen, keine JavaScript-Fehler. Root 200, alte Testroute 308 auf /.
Screenshots und Protokolle liegen lokal unter output/homepage-mobile-reference.

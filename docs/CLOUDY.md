# Cloudy

Cloudy ist eine kleine weiße Begleitwolke auf der Website. Sie erscheint ab
1024 Pixeln Fensterbreite auf Geräten mit präzisem Zeiger und Hover-Unterstützung.
Auf Mobilgeräten erscheint die schwebende Figur nicht.

## Benutzung

- Die Augen folgen dem Mauszeiger. Cloudy schwebt ruhig und sucht in Abständen
  einen anderen freien Platz oberhalb einer sichtbaren Karte.
- Der erste Klick stellt Cloudy vor. Weitere Klicks zeigen Herzen, ein fröhliches
  Gesicht und eine kurze Schüttelbewegung. Die Texte folgen der gewählten
  Website-Sprache (Deutsch oder Englisch).
- Beim ersten Dashboard-Besuch eines angemeldeten Kontos folgt eine Einführung
  mit unscharfem Hintergrund. Cloudy erklärt die tatsächlich sichtbare
  Navigation, die Serverauswahl, Premium und das Kontomenü. Die Einführung kann
  übersprungen, mit Escape geschlossen oder schrittweise durchlaufen werden.
- Unter **Konto → Einstellungen → Cloudy** lassen sich die Figur ausblenden
  und die Dashboard-Einführung erneut starten. Auch die Sprechblase enthält
  für angemeldete Nutzer den Einstieg zum erneuten Rundgang.
- Sichtbarkeit und abgeschlossene Einführung werden am Konto gespeichert.
  Ein lokaler Cache überbrückt Verbindungsfehler; ausstehende Bestätigungen der
  Einführung werden beim nächsten Laden, Wiederverbinden oder Sichtbarwerden
  des Tabs erneut übertragen.

## Aufbau

- `dashboard/components/cloudy/`: Provider, animierte SVG-Figur, Szene,
  Einführung, Kontoeinstellung und Styles. Die Szene wird erst auf passenden
  Desktop-Geräten dynamisch geladen und als Portal unter `document.body`
  gerendert. Karten können die Wolke dadurch nicht abschneiden.
- `dashboard/lib/cloudy.ts`: sichtbare Oberflächen, Hindernisse, freie Plätze
  und kollisionsfreie Flugwege. Explizite Oberflächen können mit
  `data-cloudy-perch` gekennzeichnet werden. Landepunkte liegen oberhalb der
  Kartenkante, nicht innerhalb einer Karte. Wenn kein freier Platz vorhanden
  ist, wartet Cloudy ausgeblendet auf eine Layoutänderung. Wenn ein anderer
  Platz nur durch eine Karte erreichbar wäre, bleibt sie an ihrem bisherigen
  Platz.
- Die normale Bewegung pausiert bei Hover, Fokus, offenen Sprechblasen und
  Dialogen. Scrollen, Fensteränderungen und Layoutänderungen aktualisieren die
  Landeposition; Mausbewegungen lösen keine Layoutsuche aus.
- Die Einführung nutzt `data-cloudy-tour` an vorhandenen Navigationselementen.
  Sie stellt keine zusätzlichen Berechtigungen bereit. Der Fokus bleibt im
  Dialog und kehrt beim Schließen zurück. Andere Hinweise warten bis nach der
  Einführung; bereits offene Dialoge haben Vorrang.
- Bei `prefers-reduced-motion` entfallen Flug-, Schwebe-, Herz- und
  Schüttelanimationen. Die Rückmeldung bleibt als Gesicht und Sprechblase
  sichtbar. Versteckte Browser-Tabs pausieren die Szene.

## Speicherung und Zugriff

`GET/PATCH /api/bot/bot/account/{user_id}/companion` wird im Dashboard nur für
die ID der angemeldeten Sitzung freigegeben. Der Bot speichert
`cloudy_enabled` und `cloudy_intro_version` in `db/account_preferences.db`.
Bestehende Datenbanken erhalten die beiden Spalten additiv. Andere
Kontoeinstellungen bleiben erhalten. Datenexport und Kontolöschung erfassen
die Cloudy-Einstellungen zusammen mit der bestehenden Kontopräferenzzeile.

Der Client darf `enabled` und `complete_intro` als Wahrheitswerte senden.
Die Version der Einführung wird auf dem Server festgelegt; der Client kann
keine beliebige Versionsnummer schreiben.

## Durchgeführte Prüfungen

Produktionsbuild des Dashboards (einschließlich TypeScript-Prüfung) und
Python-Kompilierung der geänderten Backend-Dateien. Die Darstellung und
Interaktionen im Browser sowie der Live-Deploy wurden nicht geprüft.

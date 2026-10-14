# Navigation im User-Dashboard

Die Server-Sidebar ist nach Aufgaben geordnet. Jede Kategorie enthält zwei bis
fünf Module; Verifizierung bietet zusätzlich den bestehenden Unterpunkt User Pull.
Alle bisherigen 55 unterschiedlichen Server-Routen bleiben erreichbar. Owner-Konsole
und KI werden weiterhin nur bei vorhandenem Zugriff angezeigt.

## Schnell finden

- Übersicht, Einstellungen und Hilfe sind direkt im oberen Schnellzugriff erreichbar.
- Die Suche durchsucht Namen, Kategorien, Routen und zusätzliche Suchbegriffe.
  `Verify` findet Verifizierung, `Gewinnspiel` findet Giveaways und `Rollen Auto`
  findet Auto-Rolle. Umlaute und `ß` müssen nicht exakt eingegeben werden.
- Enter öffnet den ersten Suchtreffer. Am PC fokussiert `/` das Suchfeld.
- Beim Öffnen einer Kategorie schließt sich die vorherige. Die Kategorie der
  aufgerufenen Seite öffnet sich automatisch, auch beim Aufruf über einen Favoriten.
- Suchergebnisse nennen ihre Kategorie, damit gleichartige Namen unterscheidbar sind.

## Kategorien

Sicherheit · Moderation · Ankommen & Abschied · Rollen & Namen · Nachrichten ·
Befehle · Community & Spiele · Tickets & Support · Voice & Musik · Team & Zugriff ·
Logs & Einladungen · Design & Premium · Server einrichten.

Bot-Design, Backups, Server-Statistiken und Befehle befinden sich dadurch in den
passenden Bereichen. Die alte Sammelkategorie Mitglieder ist auf Ankommen,
Rollen und Community verteilt. Support und Team-Aufgaben haben eigene Bereiche.

## Favoriten und Konto

Anheften funktioniert weiterhin über das Pin-Symbol oder Alt+P auf einem Link.
Gespeicherte Favoriten bleiben erhalten, weil ihre bisherigen Routen-Schlüssel
unverändert verwendet werden. Drei Favoriten erscheinen direkt, weitere über
„Weitere Favoriten“. Ein angeheftetes Modul bleibt zusätzlich in seiner Kategorie
sichtbar. Zuletzt geöffnete Seiten bleiben in einem optionalen aufklappbaren Bereich.

Konto, Support und Website bilden einen kompakten Fußbereich. Auf dem PC sitzt
Einklappen/Ausklappen im Kopf der Sidebar. Die kompakte Ansicht zeigt Kategorie-
Symbole; ein Klick erweitert die Sidebar und öffnet die gewählte Kategorie.

## Handy

Die Navigation öffnet als Drawer mit bis zu 360 Pixeln Breite und nutzt die
verfügbare Bildschirmhöhe. Links, Kategorien und Pin-Schaltflächen bieten mindestens
44 Pixel hohe Touch-Flächen. Der Inhalt scrollt, während Konto und die beiden
Fußlinks erreichbar bleiben. Sprache und ein einzelner Hell/Dunkel-Schalter stehen
am Ende des scrollbaren Bereichs. Auf Tablets und PC bleiben die vorhandenen
Einstellungen in der Kopfzeile verfügbar.

Escape, der Schließen-Knopf oder ein normaler Navigationsklick schließen den Drawer.
Der Seiteninhalt ist währenddessen inert; Tastaturfokus bleibt im Drawer und kehrt
beim Schließen zum auslösenden Element zurück. Im Querformat kann die gesamte
Navigation scrollen, einschließlich des Fußbereichs.

## Umsetzung

- `dashboard/lib/workspace-navigation-items.ts`: Kategorien, bestehende Routen und Suchbegriffe.
- `dashboard/components/dashboard/workspace-navigation.tsx`: Suche, Favoriten, Accordion und Drawer.
- `dashboard/components/dashboard/workspace-sidebar.css`: Gestaltung ausschließlich für das User-Dashboard.

Das Admin-Dashboard verwendet weiterhin seine eigene Navigation. Rechteprüfungen,
Premium-Sperren und Bot-Einstellungen werden durch diese UI-Änderung nicht verändert.

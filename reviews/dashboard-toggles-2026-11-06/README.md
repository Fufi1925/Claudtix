# Animierte Schiebeschalter im Dashboard

53 bisher quadratische Checkbox-Stellen in 26 Komponenten des User- und
Admin-Dashboards verwenden jetzt DashboardToggle. Links ist aus, rechts an;
der runde Knopf gleitet in 200 ms. Enthalten sind Abmeldungen/Sonderabmeldungen,
Werbebanner, Nicknames, KI, Case-Menü, Teamlisten, Vorlagen, Backups, Nutzer-
und Serververwaltung sowie Premium-/Admin-Formulare.

Der gemeinsame Baustein gibt genau ein natives Checkbox-Input aus. Bestehende
checked/defaultChecked-, disabled-, required-, name-/value-, aria- und onChange-
Eigenschaften werden ohne eigene Zustandskopie oder zusätzlichen Klickhandler
weitergereicht. Labels, Formularvalidierung, FormData, Reset, Mischzustand und
Refs bleiben damit nutzbar. Die feste Geometrie überschreibt alte Quadratgrößen;
Styles wirken über die Komponentenklasse auch in ausgelagerten Dialogen.

Dunkel/Hell, festes Monochrom, sichtbarer Tastaturfokus, deaktivierte Felder und
System-Kontrastfarben berücksichtigt. Die bestehende Bewegungsregel bleibt:
Desktop animiert; Touch-Geräte mit reduzierter Bewegung ohne Übergang.
Vorhandene runde Modulschalter und der eigene Support-Warteraum-Schalter behalten
ihre vorhandene Funktion. Öffentliche Login-/Befehlsseiten sind nicht Teil des
Dashboard-Auftrags. Keine Bot-Änderung oder neue Startdatei erforderlich.

Tatsächlich geprüft: TypeScript ohne Fehler; AST-Abgleich mit Ausgangscommit
5458621e bestätigt sämtliche ursprünglichen Attribute und Handler an allen
53 Stellen. Funktionale Browserprüfung mit realer gemeinsamer Komponente und
14 Feldern unter echten Modul-/Admin-/Monochrom-Styles. 44×24-Geometrie,
tatsächlicher CSS-Übergang des Knopfes, Label-/Tastatur-Klicks genau einmal,
Sperren, Pflichtfelder, FormData/Reset, Ref/Mischzustand und Dialog-Portal geprüft.
Vorhandene Radix-/Warteraum-Schalter bleiben nutzbar. Hell/Monochrom, Desktop-
und Touch-Bewegungsregeln, System-Kontrastmodus und schmale Formulare bestanden.

Zusätzlich echte Abmeldungs-/Sonderabmeldungs-Komponenten mit synthetischer API
auf Deutsch/Englisch bedient: Speichern/Neuladen, Rollenlimit, Tagesgrenze,
Dauersperre und Hinweis für alte Bots erfolgreich. Keine Browserfehler,
Screenshots oder HTML-Exporte. Keine private Produktionssitzung verwendet.

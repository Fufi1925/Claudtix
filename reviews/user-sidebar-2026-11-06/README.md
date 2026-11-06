# User-Dashboard: sieben klare Navigationsbereiche

Bisherige 14 Funktionsgruppen und verstreute Einzelziele in sieben feste Bereiche
zusammengeführt: Server, Sicherheit, Mitglieder, Nachrichten, Team, Support sowie
Voice & Musik. Oben stehen nur Übersicht und Hilfe. Lange Listen erhalten kurze
Zwischenüberschriften statt weiterer ausklappbarer Gruppen. Eigene Kategorie-Icons,
kurze Beschreibungen und eine dezente Markierung der aktuellen Gruppe schaffen
eine einheitliche Hierarchie ohne Modulzähler an jeder Gruppenüberschrift.

Alle bisherigen Ziele, bedingten Freigaben, Support-Zähler, Suchbegriffe und
Premium-Markierungen bleiben vorhanden. Der Abgleich prüft acht Kombinationen
aus Owner-Konsole, KI-Assistent und Custom Bot: jeweils dieselben 64 bis 67
Zieladressen mit denselben Freigaben/Metadaten. Favoriten nutzen weiterhin die
bestehenden relativen Funktionsschlüssel je tatsächlichem Nutzer.

Discord-Nickname und Roblox-Nicknames sind nun eindeutig unterschieden.
Suche berücksichtigt Kategorien und Zwischenüberschriften auf Deutsch und Englisch.
Die passende Gruppe öffnet sich auch bei Unterseiten wie Sonderabmeldungen.
Geschlossene Gruppen sind im normalen Workspace über das native hidden-Attribut
auch von der Tastatur aus verborgen. Die besondere graue Serveransicht verwendet
dieselbe Hierarchie und öffnet ebenfalls nur eine Gruppe. Ihre eingeklappte Sidebar
zeigt Kategorie-Icons statt einer langen Liste sämtlicher Module.

Nur User-Navigation und deren Übersetzungen/Styles angepasst. Keine Bot-Änderung,
keine neue Startdatei oder Variablen nötig. Keine Screenshots oder HTML-Exporte.
Browserprüfung mit realen Komponenten und Next-Routing, synthetischen Nutzern und
Zugriffsflags; keine private Produktionssitzung verwendet.

Tatsächlich geprüft: TypeScript ohne Fehler, drei gezielte Designprüfungen,
Abgleich aller acht Zugriffskombinationen sowie funktionale Browserprüfung der
beiden echten Sidebar-Komponenten mit Next-Routing. Suchkontext auf Englisch,
Favoriten nach Neuladen und Serverwechsel, getrennte Nutzerkonten, Rollenflags,
Unterseiten, Tastatur und die eingeklappten Ansichten erfolgreich geprüft.
Keine Browserfehler. Nachweise liegen als JSON/Text vor; keine Bilder/HTML.
Eine alte CSS-Regel, die die Kategorieknöpfe der eingeklappten grauen Ansicht
versteckte, wurde dabei entfernt und der Ablauf erneut erfolgreich geprüft.

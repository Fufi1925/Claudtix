# Server-Beta und Case-Menü: PC-Vergleich

`index.html` enthält alle Bilder eingebettet und kann offline geöffnet werden. `pc-review.zip` enthält zusätzlich vollständige PNG-Dateien, Prüfprotokolle und diese Hinweise.

- Ausgangsstand: `7ee0ef710e3ce0881a3ba0e1500e4dd9480f6e7c`.
- Implementierung: `f3cf1e6b9260134c52e245639a87e7c41a7dabc9`.
- Desktop 1440 × 1000, Deutsch, dunkles Design, jeweils ganze Seite. Keine Handy-Bilder.
- Echte alte und neue Komponenten in isolierter Vorschau-Shell mit synthetischen API-Daten, keine realen Konten, privaten Sitzungen oder Server-Schreibzugriffe.
- Das Case-Menü ist neu. Der ehrliche Vorher-Zustand ist die tatsächliche Next-404 des alten Quellstands. Es existiert kein alter Case-Editor für einen Vergleich.
- Admin-Beta: alter Antragsbereich gegenüber neuer Server-Freischaltung; alte Premium-Anträge bleiben aufklappbar.
- Nachher zusätzlich: Sperre ohne offizielle Beta-Freigabe. Premium-Sperre und englische Oberfläche im Browser geprüft.

145 Backend-Tests (Cases, RP, Claudex), 17 BFF-Zugriffstests und vier Startertests erfolgreich. TypeScript und vollständiger Website-Build erfolgreich. Zustellung und Discord-Interaktionen ausschließlich mit Test-Doubles geprüft; keine echten DMs oder Strafen ausgelöst. `browser-checks.json` enthält die geprüften Oberfläche-Abläufe.

Bedienung und Laufzeitgrenzen: `docs/case-menu.md`. Die Website kann direkt veröffentlicht werden. Für den Hauptbot muss die neu bereitgestellte, auf den finalen Release-Commit gepinnte `start.py` auf Infynix ersetzt und der Bot neu gestartet werden. Keine neuen Secrets; bestehende Konfiguration und Daten bleiben erhalten.

Zusätzlich geprüft: Weiterleitung der Case-API an eigene Premium-Bots, Sperre fremder Server und globaler Admin-Endpunkte im Worker sowie Server-Sprachkontext ohne Umschreiben eigener Nachrichtentexte. Die sichtbare Oberfläche entspricht weiterhin dem dokumentierten Implementierungs-Commit; der aktuelle Runtime-Commit steht in der beigefügten Infynix-Release-Metadatei.

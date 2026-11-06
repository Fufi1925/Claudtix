# Admin-Tab Sicherungen: neuer Aufbau

Ausgangsstand: 069a9484. Der Admin-Tab stapelte Umzug, Datenbank-Snapshots,
JSON-Gesamtexport und Server-Konfigurationen samt mehreren dauerhaften Owner-Code-
Feldern untereinander. Neu: drei Bereiche — Sicherungen, Datei wiederherstellen
und Server übertragen. Die Hauptaktionen Sicherung erstellen und Archiv
herunterladen bleiben direkt erreichbar. Statuskarten und eine durchsuchbare,
chronologisch sortierte Liste machen Wiederherstellungspunkte übersichtlich.

Doppelte Überschriften/Download-Wege, lange Standard-Dateilisten und der alte
pauschale Railway-Hinweis entfallen. JSON-Kompatibilität ist als erweiterter
Bereich erhalten; ZIP ist der vorrangige Dateiaufbau. Dateidetails werden erst
auf Wunsch aufgeklappt. Die allgemeine Server-Zurücksetzen-Aktion gehört nicht
mehr in diesen Admin-Sicherungstab; das vorhandene User-Serverpanel bleibt gleich.

Ein kurzer Dialog bestätigt Löschen/Wiederherstellen und fragt bei bisher
TOTP-geschützten Aktionen einen frischen Owner-Code ab. Codes bleiben nur im
Dialogzustand, werden nach jedem Versuch geleert und nie im Browser gespeichert.
ZIP-Prüfung und Vollständigkeitsfreigabe gehen dem Einspielen voraus. JSON zeigt
Inhalt und die bisherigen Merge-/Global-Optionen. Server-Import benennt den
Zielserver und warnt bei abweichender Quelle. Alle bisherigen Backend-Endpunkte
und Freigaben bleiben bestehen; ein API-Leseaufruf akzeptiert zusätzlich ein
AbortSignal. Ein gemeinsamer synchroner Lock verhindert parallele Aktionen,
Ladevorgänge erhalten Timeout/Abbruch und einen Schutz vor veralteten Antworten.

Tatsächlich geprüft: TypeScript ohne Fehler. Funktionale Browserprüfung echter
Komponenten samt gemeinsamem Tab-Kopf, Dialogen und Next-Routing mit ausschließlich
synthetischen API-Antworten und Dateien. Erstellen, Suche, Neuladen, Löschen mit
Abbruch/Bestätigung, Owner-Code-Validierung, abgelaufener Code und frischer Versuch,
Archiv-/Snapshot-Downloads mit Header, unvollständiges/vollständiges ZIP und
Prüfung vor Schreiben, gemeinsamer Lock, ungültiges JSON, JSON-Vorschau und
Merge/Global-Flags, JSON-Download, Server-Export/Import mit Zielprüfung,
Deutsch/Englisch, leere Liste, API-Ausfall/Erholung und schmales Layout bestanden.
Die beiden absichtlich erzeugten API-Fehler wurden als erwartet klassifiziert;
keine unerwarteten Browserfehler.

Keine echten Backup-Endpunkte angesprochen und keine Produktionsdaten
wiederhergestellt oder gelöscht. Keine Screenshots oder HTML-Exporte.
Auslieferung nur als Dashboard-Update; keine neue Bot-Startdatei erforderlich.

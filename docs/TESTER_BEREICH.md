# Tester-Bereich

## Übersicht

`/dashboard/admin#tester` zeigt genau die letzten fünf Änderungen, neueste
zuerst, jeweils mit Datum, Uhrzeit und einem Link zum vollständigen Bericht.
Der Bereich aktualisiert die Übersicht jede Minute und bietet einen manuellen
Aktualisieren-Button. Tester sehen ihre eigenen Meldungen; Owner sehen alle
Meldungen und können sie bearbeiten. Die Tester-Rolle schaltet weiterhin Premium
frei. Eine Freigabe für den DM-Linktest vergibt keine Dashboard-Rolle.

## Vollständiger Änderungsverlauf

- Archiv: `/dashboard/admin/tester/changelog`
- Einzelbericht: `/dashboard/admin/tester/changelog/<vollständige-Commit-ID>`

Die Archivseite zeigt eine zeitliche Liste, durchsucht Titel und vollständigen
Text, filtert nach Änderungstyp und bietet »Von Anfang an lesen«. Alle Einträge
bleiben über die Seitennavigation erreichbar. Einzelberichte enthalten den
ungekürzten Commit-Text, einen kopierbaren Link mit der eigenen Website-Domain
und Navigation zur vorherigen beziehungsweise nächsten Änderung. »Fehler dazu
melden« öffnet das Tester-Formular mit der betreffenden Änderung vorausgewählt.
Für Commits ohne zusätzlichen Text wird kein Bericht erfunden.

Die zusätzlichen Seiten verlangen dieselben Tester-/Owner-Rechte wie die API.
Sie sind keine öffentlichen Release Notes und werden nicht indexiert.

## Dauerhaftes Archiv

`tools/freeze_history.py` exportiert alle verfügbaren Commits mit vollständigem
Text. Der Docker-Build führt den Export automatisch in einer eigenen Build-Stufe
aus; `.git` gelangt nicht in das Laufzeit-Image. Fehlt Git im Build-Kontext oder
ist der Checkout flach, bleibt die bisherige Datei erhalten und wird ergänzt.
Das mitgelieferte Archiv enthält jetzt 707 bisherige Änderungen.

Beim Bot-Start und beim Lesen werden neue Datensätze anhand ihrer vollständigen
Commit-ID in `db/changelog.db` übernommen. Railway-Deploystände werden zusätzlich
über `RAILWAY_GIT_COMMIT_SHA` und `RAILWAY_GIT_COMMIT_MESSAGE` erfasst, auch wenn
niemand den Tester-Tab öffnet. Ein Runtime-Eintrag ohne vorhandenes Commit-Datum
verwendet den Zeitpunkt der ersten Erfassung. Derselbe Stand wird nicht doppelt
angelegt. Es gibt keine automatische Löschung alter Änderungen.

Die Datenbank gehört wie die übrigen Bot-Daten auf das persistente `db`-Volume.
`CHANGELOG_DB_PATH` kann den Speicherort überschreiben. Ohne persistenten Speicher
überlebt nur das mitgelieferte Archiv einen Austausch des Containers. Einträge,
die weder im Git-Checkout noch im bisherigen Archiv oder einem beobachteten
Deploy enthalten sind, können nicht nachträglich rekonstruiert werden.

## Bugs und Ideen

Der neu aufgebaute Bereich enthält ein aufklappbares Formular, eine durchsuchbare
Liste mit Status-/Typfiltern und Seitennavigation sowie eine Detailansicht.
Auf kleinen Bildschirmen führt die Auswahl direkt zur Detailansicht.

Bug-Meldungen haben getrennte Felder für Bereich, getestete Änderung, Schritte,
erwartetes und tatsächliches Ergebnis, Einschränkung, Umgebung und optionale
Hinweise beziehungsweise einen HTTPS-Screenshot-Link. Ideen haben ein eigenes
Formular für Beschreibung und Nutzen. Entwürfe werden lokal je angemeldeter
User-ID gespeichert; erst das Abschicken speichert die Meldung im Backend.

Die ursprünglichen Meldungen und ihre Antworten bleiben bestehen. Neue Felder
werden der vorhandenen `tester_feedback.db` hinzugefügt. Owner können Status,
Priorität, Zuständigkeit und Duplikat-Verweise ändern und einen Vermerk ergänzen.
Änderungen und ihre Verlaufseinträge werden zusammen gespeichert. Duplikate
müssen existieren und dürfen keine Schleife bilden. Antworten bleiben chronologisch
lesbar. Detail-, Kommentar- und Abstimmungszugriffe respektieren die Sichtbarkeit
der Meldung; ähnliche fremde Meldungen werden Testern nicht zurückgegeben.

## DM-Linktest

`all-page-test` funktioniert per Bot-DM ausschließlich für die User-IDs
`1303627964734246944` und `1033826242270609449`. Jeder der 20 Website-Links wird
einzeln als normaler Link ohne Query-Parameter gesendet. Eine laufende Serie
verhindert nur Wiederholungen desselben Nutzers; beide Nutzer können unabhängig
voneinander eine Serie starten.


## Owner-Löschung und Tester-Freischaltung

- Nur IDs aus `OWNER_IDS` dürfen Bugs endgültig löschen. `ADMIN_IDS`,
  Dashboard-Owner-Rollen und Tester allein erhalten dieses Recht nicht.
  Die Oberfläche verlangt vor der Löschung eine Bestätigung. Antworten und
  Stimmen des Bugs werden in derselben Transaktion entfernt. Andere Meldungen
  bleiben erhalten; Duplikate verlieren ihren Verweis und werden wieder geöffnet.
- Die Tester-Rolle beschränkt die globale Admin-Navigation auf den Tester-Tab,
  auch wenn weitere Teamrollen vergeben sind. Deployment-Owner behalten ihre
  Verwaltungsrechte. Ein manuell eingegebener Hash öffnet keinen verborgenen Tab.
- Tester-Premium gilt unmittelbar für den Account und solange die Rolle besteht.
  Premium-Anzeige, API-Konfigurationsprüfungen und Premium-/Beta-Befehle
  berücksichtigen diese Rolle. Speedrun zeigt auch Early-Access-Vorlagen an.
  Konto- und Serverübersichten kennzeichnen Tester-Zugang ausdrücklich;
  der persönliche Konfigurationszugang und die tatsächliche Server-Zuweisung
  bleiben in der Server-Premium-Ansicht getrennt erkennbar.
- Tester können ihre drei normalen Premium-Serverplätze ohne bezahlte
  Mitgliedschaft zuweisen. Diese Plätze aktivieren auch die Serverfunktionen im
  Bot-Betrieb. Rollenentzug entfernt die Tester-Freischaltung; eine vorhandene
  bezahlte Mitgliedschaft bleibt gültig. Die Premium-Laufzeitdaten und
  Platzzuweisungen werden dafür nicht überschrieben.
- Discord-Verwaltungsrechte und ausdrückliche Serverfreigaben bleiben für
  die Konfiguration erforderlich. Tester erhalten keinen pauschalen Zugriff auf
  fremde Server oder auf Einstellungen, die dem tatsächlichen Serverinhaber
  vorbehalten sind.

## Bot-Einstellungen

`/dashboard/admin#botsettings` enthält eine neue Übersicht für alle vorhandenen
Bot-Einstellungen: Statistiken, Protokolle, Premium-Rolle, öffentliche Links und
Bot-Verhalten. Suche, Bereichsauswahl und Filter helfen beim Auffinden.

Geänderte Felder zeigen den bisher wirksamen Wert an. Werte lassen sich einzeln
zurücksetzen oder gemeinsam speichern/verwerfen; der Schutz vor ungespeicherten
Änderungen bleibt aktiv. Nur geänderte Dashboard-Werte werden gespeichert.
Deployment-Vorgaben bleiben schreibgeschützt. Fehler beim Laden bieten einen
Wiederholen-Button.

Frontend und Backend prüfen Discord-IDs, HTTPS-Links, Discord-Webhook-URLs, den
Präfix und das Statistikintervall (600 bis 86400 Sekunden). Die Backend-Prüfung
erfolgt vollständig vor dem Schreiben. Webhook-Adressen sind standardmäßig
verdeckt; das Audit-Log enthält nur die Namen geänderter Einstellungen.

Standard-Präfix und Statusrotation sind an den Bot-Betrieb angeschlossen:
Neue Server übernehmen den gespeicherten Präfix, bestehende Server behalten
ihren Wert. Der Statuswechsel erfolgt alle 30 Sekunden und lässt sich pausieren
und wieder aktivieren.

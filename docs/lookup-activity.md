# Lookup: Verlauf & Herkunft

Im geschützten Admin-Bereich **Lookup** eine Discord-Nutzer-ID suchen und die
neue Kategorie **Verlauf & Herkunft** öffnen. Sie ist wie der bisherige
Owner-Lookup ausschließlich für konfigurierte Owner nach zusätzlicher
Authenticator-Prüfung verfügbar. Der allgemeine Moderations-Lookup bekommt
dadurch keine zusätzlichen personenbezogenen Daten oder Berechtigungen.

Die Ansicht zeigt auf Deutsch und Englisch:

- erste Dashboard-Erfassung, letzte beobachtete Nutzung, den vorhandenen
  Anmeldezähler und die Zahl noch aufbewahrter Einzelanmeldungen;
- einzelne Anmeldungen mit Datum, Uhrzeit, Zeitzone, grober Browser-/Geräteangabe
  und lokalem Anmeldeziel ohne Query-Parameter oder Fragmente;
- erfolgreiche Verifizierungen je Server mit Zeitpunkt, Methode und Zähler,
  die letzte automatische Mitgliedschaftsprüfung und gegebenenfalls die
  Anforderung einer erneuten Verifizierung;
- den aktuellen Rollenstatus nur dann, wenn das Mitglied im Bot-Cache liegt
  und Verifizierungsrollen konfiguriert sind; frühere Erfolge werden weiterhin
  angezeigt, ohne daraus einen heutigen Status abzuleiten;
- neue OAuth-Freigabeereignisse, Verifizierungsversuche und Zusatzprüfungen,
  Ablehnungen, Prüfungsfehler und tatsächliche Rollenentzüge. Fehlgeschlagene
  Rollenentzüge werden ausdrücklich als Fehler angezeigt;
- bei jedem Ereignis die tatsächliche Quelle, Tabelle und Datensatzkennung.
  Ereignis- und Serverfilter sowie Seitennavigation erleichtern die Suche.

Fehlende Quellen sind als „bisher nicht aufgezeichnet“ oder „vorübergehend nicht
lesbar“ markiert. Die erste Dashboard-Erfassung ist kein behauptetes
Registrierungsdatum. Normale Dashboard-Aufrufe können „zuletzt gesehen“
aktualisieren und zählen nicht als zusätzliche Anmeldung. Alte Zähler können
größer sein als die noch aufbewahrte Einzelhistorie. Nicht gespeicherte frühere
Fehlversuche oder Datenfreigaben werden nicht nachträglich erfunden.

## E-Mail und Datengrenzen

Eine E-Mail-Adresse erscheint ausschließlich aus einer aktuellen, ausdrücklich
mit `email` freigegebenen Discord-Momentaufnahme. Die Standard-Anmeldung und
ihre angeforderten Berechtigungen werden hierfür nicht erweitert. Ohne solche
Freigabe zeigt die Ansicht, dass keine freigegebene Adresse gespeichert ist.
Eine spätere Freigabe ohne `email` ersetzt eine vorherige Adresse. Der
öffentliche GitHub-Abruf und die getrennte geschlossene Inhaber-Anwendung
werden nicht als zusätzliche E-Mail-Quellen benutzt.

Neue Zusatzprotokolle akzeptieren ausschließlich fest benannte Felder und
Werte: Konto-/Server-ID, Ereignisart, Quelle, Zeitpunkt, Methode, Ergebnis,
bekannte Fehlerkategorie, freigegebene OAuth-Berechtigungen und gegebenenfalls
ausführende Konto-ID. Beliebige Datenobjekte, URLs, Freitext, Prüfungsantworten,
IP-Adressen, Passwörter, Tokens, rohe User-Agents und private Nachrichten
werden nicht übernommen. Die Auswertung bestehender Datenbanken liest nur
explizit ausgewählte Spalten; insbesondere keine OAuth-Grant-/Token-Tabellen
oder Datensätze der getrennten geschlossenen Inhaber-Anwendung.

## Speicherung und Betrieb

Neue Zusatzereignisse liegen in `db/lookup_activity.db`, maximal 1.000 pro Konto
für höchstens 90 Tage. Der vorhandene Hintergrunddienst bereinigt sie jede
Minute. Die Abfrage kombiniert diese mit maximal 200 aufbewahrten
Einzelanmeldungen aus der vorhandenen 90-Tage-Historie und den letzten 200
vorhandenen Verifizierungserfolgen. Serverzähler und der jüngste Erfolg je
Server werden über alle vorhandenen Erfolgsprotokolle ermittelt. Diese Grenzen
werden in der Oberfläche genannt. Es entsteht weder eine vollständige
Surfchronik noch eine Liste aktuell aktiver Sitzungen.

Zusatzereignisse und Verifizierungserfolge sind in Kontodatenexport und
Kontolöschung einbezogen. Bei Löschung eines ausführenden Kontos wird dessen
ID auch aus den Zusatzereignissen anderer Konten entfernt. Servervorlagen
schließen die neuen persönlichen Ereignisse aus. Ganze Datenbanksicherungen
können sie wie die übrigen Daten für Wiederherstellung behalten.

Metadaten-Schreibfehler unterbrechen weder Anmeldung noch Rollenvergabe oder
Rollenentzug. Sie werden ohne Eingabedaten als technische Warnung gemeldet.
Die Owner-/Sitzungsbindung und der zusätzliche Authenticator-Zugang werden
vor der Suche und unmittelbar vor Rückgabe der gesammelten Ergebnisse geprüft.

## Tatsächlich geprüfte Abläufe

- 13 isolierte Tests: Quellenlücken, Zeitumrechnung, Rollenstatus, Datenfilter,
  fremde Konten, 90-Tage-/Mengengrenze, Ausfallverhalten, freigegebene E-Mail,
  gültige große IDs, Authenticator-Grenze, echte Verifizierungs-Wrapper,
  Kontodatenexport/-löschung und Ausschluss aus Servervorlagen.
- 19 vorhandene Owner-/OAuth-Tests sowie die bestehenden Datenschutz- und
  Verifizierungsprüfungen mit isolierter Testhülle.
- 95 vorhandene Dashboard-Tests; TypeScript-Prüfung und
  Next.js-Produktionsbuild erfolgreich.
- Browserprüfung mit dem echten Lookup-Tab auf Deutsch und Englisch:
  Kategorie, Quellen, historischer/aktueller Status, Filter, Seitennavigation,
  freigegebene/fehlende E-Mail, Desktop/Mobil ohne JavaScript-Fehler oder
  horizontalen Überlauf; Screenshot kontrolliert.

Die Prüfungen benutzen temporäre Datenbanken und künstliche Discord-Daten.
Es werden keine echten Nutzeranmeldungen oder Discord-Aktionen ausgelöst.

```sh
.venv/bin/python bot/tests/test_lookup_activity.py
node tools/test_lookup_activity_browser.cjs
```

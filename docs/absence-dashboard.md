# Abmeldung im Server-Dashboard

Der neue Bereich **Abmeldung** enthält Konfiguration, Abmeldungen,
Audit-Log und Live-Stats. Er ergänzt die bestehende Teamplanung um ein
eigenständiges System zur sofortigen Selbstabmeldung. Bestehende
genehmigungspflichtige Abwesenheitsanträge und Schichtdaten bleiben unverändert.

## Einrichtung

1. Im Dashboard unter **Team-Alltag → Abmeldung** einen Textkanal auswählen,
   das Modul aktivieren und speichern. Der Bot benötigt **Kanal ansehen**,
   **Nachrichten senden**, **Links einbetten** und **Dateien anhängen**.
2. **Grund abfragen** und **Dauer abfragen** sind getrennte Schalter.
   Eingeschaltete Fragen sind Pflichtfelder im privaten Discord-Formular.
   Ausgeschaltete Fragen werden nicht gestellt und nicht als Antwort gespeichert.
   Ohne Dauer bleibt die Abmeldung bis zur Rückmeldung aktiv.
3. Optional einen eigenen Titel und Panel-Text mit der vorhandenen
   Custom-Emoji-Auswahl eingeben. Leere Felder verwenden die Standardtexte
   der Serversprache; eigene Texte werden nicht übersetzt.
4. **Panel senden** beziehungsweise **Panel aktualisieren** drücken.
   Der Bot verwendet Components v2 und speichert die Nachrichten-ID.
   Aktualisieren im gleichen Kanal bearbeitet die vorhandene Nachricht.
   Bei einem Kanalwechsel wird das neue Panel erst durch diesen ausdrücklichen
   Aufruf veröffentlicht; die alten Bedienelemente werden anschließend ungültig.

Das kleine animierte Banner ist dieselbe Datei `support-footer.gif` wie im
Support-Warteraum. Es ist standardmäßig eingeschaltet. Nur ein Server mit
aktiver Premium-Berechtigung kann es ausblenden. Die API erzwingt diese Regel;
bei abgelaufenem Premium zeigt der Bot es bei der nächsten Panelaktualisierung
wieder an. Die Wartung prüft bestehende Panels regelmäßig, ungefähr alle
30 Sekunden zuzüglich laufender Discord-/Datenbankabfragen. Eine gelöschte oder
bei einem Neustart möglicherweise bereits versandte Nachricht wird nicht
automatisch als zweites Panel neu veröffentlicht.

## Premium: Chat-Log im Panel-Kanal

Unter **Konfiguration → Chat-Log im Panel-Kanal · Premium** lässt sich die
neue Option aktivieren und speichern. Sie ist standardmäßig aus. Das Dashboard
sperrt den Schalter ohne aktive Server-Premium-Berechtigung; die API lehnt ein
unberechtigtes Einschalten ab. Auch vor dem tatsächlichen Versand wird Premium
geprüft. Nach Premium-Ablauf gibt es keine weiteren öffentlichen Abmeldeposts;
DMs, Abmeldungen und das normale Panel funktionieren weiter. Das Abschalten
bleibt möglich. Zuvor private Abmeldungen werden durch Einschalten nicht
nachträglich veröffentlicht. Ein vor dem Einschalten geöffnetes privates
Grund-Formular bleibt für diese Abmeldung privat.

Bei einer neuen Abmeldung wird zuerst eine Components-v2-Karte mit den
vorhandenen CloudTIX-Custom-Emojis für Mitglied, Grund, Beginn, Dauer und
geplante Rückkehr gesendet. Nicht abgefragte Gründe werden ausgelassen;
ohne Zeitangabe steht dort „Bis zur Rückmeldung“. Erwähnungen lösen keine
Benachrichtigungen aus. Anschließend wird ein neues Panel darunter gesendet
und dessen ID gespeichert. Erst danach wird das vorherige Panel entfernt.
Abmeldeposts werden dabei nie gelöscht. Falls ein altes Panel nicht entfernt
werden kann, werden seine Buttons nach Möglichkeit deaktiviert; ausschließlich
die gespeicherte aktuelle Panel-ID wird weiter akzeptiert.

Damit steht das Panel nach jeder durch den Bot geposteten Abmeldung wieder
unten. Gewöhnliche Chatnachrichten lösen keinen erneuten Panelversand aus.
Bereits vor einem Panelwechsel geöffnete Formulare können noch bis zu ihrem
zehnminütigen Ablauf eingereicht werden. Andere Kanäle, fremde/abgelaufene
Panel-IDs und alte Button-Klicks werden weiterhin zurückgewiesen.

Die öffentliche Veröffentlichung hat einen eigenen dauerhaften Versandauftrag,
der mit der Abmeldung gespeichert wird. Gleichzeitige Abmeldungen und
Panelaktualisierungen werden je Server serialisiert. Ein bestätigter Logpost
wird bei einem fehlgeschlagenen Panelversand nicht erneut gesendet; nach einer
bestätigten Ablehnung kann ausschließlich das Panel erneut versucht werden.
Bei unbestätigten Discord-Timeouts oder unterbrochenen laufenden Versuchen
wird keine möglicherweise bereits versandte Nachricht blind verdoppelt.
**Audit-Log → Chat-Log und Panelversand** zeigt Zustand und Link zur bestätigten
Lognachricht. Ein unklarer Versand verlangt die Kontrolle im Discord-Kanal.
Gesperrte DMs verhindern den öffentlichen Post und die Abmeldung nicht.

Standardpanel, Bestätigungen, Rückkehr-/Ablaufnachrichten und Chatposts sind
auf Deutsch und Englisch neu gegliedert. Eigene Panel-Texte und selbst gewählte
Emojis bleiben erhalten. Die bestehende Premium-Regel für das animierte Banner
bleibt wirksam; neue Chatposts haben keinen zusätzlichen Werbebanner.

## Nutzung in Discord

- **Abmelden** öffnet nur die eingeschalteten Fragen. Sind beide ausgeschaltet,
  wird die Abmeldung direkt gespeichert.
- Die Dauer akzeptiert ausdrückliche Einheiten auf Deutsch und Englisch:
  `2d`, `3 Stunden`, `1w 2d`, `1 hour 30 minutes`. Erlaubt sind eine Minute
  bis 365 Tage. Bloße Zahlen, Kalenderdaten und uneindeutige Angaben werden
  mit einer verständlichen Fehlermeldung abgelehnt.
- Der Nutzer erhält eine private Bestätigung mit Server, Beginn, geplanter
  Rückkehr und seinem Grund sowie eine entsprechende DM. Bei ausgeschaltetem Chat-Log wird der Grund
  **nicht öffentlich im Panel** angezeigt. Ist der Premium-Chat-Log ausdrücklich
  aktiviert, erscheint eine eigene Nachricht mit Mitglied, Grund und Dauer
  im Panel-Kanal; das Panel und das Grund-Formular weisen auf diese Sichtbarkeit hin.
- **Wieder da** beendet die eigene aktive Abmeldung vorzeitig. Abmeldungen
  ohne Zeitangabe lassen sich ebenso beenden. Auch bei deaktiviertem Modul
  bleiben Rückmeldungen möglich.
- Nach einer angegebenen Dauer endet die Abmeldung automatisch. Live-Abfragen
  zählen überfällige Einträge sofort nicht mehr als aktiv; die Wartung schreibt
  das Ablaufereignis und versendet die Abschluss-DM. Nach einem Bot-Neustart
  werden fällige Abmeldungen nachgeholt.

Pro Nutzer und Server kann nur eine Abmeldung gleichzeitig aktiv sein.
Doppelte Klicks werden transaktional abgefangen. Eine Obergrenze von zehn
neuen Abmeldungen pro Stunde und Nutzer verhindert wiederholten Start-/Rückkehr-Spam.
Eine gesperrte DM verhindert oder löscht die Abmeldung nicht. Der Zustellstatus
steht im Audit-Bereich; nach einem unklaren Discord-Timeout wird nicht blind
erneut gesendet. Ein unterbrochener Versand wird nach zwei Minuten als
unbestätigt gekennzeichnet.

## Dashboard

**Abmeldungen** zeigt Namen, Nutzer-ID, Grund, Beginn und Rückkehr beziehungsweise
Ende. Suche nach Name oder ID und der Filter „Aktuell abgemeldet“ sind vorhanden.
Server-Verwalter können eine Abmeldung mit Bestätigung als beendet markieren;
der Nutzer erhält eine DM und der handelnde Verwalter wird protokolliert.

**Audit-Log** enthält Abmeldungen, Rückmeldungen, automatische Abläufe,
Konfigurationsänderungen, Panelveröffentlichungen und die letzten DM-Zustellungen.
Zeitpunkt, betroffener Nutzer und handelnder Nutzer beziehungsweise System sind
zugeordnet. Gründe stehen in der geschützten Abmeldeübersicht.

**Live-Stats** zeigt aktuelle Abmeldungen, Gesamtzahl, neue Abmeldungen der letzten
sieben Tage und Rückkehrzahlen sowie die Häufigkeit und den letzten Beginn je
Nutzer. Die Ansicht fragt alle 15 Sekunden nach, während der Browser-Tab sichtbar
ist; laufende Einstellungen werden nicht überschrieben. Die Live-Liste zeigt
die ersten 100 aktiven Einträge, weitere stehen in der paginierten Übersicht.
Übersicht, Audit und Nutzerstatistik verwenden Seiten mit jeweils 25 Einträgen.

Alle neuen Standardtexte sind separat auf Deutsch und Englisch hinterlegt,
einschließlich Formularen, Buttons und DMs. „Abmeldung“ wird in diesem Bereich
kontextbezogen als „Absence“ übersetzt, nicht als Kontoabmeldung.

## Rechte, Speicherung und Prüfung

Die geschützten Dashboard-Daten und Einstellungen verlangen sowohl im BFF als
auch im Backend tatsächliche Discord-Rechte zum Verwalten dieses Servers.
Eine globale Dashboard-Adminrolle allein genügt nicht. Discord-Mitglieder
können über das zugängliche Panel ausschließlich ihre eigene Abmeldung ändern.
Custom-Bot-Routing und die vorhandene Serverzuständigkeit werden eingehalten.

`db/absences.db` verwendet die vorhandene autoritative Datenbankanbindung.
Änderung, Audit und DM-Auftrag werden zusammen gespeichert. Discord-Abfragen
halten keine Datenbanktransaktion offen. Eigene Einträge, Audit-Aktionen und
DM- und Chatversandstatus sind im Datenschutzexport enthalten. Eine genehmigte Kontolöschung
entfernt persönliche Abmeldungen einschließlich Gründen und DM-/Chatversandaufträgen
und anonymisiert die zugehörigen Audit-Identitäten; andere Nutzer bleiben erhalten.

Lokale Prüfungen ohne Discord-Zugang:

```sh
python -m unittest discover -s bot/tests -p test_absences.py -v
python bot/tests/test_privacy_erasure.py
cd dashboard
node --test tests/absence-access.test.cjs tests/partnership-access.test.cjs
npx tsc --noEmit --incremental false
cd ..
node tools/check_absence_dashboard.cjs /tmp/absence-preview
```

Der Browsercheck rendert die echte React-Komponente in einer isolierten
Next-Testseite mit simulierter API und prüft die vier Tabs auf Desktop und Handy,
Speichern, Panelversand, Suche, Rückkehr, Live-Abfragen, pausierte Abfragen in
unsichtbaren Tabs, beide Sprachen und Premium-Bannerregeln. Discord-Versand und
API-Sitzungen sind in den Prüfungen simuliert; tatsächlicher Discord-Versand
wird dadurch nicht bestätigt. Zusätzliche Prüfungen decken den Premium-Chat-Log,
Panelwechsel, gleichzeitige Abmeldungen, offene Formulare, Versandunsicherheit
und den Datenschutzexport beziehungsweise die Kontolöschung ab.
# Abmeldungen mit laufenden Schichten verknüpfen

Unter **Abmeldung → Konfiguration → Schicht bei Abmeldung auf abwesend setzen**
kann die Verknüpfung kostenlos ein- und ausgeschaltet werden. Standardmäßig
ist sie ausgeschaltet. Aktivieren und speichern; bestehende Abmeldungen werden
nicht rückwirkend neu verknüpft.

Bei einer neuen Abmeldung wird ausschließlich die zu diesem Zeitpunkt laufende
Schicht auf **Abwesend** gesetzt. Diese Zeit zählt nicht als aktive Dienstzeit.
**Wieder da** setzt dieselbe Schicht sofort fort. Auch die Rückmeldung durch
berechtigte Dashboard-Nutzer und das reguläre Ablaufen einer Abmeldung schließen
die zugehörige Abwesenheitspause. Eine zuvor manuell begonnene Pause bleibt
erhalten. Es werden weder neue Schichten gestartet noch beendete Schichten
wieder geöffnet. Ein späteres Ausschalten verhindert neue Verknüpfungen;
bereits automatisch angelegte Pausen werden bei der Rückkehr noch geschlossen.

Die Übergänge werden in einer dauerhaften Arbeitsliste gespeichert und
idempotent angewendet. Bei einer unmittelbaren Rückmeldung wird der betroffene
Eintrag vor der Antwort bearbeitet; fremde ausstehende Einträge verzögern ihn
nicht. Nach einem Ausfall versucht die bestehende Wartungsschleife offene
Einträge erneut. Dashboard und Discord unterscheiden Abwesend von einer
normalen Pause, ohne den privaten Abmeldegrund öffentlich zu zeigen.

Für die Funktion wird die neue Main-`start.py` benötigt. Ältere Bot-Versionen
zeigen den neuen Schalter im Dashboard zunächst deaktiviert mit einem
Aktualisierungshinweis; bestehende Einstellungen bleiben dort weiter speicherbar.

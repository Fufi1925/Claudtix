# Partnerschaften im Server-Dashboard

Der neue Tab **Partnerschaften** verwaltet Anfragen zwischen zwei Servern.
Das Modul und der Empfang neuer Anfragen sind **standardmäßig ausgeschaltet**.
Die bestehenden privaten Befehle `partnerschaft` und `partnerschaft-main`
bleiben unverändert auf die beiden bisher erlaubten Nutzer beschränkt.

## Einrichtung und Ablauf

1. Auf beiden Servern das Modul aktivieren, einen eigenen gültigen
   Discord-Einladungslink eintragen und speichern. Zum Empfangen zusätzlich
   **Anfragen empfangen** einschalten. Der zentrale Bot muss auf beiden
   Servern Mitglied sein. Eine optionale Vorstellung dient als Vorlage beim
   Erstellen einer Anfrage; Custom-Emojis werden als Bilder bearbeitet.
2. Unter **Anfragen** die andere Server-ID und optional eine Nachricht
   eingeben. Der Owner des Zielservers erhält eine Components-v2-DM mit
   eigenen Custom-Emojis, Dashboard-Link und Servereinladung. Bei noch nicht
   hochgeladenen eigenen Emojis werden die vorhandenen Unicode-Fallbacks
   verwendet; es werden keine neuen Emoji-IDs erfunden.
3. Der Zielserver nimmt die Anfrage an oder lehnt sie ab. Nach Annahme
   bestätigt der anfragende Server die Verbindung noch einmal, wie in der
   Bildvorlage. Erst dann erscheint sie auf beiden Seiten unter **Partner**.
   Die Owner beider Server werden über Änderungen benachrichtigt.
4. Der Absender kann offene Anfragen zurückziehen; beide Seiten können eine
   aktive Partnerschaft beenden, auch wenn das Modul inzwischen aus ist.

Nur der tatsächliche Owner oder ein Discord-Mitglied mit **Server verwalten**
darf die Daten des betreffenden Servers lesen oder ändern. Eine globale
Dashboard-Adminrolle allein reicht dafür nicht. Die API prüft diese Rechte
zusätzlich zur angemeldeten Dashboard-Sitzung. Identitäten aus Browserdaten
werden nicht als handelnde Nutzer übernommen.

## Benachrichtigungen und Verlauf

Ein optionaler zusätzlicher Ereigniskanal erhält dieselben Ereigniskarten.
Die Konfiguration gilt für neue Anfragen; beim Annehmen lässt sich der Kanal
für diese Partnerschaft wählen. Es gibt keine automatischen Mitglied-Pings.
Der Kanal muss für den Bot sichtbar und beschreibbar sein.

Die Oberfläche und die vom Bot verfassten Nachrichtentexte sind gesondert auf
Deutsch und Englisch hinterlegt. Jede DM folgt der Sprache ihres Servers;
Servernamen und frei eingegebene Nachrichten bleiben unverändert.

Unter **Audit-Logs** stehen Zeitpunkt, handelnde Discord-ID und Zustellstatus
der letzten Benachrichtigungen für den eigenen Server. Gesperrte DMs verhindern
keine Annahme. Ein Discord-Timeout kann nach erfolgreichem Versand eintreten;
deshalb wird eine solche Zustellung als unbestätigt angezeigt und nicht blind
wiederholt. Noch nicht begonnene Zustellungen werden nach einem Bot-Neustart
aus der Datenbank nachgeholt. Nach 120 Sekunden verwaiste Versandversuche
erhalten den Status „unbestätigt“.

Pro Server sind zehn neue Anfragen pro Stunde zulässig. Pro Serverpaar gibt
es höchstens eine offene Anfrage oder aktive Partnerschaft. Nach Ablehnung,
Rücknahme oder Beendigung gilt eine Pause von 24 Stunden. Listen und Audit-Log
sind in Seiten von jeweils 25 Einträgen aufgeteilt. Die Ansicht aktualisiert
sich alle 15 Sekunden, während der Browser-Tab sichtbar ist; laufende
Texteingaben werden dabei nicht überschrieben.

## Speicherung und Prüfung

`db/partnerships.db` nutzt dieselbe autoritative Datenbankanbindung wie die
bestehenden SQLite-Datenbestände. Zustandswechsel, Audit-Eintrag und Versandauftrag
werden zusammen transaktional gespeichert. Während Discord-Anfragen wird keine
Datenbanktransaktion gehalten. Benutzerbezogene Aktionen sind im bestehenden
Datenschutzexport enthalten; bei genehmigter Kontolöschung werden die handelnden
IDs anonymisiert, ohne die gemeinsame Serverpartnerschaft zu löschen.

Lokale Prüfungen:

```sh
python -m unittest discover -s bot/tests -p 'test_partnership*.py' -v
python bot/tests/test_privacy_erasure.py
cd dashboard
node --test tests/partnership-access.test.cjs
npx tsc --noEmit --incremental false
cd ..
node tools/check_partnership_dashboard.cjs /tmp/partnership-preview
```

Der Browsercheck verwendet die tatsächliche React-Komponente in einer isolierten
Next-Testseite mit simulierter API. Er prüft Speichern, Annehmen, Bestätigen,
Senden, Partner-/Audit-Listen, beide Sprachen und alle vier Tabs auf einem
390 Pixel breiten Bildschirm. Dabei werden weder echte DMs noch produktive
Serveränderungen ausgelöst. Das ersetzt keinen späteren Live-Test mit Discord.

Diese Änderung wird zunächst ausschließlich lokal gespeichert und committet.
Ein Push und ein Deployment erfolgen erst nach ausdrücklicher neuer Anweisung.

# Privater Schicht-Reset

Nur Discord-Nutzer `1303627964734246944` kann dem Bot per Direktnachricht
`>clear-shift SERVER-ID` senden. Der feste Präfix `>` gilt unabhängig von
Serverpräfix, aktivierten Modulen und No-Prefix-Einstellungen. Andere Nutzer,
auch andere Bot-Owner, erhalten keine Antwort und können nichts löschen.
Im Server-Chat wird der Befehl nicht ausgeführt.

Der Reset löscht alle gespeicherten Schichten des Zielservers, einschließlich
laufender Schichten und Pausen, abgeschlossener Schichten, Pausenhistorie,
Wochenstatistiken und Wochenabschlüsse. Schichttermine, ihre Buchungen,
Schichttausche, Übergaben und ihre zugehörigen Planungs-Audit-Einträge sowie
noch nicht gesendete Schichtlogs werden ebenfalls gelöscht. Die Löschung erfolgt
in einer gemeinsamen Datenbanktransaktion; bei Fehlern wird zurückgerollt.
Andere Server, Support-Termine, Abmeldungen und Moderationsdaten bleiben erhalten.
Schicht-Konfiguration, Rollen, Wochenziele und die bestehende Panel-Nachricht
bleiben eingerichtet; das System ist anschließend weiter nutzbar.

Es werden keine normalen Schichtende-Ereignisse, Abmelde-DMs oder
Reset-Logmeldungen erzeugt. Nur der berechtigte Nutzer bekommt eine Bestätigung
mit Löschzahlen als Components-V2-Karte. Die Live-Anzeige des bestehenden Panels
wird ohne neue Nachricht aktualisiert. Scheitert die Aktualisierung, bleibt die
Löschung wirksam und der Nutzer erhält einen Hinweis.

Das ist kein Unsichtbarkeitsversprechen: Mitglieder können die geleerten Daten
im Dashboard oder Panel sehen. Bereits versandte Discord-Nachrichten,
Screenshots und externe Sicherungen werden nicht rückwirkend gelöscht.
Eine bereits laufende Zustellung von Schichtlogs wird vor der Löschung abgewartet.
Neue Schichten können nach Abschluss regulär wieder gestartet werden.

Lokale Prüfung ohne produktive Daten oder Discord-Zugriff:

```bash
PYTHON_DOTENV_DISABLED=1 .venv/bin/python bot/tests/test_private_shift_reset.py -v
PYTHON_DOTENV_DISABLED=1 .venv/bin/python bot/tests/test_shift_logs.py -v
```

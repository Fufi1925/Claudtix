# Separates Schichtprotokoll

Im Server-Dashboard unter **Schichten → Panel & Einstellungen → Separates
Schichtprotokoll** einen **Schicht-Log-Kanal** auswählen und die Änderungen
speichern. Dieser Textkanal ist unabhängig vom Kanal des Schichtpanels.
**Deaktiviert – kein Log-Kanal** schaltet das zusätzliche Protokoll aus.
Bestehende Server starten ohne Log-Kanal; ihre Schichtdaten bleiben erhalten.

Der Bot prüft beim Speichern Kanalzugehörigkeit und die Rechte **Kanal ansehen**,
**Nachrichten senden** und **Links einbetten**. Die bisherigen Rechte zum
Bearbeiten der Schichteinstellungen gelten weiter.

Erfasst werden:

- Schichtbeginn und -ende, Pausenbeginn und -ende – über Befehle, Panel und Dashboard.
- Automatisches Schichtende bei Serveraustritt oder Verlust der Schichtberechtigung,
  einschließlich des Abgleichs nach einem Neustart.
- Schichtende mit Übergabe und das automatische Schließen einer noch laufenden Pause.
- Geplante Schichten, Buchungen und Stornierungen, Tauschangebote und Entscheidungen.
- Übergaben und Bestätigungen, Abwesenheiten, Probezeiten und Schichtziele.
- Veröffentlichung des Schichtpanels, Speichern seiner Einstellungen und Wochenarchivierung.

Die Discord-Meldungen folgen **Deutsch/Englisch aus dem Server-Setup**. Sie zeigen
betroffene Person, ausführende Person beziehungsweise CloudTIX, Zeitstempel,
gegebenenfalls Grund, Schichtbeginn, aktive Dienstzeit und Pausendauer.
Planungsereignisse zeigen ihren Status und vorhandene Start-/Endzeitpunkte.
Erwähnungen erzeugen keine Pings. Freitext aus Übergaben, Abwesenheiten oder
Probezeitbeurteilungen wird nicht in diesen zusätzlichen Kanal kopiert.
Supporttermine werden von den Schichtbuchungen getrennt und hier nicht protokolliert.

Schichtzustand und Log-Ereignis werden in derselben Transaktion in
`db/team_operations.db` gespeichert. Doppelte Zustandsaktionen erzeugen keine
doppelten Einträge. Ein eigener Hintergrundjob versendet die gespeicherten
Meldungen in Reihenfolge; fehlende Rechte oder Discord-Ausfälle führen zu
Wiederholungen mit Wartezeit, ohne die Schichtaktion rückgängig zu machen.
Discord erhält eine stabile Ereignis-Nonce zur Erkennung kürzlich gesendeter
Wiederholungen. Ausstehende Ereignisse überstehen einen Bot-Neustart.

Wird der Log-Kanal geändert oder deaktiviert, werden ausstehende Einträge des
bisherigen Kanals verworfen. Sie werden nicht in den neuen Kanal umgeleitet.
Die Warteschlange gehört nicht in Server-Vorlagen und wird bei der vorhandenen
Kontolöschung für die betroffene Person mit bereinigt.

Prüfungen:

```sh
PYTHON_DOTENV_DISABLED=1 .venv/bin/python bot/tests/test_shift_logs.py -v
AUDIT_STRICT=1 AUDIT_SHIFT_LOGS=1 AUDIT_ROUTES='["shifts"]' node tools/audit_monochrome_tabs.cjs
AUDIT_STRICT=1 AUDIT_LANGUAGE=de AUDIT_SHIFT_LOGS=1 AUDIT_ROUTES='["shifts"]' node tools/audit_monochrome_tabs.cjs
```

Die Backend-Prüfungen verwenden eine temporäre Datenbank und einen simulierten
Discord-Kanal. Die Browserprüfung rendert den tatsächlichen Editor mit lokalen
API-Daten und prüft Auswahl, Speicherung, erneutes Laden und Deaktivierung auf
Desktop und Mobilgerät. Es werden keine produktiven Discord-Nachrichten versendet.

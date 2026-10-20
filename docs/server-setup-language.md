# Server-Setup und Sprache

Setup steht als erster Eintrag im Server-Dashboard. Beim ersten Besuch öffnet es
sich automatisch. Der Besuch wird je angemeldeter Discord-Nutzer-ID und Server
serverseitig gespeichert. Weitere Besuche behalten den angeforderten Tab.

Neue und bisher nicht konfigurierte Server beginnen auf Englisch. Unter Setup
lassen sich Englisch/Deutsch und das Befehlspräfix (1–10 Zeichen ohne Leerraum)
jederzeit gemeinsam speichern. Ein bestehendes Präfix bleibt beim ersten Öffnen
erhalten. Änderungen erfordern „Server verwalten“ oder `settings.edit`; das
bloße Öffnen speichert nur den eigenen Besuch. Der BFF setzt die Nutzer-ID aus
der Sitzung und übernimmt keine frei gewählte Actor-ID vom Browser.

Die Serversprache gilt für das Server-Dashboard, Standardfelder, Verify- und
Begrüßungsbanner sowie bot-eigene Discord-Ausgaben, Komponenten und Modals.
Support, Teamlisten und Teamwerkzeuge verwenden dieselbe zentrale Einstellung.
Bewerbungs-DMs übernehmen die Sprache aus dem zugehörigen Bewerbungsserver.
Eigenständige DMs ohne Serverbezug behalten ihre persönliche Sprache.
Namen, IDs, Präfixe, URLs, Emoji-Codes und eigene Nachrichtentexte bleiben Daten.
Für KI-Antworten wird die gewählte Sprache ausdrücklich im Systemprompt gesetzt.

Vorhandene registrierte Panels werden nach einem Sprachwechsel im Hintergrund
aktualisiert. Setup wartet dabei nicht auf Discord. Discord-Berechtigungen,
gelöschte Nachrichten und API-Limits können einzelne Aktualisierungen verzögern;
der bestehende Panel-Worker übernimmt weitere Versuche.

Die Übersetzungstabellen sind im Deployment enthalten. Im laufenden Bot und
Dashboard werden Texte nicht an einen Übersetzungsdienst gesendet. Das explizite
Entwicklungswerkzeug `tools/build_language_catalog.py --translate` verarbeitet
fehlende feste Quelltexte. Manuell geprüfte Formulierungen stehen in
`tools/i18n_work/guild_overrides.json`. Geschützte Platzhalter, Discord-Mentions,
Emojis, URLs und Code müssen unverändert bleiben; fehlerhafte Token-Ausgaben
werden abgelehnt. Neue Quelltexte brauchen einen erneuten Tabellenbau.

Prüfungen: `tools/test_guild_setup.cjs` testet die echten React-Komponenten im
Browser mit isolierter API, einschließlich Erstbesuch, Kontentrennung,
Sprachwechsel in beide Richtungen und Fehlererholung. Die Python-Tests
`test_guild_setup.py`, `test_guild_language_delivery.py` und
`test_guild_language_api.py` prüfen Speicherung, Scope-Isolation, Discord-Payloads,
Interaktionscallbacks und die Erhaltung eigener Texte.

Auch nur für den ausführenden Nutzer sichtbare Bestätigungen folgen der
Serversprache. Slash- und Kontextmenü-Befehle, Prefix-Aufrufe, verzögerte Antworten
und Fehlerhandler behalten ihren Serverkontext über den gesamten Aufruf.
Ein Followup-Webhook verwendet den Server seines ursprünglichen Interaktionstokens;
gleichzeitige Aufrufe anderer Server ändern diese Zuordnung nicht.
Team-Aktionen setzen ihre Bestätigung ausdrücklich in der gewählten Sprache
zusammen und schützen eingesetzte Rollen- und Nutzernamen vor weiterer Übersetzung.

Der Katalog berücksichtigt kurze Statuszeilen und feste Zustandsalternativen
in Quelltexten, etwa „gesperrt/entsperrt“ oder „aktiviert/deaktiviert“.
Unbekannte Nutzerwerte bleiben Platzhalter. Die Übersetzung erkennt Markdown
und vorangestellte Emojis; ein einzeiliges Muster darf keine weiteren Zeilen
eines zusammengesetzten Statusberichts verschlucken. Der zusätzliche Test
`test_language_catalog_frames.py` prüft die Extraktion ohne Auswertung von Laufzeitdaten.

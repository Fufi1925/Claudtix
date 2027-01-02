# Projektstand

- Das Produkt heißt ausschließlich **CloudTIX**. Frühere Namen (Oskar-Bot,
  University Bot) nicht mehr in Texten, Oberflächen oder Dokumenten verwenden.
- Website und Dashboard laufen auf **Vercel** (`cloudtix.vercel.app`).
- Der Statusdienst läuft auf **Cloudflare Workers** (Gratisplan), bewusst getrennt
  von Vercel und Infynix. Quelle ist `hosting/cloudflare-status/`. Die öffentliche
  Dienstadresse und Konto-IDs nicht ins Repository schreiben.
- Bot, Schnittstelle und Musikserver laufen auf **Infynix**, dem
  offiziellen Hosting-Partner. **Railway wird nicht mehr genutzt.**
- Verbindlicher Speicher ist **Enzonic PostgreSQL**. Auf Infynix liegen nur
  Arbeits- und Rückfallkopien.
- Technische Namen aus der Anfangszeit nicht umbenennen, laufende
  Installationen brauchen sie: `bot/university_bot.py`,
  `bot/core/universitybot.py`, `bot/cogs/universitybot/`,
  `UNIVERSITY_DISCORD_CLIENT_*`, `RAILWAY_ENVIRONMENT_ID` und
  `RAILWAY_SERVICE_ID` (Kennung des Datenbestands), `hosting/wispbyte/`.
  Begründung: `docs/architektur.md`.
- Neue oder erstmals geänderte Bot-Dateien erreichen Infynix nur, wenn sie in
  `hosting/cpu_fix/prepare_release.py` **und** `hosting/cpu_fix/updater.py`
  stehen. Den zuletzt veröffentlichten Stand dort als Basis eintragen.

# Dokumentation

- Einstieg ist `docs/README.md`. Jede Funktion hat genau eine Anleitung unter
  `docs/funktionen/`, Betrieb steht unter `docs/betrieb/`. Bestehende
  Anleitungen ergänzen statt Änderungsberichte als neue Dateien anzulegen.
- Kurz und handlungsbezogen auf Deutsch schreiben. Keine Prüfprotokolle,
  Commit-Listen oder Auslieferungsberichte in Anleitungen; die gehören in den
  Commit-Text.
- Jede Anleitung beginnt mit ihrem animierten Banner. Banner und Ablaufgrafiken
  stehen in `tools/docs_art.json` und entstehen mit
  `node tools/build_docs_art.cjs`. Schwarz, Grau und Weiß beibehalten.
- Noch nicht behobene Schwachstellen nicht in öffentlichen Dokumenten nennen.

# Tester-Changelog pflegen

Der Nutzer möchte jede abgeschlossene Änderung im Tester-Bereich dauerhaft
nachlesen können.

- Beschreibe jede abgeschlossene Änderung im Commit-Text vollständig und
  verständlich auf Deutsch: was sich geändert hat, wie es benutzt wird und
  welche Prüfungen tatsächlich durchgeführt wurden. Keine erfundenen
  Testergebnisse oder Live-Bestätigungen eintragen.
- Aktualisiere vor dem Commit das bestehende Archiv mit
  `python tools/freeze_history.py`. Der aktuelle Commit wird beim Docker-Build
  beziehungsweise beim Bot-Start übernommen.
- Historische Einträge und vollständige Beschreibungstexte erhalten. Die
  Übersicht im Tester-Tab zeigt fünf Einträge; das vollständige Archiv bleibt
  über seine eigene Seite und die Einzelberichte erreichbar.

# Sprachgebrauch des Nutzers

- Wenn der Nutzer „aleks“ schreibt, meint er „alles“.

# Changelog bei jedem Push

- Zu jedem zukünftigen Push einen verständlichen deutschen Changelog im
  Markdown-Codeblock mit Sprache `diff` im Commit-Text und in der
  Abschlussnachricht angeben.
- Zuerst sämtliche bisherigen Zustände als Zeilen mit `-` aufführen.
  Danach sämtliche neuen Zustände als Zeilen mit `+` aufführen.
  Minus- und Pluszeilen niemals abwechselnd oder paarweise verschachteln.
- Konkrete Änderungen beschreiben; keine erfundenen früheren Fehler oder
  neuen Funktionen nennen. Die vollständige Änderungsbeschreibung und
  tatsächlich ausgeführte Prüfungen zusätzlich erhalten.

Beispiel:

```diff
- Bisheriger Zustand A
- Bisheriger Zustand B
+ Neuer Zustand A
+ Neuer Zustand B
```

# Optionale Cloudy-Emojis

- Die sieben Emojis `cloudy_on_duty`, `cloudy_break`, `cloudy_swap`,
  `cloudy_handover`, `cloudy_goal`, `cloudy_review` und `cloudy_booking`
  sind ausschließlich zusätzliche, manuell im Dashboard auswählbare Emojis.
- Sie dürfen niemals bestehende Emojis ersetzen oder automatisch in
  Standardnachrichten, Panels, Buttons oder Statusanzeigen eingesetzt werden.
- Automatischer Upload und Anzeige in der Emoji-Auswahl bleiben erlaubt.
  Explizit vom Nutzer ausgewählte Motive bei späteren Panel-Updates erhalten.
- Die Kennzeichnung `manual_only` und diese Regel auch beim Neuerzeugen der
  Sammlung beibehalten.

# Emoji-Paket „mono“ und Emoji-Auswahl

- 366 Emojis. Quelle ist `tools/mono_emojis.json`. `manual_only` bleibt gesetzt,
  damit die Auswahl im Dashboard sie weiter als eigene Motive führt.
- Auf Nutzerwunsch verwendet der Bot dieses Paket überall automatisch:
  Nachrichten, Panels, Antworten, DMs, Knöpfe und Reaktionen. Die Zuordnung alter
  Emojis steht in `bot/assets/emojis/cloudtix/mono/map.json`. Neue Emojis im
  Bot-Text dort eintragen, `bot/tests/test_message_style.py` prüft das.
- Von Serverbetreibern selbst geschriebene Texte behalten ihre Emojis
  (`message_style.own_design`).
- Der Großteil bleibt grau. Farbe nur für Motive mit klarer Bedeutung.
- Jedes Emoji gehört in der Auswahl zu einem Bereich aus
  `dashboard/lib/emoji-search.ts`. Die Suche geht über alle Bereiche und
  stellt den besten Treffer nach oben.
- Sicherung davor: `backup/before-emoji-pack-4dfa07fa`. Nicht verschieben.

# Aussehen aller Bot-Nachrichten

- Jede Nachricht geht als Components V2 raus. `bot/utils/message_style.py` baut
  alte Texte und Embeds beim Versand um und passt alte Panels nach dem Start an.
- Hauptfarbe ist das CloudTIX-Grau `0xC7C7CC`. Direktnachrichten haben keinen
  Farbstreifen. Von Serverbetreibern gewählte Farben bleiben.
- Klassisch bleiben nur Auslöser für andere Bots, echte Webhooks mit eigenem
  Namen, Umfragen und Nachrichten, die nur aus einem Link mit Vorschau bestehen.

# Cloudy-Animationen im Dashboard

- Vorhangkarte zum Fortsetzen der Einrichtung und Wolkenübergang am Servernamen sind
  für alle angemeldeten Nutzer freigegeben. Die frühere Beschränkung auf
  eine einzelne Nutzer-ID wurde auf Nutzerwunsch aufgehoben.
- Den Ersteinrichtungshinweis weiterhin je tatsächlicher Nutzer-ID und
  Server speichern; kein gemeinsam genutzter Fortschritt zwischen Konten.
- Der Wolkenübergang bleibt auf den Servernamen begrenzt; er verdeckt und
  blockiert niemals die gesamte Website.
- Auf Nutzerwunsch laufen alle Animationen auf jeder Seite, jedem Gerät und in
  jedem Browser, auch bei reduzierter Systembewegung. Das gilt ausdrücklich auch
  für Handy, Admin-Bereich, rechtliche Seiten und Team-Seiten. Umgesetzt in
  `dashboard/postcss/desktop-motion.cjs` und `dashboard/lib/website-motion.ts`;
  `prefers-reduced-motion` nirgends daran vorbei abfragen. Einzige Ausnahme auf Nutzerwunsch: Honeypot-Dashboard und
  `/honeypot/stats` folgen der Systemeinstellung (Kommentar `system-motion` vor der Abfrage). Nach Änderungen
  `node tools/check_motion.cjs` ausführen. Bewusst pausierte/deaktivierte Funktionen und
  versteckte Browser-Tabs dürfen nicht wieder gestartet werden.
- Ausnahme auf ausdrücklichen Nutzerwunsch: Die Seiten Booster, Einladungs-Log,
  Vanity-Rollen, Benachrichtigungen, Auto-Rollen, Reaktions-Rollen, Server-Statistiken, Anti-Nuke, AutoMod, Sprachauswahl, Einrichtung, Einstellungen, Bot-Design und Custom Bot (Server- und Admin-Dashboard) beachten reduzierte Systembewegung
  über `dashboard/lib/calm-motion.ts`.

# Cloudy als Assistent

- Aufbau und Anleitung zum Anmelden neuer Seiten, Module und Felder:
  `docs/dashboard/cloudy.md`. Kein zweites System daneben bauen.
- Jede Änderung über Cloudy braucht `dashboard/lib/cloudy-policy.ts`, die
  Freigabe des Website-Servers und den Vermerk im Protokoll. Neue Module fragen
  zuerst nach; `CLOUDY_HARMLESS_MODULES` nur bewusst erweitern.
- Die KI schlägt nur vor. Ihre Änderungen brauchen immer eine Bestätigung.
  Erfolg erst melden, wenn der gespeicherte Wert zurückgelesen wurde.
- Bestätigungsfenster der Seite beantwortet Cloudy nie.
- Geführte Bewegungen folgen derselben Regel. Nur Cloudys eigene Einstellung
  **Animationen** reduziert oder stoppt ihn.

# CloudTIX-Banner in Discord-Nachrichten

- Neue Nachrichtenbanner verwenden die eigenen CloudTIX-Farben Schwarz,
  Grau und Weiß sowie das vorhandene CloudTIX-Logo.
- Als Hintergrund das vorhandene animierte Wolkenbanner
  `dashboard/public/banner_cloudtix_nur_wolken_weiss.gif` verwenden und seine
  Bewegung erhalten. Ein Standbild ersetzt diese Animation nicht.
- Aufbau und Texte fremder Nachrichtenvorlagen an CloudTIX anpassen; die
  Markenfarben, Logos und Banner-Hintergründe der Vorlage nicht übernehmen.
- Ausnahme auf Nutzerwunsch: Die Banner der Moderations-DMs verwenden den
  Kachelstil aus `tools/build_moderation_banners.cjs`. Fast schwarzer Grund mit
  Farbschein, links Logo, fette Überschrift, rollende Kapsel und graue Zeile,
  rechts das gleitende Raster aus Kacheln des Pakets „mono“ mit großer Kachel
  im farbigen Rahmen. Eine Farbe je Anlass, alle zwei Sekunden ein neues Symbol.
- Diese Vorgabe betrifft Banner. Separat gewünschte farbige Custom-Emojis
  dürfen die Farben ihrer jeweiligen Motivvorlage verwenden.

# HTML-Vorschauen und Bilder nur auf ausdrücklichen Wunsch

- Keine HTML-Vorschauen, Vorher-/Nachher-Bilder oder Bildpakete automatisch
  erstellen oder veröffentlichen. Der Nutzer fordert sie bei Bedarf ausdrücklich an.
- Funktionale Browserprüfungen ohne Bilder bleiben Teil der normalen Verifikation.
- Falls Bilder ausdrücklich angefordert werden: standardmäßig nur PC-/Desktop-
  Bildschirmfotos. Handyaufnahmen nur auf ausdrückliche Anweisung oder bei einem
  Auftrag, der ausschließlich die Handy-UI betrifft.
- Angeforderte Vergleiche mit gleicher Fenstergröße, Sprache, Testdaten und
  vergleichbarer Scrollposition aufnehmen. Tatsächlichen vorherigen Quellstand
  verwenden; kein nachgebautes oder erfundenes Vorher-Bild.
- Seite, Gerät und Vorher/Nachher eindeutig beschriften; Ausgangs-/Ziel-Commit
  dokumentieren und lokale Testdaten als solche kennzeichnen. Ist der vorherige
  Stand nicht ausführbar, die Lücke offen benennen.
- Keine Tokens, Passwörter, privaten Sitzungen oder nicht öffentlichen persönlichen
  Produktionsdaten in ausdrücklich angeforderte Bild- oder Vorschaupakete aufnehmen.
- Nur die im Auftrag enthaltenen Dashboard-Seiten ändern bzw. aufnehmen.

# Banner in Nachrichten: ein Standard für alle Module

- Auf Nutzerwunsch einheitlich für bestehende und künftige Module: Das CloudTIX-Banner ist an, ausschalten darf es jeder Server,
  ein eigenes Banner gehört zu Server-Premium. Die Regel steht nur in `bot/utils/banner_policy.py`, Beschreibung in `docs/architektur.md`.
- Keine eigene Bannerlogik in Modulen. `advertising_banner.PUBLIC_URL` verwenden, der Versand entscheidet. Im Dashboard `ServerBannerSettings`.
- Bei serverbezogenen DMs `_cloudtix_guild_id` an der Ansicht setzen. Nur eigene CloudTIX-Werbemedien entfernen;
  Benutzerbilder, Anhänge und Callback-IDs erhalten.
- Booster und Einladungs-Log behalten ihre zusätzliche Bannerwahl. Neue eigene Bilder brauchen auch dort Premium, vorhandene bleiben.
- Nach Änderungen `bot/tests/test_banner_policy.py` ausführen.

# Anti-Nuke und AutoMod

- Auf Nutzerwunsch beide neu gebaut, der Stand davor ist Commit `b9c0c8f`. Anleitung: `docs/funktionen/moderation.md`.
- Erkennung nur in `antinuke_engine.py` und `automod_engine.py`, Prüfungen und Rechte nur in `antinuke_service.py` und `automod_service.py`.
  Dashboard, Befehle, Speedrun und KI-Verbindung verwenden dieselben Funktionen. Nichts direkt in `anti.db` oder `automod.db` schreiben.
- Anti-Nuke abschwächen dürfen nur Serverbesitz und Vertrauenspersonen (`extraowners`). Diese Grenze nie lockern: Der Schutz richtet sich gegen Administratoren.
- Kann der Bot nichts ausrichten, schweigt er. Direktnachrichten gibt es nur nach einem schweren Angriff. Meldungen nie in öffentliche Kanäle.
- Server ohne eigene Schwellen reagieren wie früher ab der ersten Änderung. Neue starten mit der empfohlenen Stufe.
- Nachrichtentexte nie speichern. Karten nur aus `bot/utils/protection_cards.py`.
- Nach Änderungen `bot/tests/test_antinuke_engine.py`, `test_automod_engine.py`, `test_protection_services.py` und
  `CHECK_ONLY=protection node tools/check_user_dashboard.cjs` ausführen.

# Vorheriges Website-Design beibehalten

- Die Umgestaltung nach den 20 Regeln aus Commit `b277e745` wurde auf
  Nutzerwunsch vollständig zurückgenommen. Homepage, öffentliche Seiten und
  Dashboard verwenden wieder den unmittelbar davor bestehenden Stand.
- Diese Umgestaltung nicht erneut automatisch anwenden. Die zuvor ergänzte
  Musikbot-Verwaltung und alle anderen bestehenden Funktionen bleiben erhalten.

# Nutzer-Dashboard mit unslop

- Der Nutzer hat die neue Gestaltung ausdrücklich für das gesamte Nutzer-
  Dashboard freigegeben. Das umfasst Serverauswahl, persönliche Tabs und alle
  Servermodule. Admin-Dashboard und öffentliche Website bleiben ausgenommen.
- Sicherung: `backup/user-dashboard-before-unslop-807cf8b4` auf GitHub. Das alte
  Design nicht löschen oder die Sicherungsbranch auf spätere Stände verschieben.
- Nach dem freigegebenen Tab-Audit besteht zusätzlich die unveränderte Sicherung
  `backup/user-dashboard-before-tab-unslop-9d56333d`.
- Neue Gestaltungsregeln unter `ct-user-dashboard` beziehungsweise
  `data-user-dashboard="true"` begrenzen. Auch CSS-Modul-Erweiterungen und
  Portalmenüs müssen diese Grenze respektieren; keine globalen UI-Resets.
- Der zustandsführende `GuildModuleStatus` bleibt außerhalb des mit dem
  Pfad neu aufgebauten `DashboardTabFrame`. Beim Tabwechsel bereits bestätigte
  Modulzustände nicht aus veralteten Layout-Startwerten neu initialisieren.
- Bestehende Funktionen, Berechtigungen, Premium-Grenzen, Cloudy erhalten. Keine Bilder oder HTML-Vorschauen automatisch.
- Die weitere Bildreferenz gilt für Typografie, Diagramme, Bildbehandlung und
  präzise Abstände im Nutzer-Dashboard: lokal geladene Geist/Geist Mono,
  ruhige Graphitflächen, klare Kennzahlen und echte Serverdaten. Keine fremden
  Finanzdaten, Kreditkarten oder erfundenen Diagrammreihen übernehmen.
- Zusätzliche Sicherung vor diesem Referenzdurchgang:
  `backup/user-dashboard-before-reference-57da3a8e`. Vorhandene Backups erhalten.
- Gestaltung und Quellenangabe für unslop (CC BY 4.0) stehen in
  `docs/dashboard/design.md`.

# Serverseiten unter dem Himmel

- Auf Nutzerwunsch nach freigegebenem Bild umgebaut. Regeln und Dateien stehen in
  `docs/dashboard/design.md` unter „Serverseiten unter dem Himmel“, der Stand
  davor ist Commit `605d5772`.
- Gestaltung nur in `workspace-sky.css` unter `.ct-sky-workspace`. Ein Himmel je
  Seite, Karten bleiben neutral, Farbe nur für Daten und Zustände. Die
  Seitenleiste bleibt zu 16 % durchsichtig.
- Diagramme zeigen nur erfasste Werte. Cloudy gibt es nur einmal: Er landet auf
  `data-cloudy-seat`, keine zweite Figur daneben setzen.
- Nach Änderungen `node tools/check_user_dashboard.cjs` und
  `node tools/check_user_sidebar.cjs` ausführen.

# Admin-Dashboard

- Auf Nutzerwunsch vollständig neu gebaut. Der Stand davor ist Commit
  `95818c4`. Regeln und Dateien stehen in `docs/dashboard/design.md` unter
  „Admin-Bereich“.
- Neue oder geänderte Reiter nur aus `admin-ui.tsx` und `admin-workspace.css`
  bauen. Keine Tailwind-Farben, Verläufe, Karten in Karten oder zusätzlichen
  Admin-Stylesheets.
- Endgültige oder weitreichende Aktionen immer über `useDashboardConfirmation`
  bestätigen lassen und das Ziel nennen.
- Nach Änderungen `node tools/check_admin_dashboard.cjs` ausführen und
  Testdaten in `dashboard/tests/fixtures/admin-dashboard-data.cjs` ergänzen.
- Auf Nutzerwunsch trägt der Seitenkopf einen Himmel (`public/images/admin-sky/`),
  nachts dunkel, tagsüber hell. Er bleibt auf den Seitenkopf begrenzt;
  Arbeitsflächen bleiben einfarbig in Nachtblau beziehungsweise Weiß.
- Startseite ist „Zu erledigen“. Ihre Einzelansichten sind dieselben Bausteine
  wie in den Reitern; keine Aktionen oder Rückfragen doppelt bauen.
- Diese Grenze gilt auch umgekehrt: Nutzer-Dashboard und öffentliche Website
  verwenden die `adm-`-Klassen nicht.

# Honeypot und öffentliche Statistik

- Auf Nutzerwunsch vollständig neu gebaut, Sicherung: `backup/before-honeypot-rebuild-7b5ebac0`. Regeln stehen in
  `docs/dashboard/design.md`, die Bedienung in `docs/funktionen/moderation.md`.
- Regeln und Prüfungen nur in `bot/utils/honeypot_service.py`. Dashboard, KI-Verbindung und Modulschalter verwenden
  dieselben Funktionen; keine zweite Prüfung daneben bauen.
- Die Nachricht hinter dem Button „Bans“ bleibt unverändert, bis der Nutzer sie freigibt.
- Öffentlich nur Summen zeigen. Einen Verstoß nie als bestätigten Angriff bezeichnen.
- Nach Änderungen `CHECK_ONLY=honeypot node tools/check_user_dashboard.cjs` und `node tools/check_honeypot_stats.cjs`
  ausführen.

# Eigene Bots

- Auf Nutzerwunsch neu gebaut. Mit aktivem Custom Bot macht dieser alles außer Musik und den Rollen nach der
  Verifizierung, die bleiben bei CloudTIX. Anleitung: `docs/funktionen/eigene-bots.md`.
- Zuständigkeit nur über `bot/utils/bot_duties.py` abfragen, keine eigene Prüfung in Modulen. Neue API-Bereiche mit
  Server-ID dort einordnen. Verify-Rollen nur über `bot/utils/verification_roles.py` ändern.
- Freigabe, Verbindung und Aktivierung bleiben getrennt. Umgeschaltet wird erst, wenn der neue Bot geladen ist.
- Token nie in Antworten, Protokolle oder Fehlermeldungen schreiben, nur feste Fehlercodes.
- Nach Änderungen `bot/tests/test_bot_duties.py`, `integration_tests/test_custom_bot_switch.py`,
  `CHECK_ONLY=custom-bot node tools/check_user_dashboard.cjs` und `node tools/check_admin_dashboard.cjs custom-bots` ausführen.

# Vanity-Rollen und Benachrichtigungen

- Auf Nutzerwunsch beide Module neu gebaut. Sicherung: `backup/before-vanity-social-rebuild-8e7261ec`. Anleitung:
  `docs/funktionen/community.md`, Zugänge und Ablauf: `docs/betrieb/soziale-plattformen.md`.
- Vanity nur über `bot/utils/vanity_service.py` ändern. Offline und unsichtbar heißt unbekannt, nie „Text entfernt“. Ein
  Protokoll folgt nur auf eine von Discord bestätigte Änderung.
- Soziale Plattformen nur über offizielle Schnittstellen anbinden, keine Seiten auslesen. Nicht Verfügbares im Dashboard
  sichtbar lassen und begründen. Neue Plattformen als Klasse in `bot/utils/social_platforms.py`.
- Nach Änderungen `bot/tests/test_vanity_roles.py`, `bot/tests/test_social_notifications.py` und
  `CHECK_ONLY=social node tools/check_user_dashboard.cjs` ausführen.

# Server-Statistiken

- Auf Nutzerwunsch neu gebaut. Der Stand davor ist Commit `c5f847f`. Anleitung: `docs/funktionen/community.md`.
- Grenzen, Namen und Prüfungen nur in `bot/utils/server_stats_service.py`. Dashboard, KI-Verbindung und Hintergrunddienst
  verwenden dieselben Funktionen; keine zweite Prüfung daneben bauen.
- Kostenlos 3 eigene Statistiken, mit Premium 13. Überzählige nur pausieren, nie löschen.
- Selbst gewählte Kanäle nie löschen, sondern mit altem Namen und alten Rechten zurückgeben. Nicht sichtbar heißt nicht gelöscht.
- Nach Änderungen `bot/tests/test_server_stats.py`, `bot/tests/test_server_stats_styles.py`,
  `bot/tests/test_ai_server_stats.py` und `CHECK_ONLY=stats node tools/check_user_dashboard.cjs` ausführen.

# Auto-Rollen und Reaktions-Rollen

- Auf Nutzerwunsch beide Module neu gebaut. Der Stand davor ist Commit `c5f847f`. Anleitung: `docs/funktionen/community.md`.
- Auto-Rollen nur über `bot/utils/autorole_service.py` ändern, Panels nur über `bot/utils/reaction_role_service.py`. Dashboard, Befehle,
  Speedrun und KI-Verbindung verwenden dieselben Prüfungen. Nichts direkt in `autorole.db` oder `rr.db` schreiben.
- Höchstens drei Auto-Rollen je Gruppe. Längere Listen von früher dürfen bleiben oder schrumpfen, nie wachsen.
- `selfroles_pick` ist die Kennung bereits gesendeter Menüs und bleibt. Ein Menü im Kanal fügt nur hinzu, entfernt wird im privaten Menü.
- Nach Änderungen `bot/tests/test_autorole.py`, `bot/tests/test_reaction_panels.py`, `bot/tests/test_role_modules_api.py` und
  `CHECK_ONLY=roles node tools/check_user_dashboard.cjs` ausführen.

# Sprachauswahl und Einrichtung

- Auf Nutzerwunsch beide neu gebaut, der Stand davor ist Commit `c5f847f`. Regeln und Schritte stehen in
  `docs/dashboard/design.md` unter „Einrichtung eines Servers“, der Code in `dashboard/components/dashboard/setup/`.
- Gefragt wird nur ohne gespeicherte Serversprache und nur, wer sie ändern darf. Pflicht ist allein die Sprache.
- Ob ein Schritt fertig ist, sagt das Modul. `guild_setup_progress` merkt sich nur Übersprungenes und den letzten Schritt.
- In der Sprachauswahl gibt es nur den Cloudy mit den Flaggen, der fliegende bleibt so lange aus.
- Nach Änderungen `bot/tests/test_guild_setup.py` und `CHECK_ONLY=setup node tools/check_user_dashboard.cjs` ausführen.

# Einstellungen und Bot-Design

- Auf Nutzerwunsch beide Seiten neu gebaut, der Stand davor ist Commit `b9c0c8f7`. Anleitung: `docs/funktionen/einstellungen.md`.
- Register, Grenzen und Prüfungen nur in `bot/utils/guild_settings.py`. Eine Einstellung gehört nur dorthin, wenn der Bot sie auswertet.
  Farbe, Kurzform und Fußzeile wirken zentral in `bot/utils/message_style.py`.
- Schriften und Effekte nur über `bot/utils/name_style.py`. Es sind Discords eigene Namensstile, keine Unicode-Zeichen. Als übernommen gilt
  nur, was Discord zurückmeldet. Frühere Unicode-Namen nie ungefragt ändern.
- Beim ersten Besuch gibt es eine kurze Einrichtung, der Stand liegt je Server und Modul in `module_setup`. Eingerichtete Server sehen sie nie.
- Nach Änderungen `bot/tests/test_guild_settings.py`, `bot/tests/test_name_style.py` und `CHECK_ONLY=bot-look node tools/check_user_dashboard.cjs` ausführen.

# Keine Sprachrollen

- Das Modul „Sprachrollen“ (Rolle beim Aufenthalt im Sprachkanal) wurde auf Nutzerwunsch vollständig entfernt. Nicht wieder
  einbauen. `bot/utils/retired_voice_roles.py` räumt beim Start auf und darf erst weg, wenn jede Installation aktualisiert ist.

# Kein Nachtmodus

- Das Modul „Nachtmodus“ wurde auf Nutzerwunsch vollständig entfernt. Nicht wieder einbauen. Der helle und dunkle
  Modus der Oberfläche hat damit nichts zu tun. `bot/utils/retired_nightmode.py` öffnet beim Start, was das Modul noch
  gesperrt hatte, und darf erst weg, wenn jede Installation aktualisiert ist.

# Team und Team beitreten

- Auf Nutzerwunsch beide Seiten vollständig neu gebaut. Regeln und Dateien stehen
  in `docs/dashboard/design.md` unter „Team und Team beitreten“, der Code in
  `dashboard/components/team/`. Die Seiten behalten bewusst verschiedene Layouts.
- Cloudy gehört fest zur Seite, der fliegende Cloudy bleibt dort aus.
- Nach Änderungen `node tools/check_team_pages.cjs` gegen einen Produktionsbuild
  ausführen.

# Kein saisonales Design

- Das Weihnachts- und Winterdesign samt Eckschalter, Schneefall und
  Weihnachtsmütze wurde auf Nutzerwunsch vollständig entfernt. Nicht wieder
  einbauen und keine anderen saisonalen Designs ungefragt ergänzen.

# Rechtliche Seiten

- Texte stehen in `dashboard/lib/legal-content/`, Anbieterangaben nur in
  `dashboard/lib/legal.ts`. Anleitung: `docs/dashboard/rechtliches.md`.
- Aussagen müssen dem Code entsprechen. Ändert eine Funktion Speicherung,
  Fristen, Empfänger, Cookies oder Browserspeicher, gehören Text, neue Fassung
  und Prüfsumme in dieselbe Änderung. Keine Angaben erfinden und nichts als
  rechtssicher bezeichnen.
- Der Cookie-Hinweis und der fliegende Cloudy bleiben auf diesen Seiten aus.

# Cloudys Figur

- Cloudy bleibt schlank: hoher Bogen links, niedriger rechts, flache Basis.
  Die 3D-Optik ist freigegeben. Silhouette und Maße stehen in
  `dashboard/lib/cloudy-shape.ts`; Kleidung darf ihn nicht fülliger machen.
- Standardlook ist Himmelblau mit Keimling. Er wird nicht im Konto gespeichert.
- Geräusche nur nach einem Klick des Nutzers abspielen. Einzige Ausnahme auf
  Nutzerwunsch: das versteckte 6-7-Extra nach den Tasten `6` und `7`.

# Infynix-Startpakete

- Ein gepinnter Starter und die vorhandenen Projektquellen müssen zueinander
  passen. Bei einem Hash-Konflikt aktuelle geprüfte `start.py` bereitstellen;
  keine Quellprüfung umgehen und keine unbekannten lokalen Änderungen löschen.
- Beim Paketbau nur ausdrücklich bekannte Git-Stände akzeptieren. Nicht lesbare
  historische Git-Objekte dürfen niemals als fehlende Datei (`None`) gelten.
  Generische Ersatzstarter behalten bestehende Sicherheitsregister, TLS, ENV
  und Datenbanken und enthalten keine persönlichen Schlüssel.
- GitHub Actions erzeugt das Wissen der Support-KI beim Paketbau neu. Deshalb die
  Prüfsummen jedes ausgelieferten Pakets in `PUBLISHED` in
  `hosting/cpu_fix/prepare_release.py` eintragen. Vor dem Veröffentlichen die neue
  `start.py` auf den zuletzt ausgelieferten Stand anwenden.

# Verify: Domain und Besucher-IP

- Verify verwendet die konfigurierte OAuth-Website und bindet Turnstile an die
  beim Start signiert übermittelte Origin, Action und sitzungsgebundenes cData.
  Bei Alias-Aufrufen zuerst zur kanonischen Origin wechseln, danach State setzen.
- Auf Vercel ausschließlich die vorhandene Plattform-IP-Erkennung verwenden;
  dort keine alten Cloudflare-/generischen Forwarded-Header als Fallback nehmen.
  Selbst gehostete Proxys bleiben ausdrücklich konfiguriert. Der Bot bekommt
  die IP im authentifizierten signierten Dienstaufruf, nicht über einen IP-Header.
- Keine Domain-/IP-/VPN-Prüfung abschalten und keine Turnstile-Testschlüssel in
  Produktion einsetzen, um Fehler zu kaschieren. Cloudflare-Hostname-Freigaben
  sind Kontoeinstellungen; einen Git-Push niemals als deren Änderung ausgeben.

# Apple Human Interface Guidelines

- Jede neue oder geänderte Oberfläche anhand der offiziellen Apple Human Interface Guidelines prüfen, auch bei Discord und Web. Die vorhandene CloudTIX-Gestaltung sowie den Stil von Case-Menü und Anti-Nuke als Projektkontext berücksichtigen.
- **Text und Typografie.** Kurze, klare, handlungsbezogene Beschriftungen in der jeweiligen Sprache. Titel, Feldlabels und Rückmeldungen eindeutig. Lesbare Größen, skalierbarer Text, klare Hierarchie, Umbruch und ausreichender Kontrast in Hell- und Dunkelmodus. [Writing](https://developer.apple.com/design/human-interface-guidelines/writing) · [Typography](https://developer.apple.com/design/human-interface-guidelines/typography)
- **Layout und Eingabe.** Zugehörige Informationen und Aktionen gruppieren. Einspaltiges Layout auf kleinen Bildschirmen, klare Reihenfolge, konsistente Abstände und geeignete Ziele für Touch. Die neu gestalteten Bedienelemente auf mindestens 44 CSS-Pixel Höhe auslegen. Fokus, Tastaturreihenfolge und native Bedienkonventionen prüfen. [Layout](https://developer.apple.com/design/human-interface-guidelines/layout) · [Buttons](https://developer.apple.com/design/human-interface-guidelines/buttons)
- **Motion.** Bewegung gezielt für Zusammenhang oder Rückmeldung einsetzen. Die Systemeinstellung für reduzierte Bewegung wird auf Nutzerwunsch nicht ausgewertet; Inhalte und Bedienung dürfen deshalb nie allein von Bewegung abhängen. Bestehende ausdrücklich beauftragte Animationen in ihrem dokumentierten Geltungsbereich berücksichtigen. [Motion](https://developer.apple.com/design/human-interface-guidelines/motion)
- **Barrierefreiheit, Farbe, Feedback und Datenschutz.** Semantische Elemente, sichtbarer Fokus, zugängliche Namen und Statusmeldungen, Tests mit Tastatur und schmaler Ansicht. Farbe und Icons mit verständlichem Text ergänzen. Lade-, Leer-, Fehler- und Erfolgszustände prüfen. Sichtbarkeit von Nutzerangaben vor der Bestätigung erklären. Weitere auf die Oberfläche zutreffende HIG-Kapitel mitprüfen. [Accessibility](https://developer.apple.com/design/human-interface-guidelines/accessibility) · [Color](https://developer.apple.com/design/human-interface-guidelines/color) · [Feedback](https://developer.apple.com/design/human-interface-guidelines/feedback) · [Privacy](https://developer.apple.com/design/human-interface-guidelines/privacy)

# Channel Logs in eigenen Nachrichten

- Zu jeder nutzerrelevanten Änderung eine sendbare englische Components-V2-Vorlage unter **Eigene Nachricht → Channel Logs** ergänzen. Mehrere zusammengehörige Schritte derselben Änderung in der Vorlage konkret aufführen. Historische Vorlagen und deren Serverzuordnung erhalten.
- Die aktuellen CloudTIX-Custom-Emojis über den bestehenden Katalog verwenden. Neue Channel Logs in `dashboard/lib/announcements.ts` mit `channelLog: true` markieren. Vorlagen auf den offiziellen Supportserver und einen ausdrücklich konfigurierten zweiten Supportserver beschränken. Die optionale serverseitige Variable für den zweiten Server ist `CLOUDTIX_CHANNEL_LOG_GUILD_ID`. Der reguläre Composer wählt Kanal und Absender und sendet erst auf Benutzeraktion.

# Voice-Dashboard

- Voice-Dashboard-Ordner und den dazugehörigen Code bei allgemeinen Änderungen aussparen. Eine Ausnahme ausdrücklich mit dem Nutzer klären, bevor Dateien in diesem Bereich geändert werden.

# Übersetzungen

- Regeln, Begriffe und Ablauf stehen in `LOCALIZATION.md`. Übersetzungen nur in
  `locales/` pflegen, die erzeugten Dateien nie von Hand ändern.
- Nach jeder Textänderung `python3 tools/localization.py build` und `check`
  ausführen. Danach `python3 tools/knowledge/build.py`, weil die Support-KI
  dieselben Texte kennt.
- Kein maschineller Übersetzungsdienst. Texte in beiden Sprachen selbst
  formulieren und lesen.

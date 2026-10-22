# Sprachauswahl beim ersten Dashboard-Besuch

Für eine neue Kombination aus angemeldetem Nutzer und Server öffnet das
Dashboard zuerst den vorhandenen Setup-Tab und zeigt darüber die neue
Sprachauswahl. Bereits abgeschlossene Setup-Besuche werden nicht erneut
angezeigt. Die vorhandene Speicherung in `guild_setup_visits` bleibt
maßgeblich; der Fortschritt wird weder zwischen Konten geteilt noch nur
im Browser gespeichert.

Die Karte bietet ausschließlich **English** und **Deutsch**. Texte der Karte
und Cloudias Flagge folgen direkt der Auswahl. Erst **Sprache übernehmen**
speichert die Serversprache über die vorhandene Setup-API; das bestehende
Befehlspräfix wird dabei erhalten. Anschließend gelten die Sprache und der
gespeicherte Erstbesuch wie bisher für das Server-Dashboard, Standardnachrichten
und bot-eigene Discord-Ausgaben. Eigene Texte und Namen bleiben bestehen.

**Vorerst überspringen** bestätigt nur den Besuch und behält die bisherige
Serversprache. Auch Escape verwendet diese Aktion. Wenn Speichern oder
Überspringen fehlschlägt, bleibt die Karte mit einer passenden deutschen oder
englischen Meldung offen. Das bloße Öffnen markiert den Besuch noch nicht
als abgeschlossen. Nutzer ohne Einstellungsrechte können überspringen;
die vorhandenen Serverrechte für Sprachänderungen bleiben unverändert.

Cloudia verwendet die vorhandene Cloudy-Vektorfigur. Füße liegen über der
Kartenkante, Hand und Fahnenstange schwenken gemeinsam; das Tuch bewegt sich
zusätzlich. Für beide Flaggen werden Vektoren verwendet, damit sie auch unter
Windows ohne Länderflaggen-Emoji-Schrift korrekt erscheinen. Das übrige
Design verwendet die eigenen Schwarz-, Grau- und Weißtöne.

Die Karte ist ein natives modales Dialogelement: Hintergrund und Sidebar
sind währenddessen nicht bedienbar, der Fokus startet in der gewählten Sprache.
Die Bewegung pausiert bei unsichtbarem Browser-Tab. Reduzierte Bewegung auf
kleinen Touch-Geräten und die bestehende Desktop-Bewegungsrichtlinie werden
beachtet. Für niedrige Querformat-Fenster bleibt der Dialog scrollbar.

## Lokale Prüfung und Vorschau

```sh
node tools/check_guild_language_welcome.cjs /tmp/cloudtix-welcome-preview
cd dashboard
npx tsc --noEmit --incremental false
node --test tests/website-language.test.cjs
cd ..
PYTHONPATH=bot PYTHON_DOTENV_DISABLED=1 python -m pytest bot/tests/test_guild_setup.py bot/tests/test_guild_language_api.py -q
```

Der Browsercheck verwendet den tatsächlichen Setup-Wrapper, das tatsächliche
Sprach-Pop-up und den Sprachprovider in einer isolierten Next-Testseite mit
simulierter API. Er kontrolliert Erstbesuch, beide Sprachen, Präfixerhalt,
Speicherfehler mit Wiederholung, Überspringen, Rechtefehler, getrennte Nutzer
und Server, Fokus, Bewegung und mobile Fenster. Er erzeugt Desktop- und
Handyaufnahmen sowie `cloudia-waving-preview.gif` aus gerenderten Browserframes.
Es werden keine produktiven Einstellungen verändert und keine Discord-
Nachrichten verschickt.

Der ältere esbuild-basierte Check `tools/test_guild_setup.cjs` wurde um das
Bestätigen des Pop-ups und das Laden seiner CSS-Module ergänzt. Er benötigt
wie bisher seine gesondert verfügbaren Browser-Werkzeuge.

Die Änderung bleibt auf ausdrücklichen Nutzerwunsch ausschließlich lokal
committet; kein Push und kein Deployment.

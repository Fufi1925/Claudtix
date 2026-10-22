# CloudTIX-Partnerschaftsnachrichten

Nur die Discord-Nutzer **1303627964734246944** und **1033826242270609449**
können diese beiden versteckten Präfix-Befehle in einem Server ausführen:

- `>partnerschaft-main`: Partner-Vorteile, Voraussetzungen und zwei Link-Buttons.
- `>partnerschaft`: Vorstellungstext für Partner-Server mit Funktionen,
  Vorteilen und vier Link-Buttons.

`>` steht hier für den jeweils eingestellten Server-Präfix. Bei `!` lautet der
Befehl beispielsweise `!partnerschaft`. Andere Nutzer, Bots und Direktnachrichten
werden abgewiesen. Owner-/Adminrechte ersetzen die ausdrückliche Nutzerfreigabe nicht.
Die Befehle sind nicht Teil der öffentlichen Hilfe und keine Slash-Befehle.
Es gilt eine kurze Abklingzeit je Befehl und Kanal gegen Doppelversand.

Beide Nachrichten werden erst beim bewussten Aufruf im aktuellen Kanal
veröffentlicht; beim Start wird keine Werbung verschickt. Sie verwenden
Components V2 mit einem Kasten, Banner oben, Trennlinien, zitierten Listen und
Link-Buttons entsprechend den bereitgestellten Vorlagen. Texte und Buttons
richten sich nach der Bot-Sprache des Servers (Deutsch oder Englisch).

## Gestaltung

Auf ausdrücklichen Wunsch verwenden die Banner ausschließlich die vorhandenen
CloudTIX-Markenfarben Schwarz/Grau/Weiß, das bestehende Bot-Logo und das
originale animierte Wolkenbanner. Die Wolken bewegen sich in allen drei GIFs
weiter; es sind keine Standbilder. Die Titel lauten „PARTNER VORTEILE“, „PARTNER
BENEFITS“ und „CLOUDTIX PARTNER“. Die Dateien werden direkt mit der Nachricht
hochgeladen. Die Darstellung des Banners benötigt deshalb keine erreichbare
Dashboard-URL.

20 neue Original-SVG-Symbole greifen die Formen und Farben der Nachrichtenvorlagen
auf: Punkte, Pokal, Weltkugel, Pfeile, Partnernetzwerk, Link, Mitglied, Megafon,
Kalender, Ticket, Bestätigungs-Siegel, Code-Klammern, Ausrufezeichen, Information,
Bot-Einladung, Cloud und Einstellungen. Diese Farben betreffen die kleinen
Emojis; die Banner bleiben in den CloudTIX-Farben. Die Symbole haben eigene
Anwendungs-Emoji-Namen und werden über die bestehende Synchronisierung beim
Bot-Start bzw. deren Wiederholungen hochgeladen. Kein bisheriges Emoji wird
ersetzt. Sie sind zusätzlich manuell in der farbigen Emoji-Auswahl verfügbar.
Solange Discord ein neues Emoji noch nicht bestätigt hat, wird dessen
Unicode-Ersatz benutzt; es werden keine Discord-IDs erfunden.

## Links und Inhalt

Der Vorstellungs-Button führt standardmäßig zum vorhandenen Support-Server.
Optional kann `PARTNERSHIP_APPLY_URL` auf den tatsächlichen Partnerschaftskanal
zeigen, zum Beispiel `https://discord.com/channels/SERVER/KANAL`. Ohne Einstellung
funktioniert der Support-Link weiter. Website und Dashboard nutzen die
bestehende öffentliche URL-Konfiguration. Bot-Einladung und Top.gg beziehen
sich auf die CloudTIX-Hauptanwendung `1530349205372145715`.

Die Texte beschreiben die Partnerschaft: Premium als Gegenleistung für Promotion,
Sichtbarkeit im Partnerbereich, gemeinsame Aktionen und Präsentation auf der
Website; Voraussetzungen sind unter anderem ein eigener Textkanal, Werbetext
und Logo, mindestens 100 Mitglieder und mindestens 14 Tage mit CloudTIX.
Die Nachricht selbst schaltet weder Premium frei noch prüft sie automatisch
Partner-Anträge, Bewertungen oder Mitgliedszahlen. Das bestehende Premium-
System und dessen Freigaben werden dadurch nicht verändert.

## Erstellen und prüfen

```sh
.venv/bin/python tools/build_partnership_emojis.py
.venv/bin/python tools/build_partnership_banners.py
.venv/bin/python bot/tests/test_partnership_messages.py
node tools/preview_partnership_messages.cjs
```

Die Generatoren benötigen lokal librsvg/Cairo/ImageMagick bzw. ffmpeg und
DejaVu Sans Bold. Deployment und Discord-Versand verwenden ausschließlich
die mitgelieferten fertigen PNGs/GIFs und benötigen diese Generatoren nicht.

Tatsächlich geprüft: zehn neue Tests für die echte V2-Serialisierung, aktuelle
Emoji-IDs, getrennte Button-Labels, Sprachen, GIF-Anhänge ohne Erwähnungen,
genaue Nutzerfreigabe, Ablehnung von DMs, echten Präfix-Dispatch, unveränderte
übrige Emojis sowie Animation, Markenfarben und Dateigrenzen. Zwölf bestehende
Emoji-/Komponenten-Prüfungen und 95 Dashboard-Tests erfolgreich. Python-
Syntaxprüfung und Next.js-Produktionsbuild ebenfalls erfolgreich. Acht lokale
Browservorschauen aus den tatsächlichen V2-Payloads (beide Nachrichten auf
Deutsch/Englisch, Desktop/Mobil) ohne JavaScript-Fehler oder horizontalen
Überlauf; Banner und vollständige Karten visuell kontrolliert. Diese lokalen
Vorschauen bilden das Layout nach und ersetzen keinen Screenshot des echten
Discord-Clients. Die Prüfungen haben keine echten Discord-Nachrichten gesendet
oder Anwendungs-Emojis hochgeladen.

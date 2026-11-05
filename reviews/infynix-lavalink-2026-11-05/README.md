# Abnahme: Infynix-Lavalink auf kostenlos

Ausgangscommit: `99425e144c9ef9f2bd837e4db074f7bf2a4588d6`.
Sicherung: `backup/kostenlos-before-infynix-lavalink-2026-11-05` (lokal).
Keine Website-Änderung, daher keine Vorher-/Nachher-Webbilder.

Anleitung, Ursachen, Variablen, Versionsquellen und Grenzen:
[INFYNIX_LAVALINK_SETUP.md](../../docs/INFYNIX_LAVALINK_SETUP.md).

## Tatsächlich geprüft

- Backend: **154 Tests bestanden**, zusätzlich sieben Untertests.
  Enthält reale lokale aiohttp-REST/Websocket-Protokollfixtures mit Wavelink
  3.5.2, synthetischem Discord-Client und synthetischem Passwort. Das ist kein
  echter Lavalink-/Discord-Audiotest. Belegt auch den veralteten CONNECTED-
  Zustand nach beendeter Empfangsaufgabe und die Wiederherstellung.
- Hosting: **25 Tests bestanden**, zusätzlich drei Untertests, einschließlich
  Quellpaket, Prüfsummen, Source-Whitelist, wiederholbarem Update, Erhalt privater
  Dateien, fremder Quelländerungen, Rollback und explizitem lokalen Betrieb.
- Nach der abschließenden Änderung (Profil external verhindert auch bei altem
  LOCAL=true einen zweiten Java-Prozess) die **14 betroffenen lokalen
  Laufzeittests nochmals bestanden**, einschließlich derselben drei Untertests.
- `pip check`: keine beschädigten Requirements. Installiert: Wavelink 3.5.2,
  discord.py 2.7.1, aiohttp 3.14.5, httpx 0.28.1. Das Release-Lock enthält bereits
  Wavelink 3.5.2 / discord.py 2.7.1; nur die kompatible Mindestversion wurde
  präzisiert, kein blindes Server-Versionspinning.
- Geänderte Python-Quellen kompiliert; `git diff --check` fehlerfrei.
- AST-Vergleich gegen den Ausgangscommit: alle **17 Prefix-Musikbefehle** samt
  Alias-, Cooldown- und Rechte-Dekoratoren unverändert. Bestehende Slash-Oberfläche
  bleibt erhalten. Keine andere Funktion oder Dashboard-Oberfläche umgebaut.
- Upstream-Quellen für Java >=17, Lavalink 4.2.2, LavaSrc 4.8.3 und Wavelink
  tatsächlich über HTTPS geprüft; keine Annahme über die unbekannte Egg-Version.

Die Backend-Warnungen betreffen das vorhandene Python-3.12-audioop-Deprecation
und eine bestehende Escape-Sequenz in einer Test-Dokumentation. Sie sind keine
fehlgeschlagenen Prüfungen.

Nach dem abschließenden Commit wird die eigenständige Main-start.py mit
gepinntem Quellpaket gebaut und offline gegen den tatsächlich zuletzt
bereitgestellten Ausgangsstand angewendet, einschließlich zweitem idempotentem
Durchlauf und synthetischen geschützten Dateien. Der separate Download-Bericht
`verified-update.json` nennt den konkreten Zielcommit und das tatsächliche
Ergebnis; keine Produktionsdatei wird dafür benutzt.

## Nicht live geprüft

Infynix-Egg/Java/Lavalink-Version, Netzwerkfreigaben, Host/Port/TLS/Passwort,
Plugin-Installierbarkeit, Spotify-App-Berechtigungen und Discord-Audioausgabe.
Keine echten Host-Konfigurationen geändert, keine Discord-Testnachrichten
versendet, keine echten Spotify-Zugangsdaten verwendet. Main-Branch unverändert.

<p align="center"><img src="assets/banner/docs.svg" alt="Dokumentation" width="100%"></p>

# Dokumentation

Hier findest du jede Anleitung zu CloudTIX. Such dir aus, was du vorhast.

## Ich möchte eine Funktion einrichten

| Thema | Darum geht es |
|---|---|
| [Tickets](funktionen/tickets.md) | Panels, Kategorien, Formulare, Bewertungen |
| [Support-Warteraum](funktionen/support-warteraum.md) | Sprach-Support mit Wartemusik und Fallkarte |
| [Schutz & Moderation](funktionen/moderation.md) | Anti-Nuke, Honeypot, Bot-Ban, Protokolle |
| [Verifizierung](funktionen/verifizierung.md) | Discord-Anmeldung, CAPTCHA, VPN-Schutz |
| [Team-Alltag](funktionen/team.md) | Teamliste, Schichten, Abmeldungen, Checks |
| [Nachrichten](funktionen/nachrichten.md) | Editor, Stickys, Begrüßung, eigene Befehle |
| [Community](funktionen/community.md) | Statistiken, Partnerschaften, Spiele, Coins |
| [Roleplay](funktionen/roleplay.md) | RP-Assistent, Nicknames, Case-Menü |
| [KI](funktionen/ki.md) | Ticket-KI, Claudex, KI-Chat, KI verbinden |
| [Beta Ticket-KI](funktionen/beta-ticket-ki.md) | Support-KI des offiziellen Support-Servers |
| [Musik](funktionen/musik.md) | Player, Quellen, Zusatzbots |
| [Premium](funktionen/premium.md) | Boosts, Serverplätze, Vorteile |
| [Einstellungen & Bot-Design](funktionen/einstellungen.md) | Präfix, Regeln, Nachrichtenfarbe, Name und Schrift des Bots |
| [Eigene Bots](funktionen/eigene-bots.md) | CloudTIX mit eigenem Namen und Bild |
| [Backups & Vorlagen](funktionen/backups-vorlagen.md) | Sichern, auffüllen, exportieren |

## Ich betreibe CloudTIX

| Thema | Darum geht es |
|---|---|
| [Architektur](architektur.md) | Wie Website, Bot und Datenbank zusammenarbeiten |
| [Betrieb](betrieb/README.md) | Ausrollen, prüfen, Fehler eingrenzen |
| [Website auf Vercel](betrieb/website-vercel.md) | Projekt, Variablen, Discord-Redirects |
| [Bot auf Infynix](betrieb/bot-infynix.md) | Startdatei, Updates, HTTPS |
| [Soziale Plattformen](betrieb/soziale-plattformen.md) | Zugänge für YouTube, Twitch und TikTok |
| [Datenbank](betrieb/datenbank.md) | Enzonic PostgreSQL, Sicherungen, Wiederherstellung |
| [Musikserver](INFYNIX_LAVALINK_SETUP.md) | Eigener Lavalink auf Infynix |
| [Template-Bot](betrieb/template-bot.md) | Zweiten Bot für Vorlagen anbinden |
| [Schlüssel & Migration](betrieb/schluessel.md) | Geheimnisse anlegen und wechseln |
| [Umgebungsvariablen](variablen.md) | Vollständige Liste |
| [Sicherheit](../SECURITY.md) | Rechteprüfung und Schutzschichten |
| [Admin-Bereich](admin.md) | Owner-Befehle, Tester, Lookup |

## Ich arbeite am Code

| Thema | Darum geht es |
|---|---|
| [Bot](../bot/README.md) · [Tests](../bot/tests/README.md) | Aufbau, Start und Prüfung |
| [Dashboard](../dashboard/README.md) | Seiten, Proxy und Tests |
| [Design & Sprache](dashboard/design.md) | Gestaltung, Themen, Serversprache |
| [Übersetzungen](../LOCALIZATION.md) | Sprachdateien, Begriffe, Stil, Prüfungen |
| [Cloudy](dashboard/cloudy.md) | Die Begleitwolke und ihr Wissen |
| [Rechtliche Seiten](dashboard/rechtliches.md) | Texte, Fassungen, Cookies und Prüfung |
| [SEO & Vorschauen](dashboard/seo.md) | Suchmaschinen und Discord-Links |

## Grafiken neu erzeugen

Banner und Ablaufgrafiken entstehen aus [`tools/docs_art.json`](../tools/docs_art.json):

```bash
node tools/build_docs_art.cjs
```

Die Animationen stehen still, wenn dein System reduzierte Bewegung verlangt.

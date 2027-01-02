<p align="center"><img src="docs/assets/banner/cloudtix.svg" alt="CloudTIX" width="100%"></p>

<p align="center">
  <a href="https://cloudtix.vercel.app"><b>Website</b></a> ·
  <a href="https://cloudtix.vercel.app/commands"><b>Befehle</b></a> ·
  <a href="https://cloudtix.vercel.app/status"><b>Status</b></a> ·
  <a href="https://discord.gg/F3TedBAVZT"><b>Support-Server</b></a> ·
  <a href="docs/README.md"><b>Dokumentation</b></a>
</p>

CloudTIX verbindet einen Discord-Bot mit einem Web-Dashboard. Tickets, Moderation, Musik und Team-Verwaltung stellst du im Browser ein, der Bot setzt sie auf deinem Server um. Bot und Dashboard gibt es auf Deutsch und Englisch.

<p align="center"><img src="docs/assets/screens/start.webp" alt="Startseite von CloudTIX mit der Überschrift „Dein Discord-Bot“" width="100%"></p>

## Was CloudTIX kann

| Bereich | Funktionen | Anleitung |
|---|---|---|
| 🎫 **Support** | Ticket-Panels, Formulare, Bewertungen, Sprach-Warteraum | [Tickets](docs/funktionen/tickets.md) · [Warteraum](docs/funktionen/support-warteraum.md) |
| 🛡️ **Sicherheit** | Anti-Nuke, Automod, Honeypot, Verifizierung, Protokolle | [Schutz](docs/funktionen/moderation.md) · [Verifizierung](docs/funktionen/verifizierung.md) |
| 👥 **Team** | Teamliste, Schichten, Abmeldungen, Aktivitäts-Checks | [Team-Alltag](docs/funktionen/team.md) |
| 💬 **Nachrichten** | Editor mit Live-Vorschau, Stickys, eigene Befehle | [Nachrichten](docs/funktionen/nachrichten.md) |
| 🎉 **Community** | Statistiken, Partnerschaften, Spiele, Level, Gewinnspiele | [Community](docs/funktionen/community.md) |
| 🎭 **Roleplay** | RP-Assistent, Roblox-Zuordnungen, Case-Menü | [Roleplay](docs/funktionen/roleplay.md) |
| 🎵 **Musik** | YouTube, SoundCloud, Spotify-Links, Zusatzbots | [Musik](docs/funktionen/musik.md) |
| ✨ **KI** | Ticket-KI, Claudex, KI-Chat, Steuerung per KI-Assistent | [KI](docs/funktionen/ki.md) |
| 📦 **Vorlagen** | Backups, Community-Vorlagen, Export und Import | [Backups & Vorlagen](docs/funktionen/backups-vorlagen.md) |
| 💎 **Premium** | Drei Serverplätze durch Boosts des Support-Servers | [Premium](docs/funktionen/premium.md) |

<table>
  <tr>
    <td width="50%"><img src="docs/assets/screens/befehle.webp" alt="Befehlsübersicht mit Suche und Kategorien"></td>
    <td width="50%"><img src="docs/assets/screens/status.webp" alt="Statusseite mit Server, Website, API und Bot"></td>
  </tr>
  <tr>
    <td align="center"><sub>Alle Befehle durchsuchen</sub></td>
    <td align="center"><sub>Systemstatus in Echtzeit</sub></td>
  </tr>
</table>

## Offizieller Support-Server

| | |
|---|---|
| Einladung | [discord.gg/F3TedBAVZT](https://discord.gg/F3TedBAVZT) |
| Discord Server-ID | `1530378233579704370` |

Nur dort gibt es die [Beta Ticket-KI](docs/funktionen/beta-ticket-ki.md). Die Kennung steht zentral in [`bot/utils/official_server.py`](bot/utils/official_server.py) und [`dashboard/lib/official-server.ts`](dashboard/lib/official-server.ts). Website und Bot prüfen sie unabhängig voneinander. Auf allen anderen Servern arbeitet die normale Ticket-KI unverändert.

## Wo CloudTIX läuft

<p align="center"><img src="docs/assets/grafik/architektur.svg" alt="Website auf Vercel, Bot auf Infynix, Datenbank bei Enzonic" width="100%"></p>

| Teil | Anbieter | Aufgabe |
|---|---|---|
| Website und Dashboard | [Vercel](https://vercel.com) | Next.js, Anmeldung und Rechteprüfung |
| Bot und Schnittstelle | [Infynix](https://infynix.de), unser Hosting-Partner | discord.py, FastAPI, Musik |
| Datenbank | [Enzonic](https://enzonic.com) | PostgreSQL, der verbindliche Speicher |

Wie die Teile zusammenarbeiten, steht in der [Architektur](docs/architektur.md). Zum Ausrollen gibt es den [Betriebsleitfaden](docs/betrieb/README.md).

## Lokal starten

Du brauchst Python 3.11, Node.js 24 und eine eigene Discord-Anwendung.

```bash
cd bot
pip install -c ../requirements-release.lock -r requirements.txt
python university_bot.py
```

```bash
cd dashboard
npm ci
npm run dev
```

Der Bot braucht mindestens `TOKEN`, `OWNER_IDS` und `DASHBOARD_API_KEY`, das Dashboard zusätzlich die Discord-OAuth-Daten. Kopiere dafür [.env.example](.env.example) nach `.env`. Die Bedeutung aller Werte steht unter [Umgebungsvariablen](docs/variablen.md).

## Prüfen

```bash
cd bot && python tests/run_all.py
```

```bash
cd dashboard && node --test tests/*.test.cjs
```

Beides läuft ohne Token und ohne Verbindung zu Discord. Bei Pull Requests auf `main` prüft GitHub Python, Dashboard und Container automatisch.

## Aufbau des Repositorys

| Ordner | Inhalt |
|---|---|
| [`bot/`](bot/README.md) | Discord-Bot, FastAPI-Schnittstelle und Tests |
| [`dashboard/`](dashboard/README.md) | Website, Dashboard und Rechteprüfung |
| [`statusbot/`](statusbot/README.md) | Unabhängiger Wächter für Ausfälle |
| [`lavalink/`](lavalink/README.md) | Konfiguration des Musikservers |
| [`hosting/`](docs/betrieb/bot-infynix.md) | Starter und Updates für Infynix |
| [`desktop/`](desktop/README.md) | Lokaler Betrieb unter Windows |
| [`louckup/`](louckup/README.md) | Abgetrennter Bereich, derzeit pausiert |
| [`docs/`](docs/README.md) | Anleitungen und Grafiken |
| [`knowledge/`](knowledge/CLOUDTIX_KNOWLEDGE.md) | Aus dem Code erzeugtes Wissen der Beta Ticket-KI |
| `tools/`, `scripts/` | Übersetzungen, Emojis, Banner und Wartung |

## Banner in Nachrichten

Globaler CloudTIX-Standard für alle bestehenden und künftigen Module:

| Funktion | Kostenloser Server | Premium-Server |
|---|---|---|
| CloudTIX-Standardbanner | Standardmäßig an | Standardmäßig an |
| Banner ausschalten | Ja | Ja |
| Eigenes Banner | Nein | Ja |

Der Server prüft das Premium des jeweiligen Discord-Servers. Module bauen keine eigene Logik, sondern verwenden `bot/utils/banner_policy.py`. Einzelheiten stehen in der [Architektur](docs/architektur.md#banner-in-nachrichten).

## Mitmachen und melden

**Keine Pull-Requests von außen.** An CloudTIX arbeitet ein kleines Team. Ideen und Fehler gehören auf den [Support-Server](https://discord.gg/F3TedBAVZT).

**Sicherheitslücke gefunden?** Bitte nicht öffentlich posten, sondern dem Weg in der [Sicherheitsrichtlinie](.github/SECURITY.md) folgen.

## Rechte

© 2026 CloudTIX. Alle Rechte vorbehalten, siehe [LICENSE](LICENSE).

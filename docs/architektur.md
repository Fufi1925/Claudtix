<p align="center"><img src="assets/banner/architektur.svg" alt="Architektur" width="100%"></p>

# Architektur

CloudTIX besteht aus drei Teilen bei drei Anbietern: der Website auf Vercel, dem Bot auf Infynix und der Datenbank bei Enzonic.

<p align="center"><img src="assets/grafik/architektur.svg" alt="Browser, Website auf Vercel, Bot auf Infynix und Datenbank bei Enzonic" width="100%"></p>

## Die Teile

| Teil | Technik | Ordner |
|---|---|---|
| Website und Dashboard | Next.js 16, React 19, TypeScript | `dashboard/` |
| Bot | Python 3.11, discord.py 2 | `bot/cogs/`, `bot/core/` |
| Schnittstelle | FastAPI unter `/api/v1` | `bot/api/` |
| Datenbank | Enzonic PostgreSQL | `bot/database/` |
| Musik | Lavalink 4 | `lavalink/` |
| Statusdienst | Cloudflare Workers mit D1 | `hosting/cloudflare-status/` |
| Statusbot für Discord | Python, derzeit nicht in Betrieb | `statusbot/` |

Der Browser spricht nie direkt mit dem Bot. Alle Anfragen gehen über die Website.

## Der Weg einer Änderung

<p align="center"><img src="assets/grafik/anfrage.svg" alt="Speichern, Proxy prüft, Signieren, Bot prüft erneut" width="100%"></p>

1. Der Browser schickt die Änderung an `/api/bot/…` und sendet nur sein Sitzungs-Cookie mit.
2. Der Proxy in `dashboard/app/api/bot/[...path]/route.ts` prüft Adresse, Sitzung, Sperren und die Rechte auf dem Server.
3. Er signiert Nutzer, Pfad und Inhalt. Die Signatur gilt 30 Sekunden.
4. Der Bot prüft Schlüssel und Signatur. Für Änderungen nimmt er jede Signatur nur einmal an.
5. Erst danach wird gespeichert.

Die Einzelheiten stehen unter [Sicherheit](../SECURITY.md).

## Daten

Der Bot arbeitet mit SQLite, der verbindliche Stand liegt in PostgreSQL. Bestätigt wird eine Änderung erst, wenn Enzonic sie gespeichert hat. Mehr dazu unter [Datenbank](betrieb/datenbank.md).

## Beta Ticket-KI

Die [Beta Ticket-KI](funktionen/beta-ticket-ki.md) gibt es nur auf dem offiziellen Support-Server.

| Baustein | Datei |
|---|---|
| Kennung des Servers | `bot/utils/official_server.py`, `dashboard/lib/official-server.ts` |
| Tickets, Knöpfe, Übergabe, Schließen | `bot/cogs/commands/support_ai.py` |
| Gespräch, Schutzregeln, KI-Zugang | `bot/utils/support_ai_engine.py` |
| Wissen und Suche | `bot/utils/support_ai_knowledge.py` |
| Technische Diagnose | `bot/utils/support_ai_context.py` |
| Bilder lesen und senden | `bot/utils/support_ai_media.py`, `support_ai_guides.py` |
| Speicher | `bot/utils/support_ai_store.py`, `db/support_ai.db` |
| Dashboard | `bot/api/routes/support_ai.py`, `dashboard/components/dashboard/support-ai-panel.tsx` |

Sie teilt sich mit der normalen Ticket-KI nur den Zugang zum Modell in `bot/utils/ticket_ai.py`. Anweisungen, Wissen und Regeln sind getrennt.

## Eigene Bots

Ein [eigener Bot](funktionen/eigene-bots.md) läuft als getrennter Prozess auf demselben Infynix-Server. Er bedient nur seinen Server und nutzt denselben Datenstand.

| Baustein | Datei |
|---|---|
| Wer ist zuständig | `bot/utils/bot_duties.py` |
| Freigabe, Token, Zustand | `bot/utils/custom_bots.py`, `bot/api/routes/custom_bots.py` |
| Fragen an Discord vor dem Umschalten | `bot/utils/custom_bot_checks.py` |
| Starten, umschalten, zurückholen | `bot/utils/custom_bot_runtime.py` |
| Panels umziehen | `bot/utils/custom_bot_panels.py` |
| Dashboard-Anfragen weiterleiten | `bot/api/custom_bot_routing.py` |
| Leitung zwischen beiden Bots | `bot/utils/bot_bridge.py` |
| Rollen und Nachrichten der Verifizierung | `bot/utils/verification_roles.py`, `verification_delivery.py` |

## Banner in Nachrichten

Ein Standard für alle Module, auch für künftige:

| Funktion | Kostenloser Server | Premium-Server |
|---|---|---|
| CloudTIX-Standardbanner | Standardmäßig an | Standardmäßig an |
| Banner ausschalten | Ja | Ja |
| Eigenes Banner | Nein | Ja |

- **Regel und Speicher:** `bot/utils/banner_policy.py`. Dashboard, KI-Verbindung und Bot fragen nur dort.
- **Neue Module** setzen `advertising_banner.PUBLIC_URL` als Bild ans Ende der Karte. Mehr ist nicht nötig. Bei Direktnachrichten zu einem Server `_cloudtix_guild_id` an der Ansicht setzen.
- **Versand:** `advertising_banner.request` lässt das Banner stehen, ersetzt es durch das eigene oder nimmt es heraus. Bilder, Anhänge und Buttons der Nachricht bleiben unberührt.
- **Premium** prüft der Bot bei jedem Speichern und beim Versand, immer für den jeweiligen Server.
- **Eigene Bilder** prüft der Bot am Inhalt: Format, Größe, Maße und Lesbarkeit. Discord lädt sie über `/api/server-banner/<Server>/<Prüfsumme>`.
- **Oberfläche:** `ServerBannerSettings` aus `dashboard/components/dashboard/protection-parts.tsx`, keine zweite Bannerwahl bauen.
- **Prüfung:** `bot/tests/test_banner_policy.py`.

## Warum manche Dateien noch alte Namen tragen

Das Produkt heißt überall **CloudTIX**. Einige technische Namen stammen aus der Anfangszeit und bleiben bestehen, weil laufende Installationen sie erwarten:

| Name | Warum er bleibt |
|---|---|
| `bot/university_bot.py`, `bot/core/universitybot.py`, `bot/cogs/universitybot/` | Der Infynix-Starter aktualisiert genau diese Pfade |
| `UNIVERSITY_DISCORD_CLIENT_ID` und `…_SECRET` | In Vercel hinterlegt; `DISCORD_CLIENT_*` funktioniert ebenso |
| `RAILWAY_ENVIRONMENT_ID`, `RAILWAY_SERVICE_ID` | Teil der Kennung, unter der die Daten bei Enzonic liegen |
| `src: university-bot` | Protokollwert für den [Template-Bot](betrieb/template-bot.md) |
| `hosting/wispbyte/`, `CLOUDTIX_HOSTING_PROFILE=wispbyte` | Startprofil des Bots auf Infynix |

> [!WARNING]
> Benenne diese Namen nicht um. Eine geänderte Speicherkennung führt dazu, dass der Bot seine Daten nicht mehr findet.

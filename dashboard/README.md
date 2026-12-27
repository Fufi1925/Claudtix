<p align="center"><img src="../docs/assets/banner/dashboard.svg" alt="Dashboard" width="100%"></p>

# Dashboard

Website, Server-Dashboard und Admin-Bereich in einem Next.js-Projekt. Live unter **https://cloudtix.vercel.app**.

<p align="center"><img src="../docs/assets/screens/funktionen.webp" alt="Funktionsseite der Website" width="100%"></p>

## Aufbau

```text
dashboard/
├── app/
│   ├── api/bot/         Proxy zum Bot, prüft jede Anfrage
│   ├── api/auth/        Anmeldung mit Discord
│   ├── dashboard/       Serverauswahl, Module, Admin
│   └── …                öffentliche Seiten
├── components/          Oberfläche
├── lib/                 Rechte, Schnittstelle, Übersetzungen
├── postcss/             helles Design
├── public/              Bilder, Schriften, Emojis
├── scripts/             Build- und Vercel-Prüfung
└── tests/               Node-Tests
```

## Lokal starten

Du brauchst Node.js 24 und einen laufenden [Bot](../bot/README.md).

```bash
npm ci
npm run dev
```

Lege dafür `.env.local` an:

```dotenv
API_BASE_URL=http://127.0.0.1:8080/api/v1
DASHBOARD_API_KEY=derselbe-wert-wie-beim-bot
INTERNAL_ACTOR_SECRET=derselbe-wert-wie-beim-bot
NEXTAUTH_URL=http://localhost:3000
NEXTAUTH_SECRET=eigener-zufaelliger-schluessel
DISCORD_CLIENT_ID=deine-anwendung
DISCORD_CLIENT_SECRET=dein-geheimnis
OWNER_IDS=deine-discord-id
```

Trage in Discord zusätzlich den Redirect `http://localhost:3000/api/auth/callback/discord` ein.

## Prüfen

```bash
npx tsc --noEmit
```

```bash
node --test tests/*.test.cjs
```

```bash
npm run build
```

## Regeln

- **Der Proxy entscheidet.** Eine Sperre nur in der Oberfläche ist keine Sperre.
- **Neue Routen sind geschlossen,** bis Bereich, Methode und Berechtigung im Proxy stehen.
- **Kein Geheimnis mit `NEXT_PUBLIC_`.** Diese Werte sieht jeder Besucher.
- **Beide Sprachen** für jeden sichtbaren Text.

Weiterlesen: [Design & Sprache](../docs/dashboard/design.md) · [Cloudy](../docs/dashboard/cloudy.md) · [SEO](../docs/dashboard/seo.md) · [Ausrollen auf Vercel](../docs/betrieb/website-vercel.md)

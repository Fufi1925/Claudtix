# Discord-Linkvorschauen

CloudTIX liefert native Discord Component Embeds für 20 Hauptseiten. Gemeinsame
Quelle für Pfade, Titel, Beschreibung, Bannertexte und den ersten Button ist
`dashboard/lib/link-previews.ts`. Die übrigen Buttons führen zur Bot-Einladung
und zum Support. Jede Karte enthält Logo rechts oben, öffentliche Bot-Zahlen,
Banner, Trennlinie und echte Link-Buttons. Der Bot sendet keine Nachricht.

Die JSON steht serverseitig im HTML-Head als
`<script id="discord:component-embed" type="application/json">`. HTML-Zeichen
werden vor der Ausgabe escaped, und das Limit von 3.000 UTF-8-Bytes wird nach
dem Escaping eingehalten. Open Graph und Twitter-Tags dienen als Fallback.
Die Zahlen stammen aus dem bestehenden, ausschließlich serverseitig
authentifizierten `/bot/premium-preview`-Snapshot. Es werden keine
kontobezogenen Zahlen, Serverlisten oder Einstellungen für Vorschauen geladen.

## Geschützte Seiten

Discord und andere Link-Crawler werden nur für die ausdrücklich aufgeführten
Pfade auf `/link-preview/<slug>` umgeschrieben. Diese öffentliche Ansicht liefert
ausschließlich die statischen Beschreibungen und globalen Bot-Zahlen. Sie lädt
keine Dashboard-, Konto-, Bewerbungs- oder persönlichen Ideeninhalte. Auch ein
gefälschter Crawler-User-Agent erhält nur diese öffentliche Ansicht. Browser
durchlaufen weiterhin die bisherigen Login-, Sitzungs- und Rechteprüfungen.
Firewall und Wartungsmodus gelten auch für die Vorschauen.

## Enthaltene Seiten

| Seite | Pfad |
|---|---|
| Home | `/` |
| Ideen | `/ideas` |
| Dashboard | `/dashboard` |
| Befehle | `/commands` |
| Premium | `/premium` |
| Dokumentation | `/docs` |
| Status | `/status` |
| Team | `/team` |
| Team-Bewerbung | `/team/apply` |
| Serverübersicht | `/dashboard/guilds` |
| Premiumverwaltung | `/dashboard/premium` |
| Beta-Bewerbung | `/dashboard/premium/beta` |
| Konto | `/konto` |
| Idee einreichen | `/ideas/new` |
| Meine Ideen | `/ideas/me` |
| Anmeldung | `/auth/login` |
| Impressum | `/imprint` |
| Datenschutz | `/privacy` |
| Nutzungsbedingungen | `/terms` |
| Honeypot-Statistik | `/honeypot/stats` |

## Bilder und Cache

Banner liegen unter `/link-preview/<slug>/image`; Premium behält sein bestehendes
`/premium/opengraph-image`. Sie werden beim Build erstellt und enthalten das
gebündelte CloudTIX-Logo. Bilder sind unabhängig von der Verfügbarkeit der Bot-API.
Das globale Statistik-Snapshot ist höchstens 60 Sekunden alt. Discord kann
bereits geteilte Karten zusätzlich etwa 30 Minuten cachen. Für eine neue
Vorschau die Seite mit `?preview=20261011d` erneut teilen; nur den Bild-Link zu
ändern erneuert eine bereits gecachte Seitenvorschau nicht.

Quellen:

- [Discord Component Embeds](https://docs.discord.com/developers/link-previews/component-embeds)
- [Discord Link Previews](https://docs.discord.com/developers/link-previews/overview)

# Discord-Linkvorschauen

CloudTIX liefert native Discord Component Embeds für 20 Hauptseiten. Gemeinsame
Quelle für Pfade, Titel, Beschreibung, Bildmotiv und sämtliche Buttons ist
`dashboard/lib/link-previews.ts`. Jede Seite erhält eigene Texte, Motive und
Aktionen. Zwei bis drei passende Link-Buttons stehen kompakt in einer Reihe
unter dem Banner und einer Trennlinie; das Logo bleibt rechts oben.
Der Bot sendet keine Nachricht.

Nur Home zeigt globale Server-, Mitglieder- und Befehlszahlen. Die Befehlsseite
zeigt ausschließlich Befehlsnutzungen. Alle anderen Seiten zeigen relevante
Themen anstelle allgemeiner Bot-Zahlen. Status und Honeypot verlinken auf ihre
aktuellen Auswertungen; ihre Bildillustrationen sind keine Live-Diagramme.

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
ausschließlich öffentliche Beschreibungen und gegebenenfalls globale Bot-Zahlen. Sie lädt
keine Dashboard-, Konto-, Bewerbungs- oder persönlichen Ideeninhalte. Auch ein
gefälschter Crawler-User-Agent erhält nur diese öffentliche Ansicht. Browser
durchlaufen weiterhin die bisherigen Login-, Sitzungs- und Rechteprüfungen.
Firewall und Wartungsmodus gelten auch für die Vorschauen.

## Enthaltene Seiten

| Seite               | Pfad                      |
| ------------------- | ------------------------- |
| Home                | `/`                       |
| Ideen               | `/ideas`                  |
| Dashboard           | `/dashboard`              |
| Befehle             | `/commands`               |
| Premium             | `/premium`                |
| Dokumentation       | `/docs`                   |
| Status              | `/status`                 |
| Team                | `/team`                   |
| Team-Bewerbung      | `/team/apply`             |
| Serverübersicht     | `/dashboard/guilds`       |
| Premiumverwaltung   | `/dashboard/premium`      |
| Beta-Bewerbung      | `/dashboard/premium/beta` |
| Konto               | `/konto`                  |
| Idee einreichen     | `/ideas/new`              |
| Meine Ideen         | `/ideas/me`               |
| Anmeldung           | `/auth/login`             |
| Impressum           | `/imprint`                |
| Datenschutz         | `/privacy`                |
| Nutzungsbedingungen | `/terms`                  |
| Honeypot-Statistik  | `/honeypot/stats`         |

## Bilder und Cache

Banner liegen unter `/link-preview/<slug>/image`; Premium behält sein bestehendes
`/premium/opengraph-image`. Sie werden beim Build erstellt und enthalten das
gebündelte CloudTIX-Logo. Eigene lokale Vektormotive, Akzentfarben und fünf
Darstellungsformen (Funktionskarte, Schritte, Terminal, Dokument, Diagramm)
veranschaulichen den jeweiligen Seiteninhalt. Bilder sind unabhängig von der
Verfügbarkeit der Bot-API. Auch vorhandene seitenbezogene Metadata-Exports
verwenden dieselbe zentrale Quelle, damit alte Beschreibungen sie nicht überschreiben.
Das globale Statistik-Snapshot ist höchstens 60 Sekunden alt. Discord kann
bereits geteilte Karten zusätzlich etwa 30 Minuten cachen. Für eine neue
Vorschau die Seite mit `?preview=20261011e` erneut teilen; nur den Bild-Link zu
ändern erneuert eine bereits gecachte Seitenvorschau nicht.

## Vorschauen per Bot-DM ausprobieren

Nur die User-IDs `1303627964734246944` und `1033826242270609449` können dem Bot
`all-page-test` per DM schreiben.
Der Bot sendet die 20 oben aufgeführten Seiten nacheinander, jede URL als eigene
Nachricht und ohne Query-Parameter. Die Links werden als normaler Nachrichteninhalt
gesendet, damit Discord seine nativen Website-Vorschauen laden kann. Es werden keine
zusätzlichen Bot-Karten oder Spracheinstellungen gesendet. Zwischen den Links liegt
eine Sekunde Pause; gleichzeitige Wiederholungen werden ignoriert. Andere Nutzer
erhalten keine Antwort, und Nachrichten in Servern führen den DM-Befehl nicht aus.
Die Website-Adresse stammt aus der Bot-Konfiguration mit CloudTIX als Fallback.
Da diese Testlinks keine Cache-Parameter enthalten, kann Discord zunächst noch
eine zuvor gespeicherte Vorschau anzeigen.

Quellen:

- [Discord Component Embeds](https://docs.discord.com/developers/link-previews/component-embeds)
- [Discord Link Previews](https://docs.discord.com/developers/link-previews/overview)

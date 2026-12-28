<p align="center"><img src="../assets/banner/rechtliches.svg" alt="Rechtliche Seiten" width="100%"></p>

# Rechtliche Seiten

Impressum, Datenschutz, Nutzungsbedingungen und Cookies haben je eine Seite. `/legal` fasst sie zusammen und durchsucht alle Texte.

| Seite | Text | Frühere und deutsche Adressen |
|---|---|---|
| `/imprint` | `dashboard/lib/legal-content/imprint.ts` | `/impressum`, `/legal-notice` |
| `/privacy` | `dashboard/lib/legal-content/privacy.ts` | `/datenschutz`, `/datenschutzerklaerung`, `/privacy-policy` |
| `/terms` | `dashboard/lib/legal-content/terms.ts` | `/nutzungsbedingungen`, `/agb`, `/tos`, `/terms-of-service` |
| `/cookies` | `dashboard/lib/legal-content/cookies.ts` | `/cookie-richtlinie`, `/cookie-policy` |
| `/legal` | `dashboard/app/legal/page.tsx` | `/rechtliches` |

## Einen Text ändern

1. Prüfe im Code, was wirklich passiert. Speicherfristen, Empfänger und Cookies müssen stimmen.
2. Ändere die deutsche und die englische Fassung. Beide stehen nebeneinander: `["Deutsch", "English"]`.
3. Trage unter `revisions` oben eine neue Fassung mit Datum und kurzer Zusammenfassung ein.
4. Aktualisiere die Prüfsummen und führe die Tests aus:

```bash
cd dashboard && UPDATE_LEGAL_FINGERPRINTS=1 node --test tests/legal-content.test.cjs
```

Ohne neue Fassung schlägt der Test fehl. Frühere Texte bleiben über Git abrufbar.

> [!IMPORTANT]
> Die Texte beruhen auf dem Programmcode und auf öffentlich zugänglichen Rechtsquellen. Eine anwaltliche Prüfung ersetzen sie nicht.

## Was an anderer Stelle gepflegt wird

| Angabe | Datei |
|---|---|
| Name, Anschrift, E-Mail, Discord-Kontakt | `dashboard/lib/legal.ts` |
| Cookies | `dashboard/lib/cookie-consent.ts` |
| Browserspeicher | `dashboard/lib/browser-storage.ts` |
| Zustimmungstext für Boost-Premium | `bot/utils/premium_boosts.py` |

Ein neues Cookie oder ein neuer Speichereintrag gehört in dieselbe Änderung. Ändert sich die Cookie-Liste, erhöhe `HINWEIS_VERSION`. Dann sehen alle den Hinweis erneut.

## Neue Funktion mit Daten?

Ergänze die Datenschutzerklärung, wenn eine Funktion

- neue Angaben über Personen speichert oder eine Frist ändert,
- Daten an einen weiteren Dienst sendet,
- etwas veröffentlicht oder automatisch entscheidet.

## Gestaltung

- Jede Seite hat ihren eigenen Aufbau: Briefkopf im Impressum, Kernaussagen im Datenschutz, nummerierter Vertrag bei den Bedingungen, Verzeichnis bei den Cookies.
- Ab 1024 Pixeln steht das Inhaltsverzeichnis neben dem Text. Darunter öffnet eine Leiste ein Blatt mit Suche, Dokumenten und Abschnitten.
- Cloudys Gesten enden nach höchstens fünf Sekunden und wiederholen sich nur, wenn man ihn mit der Maus berührt. Der fliegende Cloudy pausiert auf diesen Seiten.
- Reduzierte Bewegung gilt hier auf allen Geräten, auch am Computer.
- Der Cookie-Hinweis erscheint auf diesen Seiten nicht. So lässt sich das Impressum immer sofort lesen.
- Abschnittsadressen wie `/privacy?lang=de#rechte` nicht umbenennen. Muss es sein, gehört die alte Kennung in `aliases`.

Prüfung im Browser gegen einen laufenden Produktions-Build:

```bash
FIXTURE_ORIGIN=http://127.0.0.1:3000 node tools/check_legal_pages.cjs
```

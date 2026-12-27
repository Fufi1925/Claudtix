<p align="center"><img src="../assets/banner/design.svg" alt="Design &amp; Sprache" width="100%"></p>

# Design & Sprache

## Gestaltung

Das Dashboard wirkt ruhig, präzise und freundlich: Graphitflächen, dezente Linien und klare Abstände. Schrift ist Geist, Zahlen stehen in Geist Mono.

| Regel | Umsetzung |
|---|---|
| Nutzer-Dashboard | Neue Regeln nur unter `ct-user-dashboard` oder `data-user-dashboard="true"` |
| Admin und öffentliche Website | Eigene Gestaltung, nicht mitändern |
| Bedienelemente | Mindestens 44 Pixel hoch, sichtbarer Fokus, per Tastatur erreichbar |
| Kennzahlen | Nur echte Daten, keine erfundenen Verläufe |
| Banner | Schwarz, Grau und Weiß mit bewegten Wolken |

Gestaltungsmethode: [unslop](https://github.com/heydamir/unslop/tree/main/skills/unslop) von Damir Sokolovsky (@heydamir), Lizenz CC BY 4.0.

Frühere Stände liegen auf GitHub in den Branches `backup/user-dashboard-before-…`. Diese Branches bitte nicht löschen oder verschieben.

## Hell und dunkel

Der Schalter mit Sonne und Mond gilt für Website und Dashboard. Die Auswahl bleibt im Browser gespeichert. Helle Farben stehen in `dashboard/app/theme-palette.css`, ältere Komponenten ergänzt `dashboard/postcss/light-theme.cjs` beim Build.

Discord-Vorschauen bleiben dunkel, damit Farben wie in Discord aussehen.

## Weihnachten

Unten links oder unter **Mein Konto → Einstellungen** wählst du zwischen **Normal** und **Weihnachten**.

- Ruhiger Schneefall, der auf Leiste, Karten und Cloudy liegen bleibt
- Schwarz- und Grautöne statt Grün
- Geschwindigkeit von 50 bis 200 Prozent
- Gespeichert je Konto in diesem Browser

Cloudys Weihnachtsmütze war bis zum 27.12.2026 fest eingestellt. Seitdem ist die Hut-Auswahl wieder frei.

## Kontoseite

`/konto` folgt den Apple Human Interface Guidelines. Am Handy öffnet eine Liste die einzelnen Bereiche, ab 801 Pixeln stehen Liste und Inhalt nebeneinander. Beide Ansichten haben dieselben Funktionen.

| Baustein | Ort |
|---|---|
| Bereiche, Navigation und Adressen | `dashboard/components/account-workspace.tsx` |
| Gruppen, Zeilen, Schalter, Dialog | `dashboard/components/account-ui.tsx` |
| Farben, Abstände, Bewegung | `dashboard/app/konto/account.css` |

- Neue Inhalte als Gruppe mit Zeilen aufbauen, keine Karten in Karten und keine Symbolkacheln
- Farbe nur für Zustände: Grün aktiv, Gelb Hinweis, Rot löschen
- Texte immer als `t("Deutsch", "English")`
- Einstellungen speichern sofort. Schlägt das fehl, gilt wieder die vorherige Auswahl
- Frühere Adressen wie `/konto#aktivitaet` weiter unterstützen

Der Stand vor der Umgestaltung liegt im Branch `backup/konto-before-redesign-3e85381d`.

## Bewegung

Auf dem Desktop laufen die Animationen immer. Auf kleinen Touch-Geräten gilt die Systemeinstellung für reduzierte Bewegung. Die gemeinsame Regel steht in `dashboard/lib/website-motion-policy.json`. In versteckten Browser-Tabs pausiert alles.

## Navigation

Die Seitenleiste ordnet Module nach Aufgaben. Eine Suche findet auch ähnliche Begriffe, `/` springt ins Suchfeld. Häufig genutzte Seiten lassen sich mit `Alt` + `P` anheften.

Auswahllisten zeigen Rollen und Kanäle in derselben Reihenfolge wie Discord.

## Deutsch und Englisch

Jeder sichtbare Text braucht beide Sprachen.

```bash
python tools/build_dom_translations.py --check
```

Übersetzungen stehen in `tools/i18n_work/`. Beim ersten Besuch eines Servers fragt das Dashboard nach der Serversprache. Sie gilt für alle Texte, die der Bot selbst schreibt. Eigene Texte werden nie übersetzt.

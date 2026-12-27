<p align="center"><img src="../assets/banner/cloudy.svg" alt="Cloudy" width="100%"></p>

# Cloudy

Cloudy ist die kleine Wolke, die über die Website schwebt, blinzelt und beim Einrichten hilft.

<p align="center"><img src="../assets/screens/funktionen.webp" alt="Cloudy sitzt auf einer Karte der Funktionsseite" width="100%"></p>

## Was Cloudy kann

| Aktion | Ergebnis |
|---|---|
| Anklicken | Öffnet das Menü und freut sich |
| Zweimal schnell tippen oder `K` | Rückwärtssalto |
| **Tricks** wählen | Salto, Rundflug, Pirouette, Hüpfen, Tanzen, Regenbogen, Strecken, Niesen oder Winken |
| Frage stellen | Antwort aus den CloudTIX-Anleitungen |
| „Bring mich zu …“ | Fliegt mit dir zur passenden Seite |
| Einstellung nennen | Bereitet sie vor, gespeichert wird erst nach deiner Bestätigung |

Beim ersten Besuch führt Cloudy durch die sichtbaren Bereiche. Mit `←`, `→` und `Escape` steuerst du die Tour.

Wer möchte, blendet Cloudy unter **Einstellungen** aus.

## Kleiderschrank

Unter **Kleidung** wählst du aus acht Wolkenfarben, 20 Hüten, 17 Outfits und zwei Extras. Alles lässt sich kombinieren. Jede Kachel zeigt die fertige Figur.

Farbe und Aussehen werden mit deinem Konto gespeichert. Kennt der Bot einen neuen Look noch nicht, bleibt er auf diesem Gerät und wird später nachgetragen.

## Chat

- Am PC ist der Chat ein Fenster unten rechts, auf dem Handy ein Blatt am unteren Rand. Am Griff ziehst du es größer, kleiner oder zu.
- Vorschläge passen zur geöffneten Seite. Antworten lassen sich stoppen, kopieren und vorlesen.
- **Verlauf löschen** fragt immer nach.
- Antworten stammen von einer KI und können Fehler enthalten.

## Woher Cloudy das weiß

Das Wissen liegt in `dashboard/public/cloudy-knowledge.json`, jeweils auf Deutsch und Englisch. Website und Bot lesen dieselbe Datei. Jeder Eintrag nennt die Anleitung, aus der er stammt.

Ändert sich eine Funktion, gehören **Anleitung und Wissenseintrag** in dieselbe Änderung.

Cloudy kennt keine privaten Servereinstellungen, außer du gibst sie im Chat frei.

## Regeln für die Weiterentwicklung

- Cloudy verdeckt keine Bedienelemente und weicht Dialogen aus.
- Fortschritt und Aussehen gehören zu einem Konto und werden nicht geteilt.
- Die sieben Cloudy-Emojis sind freiwillige Extras und ersetzen nie andere Symbole.

- Kleidung beginnt unter dem Mund, Hüte sitzen auf der mittleren Wolkenkuppe. Maße stehen in `cloudy-shape.ts`, neue Stücke brauchen keine eigenen Abstände.
- Farben für Hell und Dunkel kommen aus den `--cui-*`-Werten in `cloudy.css`.
- Neue Looks gehören auch in `bot/utils/account_preferences.py`, sonst speichert der Bot sie nicht.
- Bei reduzierter Bewegung bleibt die Mimik, Flugposen und Drehungen entfallen.

```bash
node tools/check_cloudy.cjs
```

Das Skript misst jede Animation, speichert alle Looks und prüft Menü und Chat auf fünf Handy- und Tablet-Größen.

## Aufbau

| Teil | Ort |
|---|---|
| Figur, Flug und Menü | `dashboard/components/cloudy/` |
| Silhouette, Farben, Hüte und Kleidung | `dashboard/lib/cloudy-shape.ts`, `dashboard/lib/cloudy-accessories.ts` |
| Tricks | `dashboard/lib/cloudy-tricks.ts` |
| Fragen verstehen | `dashboard/lib/cloudy-intent.ts`, `bot/utils/cloudy_knowledge.py` |
| Chat | `bot/utils/cloudy_chat.py` |
| Hut-Regel | `dashboard/lib/christmas-hat.ts` |

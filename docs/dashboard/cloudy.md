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
| Am PC `6` und dann `7` drücken | Verstecktes Extra: Cloudy macht mit Ton das 6-7-Meme |
| Frage stellen | Antwort aus den CloudTIX-Anleitungen |
| „Bring mich zu …“ | Fliegt mit dir zur passenden Seite |
| Einstellung nennen | Bereitet sie vor, gespeichert wird erst nach deiner Bestätigung |

Beim ersten Besuch führt Cloudy durch die sichtbaren Bereiche. Mit `←`, `→` und `Escape` steuerst du die Tour.

Wer möchte, blendet Cloudy unter **Einstellungen** aus.

## Kleiderschrank

Unter **Kleidung** wählst du aus acht Wolkenfarben, 20 Hüten, 17 Outfits und vier Extras. Alles lässt sich kombinieren. Jede Kachel zeigt die fertige Figur.

**Zufälliger Look** stellt dir einen kompletten Cloudy zusammen. Mit **Bei jedem Besuch ein neuer Look** passiert das automatisch einmal je Besuch; die Einstellung gilt in diesem Browser.

Ohne eigene Auswahl trägt Cloudy Himmelblau mit Keimling. **Zurücksetzen** führt dorthin zurück.

Farbe und Aussehen werden mit deinem Konto gespeichert. Kennt der Bot einen neuen Look noch nicht, bleibt er auf diesem Gerät und wird später nachgetragen.

Beim Trick **Niesen** ist ein kurzer Ton zu hören. Niest Cloudy von selbst, bleibt er still.

## Verstecktes Extra: 6-7

Drücke am PC die `6` und innerhalb von fünf Sekunden die `7`, oder beide zusammen. Cloudy streckt die Hände mit den Handflächen nach oben aus und wippt im Takt, dazu ertönt ein kurzer Ruf.

- In Textfeldern und während der Tour passiert nichts. Eine andere Taste dazwischen bricht ab.
- Das Extra steht absichtlich nicht im Trickmenü.
- Bei reduzierter Bewegung hält Cloudy die Pose, ohne zu wippen.
- Der Ton ist eine eigene Aufnahme und kein Ausschnitt aus dem Song. Neu erzeugen: `python tools/build_cloudy_67_sound.py`.

## Chat

Öffne nach der Anmeldung den Chat auf einer Serverseite und frage „Was kann ich hier machen?“. Unter **Abmeldung** erklärt Cloudy zum Beispiel, wie du den Kanal auswählst. Mit „Öffne KI-Chat“ gelangst du bei vorhandenem Zugriff zur Einrichtung von Claudex. Frage „Was ist neu im Dashboard?“ für einen Überblick.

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
- Hält eine Seite mit `data-cloudy-seat` einen Platz frei, bleibt Cloudy dort und ist etwas größer.
- Fortschritt und Aussehen gehören zu einem Konto und werden nicht geteilt.
- Die sieben Cloudy-Emojis sind freiwillige Extras und ersetzen nie andere Symbole.

- Cloudy bleibt schlank. Kleidung beginnt unter dem Mund, Hüte sitzen auf dem hohen Bogen. Maße stehen in `cloudy-shape.ts`, neue Stücke brauchen keine eigenen Abstände.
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
| Nies-Sound | `dashboard/lib/cloudy-sneeze-sound.ts` |
| 6-7: Tasten und Ton | `dashboard/lib/cloudy-six-seven.ts`, `dashboard/public/cloudy-67.mp3` |

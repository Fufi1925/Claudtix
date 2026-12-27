<p align="center"><img src="../assets/banner/cloudy.svg" alt="Cloudy" width="100%"></p>

# Cloudy

Cloudy ist die kleine Wolke, die über die Website schwebt, blinzelt und beim Einrichten hilft.

<p align="center"><img src="../assets/screens/funktionen.webp" alt="Cloudy sitzt auf einer Karte der Funktionsseite" width="100%"></p>

## Was Cloudy kann

| Aktion | Ergebnis |
|---|---|
| Anklicken | Öffnet das Menü und freut sich |
| Zweimal schnell tippen | Rückwärtssalto |
| Frage stellen | Antwort aus den CloudTIX-Anleitungen |
| „Bring mich zu …“ | Fliegt mit dir zur passenden Seite |
| Einstellung nennen | Bereitet sie vor, gespeichert wird erst nach deiner Bestätigung |

Beim ersten Besuch führt Cloudy durch die sichtbaren Bereiche. Mit `←`, `→` und `Escape` steuerst du die Tour.

Unter **Kleidung** trägt Cloudy Hüte, Kleidung und Extras. Wer möchte, blendet Cloudy aus.

## Woher Cloudy das weiß

Das Wissen liegt in `dashboard/public/cloudy-knowledge.json`, jeweils auf Deutsch und Englisch. Website und Bot lesen dieselbe Datei. Jeder Eintrag nennt die Anleitung, aus der er stammt.

Ändert sich eine Funktion, gehören **Anleitung und Wissenseintrag** in dieselbe Änderung.

Cloudy kennt keine privaten Servereinstellungen, außer du gibst sie im Chat frei.

## Regeln für die Weiterentwicklung

- Cloudy verdeckt keine Bedienelemente und weicht Dialogen aus.
- Fortschritt und Aussehen gehören zu einem Konto und werden nicht geteilt.
- Die sieben Cloudy-Emojis sind freiwillige Extras und ersetzen nie andere Symbole.

## Aufbau

| Teil | Ort |
|---|---|
| Figur, Flug und Menü | `dashboard/components/cloudy/` |
| Fragen verstehen | `dashboard/lib/cloudy-intent.ts`, `bot/utils/cloudy_knowledge.py` |
| Chat | `bot/utils/cloudy_chat.py` |
| Hut-Regel | `dashboard/lib/christmas-hat.ts` |

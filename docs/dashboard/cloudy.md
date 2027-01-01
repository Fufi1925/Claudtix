<p align="center"><img src="../assets/banner/cloudy.svg" alt="Cloudy" width="100%"></p>

# Cloudy

Cloudy ist die kleine Wolke, die über die Website schwebt. Er beantwortet Fragen, führt dich sichtbar durch das Dashboard und erledigt Einstellungen für dich.

<p align="center"><img src="../assets/screens/funktionen.webp" alt="Cloudy sitzt auf einer Karte der Funktionsseite" width="100%"></p>

## Was Cloudy kann

| Aktion | Ergebnis |
|---|---|
| Anklicken | Öffnet das Menü und freut sich |
| Zweimal schnell tippen oder `K` | Rückwärtssalto |
| **Tricks** wählen | Salto, Rundflug, Pirouette, Hüpfen, Tanzen, Regenbogen, Strecken, Niesen oder Winken |
| Am PC `6` und dann `7` drücken | Verstecktes Extra: Cloudy macht mit Ton das 6-7-Meme |
| Frage stellen | Antwort aus den CloudTIX-Anleitungen |
| „Bring mich zu …“, „Geh zurück“ | Fliegt mit dir durch Menü und Seiten |
| „Aktiviere Tickets“, „Mach es an“ | Schaltet das Modul und prüft das Ergebnis |
| „Wechsel zum Tab Statistik“, „Suche nach Max“, „Speichern“ | Bedient die geöffnete Seite |

Beim ersten Besuch führt Cloudy durch die sichtbaren Bereiche. Mit `←`, `→` und `Escape` steuerst du die Tour.

Wer möchte, blendet Cloudy unter **Einstellungen** aus.

## Kleiderschrank

Unter **Kleidung** wählst du aus acht Wolkenfarben, 20 Hüten, 17 Outfits und vier Extras. Alles lässt sich kombinieren. Jede Kachel zeigt die fertige Figur.

Öffne [Cloudys Kleiderschrank](https://cloudtix.vercel.app/dashboard/cloudy) über die Seitenleiste von „Deine Server“.

Mit dem Farbschema des Dashboards wechselt auch das Wolkenfoto. Über das Info-Symbol neben dem aktuellen Look öffnest du die **Bildnachweise** für beide Aufnahmen.

Mit **Animationen → Reduziert** bleibt Cloudys Mimik erhalten. Die Wolken stehen still und du wechselst direkt in die Anprobe. Mit **Aus** bleibt auch Cloudys Gesicht ruhig.

1. Öffne das Wolkenportal **Kopf**, **Körper** oder **Extras**. Auf dem Handy kannst du durch die Bereiche wischen. Mit der Pausentaste hältst du die Bewegung der Wolken, der Kamera und von Cloudy an.
2. Tippe auf ein Teil. Du siehst es sofort an Cloudy. Unter **Körper** wechselst du zwischen **Kleidung** und **Farben**. Du kannst mehrere Extras kombinieren. Die Pfeile blättern durch die Regale.
3. Mit **Anziehen** übernimmt Cloudy den Look. **Zurück** oder `Escape` beendet die Anprobe und stellt die Auswahl vor dem Öffnen des Schranks wieder her.
4. Über **Outfit speichern** gibst du der Kombination einen Namen mit bis zu 40 Zeichen. Cloudy behält dabei seinen getragenen Look. In deinem Konto ist Platz für 50 Outfits. Wenn Farbe, Hut, Kleidung und alle Extras zu einem gespeicherten Outfit passen, steht unten sein Name. Das gilt auch beim Import eines Codes. **Outfit speichern** bleibt gesperrt, bis du ein Teil änderst. Über **Meine Outfits → Bearbeiten** kannst du den vorhandenen Look umbenennen.

Unter **Meine Outfits** schiebst du mit einem Tipp auf einen Look die Liste nach links. Über den Zurück-Pfeil kommst du wieder zur Liste. Mit der Pausentaste im Schrank wechselst du sofort zwischen den Ansichten.

Unter **Meine Outfits** markierst du Favoriten mit dem Herz. Öffne ein Outfit, um es anzuprobieren, zu bearbeiten, zu teilen oder zu löschen. Beim Bearbeiten kannst du die Teile wechseln und unter **Änderungen sichern** auch den Namen ändern. Bestätige das Löschen erst, wenn du den Eintrag wirklich entfernen möchtest.

**Teilen** erstellt einen Code für die gewählten Teile. Name und Konto bleiben privat. Andere können den Code unter **Meine Outfits → Code eingeben** einfügen, den Look anprobieren und eine eigene Kopie speichern. Die Kopie bleibt erhalten, wenn du das Original löschst.

**Zufälliger Look** stellt dir einen kompletten Cloudy zur Anprobe zusammen. **Zurücksetzen** zeigt Himmelblau mit Keimling. Über **Anziehen** bestätigst du deine Auswahl. Die Einstellung **Bei jedem Besuch ein neuer Look** gilt einmal pro Besuch in diesem Browser.

Farbe und Aussehen werden mit deinem Konto gespeichert. Kennt der Bot einen neuen Look noch nicht, bleibt er auf diesem Gerät und wird später nachgetragen.

Beim Trick **Niesen** ist ein kurzer Ton zu hören. Niest Cloudy von selbst, bleibt er still.

## Verstecktes Extra: 6-7

Drücke am PC die `6` und innerhalb von fünf Sekunden die `7`, oder beide zusammen. Cloudy streckt die Hände mit den Handflächen nach oben aus und wippt im Takt, dazu ertönt ein kurzer Ruf.

- In Textfeldern und während der Tour passiert nichts. Eine andere Taste dazwischen bricht ab.
- Das Extra steht absichtlich nicht im Trickmenü.
- Mit der Einstellung **Animationen: reduziert** hält Cloudy die Pose, ohne zu wippen.
- Der Ton ist eine eigene Aufnahme und kein Ausschnitt aus dem Song. Neu erzeugen: `python tools/build_cloudy_67_sound.py`.

## Arbeitskleidung

Auf dem Honeypot-Dashboard und der Honeypot-Statistik trägt Cloudy Imkerhut, zurückgeschlagenen Schleier und Schutzjacke. Sein Gesicht zeigt den Zustand: neugierig ohne Falle, zufrieden bei aktivem Schutz, besorgt bei einem Problem, müde, wenn der Honeypot aus ist.

Dein gespeicherter Look bleibt unverändert und die Kleidung steht nicht im Schrank. Eine Seite meldet sie mit `useCloudyOnDuty` aus `dashboard/lib/cloudy-duty.ts`, gezeichnet wird sie in `cloudy-duty.tsx`.

## Chat

Öffne nach der Anmeldung den Chat auf einer Serverseite und frage „Was kann ich hier machen?“. Unter **Abmeldung** erklärt Cloudy zum Beispiel, wie du den Kanal auswählst. Mit „Öffne KI-Chat“ gelangst du bei vorhandenem Zugriff zur Einrichtung von Claudex. Frage „Was ist neu im Dashboard?“ für einen Überblick.

- Schreib, wie du sprichst, auf Deutsch oder Englisch. Tippfehler und Bezüge wie „das“ oder „dahin“ sind in Ordnung.
- Am PC ist der Chat ein Fenster unten rechts, auf dem Handy ein Blatt am unteren Rand. Am Griff ziehst du es größer, kleiner oder zu.
- Vorschläge passen zur geöffneten Seite. Antworten lassen sich stoppen, kopieren und vorlesen.
- **Verlauf löschen** fragt immer nach.
- Antworten stammen von einer KI und können Fehler enthalten.

## Cloudy erledigt es für dich

1. Schreib im Chat, was du brauchst, zum Beispiel „Aktiviere das Ticket-Modul“.
2. Cloudy prüft deine Rechte, fliegt zum Menüpunkt und öffnet die Seite.
3. Er betätigt den Schalter, liest den gespeicherten Wert noch einmal und meldet das Ergebnis.

| Cloudy macht es direkt | Cloudy fragt vorher |
|---|---|
| Seiten, Reiter, Suche und Filter | Etwas ausschalten |
| Einfache Module einschalten | Schutzmodule, Rollen, Präfix und Moderation |
| Texte und Zahlen einfacher Module | Knöpfe, deren Wirkung er nicht kennt |
| Felder ausfüllen und Speichern auf einfachen Modulseiten | Vorschläge der KI und mehr als zwei Module auf einmal |

Die Rückfrage nennt Server, alten und neuen Wert. Fragt danach die Seite selbst noch einmal, antwortest immer du.

- **Übernehmen:** Klicken, Tippen oder `Escape` stoppt Cloudy sofort. Beim Scrollen wartet er.
- **Kein Weg im Menü:** Cloudy teleportiert sich zur Seite. Fremde Adressen öffnet er nie.
- **Offene Fenster:** Solange ein Fenster der Seite offen ist, pausiert Cloudy. Schließe es selbst.

## Einstellen, was Cloudy darf

Unter **Cloudy → Einstellungen** oder **Konto → Cloudy**, gültig für diesen Browser:

| Auswahl | Wirkung |
|---|---|
| **Selbstständig** | Öffnet Seiten, erledigt Einfaches, fragt bei heiklen Änderungen |
| **Immer fragen** | Fragt vor jedem Seitenwechsel und jeder Änderung |
| **Nur Chat** | Antwortet, öffnet und ändert aber nichts |
| **Animationen** | Normal, reduziert oder aus |

Bei **reduziert** oder **aus** springt Cloudy beim Begleiten ohne Flug zum Ziel. Die Systemeinstellung deines Geräts ändert daran nichts.

## Woher Cloudy das weiß

Das Wissen liegt in `dashboard/public/cloudy-knowledge.json`, jeweils auf Deutsch und Englisch. Website und Bot lesen dieselbe Datei. Jeder Eintrag nennt die Anleitung, aus der er stammt.

Ändert sich eine Funktion, gehören **Anleitung und Wissenseintrag** in dieselbe Änderung.

Die KI bekommt deine Nachricht, den Namen der geöffneten Seite und die Beschriftungen, die zur Website selbst gehören. Beschriftungen mit Kanal-, Rollen- oder Personennamen kennt nur der Bot. Eingetragene Werte bleiben im Browser.

## Regeln für die Weiterentwicklung

- Cloudy verdeckt keine Bedienelemente und weicht Dialogen aus.
- Hält eine Seite mit `data-cloudy-seat` einen Platz frei, bleibt Cloudy dort und ist etwas größer.
- Fortschritt und Aussehen gehören zu einem Konto und werden nicht geteilt.
- Die sieben Cloudy-Emojis sind freiwillige Extras und ersetzen nie andere Symbole.

- Cloudy bleibt schlank. Kleidung beginnt unter dem Mund, Hüte sitzen auf dem hohen Bogen. Maße stehen in `cloudy-shape.ts`, neue Stücke brauchen keine eigenen Abstände.
- Farben für Hell und Dunkel kommen aus den `--cui-*`-Werten in `cloudy.css`.
- Neue Looks gehören auch in `bot/utils/account_preferences.py`, sonst speichert der Bot sie nicht.
- Bei **Animationen: reduziert** bleibt die Mimik, Flugposen und Drehungen entfallen.

```bash
node tools/check_cloudy.cjs
```

Das Skript misst jede Animation, speichert alle Looks und prüft Menü und Chat auf fünf Handy- und Tablet-Größen.

```bash
CLOUDTIX_PYTHON=python3 node tools/check_cloudy_agent.cjs
```

Dieses Skript lässt Cloudy im Browser wirklich navigieren, schalten, nachfragen und abbrechen, auf PC, Handy und Tablet. Nach Änderungen an Sprache oder Rechten zusätzlich:

```bash
python bot/tests/test_cloudy_dialogue.py && python bot/tests/test_cloudy_audit.py
cd dashboard && node --test tests/cloudy-agent.test.cjs
```

## So arbeitet der Assistent

| Aufgabe | Ort |
|---|---|
| Sprache verstehen | `bot/utils/cloudy_dialogue.py`, `cloudy_intents.py`, `cloudy_navigation.py` |
| Antwort der KI eingrenzen | `cloudy_dialogue.accept_model_intent` |
| Regeln: Was ist erlaubt, was braucht ein Ja? | `dashboard/lib/cloudy-policy.ts` |
| Rechteprüfung und Freigabe | `dashboard/app/api/cloudy/authorize/route.ts`, `dashboard/lib/cloudy-ticket.ts` |
| Weg durch die Oberfläche | `dashboard/components/cloudy/use-cloudy-guide.ts`, `dashboard/lib/cloudy-navigation.ts` |
| Einstellungen lesen, schreiben, nachprüfen | `dashboard/lib/cloudy-actions.ts` |
| Bedienelemente der Seite | `dashboard/lib/cloudy-controls.ts`, `dashboard/lib/cloudy-page-actions.ts` |
| Ablauf, Rückfragen und Fehler | `dashboard/components/cloudy/cloudy-task.tsx` |
| Verlauf und Nutzerwahl | `dashboard/lib/cloudy-session.ts` |
| Protokoll | `bot/utils/cloudy_audit.py`, sichtbar unter **Admin → Protokoll** |

Der Bot liefert nur eine Absicht mit festen Kennungen, nie eine Adresse oder Code. Der Website-Server prüft Sitzung, Serverzugriff und Risiko. Für genau diese Änderungen stellt er eine signierte Freigabe aus, die nach 90 Sekunden abläuft. Der Proxy prüft Freigabe **und** Rechte bei jedem Schreibzugriff erneut.

## Neues für Cloudy anmelden

**Neue Seite:** Trage sie in `dashboard/public/cloudy-knowledge.json` ein, mit Kennung, Titel, Pfad und Text. Gebräuchliche Namen kommen in `ALIASES` in `bot/utils/cloudy_navigation.py`.

Liegt der Menüpunkt in einem zugeklappten Bereich, braucht der Knopf `aria-expanded` und `aria-controls` mit der Kennung des Bereichs. Dann klappt Cloudy ihn auf.

**Neues Modul:** Steht der Schlüssel in `MODULE_KEYS` (`bot/utils/guild_modules.py`) und in `dashboard/lib/guild-modules.ts`, kann Cloudy es schalten. Er fragt vorher, bis das Modul in `CLOUDY_HARMLESS_MODULES` steht. Dort gehört es nur hin, wenn es keine Rollen, Zugänge oder Schutzfunktionen betrifft.

**Neue Einstellung:** Ergänze das Feld mit Typ und Grenzen in `_FIELDS` und `_FIELD_ALIASES` (`cloudy_intents.py`) und in `CLOUDY_ACTION_FIELDS` (`dashboard/lib/cloudy-intent.ts`). Braucht sie eine eigene Adresse, kommt diese in `WRITES` in `cloudy-policy.ts` und in `pathFor` in `cloudy-actions.ts`.

**Neues Bedienelement:** Normales, barrierefreies HTML reicht: Rolle, sichtbarer Name, Zustand.

- `data-cloudy-label="…"` gibt einen eindeutigen Produktnamen, den auch die KI sehen darf. Nie Namen von Servern oder Personen eintragen.
- `data-cloudy-control="off"` hält ein Element von Cloudy fern.
- Ohne diese Angabe gilt eine Beschriftung als privat, wenn sie nicht in den Übersetzungen der Website steht. Cloudy findet das Element dann, wenn du es beim Namen nennst.

## 3D-Schrank neu rendern

Cloudys Schichten, Vorschaubilder und der Himmel liegen unter `dashboard/public/images/cloudy-wardrobe/`. Die beiden Fotos sind auf 1.200 und 2.304 Pixel Breite verkleinert und als WebP gespeichert. Der Browser zeigt den passenden Ausschnitt. Die Fotos behalten ihre jeweilige Lizenz.

- Im Hellmodus siehst du [Small puffy cumulus clouds](https://commons.wikimedia.org/wiki/File:Small_puffy_cumulus_clouds.jpg) von Thennicke bei Albury, Australien ([CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/)).
- Im Dunkelmodus siehst du [Cumulus12 - NOAA](https://commons.wikimedia.org/wiki/File:Cumulus12_-_NOAA.jpg) der NOAA (gemeinfrei). Ein dezenter Filter dämpft das Blau. Die drei Portale zeigen unterschiedliche Ausschnitte des jeweiligen Himmels.

Mit `node tools/cloudy_3d/clouds.cjs` renderst du die Wolke unter Cloudy für beide Lichtstimmungen neu. Die Website bewegt die fertigen Schichten beim Öffnen eines Portals. Sie benötigt dafür keine 3D-Engine.

Für einen neuen Hut oder ein neues Outfit ergänze das Modell in `tools/cloudy_3d/model.py` und rendere es anschließend mit diesen Befehlen.

```bash
uv venv --python 3.13 /tmp/cloudy3d && uv pip install --python /tmp/cloudy3d bpy pillow
node tools/cloudy_3d/textures.cjs /tmp/c3/tex
/tmp/cloudy3d/bin/python tools/cloudy_3d/layers.py /tmp/c3/tex /tmp/c3/layers 26
/tmp/cloudy3d/bin/python tools/cloudy_3d/room.py /tmp/c3/room 60
/tmp/cloudy3d/bin/python tools/cloudy_3d/pack.py /tmp/c3/layers /tmp/c3/room dashboard
node tools/check_cloudy_closet.cjs
```

Einzelne Teile nennst du am Ende von `layers.py`, zum Beispiel `hat-viking thumb-hat-viking`. `textures.cjs` braucht esbuild; liegt es woanders, zeigt `CLOUDTIX_BROWSER_TOOLS` auf den Ordner.

## Aufbau

| Teil | Ort |
|---|---|
| Figur, Flug und Menü | `dashboard/components/cloudy/` |
| Silhouette, Farben, Hüte und Kleidung | `dashboard/lib/cloudy-shape.ts`, `dashboard/lib/cloudy-accessories.ts` |
| Tricks | `dashboard/lib/cloudy-tricks.ts` |
| Hilfetexte finden | `bot/utils/cloudy_knowledge.py` |
| Chat | `bot/utils/cloudy_chat.py` |
| Begehbarer Schrank | `cloudy-closet.tsx`, `cloudy-closet-figure.tsx`, `lib/cloudy-closet.ts` |
| Nies-Sound | `dashboard/lib/cloudy-sneeze-sound.ts` |
| 6-7: Tasten und Ton | `dashboard/lib/cloudy-six-seven.ts`, `dashboard/public/cloudy-67.mp3` |

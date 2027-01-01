<p align="center"><img src="../assets/banner/team.svg" alt="Team-Alltag" width="100%"></p>

# Team-Alltag

Alles, was dein Team organisiert: wer dazugehört, wer im Dienst ist und wer gerade fehlt.

<p align="center"><img src="../assets/grafik/schicht.svg" alt="Schicht starten, Pause, Abmeldung, Rückkehr und Statistik" width="100%"></p>

## Teamliste

Die Teamliste zeigt dein Team nach Ebenen und Rollen und aktualisiert sich selbst.

1. **Dashboard → Teamliste** öffnen und einen Kanal wählen.
2. Rollen den Ebenen zuordnen, höchstens zwölf Ebenen und sechzig Rollen.
3. **Liste veröffentlichen**.

Aussehen, Zähler, Online-Status, Fußzeile und Sprache sind einstellbar. Am Ende kann ein eigenes Bild oder GIF stehen.

## Schichten

| Befehl | Wirkung |
|---|---|
| `/shift panel` | Panel mit allen Knöpfen veröffentlichen |
| `/shift on` und `/shift off` | Eigene Schicht beginnen oder beenden |
| `/shift list` | Aktive Schichten anzeigen |

Im Panel gibt es außerdem Pausen, eigene Statistik, Wochenübersicht und Historie. Schichten überstehen einen Neustart des Bots. Verliert jemand die Teamrolle oder den Server, endet die Schicht automatisch.

Unter **Support & Team → Schichtsystem** legst du ein eigenes **Schichtprotokoll** fest. Im Dashboard planst du Termine, Tausch, Übergaben und Ziele.

## Abmeldungen

1. **Dashboard → Support & Team → Mehr → Abmeldung** öffnen, Kanal wählen und einschalten.
2. Entscheiden, ob **Grund** und **Dauer** abgefragt werden.
3. **Panel senden**.

Mitglieder drücken **Abmelden** und später **Wieder da**. Die Dauer schreibt man als `2d`, `3 Stunden` oder `1w 2d`, möglich sind eine Minute bis 365 Tage.

- Der Grund ist privat, solange der Chat-Log ausgeschaltet ist. Der Chat-Log im Panel-Kanal benötigt Premium.
- Auf Wunsch setzt eine Abmeldung die laufende Schicht auf „abwesend“.

## Aktivitäts-Check

Der Bot fragt dein Team, wer noch aktiv ist, und trennt am Ende **Reagiert** und **Nicht reagiert**.

```text
/activity start minutes:1440 role:@Support title:Wöchentlicher Check
/activity list
/activity report check_id:<ID>
/activity end check_id:<ID>
```

Bis zu drei Checks mit je 1000 Personen laufen gleichzeitig. Vorgaben und Rollen für aktive oder inaktive Mitglieder stellst du im Dashboard ein.

## Team-Update

Eigene Karten für Beförderung, Rückstufung, Ausschluss, Verwarnung und Beitritt, jeweils im Kanal und als Direktnachricht. Texte, Farben und Bilder sind anpassbar, die Vorschau zeigt beides nebeneinander.

## Team-Statistik

`/team-stats team-rolle:@Team kanal:#statistik` erstellt eine Übersicht mit Online, Abwesend und Offline. Sie aktualisiert sich etwa stündlich.

## Nicknames nach Rolle

Unter **Community → Mehr → Discord-Nickname** gibst du Rollen einen festen Aufbau für Spitznamen. Der Bot gleicht bestehende Mitglieder im Hintergrund ab. Serverinhaber und Personen mit gleicher oder höherer Rolle als der Bot kann Discord nicht umbenennen lassen.

## Aufgaben

Im Tab **To-do** verteilst du Aufgaben und verschickst sie als Karte in einen Kanal.

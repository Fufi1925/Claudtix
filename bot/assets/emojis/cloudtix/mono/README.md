<p align="center"><img src="../../../../../docs/assets/banner/emojis.svg" alt="Emoji-Sammlung" width="100%"></p>

# Mono-Emojis

300 Motive für den Alltag auf einem Discord-Server, in 20 Bereichen zu je 15 Stück. Schwarze Kachel, silbernes Symbol. Farbe bekommt nur, was eine Bedeutung hat.

| Farbe | Bedeutung |
|---|---|
| Rot | Bannen, Löschen, Nein, Entfernen |
| Grün | Ja, Geschützt, Hinzufügen, Online |
| Gelb | Warnung, Owner, Pokal |
| Orange | Wichtig, Gefahr |
| Pink-Lila | Boost, Giveaway |
| Blau | Info |

Bei Motiven mit Plakette ist nur die Plakette farbig.

> [!IMPORTANT]
> Diese Emojis ersetzen keine anderen Symbole. Im Manifest steht deshalb `manual_only`.

## Ändern

Namen, Suchbegriffe, Farben und Bereiche stehen in `tools/mono_emojis.json`.

```bash
node tools/build_mono_emojis.cjs
```

Für neue Formen zusätzlich `--icons` mit dem Ordner `assets` aus dem npm-Paket `@phosphor-icons/core` angeben. Neue Motive auch in beiden Listen `MONO_EMOJIS` unter `hosting/cpu_fix/` eintragen.

## Hochladen

Der Bot lädt das Paket nach dem Start im Hintergrund hoch. Bis dahin sind die Motive in der Auswahl grau und nicht anklickbar.

Lizenz der Symbole: [Phosphor Icons, MIT](LICENSE.phosphor.txt)

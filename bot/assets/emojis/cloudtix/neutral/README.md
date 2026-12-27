<p align="center"><img src="../../../../../docs/assets/banner/emojis.svg" alt="Emoji-Sammlung" width="100%"></p>

# Neutrale Emojis

90 Motive mit grauem Hintergrund und hellen Symbolen. Das ist die Standardsammlung von CloudTIX.

## Inhalt

- 80 Motive aus hochgeladenen emoji.gg-Paketen, einheitlich bearbeitet
- 9 eigene Motive für KI, Ticket, Zählen, Begrüßung, anonymen Chat, Join to Create, eigene Rollen, CloudTIX und Neu
- 1 unverändertes GitHub-Motiv

Signalfarben wie Grün, Gelb und Rot bleiben erhalten. `design.json` zeigt, welches Motiv wofür steht.

## Neu erzeugen

```bash
python scripts/package_cloudtix_neutral_emojis.py
```

```bash
python scripts/package_cloudtix_help_emojis.py
```

Beides braucht Pillow und ImageMagick. Erzeugt werden Manifest, Vorschauen und das Download-Paket.

## Herkunft

`originals/` enthält die gelieferten Dateien, `sheets/` die bearbeiteten Bögen. Die Vorlagen stammen aus emoji.gg-Paketen. Eine Aussage über deren Lizenz trifft dieses Repository nicht.

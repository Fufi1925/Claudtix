<p align="center"><img src="../../../../../docs/assets/banner/emojis.svg" alt="Emoji-Sammlung" width="100%"></p>

# Cloudy-Emojis

Sieben eigene Motive mit Cloudy, der Wolke von der Website.

> [!IMPORTANT]
> Diese Emojis sind freiwillige Extras. Sie ersetzen nie andere Symbole und erscheinen nicht automatisch in Nachrichten, Panels oder Knöpfen. Im Manifest steht deshalb `manual_only`.

| Name | Motiv | Bewegt |
|---|---|---|
| `cloudy_on_duty` | Headset und grüner Punkt | – |
| `cloudy_break` | Kaffeetasse mit Dampf | ja, dauerhaft |
| `cloudy_swap` | Zwei Wolken tauschen den Platz | ja, einmal |
| `cloudy_handover` | Übergabe eines Dokuments | – |
| `cloudy_goal` | Ring füllt sich, dann ein Haken | ja, einmal |
| `cloudy_review` | Schild und Lupe | – |
| `cloudy_booking` | Kalender mit Haken | – |

## Neu erzeugen

```bash
python tools/build_cloudy_emojis.py
```

Benötigt Pillow, ImageMagick, librsvg und cairo. Zu jedem Motiv gibt es eine SVG-Quelle und ein Standbild.

<p align="center"><img src="../../../../docs/assets/banner/emojis.svg" alt="Emoji-Sammlung" width="100%"></p>

# Emoji-Sammlung

Eigene Symbole für Bot-Nachrichten und Dashboard. Der Bot lädt sie beim Start als Application Emojis hoch, sie belegen also keine Plätze auf deinem Server.

## Die Sammlungen

| Sammlung | Motive | Einsatz |
|---|---:|---|
| [neutral](neutral/README.md) | 90 | **Standard** in Bot und Dashboard |
| help-gray | 46 | Hilfemenü |
| sound | 41 | Klang- und Medienfunktionen |
| v2c | 16 | Karten und Panels |
| playback | 16 | Musikplayer und Supportkarten |
| [partnership](partnership/README.md) | 20 | Partnerschaftskarten, sonst nur auf Auswahl |
| [mono](mono/README.md) | 300 | Auswahl im Dashboard, nach Bereichen sortiert |
| [cloudy](cloudy/README.md) | 7 | Nur auf ausdrückliche Auswahl |
| [bot-color](bot-color/README.md) | 249 | Archiv, farbig |
| [bot-gray](bot-gray/README.md) | 249 | Archiv, grau |
| [discord-color](discord-color/README.md) | 75 | Archiv, Twemoji |
| [discord-utility](discord-utility/README.md) | 84 | Archiv, Badges |

Archivierte Sammlungen werden nicht mehr hochgeladen. `retirement.json` hält fest, welche alten Emojis entfernt werden dürfen.

## Im Code verwenden

```python
from utils.emoji import EMOJIS, TICKET

await ctx.send(f"{EMOJIS['shield']} CloudTIX schützt deinen Server.")
await ctx.send(f"{TICKET} Dein Ticket")
```

Die echten Discord-IDs entstehen beim Hochladen. Bis dahin erscheint ein normales Ersatz-Emoji. Erfinde keine IDs.

## Hochladen steuern

`CLOUDTIX_EMOJI_SYNC=false` schaltet das Hochladen ab. Unterbrochene Uploads holt der Bot im Hintergrund nach.

## Regeln

- 128 × 128 Pixel, höchstens 256 KB, transparenter Rand
- Vom Nutzer gewählte Emojis nie automatisch ersetzen
- Die sieben Cloudy-Motive nie in Standardnachrichten einsetzen

## Lizenzen

- Lucide: [LICENSE.lucide.txt](LICENSE.lucide.txt)
- Font Awesome Free 6.7.2 (CC BY 4.0): [LICENSE.fontawesome.txt](LICENSE.fontawesome.txt)
- Phosphor Icons 2.1.1 (MIT): [LICENSE.phosphor.txt](mono/LICENSE.phosphor.txt)
- Twemoji 15.1.0 (CC BY 4.0): [LICENSE-GRAPHICS.txt](discord-color/LICENSE-GRAPHICS.txt)

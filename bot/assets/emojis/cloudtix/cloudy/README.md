# CloudTIX Cloudy emojis

Seven original vector compositions reuse the dashboard mascot's Cloudy silhouette
and facial proportions. White clouds, neutral gray details and rounded charcoal
tiles match the existing CloudTIX Neutral pack. Only the on-duty availability dot
uses a green accent. No third-party raster artwork is included or modified.

## Manual selection only

These seven emojis are optional extras, like the GitHub emoji. Users choose
these motifs themselves in the dashboard emoji picker. They never replace
existing icons or appear automatically in standard panels, messages or buttons.
The manifest marks every entry `manual_only`; panel normalization preserves an
explicit selection without mapping generic Unicode or feature labels to Cloudy.
Automatic application upload and catalog availability remain enabled.

## Contents

- `cloudy_on_duty`: Cloudy with a headset and availability dot.
- `cloudy_break`: Cloudy with a floating coffee cup and animated steam.
- `cloudy_swap`: two clouds exchange positions once, then hold.
- `cloudy_handover`: two clouds pass a document.
- `cloudy_goal`: a white progress ring completes and reveals a checkmark.
- `cloudy_review`: Cloudy, a shield and a magnifying glass.
- `cloudy_booking`: a calendar with Cloudy and a reservation checkmark.

Every motif includes an editable SVG source and a 128 × 128 PNG still. Break,
swap and goal additionally include GIFs. Break loops continuously; swap and goal
omit the GIF looping extension so players that honor GIF metadata play once and
retain the final frame. Discord controls playback in its own client and may
restart an animation when a message becomes visible or is hovered.

`emojis.json` selects animated exports for these three motifs. Their PNGs remain
available for a static or reduced-motion dashboard preview. Every upload stays
below Discord's 256 KiB application-emoji limit.

## Rebuild

From the repository root:

```sh
python tools/build_cloudy_emojis.py
```

Requirements: Python with Pillow, ImageMagick, and system `librsvg`, `libcairo`
and `libgobject`. The script loads these installed vector libraries with Python's
standard `ctypes`; no new Python runtime dependency is needed by the bot.
SVG is rendered at 4× resolution and downsampled by ImageMagick. Pillow is used
to encode the newly rendered frames as GIFs, not to edit existing artwork.

The script rebuilds the bot and dashboard copies, the pack manifest and the
dashboard's combined gallery manifest. Names include a content-hash suffix;
SHA-256, dimensions, sizes and animation metadata are calculated from the final
exports. Production bot startup uses the existing application-emoji uploader.

The generated design concept sheet is a visual reference only. The committed
SVG geometry and renderer are the reproducible source of these production assets.

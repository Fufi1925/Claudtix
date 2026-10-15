#!/usr/bin/env bash
# Rebuild the Discord-ready loop from our CloudTIX clouds and verification art.
# Requires ffmpeg; run from any directory. No network access is needed.
set -euo pipefail
repo_dir="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd)"
public_dir="$repo_dir/dashboard/public"

# Crop the original cloud animation above its old wordmark. Key only the dark
# source background so the verification lettering and mint shield stay fixed
# while the existing clouds drift underneath. Use one shared GIF palette.
ffmpeg -hide_banner -loglevel error -y \
  -stream_loop -1 -t 5.4 -i "$public_dir/banner_cloudtix_nur_wolken_weiss.gif" \
  -loop 1 -t 5.4 -i "$public_dir/verify-cloudtix-artwork.png" \
  -filter_complex \
  "[0:v]crop=1000:320:0:0,fps=15,eq=brightness=-0.025[clouds];[1:v]format=rgba,colorkey=0x000000:0.12:0.035[art];[clouds][art]overlay=shortest=1,split[frames][colors];[colors]palettegen=stats_mode=full[palette];[frames][palette]paletteuse=dither=bayer:bayer_scale=4" \
  -t 5.4 -loop 0 "$public_dir/verify-cloudtix-v2.gif"

ffmpeg -hide_banner -loglevel error -y \
  -i "$public_dir/verify-cloudtix-v2.gif" -frames:v 1 \
  "$public_dir/verify-cloudtix-v2-still.png"

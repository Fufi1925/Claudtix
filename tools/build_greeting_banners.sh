#!/usr/bin/env bash
# Compose the generated foregrounds over the ORIGINAL CloudTIX cloud animation.
# No network access or runtime image generation is needed.
set -euo pipefail
repo_dir="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd)"
public_dir="$repo_dir/dashboard/public"
mkdir -p "$repo_dir/bot/assets/greetings" "$public_dir/greetings"
language="${1:-all}"
[[ "$language" =~ ^(en|de|all)$ ]] || { echo 'Usage: build_greeting_banners.sh [en|de|all]' >&2; exit 2; }
for locale in en de; do
  [[ "$language" == all || "$language" == "$locale" ]] || continue
for base_kind in welcome goodbye; do
  kind="$base_kind"
  [[ "$locale" != de ]] || kind="$base_kind-de"
  ffmpeg -hide_banner -loglevel error -y \
    -stream_loop -1 -t 5.4 -i "$public_dir/banner_cloudtix_nur_wolken_weiss.gif" \
    -loop 1 -t 5.4 -i "$public_dir/greetings/$kind-artwork.png" \
    -filter_complex \
    "[0:v]crop=1000:320:0:0,fps=15[clouds];[1:v]scale=1000:320,format=rgba,colorkey=0x000000:0.08:0.015[art];[clouds][art]overlay=shortest=1,split[frames][colors];[colors]palettegen=stats_mode=full[palette];[frames][palette]paletteuse=dither=bayer:bayer_scale=4" \
    -t 5.4 -loop 0 "$public_dir/greetings/$kind-cloudtix-v1.gif"
  ffmpeg -hide_banner -loglevel error -y \
    -i "$public_dir/greetings/$kind-cloudtix-v1.gif" -frames:v 1 \
    "$public_dir/greetings/$kind-cloudtix-v1-still.png"
  cp "$public_dir/greetings/$kind-cloudtix-v1.gif" "$repo_dir/bot/assets/greetings/"
done
done

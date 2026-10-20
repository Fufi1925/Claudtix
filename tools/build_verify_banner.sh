#!/usr/bin/env bash
# Rebuild the Discord-ready loop from our CloudTIX clouds and verification art.
# Requires ffmpeg; run from any directory. No network access is needed.
set -euo pipefail
repo_dir="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd)"
public_dir="$repo_dir/dashboard/public"

# Usage: bash tools/build_verify_banner.sh [de|en|all] (default: all).
build_banner() {
local prefix="$1"
# Crop the original cloud animation above its old wordmark. Key only the dark
# source background so the verification lettering and mint shield stay fixed
# while the existing clouds drift underneath. Use one shared GIF palette.
ffmpeg -hide_banner -loglevel error -y \
  -stream_loop -1 -t 5.4 -i "$public_dir/banner_cloudtix_nur_wolken_weiss.gif" \
  -loop 1 -t 5.4 -i "$public_dir/${prefix}-artwork.png" \
  -filter_complex \
  "[0:v]crop=1000:320:0:0,fps=15,eq=brightness=-0.025[clouds];[1:v]scale=1000:320,format=rgba,colorkey=0x000000:0.12:0.035[art];[clouds][art]overlay=shortest=1,split[frames][colors];[colors]palettegen=stats_mode=full[palette];[frames][palette]paletteuse=dither=bayer:bayer_scale=4" \
  -t 5.4 -loop 0 "$public_dir/${prefix}-v2.gif"

ffmpeg -hide_banner -loglevel error -y \
  -i "$public_dir/${prefix}-v2.gif" -frames:v 1 \
  "$public_dir/${prefix}-v2-still.png"
}

case "${1:-all}" in
  de) build_banner verify-cloudtix-de ;;
  en) build_banner verify-cloudtix ;;
  all) build_banner verify-cloudtix; build_banner verify-cloudtix-de ;;
  *) echo "Usage: $0 [de|en|all]" >&2; exit 2 ;;
esac

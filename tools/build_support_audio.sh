#!/usr/bin/env bash
# Run from any directory. Requires a local FFmpeg build with the flite filter.
set -euo pipefail
repo_root="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$repo_root"
mkdir -p bot/assets/audio
cp dashboard/public/warteraum.mp3 bot/assets/audio/support-waiting.mp3
ffmpeg -hide_banner -loglevel error -f lavfi \
  -i "flite=text='Our support is currently closed. Please return during our opening hours. Thank you for your patience.':voice=slt" \
  -af 'apad=pad_dur=4,afade=t=in:d=0.1' -ar 48000 -ac 2 -codec:a libmp3lame -q:a 3 \
  -y bot/assets/audio/support-closed.mp3
cp bot/assets/audio/support-closed.mp3 dashboard/public/support-closed.mp3

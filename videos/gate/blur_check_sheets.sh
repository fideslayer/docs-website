#!/usr/bin/env bash
# Makes contact sheets of 1 frame per second, nine frames per sheet, for the blur check.
# Usage: blur_check_sheets.sh <video.mp4> <out_dir> <name> <seconds_total>
set -euo pipefail
VIDEO="$1"; OUT="$2"; NAME="$3"; TOTAL="$4"
mkdir -p "$OUT"
for start in $(seq 0 9 $((TOTAL - 1))); do
  ffmpeg -loglevel error -y -ss "$start" -i "$VIDEO" \
    -vf "fps=1,scale=427:240,tile=3x3" -frames:v 1 "$OUT/${NAME}-sheet-$(printf %03d "$start").png"
done

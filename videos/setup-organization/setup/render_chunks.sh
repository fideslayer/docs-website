#!/bin/bash
# Resumable render: video-only chunks, one audio track, then mux. Re-run after any restart.
# Usage: setup/render_chunks.sh   (from videos/setup-organization)
set -u
cd "$(dirname "$0")/.."
CH=${CHUNK:-400}
TOTAL=$(node -p "require('./remotion/src/data.json').totalFrames")
mkdir -p out/chunks .run
R=remotion/node_modules/.bin/remotion
[ -f .run/bundle/index.html ] || (cd remotion && node_modules/.bin/remotion bundle src/index.ts --out-dir=../.run/bundle) || exit 1
ok() { [ -s "$1" ] && ffprobe -v error -show_entries format=duration -of csv=p=0 "$1" >/dev/null 2>&1; }
n=0
for ((a=0; a<TOTAL; a+=CH)); do
  b=$((a+CH-1)); [ $b -ge $((TOTAL-1)) ] && b=$((TOTAL-1))
  f=$(printf out/chunks/chunk-%03d.mp4 $n); n=$((n+1))
  ok "$f" && continue
  echo "chunk $f frames $a-$b"
  $R render .run/bundle Setup "$f.tmp.mp4" --frames=$a-$b --codec=h264 --crf=20 --concurrency=2 --muted --log=error || exit 1
  mv "$f.tmp.mp4" "$f"
done
ok out/audio.aac || $R render .run/bundle Setup out/audio.aac --codec=aac --log=error || exit 1
for f in out/chunks/chunk-*.mp4; do echo "file '$PWD/$f'"; done > .run/chunks.txt
ffmpeg -y -v error -f concat -safe 0 -i .run/chunks.txt -i out/audio.aac -c:v copy -c:a aac -b:a 192k -shortest out/setup-organization-new.mp4 && echo DONE

#!/usr/bin/env bash
# Re-records both videos from scratch. Usage: bash <videos>/setup/record_all.sh
# Needs NixOS with docker, python3, node (npm i playwright in <videos>/pw, then
# npx playwright install chromium), and REGISTRY_SRC = extracted origin/develop of the registry repo.
# The private values in ~/.config/fl-app-gate-videos/private.env must exist (see setup/README.md).
set -euo pipefail
VIDEOS="$(cd "$(dirname "$0")/.." && pwd)"
cd "$VIDEOS"
export PLAYWRIGHT_BROWSERS_PATH="$HOME/.cache/ms-playwright"
: "${REGISTRY_SRC:?set REGISTRY_SRC to the extracted origin/develop tree}"
mkdir -p raw out .run
rm -f raw/*.mp4 raw/page@*.webm

# 1. Local stack: Postgres, stub Auth Service, Registry on port 8787.
./setup/start_local_stack.sh

# 2. Browser recording of the public App page, logged out.
PW_DIR="$VIDEOS/pw" OUT_DIR="$VIDEOS/raw" node setup/record_browser.cjs

# 3. Terminal recordings. The local API tape must run first: it writes .run/system_id.
nix-shell -p vhs ffmpeg ttyd --run 'vhs setup/terminal-local-api.tape && vhs setup/terminal-check-run.tape && vhs setup/terminal-agent-loop.tape'

# 4. Title cards, lower thirds, blur, WebVTT captions, encoding.
nix-shell -p ffmpeg --run 'python3 setup/build_videos.py'

#!/usr/bin/env sh
# Run a shell command inside the pinned Playwright image, so screenshot baselines match on every machine.
# Usage: sh scripts/screenshots-docker.sh '<command>'
# pnpm is not used inside the container: its store path differs from the host and it would reinstall node_modules.
set -eu

# Keep this version equal to @playwright/test in pnpm-lock.yaml. The check below enforces it.
playwright_version=1.62.1
image="mcr.microsoft.com/playwright:v${playwright_version}-noble@sha256:dcc5531e97840b9b5e794f2814476b21571c5124a3fca2267d73041f56e7580e"

cd "$(dirname "$0")/.."

# Check the lockfile, not only node_modules: a stale install would otherwise pass the check.
locked_version=$(awk '/^      ["'"'"']@playwright\/test["'"'"']:$/ { found = 1 } found && /version:/ { print $2; exit }' pnpm-lock.yaml)
installed_version=$(node -p "require('@playwright/test/package.json').version")
if [ "$locked_version" != "$playwright_version" ] || [ "$installed_version" != "$playwright_version" ]; then
  echo "pnpm-lock.yaml pins @playwright/test $locked_version and node_modules has $installed_version, but the screenshot image pins $playwright_version. Update scripts/screenshots-docker.sh." >&2
  exit 1
fi

# Astro records its preview pid in this file, and a pid from an earlier run blocks the new server.
rm -f .astro/preview.json

# Run as the host user so generated files are not root-owned. HOME points at a writable temp path.
exec docker run --rm --ipc=host \
  --user "$(id -u):$(id -g)" \
  -e HOME=/tmp \
  -e PATH=/work/node_modules/.bin:/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin \
  -e CI \
  -e PLAYWRIGHT_PORT \
  -e PLAYWRIGHT_REUSE_EXISTING_SERVER \
  -v "$(pwd):/work" \
  -w /work \
  "$image" \
  sh -c "$1"

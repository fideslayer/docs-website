#!/usr/bin/env sh
# Run a shell command inside the pinned Playwright image, so screenshot baselines match on every machine.
# Usage: sh scripts/screenshots-docker.sh '<command>'
# pnpm is not used inside the container: its store path differs from the host and it would reinstall node_modules.
set -eu

# Keep this version equal to @playwright/test in pnpm-lock.yaml. The check below enforces it.
playwright_version=1.66.0
image="mcr.microsoft.com/playwright:v${playwright_version}-noble@sha256:34fd38488e4367bb217f88795119f8f07eb2822ee8684d7f24d3430945319bbe"

cd "$(dirname "$0")/.."

# The lockfile quotes the key with either quote style. Check it, not only node_modules: a stale install would otherwise pass the check.
locked_version=$(awk '/^      .@playwright\/test.:$/ { found = 1 } found && /version:/ { print $2; exit }' pnpm-lock.yaml)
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

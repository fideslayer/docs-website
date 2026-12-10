#!/usr/bin/env bash
# Make sure design-system/build exists. The build output is committed in the
# submodule, so this only builds when it is missing.
set -euo pipefail

design_system="$(cd "$(dirname "${BASH_SOURCE[0]}")/../design-system" && pwd)"
cd "$design_system"

if [ -f build/starlight/themes.css ] && [ -f build/css/themes.css ]; then
  echo "setup: design-system build output present"
  exit 0
fi

echo "setup: design-system build output missing, building it"
pnpm --ignore-workspace install --frozen-lockfile
pnpm --ignore-workspace run build

if [ ! -f build/starlight/themes.css ]; then
  printf 'setup: design-system build did not produce build/starlight/themes.css\n' >&2
  exit 1
fi
echo "setup: design-system build output ready"

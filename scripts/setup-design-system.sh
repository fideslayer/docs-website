#!/usr/bin/env bash
# Make sure design-system/build exists. The build output is committed in the
# submodule, so this only builds when it is missing.
set -euo pipefail

design_system="$(cd "$(dirname "${BASH_SOURCE[0]}")/../design-system" && pwd)"
cd "$design_system"

fail() { printf 'setup: %s\n' "$*" >&2; exit 1; }

# The early exit and the post-build check use the same outputs.
outputs_present() { [ -f build/starlight/themes.css ] && [ -f build/css/themes.css ]; }

if outputs_present; then
  echo "setup: design-system build output present"
  exit 0
fi

# The design-system pins its own pnpm. Run that version, not the root pnpm.
pm="$(node -p 'require("./package.json").packageManager')"
case "$pm" in pnpm@*) ;; *) fail "design-system packageManager must be pnpm@<version>, found '$pm'." ;; esac

echo "setup: design-system build output missing, building it with $pm"
npx --yes "$pm" --ignore-workspace install --frozen-lockfile
npx --yes "$pm" --ignore-workspace run build

if ! outputs_present; then
  fail "design-system build did not produce build/starlight/themes.css and build/css/themes.css."
fi
echo "setup: design-system build output ready"

#!/usr/bin/env bash
# Prepare a fresh clone: submodule, dependencies, design-system output.
set -euo pipefail

root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$root"

fail() { printf 'setup: %s\n' "$*" >&2; exit 1; }

command -v git >/dev/null 2>&1 || fail "git is required. Install git, then run this script again."
command -v node >/dev/null 2>&1 || fail "node is required (22 or newer). Install Node.js 22, then run this script again."
node -e 'process.exit(Number(process.versions.node.split(".")[0]) >= 22 ? 0 : 1)' || fail "node 22 or newer is required; found $(node --version)."
command -v pnpm >/dev/null 2>&1 || fail "pnpm is required (packageManager in package.json). Run 'corepack enable' or install that version, then run this script again."
want_pnpm="$(node -p 'require("./package.json").packageManager')"
[ "$want_pnpm" = "pnpm@$(pnpm --version)" ] || fail "$want_pnpm is required; found pnpm $(pnpm --version). Run 'corepack enable' or install that version, then run this script again."

echo "setup: node $(node --version), pnpm $(pnpm --version)"

if [ -f .gitmodules ]; then
  echo "setup: initializing submodules"
  git submodule update --init --recursive
fi

echo "setup: installing dependencies from pnpm-lock.yaml"
pnpm install --frozen-lockfile

"$root/scripts/setup-design-system.sh"

echo "setup: done. Next: pnpm run dev, or pnpm run lint and pnpm run build"

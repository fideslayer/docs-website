#!/usr/bin/env sh
# Fail when a changed docs page has screenshot baselines that this branch did not refresh.
# Usage: sh scripts/check-baseline-freshness.sh
set -eu

cd "$(dirname "$0")/.."

if ! base=$(git merge-base origin/main HEAD 2>/dev/null); then
  echo "check-baseline-freshness: no merge base with origin/main. Fetch origin/main with its history, then run again." >&2
  exit 1
fi

if ! pages=$(git diff --no-renames --diff-filter=AM --name-only "$base" HEAD -- src/content/docs/); then
  echo "check-baseline-freshness: git diff against $base failed." >&2
  exit 1
fi

# Markdown link destinations and edge whitespace do not change rendered pixels.
normalize() {
  sed -E 's/\]\([^)]*\)/]()/g; s/^[[:space:]]+//; s/[[:space:]]+$//'
}

stale=0
while IFS= read -r page; do
  case "$page" in
    *.md | *.mdx) ;;
    *) continue ;;
  esac
  # Baselines for <dir>/<page>.mdx live in <dir>/<page>/screenshots, see playwright.config.mjs.
  folder="${page%.*}/screenshots"
  [ -n "$(git ls-tree -r --name-only HEAD -- "$folder")" ] || continue
  # A page whose only change is a link destination needs no baseline refresh.
  if git cat-file -e "$base:$page" 2>/dev/null &&
    [ "$(git show "$base:$page" | normalize)" = "$(git show "HEAD:$page" | normalize)" ]; then
    continue
  fi
  refreshed=$(git diff --no-renames --diff-filter=AM --name-only "$base" HEAD -- "$folder/")
  if [ -z "$refreshed" ]; then
    echo "stale baselines: $page changed, but $folder/ was not added or updated on this branch. Run pnpm run screenshots:update and commit the result." >&2
    stale=1
  fi
done <<EOF
$pages
EOF

if [ "$stale" -ne 0 ]; then
  exit 1
fi
echo "check-baseline-freshness: every changed docs page has fresh baselines or none."

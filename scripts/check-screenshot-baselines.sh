#!/usr/bin/env sh
# Fail when a docs page in the screenshot manifest has no committed baseline,
# or when the baseline is older than the page's last change.
set -eu

cd "$(dirname "$0")/.."
exec node scripts/check-screenshot-baselines.mjs "$@"
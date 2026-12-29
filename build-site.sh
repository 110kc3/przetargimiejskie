#!/usr/bin/env bash
set -euo pipefail

OUT="${1:-_site}"

if [[ -z "${PREVIOUS_OFFERS_FILE:-}" && -f "$OUT/data/offers.json" ]]; then
  PREVIOUS_OFFERS_FILE="$(mktemp)"
  export PREVIOUS_OFFERS_FILE
  trap 'rm -f "$PREVIOUS_OFFERS_FILE"' EXIT
  cp "$OUT/data/offers.json" "$PREVIOUS_OFFERS_FILE"
fi

rm -rf "$OUT"
mkdir -p "$OUT"

cp extension/catalog.js extension/catalog.css "$OUT"/
cp -r site/. "$OUT"/
cp -r "$OUT/archiwum" "$OUT/archiwum-all"
cp -r data "$OUT"/data

node scripts/build-seo-pages.mjs "$OUT"

node scripts/compact-site.mjs "$OUT"

node scripts/audit-seo-build.mjs "$OUT"

echo "Assembled '$OUT':"
ls -1 "$OUT"

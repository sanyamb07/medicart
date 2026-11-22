#!/usr/bin/env bash
# Builds the production seed from the local development database WITHOUT
# touching it: copy → scratch database → catalogue-only cleanup → verify →
# dump. Also packages the public product images (never prescriptions).
#
#   [FILES_BASE=https://api.onetruedose.com/files] infra/scripts/prepare-production-data.sh [OUTPUT_DIR]
#
# FILES_BASE is the public URL product images are served from in production;
# stored image URLs that point at a development server are rebased onto it.
#
# Output (default ./prod-seed/, gitignored):
#   catalogue.dump           pg_dump custom format, ready for restore-catalogue.sh
#   product-images.tar.gz    services/api/.localstorage/products/**
#   SHA256SUMS
#
# Requires the dev stack's `medicart-db` container (make db-up).
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
OUT="${1:-$ROOT/prod-seed}"
FILES_BASE="${FILES_BASE:-https://api.onetruedose.com/files}"
SRC_DB=medicart
SCRATCH=medicart_prodprep_$$
PSQL=(docker exec -i medicart-db psql -v ON_ERROR_STOP=1 -U medicart -q)

mkdir -p "$OUT"
cleanup() { docker exec medicart-db dropdb -U medicart --if-exists "$SCRATCH" >/dev/null 2>&1 || true; }
trap cleanup EXIT

echo "→ copying $SRC_DB into scratch database $SCRATCH"
docker exec medicart-db createdb -U medicart "$SCRATCH"
docker exec medicart-db sh -c "pg_dump -U medicart -Fc $SRC_DB | pg_restore -U medicart --no-owner -d $SCRATCH"

count() { "${PSQL[@]}" -d "$1" -At -c "$2"; }

# Test-suite artefacts (SKU prefix T-, e.g. "Demo Admin Product") are not
# catalogue data, yet are not flagged as demo, so they would show as genuine
# products. They are hidden and flagged as demo before the snapshot below.
test_products=$(count "$SCRATCH" "select count(*) from products where sku like 'T-%' and (is_active or not is_demo_data)")
if [ "$test_products" != "0" ]; then
  echo "→ hiding $test_products test-artefact products (SKU T-*) and flagging them as demo"
  "${PSQL[@]}" -d "$SCRATCH" -c "update products set is_active = false, is_demo_data = true where sku like 'T-%'"
fi
CATALOGUE_Q="select (select count(*) from products)||' products, '||
  (select count(*) from products where is_active)||' active, '||
  (select count(*) from product_images)||' images, '||
  (select count(*) from product_market_listings)||' market listings, '||
  (select count(*) from drug_monographs)||' monographs, '||
  (select count(*) from product_enrichment)||' enrichment rows'"
before=$(count "$SCRATCH" "$CATALOGUE_Q")

echo "→ removing customers, orders, accounts, sessions and test businesses"
"${PSQL[@]}" -d "$SCRATCH" -v files_base="$FILES_BASE" < "$ROOT/infra/scripts/sql/catalogue-only-cleanup.sql"

after=$(count "$SCRATCH" "$CATALOGUE_Q")
echo "   catalogue before: $before"
echo "   catalogue after:  $after"
[ "$before" = "$after" ] || { echo "✗ catalogue changed during cleanup — aborting"; exit 1; }

leftover=$(count "$SCRATCH" "select (select count(*) from users)+(select count(*) from orders)+(select count(*) from customer_profiles)
  +(select count(*) from sessions)+(select count(*) from enquiries)+(select count(*) from prescriptions)+(select count(*) from carts)
  +(select count(*) from analytics_events)+(select count(*) from audit_logs)+(select count(*) from affiliates)")
[ "$leftover" = "0" ] || { echo "✗ personal/transactional rows remain ($leftover) — aborting"; exit 1; }
rx=$(count "$SCRATCH" "select count(*) from markets where rx_sales_enabled")
[ "$rx" = "0" ] || { echo "✗ a market still has Rx sales enabled — aborting"; exit 1; }
sellable=$(count "$SCRATCH" "select count(*) from storefront_listings")
genuine=$(count "$SCRATCH" "select count(*) from products where not is_demo_data")
echo "   personal/transactional rows: 0 · markets with Rx sales: 0 · storefront listings: $sellable"
echo "   products not flagged as demo data: $genuine (labels are kept until the data is verified)"

# Nothing in the production data may point at a developer machine.
# (Counted with grep -c, which reads the whole stream: `grep -q` would exit
# early, pg_dump would die of SIGPIPE, and under pipefail a match would be
# misread as "no match".) ALLOW_DEV_URLS=1 is for local sandbox seeds only.
dev_urls=$(docker exec medicart-db pg_dump -U medicart --data-only "$SCRATCH" 2>/dev/null \
  | grep -cE 'https?://(localhost|127\.0\.0\.1)' || true)
if [ "$dev_urls" != "0" ] && [ "${ALLOW_DEV_URLS:-0}" != "1" ]; then
  echo "✗ $dev_urls rows still contain development URLs — aborting"
  exit 1
fi
echo "   image URLs rebased onto $FILES_BASE; no development URLs remain"

echo "→ dumping $OUT/catalogue.dump"
docker exec medicart-db pg_dump -U medicart -Fc --no-owner --no-privileges "$SCRATCH" > "$OUT/catalogue.dump"

echo "→ packaging product images (public images only; no prescriptions)"
tar -C "$ROOT/services/api/.localstorage" -czf "$OUT/product-images.tar.gz" products

(cd "$OUT" && sha256sum catalogue.dump product-images.tar.gz > SHA256SUMS)
ls -lh "$OUT"
echo "✓ production seed ready in $OUT"

#!/usr/bin/env bash
# First-deploy only: loads the catalogue seed (from prepare-production-data.sh)
# into the production database and product images into the files volume.
#
#   infra/scripts/restore-catalogue.sh /opt/medicart/prod-seed
#
# Refuses to run if the database already holds products — it never
# overwrites production data. Start only `db` first:
#   docker compose -f infra/deployment/docker-compose.prod.yml --env-file .env up -d db
set -euo pipefail
DB="${DB_CONTAINER:-${STACK_NAME:-medicart}-db}"
FILES_VOLUME="${FILES_VOLUME:-${STACK_NAME:-medicart}_files}"

SEED="${1:?usage: restore-catalogue.sh SEED_DIR}"
(cd "$SEED" && sha256sum -c SHA256SUMS)

has_products=0
if [ "$(docker exec "$DB" psql -U medicart -d medicart -At -c "select to_regclass('public.products') is not null")" = t ]; then
  has_products=$(docker exec "$DB" psql -U medicart -d medicart -At -c "select count(*) from products")
fi
if [ "$has_products" != "0" ]; then
  echo "✗ the production database already has $has_products products — refusing to overwrite it."
  echo "  To restore a backup instead, use infra/scripts/restore-db.sh."
  exit 1
fi

echo "→ restoring catalogue"
docker exec -i "$DB" pg_restore -U medicart -d medicart --no-owner --no-privileges --exit-on-error < "$SEED/catalogue.dump"
docker exec "$DB" psql -U medicart -d medicart -At -c \
  "select 'restored: '||(select count(*) from products)||' products, '||(select count(*) from storefront_listings)||' storefront listings, schema v'||(select version from schema_migrations)"

echo "→ loading product images into the $FILES_VOLUME volume"
docker volume create "$FILES_VOLUME" >/dev/null
docker run --rm -i -v "$FILES_VOLUME":/files alpine:3.20 \
  sh -c 'tar -xzf - -C /files && chown -R 10001:10001 /files && echo "images: $(find /files/products -type f | wc -l) files"' \
  < "$SEED/product-images.tar.gz"
echo "✓ catalogue loaded. Next: start the full stack, then infra/scripts/create-admin.sh"

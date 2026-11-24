#!/usr/bin/env bash
# Restore drill: decrypts an encrypted backup and restores it into a NEW
# database (never over the live one), then prints row counts to compare.
#   GNUPGHOME must hold the backup PRIVATE key (keep it offline otherwise).
#   Usage: restore-db.sh medicart-YYYYmmdd-HHMMSS.dump.gpg [target_db]
set -euo pipefail
DB="${DB_CONTAINER:-${STACK_NAME:-medicart}-db}"
file="${1:?backup file}"
target="${2:-medicart_restore_drill}"
[ "$target" = "medicart" ] && { echo "refusing to restore over the live database"; exit 1; }

docker exec "$DB" psql -U medicart -d postgres -qc "DROP DATABASE IF EXISTS $target" -c "CREATE DATABASE $target"
gpg --batch --decrypt "$file" | docker exec -i "$DB" pg_restore -U medicart -d "$target" --no-owner
docker exec "$DB" psql -U medicart -d "$target" -Atc "
  SELECT 'schema_version', version FROM schema_migrations
  UNION ALL SELECT 'products', count(*) FROM products
  UNION ALL SELECT 'orders', count(*) FROM orders
  UNION ALL SELECT 'prescriptions', count(*) FROM prescriptions
  UNION ALL SELECT 'users', count(*) FROM users"
echo "restored into $target — compare with production, then: DROP DATABASE $target"

#!/usr/bin/env bash
# Ships the API stack to the server and (re)starts it. Run from your machine:
#
#   infra/scripts/deploy-api.sh ubuntu@<server-ip> [tunnel|caddy] [--sync-only]
#
# --sync-only copies the code without starting anything (first deploy: the
# catalogue must be restored into an EMPTY database before the API starts and
# creates its schema).
#
# Copies only what the server needs (no node_modules, local data, secrets or
# .git), builds the API image ON the server (native ARM or x86), and starts
# the stack. The server's /opt/medicart/.env is never overwritten. The image
# that was running before is tagged medicart-api:previous for rollback
# (infra/scripts/rollback-api.sh).
set -euo pipefail
HOST="${1:?usage: deploy-api.sh user@host [tunnel|caddy]}"
EDGE="${2:-tunnel}"
SYNC_ONLY="${3:-}"
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
REV="$(git -C "$ROOT" rev-parse --short HEAD 2>/dev/null || echo unknown)$(git -C "$ROOT" diff --quiet 2>/dev/null || echo -dirty)"

echo "→ syncing $REV to $HOST:/opt/medicart"
# Leading "/" anchors a pattern to the repo root. Excluded paths are also
# protected from --delete, which is how the server's .env, seed, backups,
# certificates and deployment log survive every sync.
rsync -az --delete \
  --exclude '/.git/' --exclude 'node_modules/' --exclude '/apps/' --exclude '/data/' \
  --exclude '/.env' --exclude '/.env.*' --exclude '.localstorage/' --exclude '/prod-seed/' \
  --exclude '/backups/' --exclude '/infra/deployment/certs/' --exclude '/.claude/' \
  --exclude '/services/api/bin/' --exclude 'test-results/' --exclude '/deployments.log' \
  "$ROOT/" "$HOST:/opt/medicart/"

if [ "$SYNC_ONLY" = "--sync-only" ]; then echo "✓ code synced ($REV); nothing started"; exit 0; fi

ssh "$HOST" "EDGE=$EDGE REV=$REV bash -s" <<'REMOTE'
set -euo pipefail
cd /opt/medicart/infra/deployment
[ -f /opt/medicart/.env ] || { echo "✗ /opt/medicart/.env missing (copy .env.production.example and fill it)"; exit 1; }
C="docker compose -f docker-compose.prod.yml --env-file ../../.env --profile $EDGE"
docker image inspect medicart-api:local >/dev/null 2>&1 && docker tag medicart-api:local medicart-api:previous
$C build api
$C up -d --remove-orphans
echo "$REV $(date -u +%FT%TZ)" >> /opt/medicart/deployments.log
for i in $(seq 1 60); do
  s=$(docker inspect -f '{{.State.Health.Status}}' medicart-api 2>/dev/null || echo starting)
  [ "$s" = healthy ] && break
  sleep 5
done
$C ps
[ "$s" = healthy ] || { echo "✗ API not healthy — see: $C logs api --tail 100"; exit 1; }
echo "✓ API healthy ($REV)"
REMOTE

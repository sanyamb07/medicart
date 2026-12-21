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
# the stack. The server's /opt/medicart/.env is never overwritten; its
# STACK_NAME says which containers and images are meant. On a running stack the
# database is dumped first, only the API container is replaced, and an API that
# does not become healthy is rolled back. The image that ran before stays as
# <stack>-api:previous (infra/scripts/rollback-api.sh).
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
  --exclude '/.git' --exclude 'node_modules/' --exclude '/apps/' --exclude '/data/' \
  --exclude '/.env' --exclude '/.env.*' --exclude '.localstorage/' --exclude '/prod-seed/' \
  --exclude '/backups/' --exclude '/infra/deployment/certs/' --exclude '/.claude/' \
  --exclude '/services/api/bin/' --exclude 'test-results/' --exclude '/deployments.log' --exclude '/.watchdog/' --exclude '/watchdog.log' \
  "$ROOT/" "$HOST:/opt/medicart/"

if [ "$SYNC_ONLY" = "--sync-only" ]; then echo "✓ code synced ($REV); nothing started"; exit 0; fi

ssh "$HOST" "EDGE=$EDGE REV=$REV bash -s" <<'REMOTE'
set -euo pipefail
cd /opt/medicart/infra/deployment
[ -f /opt/medicart/.env ] || { echo "✗ /opt/medicart/.env missing (copy .env.production.example and fill it)"; exit 1; }
env_of() { sed -n "s/^$1=//p" /opt/medicart/.env | tail -1 | tr -d "\"'"; }
STACK="$(env_of STACK_NAME)"; STACK="${STACK:-medicart}"
IMAGE="$(env_of API_IMAGE)"; IMAGE="${IMAGE:-medicart-api:local}"
C="docker compose -p $STACK -f docker-compose.prod.yml --env-file ../../.env --profile $EDGE"
healthy() {
  for _ in $(seq 1 60); do
    [ "$(docker inspect -f '{{.State.Health.Status}}' "$STACK-api" 2>/dev/null)" = healthy ] && return 0
    sleep 3
  done
  return 1
}

$C build api </dev/null
running="$(docker inspect -f '{{.Image}}' "$STACK-api" 2>/dev/null || true)"
if [ -n "$running" ]; then
  docker tag "$running" "${IMAGE%:*}:previous"
  dump="/opt/medicart/backups/pre-$REV-$(date -u +%Y%m%d-%H%M%S).dump"
  (umask 077; docker exec "$STACK-db" sh -c 'pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" -Fc' </dev/null > "$dump")
  docker exec -i "$STACK-db" pg_restore -l < "$dump" >/dev/null || { echo "✗ backup is not readable; nothing changed"; exit 1; }
  echo "✓ database backed up to $dump"
  $C up -d --no-deps --no-build api </dev/null
else
  $C up -d </dev/null
fi
if ! healthy; then
  $C logs api --tail 60 </dev/null || true
  if [ -n "$running" ]; then
    docker tag "$running" "$IMAGE"
    $C up -d --no-deps --no-build api </dev/null
    healthy && echo "✗ $REV did not become healthy; the previous API is running again" || echo "✗ $REV failed and so did the rollback"
  fi
  exit 1
fi
docker tag "$IMAGE" "${IMAGE%:*}:$REV"
echo "$REV $(date -u +%FT%TZ)" >> /opt/medicart/deployments.log
$C ps </dev/null
echo "✓ API healthy ($REV)"
REMOTE

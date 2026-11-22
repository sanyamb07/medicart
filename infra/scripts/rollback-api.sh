#!/usr/bin/env bash
# Rolls the API back to the image that ran before the last deploy-api.sh.
# Database migrations are NOT rolled back (they are additive; see
# docs/PRODUCTION_RUNBOOK.md before ever running a down migration).
#
#   infra/scripts/rollback-api.sh ubuntu@<server-ip> [tunnel|caddy]
set -euo pipefail
HOST="${1:?usage: rollback-api.sh user@host [tunnel|caddy]}"
EDGE="${2:-tunnel}"
ssh "$HOST" "EDGE=$EDGE bash -s" <<'REMOTE'
set -euo pipefail
cd /opt/medicart/infra/deployment
docker image inspect medicart-api:previous >/dev/null || { echo "✗ no previous image to roll back to"; exit 1; }
docker tag medicart-api:previous medicart-api:local
docker compose -f docker-compose.prod.yml --env-file ../../.env --profile "$EDGE" up -d --no-build api
echo "rollback $(date -u +%FT%TZ)" >> /opt/medicart/deployments.log
echo "✓ rolled back; check: docker compose -f docker-compose.prod.yml ps"
REMOTE

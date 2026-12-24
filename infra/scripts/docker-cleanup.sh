#!/usr/bin/env bash
# Weekly Docker disk cleanup for the OneTrueDose server (systemd timer
# onetruedose-docker-cleanup.timer, see docs/PRODUCTION_INFRASTRUCTURE_HEALTH.md).
#
# Removes only:
#   - build cache not used for 7 days (CACHE_AGE, default 168h)
#   - dangling (untagged) images
#   - old <stack>-api:<rev> images beyond the newest KEEP_API_TAGS (default 5);
#     ":local" (running) and ":previous" (rollback) are always kept
# Never removes containers, volumes, networks, an image any container uses, or
# the helper images used by backups and the watchdog (alpine, aws-cli, curl).
#
#   docker-cleanup.sh            # clean
#   docker-cleanup.sh --dry-run  # only list what would go
set -euo pipefail
STACK="${STACK_NAME:-otdprod}"
KEEP="${KEEP_API_TAGS:-5}"
CACHE_AGE="${CACHE_AGE:-168h}"
DRY=0; [ "${1:-}" = "--dry-run" ] && DRY=1
log() { echo "[$(date -u +%FT%TZ)] $*"; }

log "before: disk $(df -h / | awk 'NR==2{print $3" used, "$4" free ("$5")"}')"

# Images any container (running or stopped) uses, by ID: never removed.
in_use="$(docker ps -aq | xargs -r docker inspect -f '{{.Image}}' | sort -u)"

# Old API revisions: newest first by creation time; keep the first $KEEP.
old_tags="$(docker images "$STACK-api" --format '{{.CreatedAt}}\t{{.Tag}}\t{{.ID}}' \
  | sort -r | awk -F'\t' '$2!="local" && $2!="previous" && $2!="<none>"' \
  | tail -n +"$((KEEP + 1))")"
while IFS=$'\t' read -r _ tag _; do
  [ -n "${tag:-}" ] || continue
  id="$(docker image inspect -f '{{.Id}}' "$STACK-api:$tag")"
  if grep -qx "$id" <<<"$in_use"; then log "keep $STACK-api:$tag (in use)"; continue; fi
  if [ $DRY = 1 ]; then log "would remove tag $STACK-api:$tag"; else
    docker rmi "$STACK-api:$tag" >/dev/null && log "removed tag $STACK-api:$tag"; fi
done <<<"$old_tags"

if [ $DRY = 1 ]; then
  log "would prune dangling images: $(docker images -qf dangling=true | wc -l)"
  log "build cache now: $(docker system df --format '{{.Type}} {{.Size}}' | awk '/Build/{print $3}')"
  exit 0
fi
docker image prune -f >/dev/null                              # dangling only
docker builder prune -f --filter "until=$CACHE_AGE" >/dev/null # cache unused for 7 days
log "after: disk $(df -h / | awk 'NR==2{print $3" used, "$4" free ("$5")"}')"

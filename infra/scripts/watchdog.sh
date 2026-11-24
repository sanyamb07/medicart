#!/usr/bin/env bash
# Keeps a single-host OneTrueDose stack running. Run every few minutes from
# cron (install-watchdog.sh does that):
#
#   */5 * * * * /path/to/watchdog.sh /path/to/stack-root
#
# Checks, in order, and repairs only what is broken:
#   1. every service container exists and is running   → docker compose up -d
#   2. db / api / clamav report "healthy"               → restart that container
#   3. the Cloudflare Tunnel connector is ready         → restart cloudflared
#   4. the public API answers /healthz end to end       → restart cloudflared
# Docker already restarts crashed containers; this covers the cases it does
# not: a container stuck "unhealthy", or a tunnel that lost its connection.
# Each service is restarted at most once per COOLDOWN (default 15 min) so a
# persistent fault cannot cause a restart loop; it is logged instead.
set -uo pipefail
ROOT="${1:?usage: watchdog.sh STACK_ROOT}"           # dir containing .env and infra/
ENV_FILE="$ROOT/.env"
DEPLOY="$ROOT/infra/deployment"
LOG="${WATCHDOG_LOG:-$ROOT/watchdog.log}"
STATE="${WATCHDOG_STATE:-$ROOT/.watchdog}"
COOLDOWN="${WATCHDOG_COOLDOWN:-900}"
PUBLIC_HEALTH="${WATCHDOG_PUBLIC_URL:-https://api.onetruedose.com/healthz}"
mkdir -p "$STATE"

stack="$(grep -E '^STACK_NAME=' "$ENV_FILE" | tail -1 | cut -d= -f2)"; stack="${stack:-medicart}"
edge="tunnel"; grep -qE '^CLOUDFLARE_TUNNEL_TOKEN=.+' "$ENV_FILE" || edge="caddy"
C=(docker compose -p "$stack" -f "$DEPLOY/docker-compose.prod.yml" --env-file "$ENV_FILE" --profile "$edge")

log() { printf '%s %s\n' "$(date -u +%FT%TZ)" "$*" >> "$LOG"; }
# keep the log small (last 2000 lines)
[ -f "$LOG" ] && [ "$(wc -l < "$LOG")" -gt 4000 ] && tail -n 2000 "$LOG" > "$LOG.tmp" && mv "$LOG.tmp" "$LOG"

may_restart() { # service → 0 if outside cooldown (and records the attempt)
  local f="$STATE/$1.last" now; now=$(date +%s)
  if [ -f "$f" ] && [ $(( now - $(cat "$f") )) -lt "$COOLDOWN" ]; then
    log "WARN $1 still unhealthy, but restarted <$((COOLDOWN/60)) min ago: not restarting again (check: ${C[*]} logs $1)"
    return 1
  fi
  echo "$now" > "$f"; return 0
}

docker info >/dev/null 2>&1 || { log "ERROR docker daemon not reachable"; exit 1; }

services=(db api clamav); [ "$edge" = tunnel ] && services+=(cloudflared) || services+=(caddy)
for s in "${services[@]}"; do
  if [ "$(docker inspect -f '{{.State.Running}}' "$stack-$s" 2>/dev/null)" != true ]; then
    if may_restart stack-up; then log "FIX  $stack-$s not running → compose up -d"; "${C[@]}" up -d >/dev/null 2>&1; fi
    exit 0   # let it start; next run checks health
  fi
done

for s in db api clamav; do
  h="$(docker inspect -f '{{if .State.Health}}{{.State.Health.Status}}{{end}}' "$stack-$s" 2>/dev/null)"
  if [ "$h" = unhealthy ] && may_restart "$s"; then
    log "FIX  $stack-$s unhealthy → restart"; docker restart "$stack-$s" >/dev/null
  fi
done

if [ "$edge" = tunnel ]; then
  # cloudflared serves /ready on its metrics port (2000) once it holds a
  # registered connection to Cloudflare.
  ready="$(docker run --rm --network "container:$stack-cloudflared" curlimages/curl:8.10.1 \
           -s -o /dev/null -m 5 -w '%{http_code}' http://127.0.0.1:2000/ready 2>/dev/null)"
  if [ "$ready" != 200 ] && may_restart cloudflared; then
    log "FIX  tunnel not ready (/ready=$ready) → restart cloudflared"; docker restart "$stack-cloudflared" >/dev/null
    exit 0
  fi
fi

# End to end: Cloudflare edge → tunnel → API. Only meaningful if this machine
# itself is online, so first check that Cloudflare answers at all.
if curl -s -o /dev/null -m 10 https://1.1.1.1/cdn-cgi/trace; then
  code="$(curl -s -o /dev/null -m 15 -A 'OneTrueDose-watchdog' -w '%{http_code}' "$PUBLIC_HEALTH")"
  if [ "$code" != 200 ]; then
    if [ "$edge" = tunnel ] && may_restart cloudflared-e2e; then
      log "FIX  public health $code → restart cloudflared"; docker restart "$stack-cloudflared" >/dev/null
    else
      log "WARN public health $code"
    fi
  fi
else
  log "WARN this machine appears offline (Cloudflare unreachable); nothing restarted"
fi
exit 0

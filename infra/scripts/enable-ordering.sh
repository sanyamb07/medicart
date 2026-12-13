#!/usr/bin/env bash
# Turns on limited online ordering on the live site: the products in
# infra/deployment/ordering-skus.txt, guest checkout, WhatsApp handoff, payment
# agreed on WhatsApp. Prescription medicines: see enable-prescriptions.sh.
#
#   infra/scripts/enable-ordering.sh            # switch on and publish the site
#   infra/scripts/enable-ordering.sh --off      # back to information-only
#
# The website is built first and the API switched second, so a failed build
# changes nothing. If publishing fails, the API goes back to how it was.
set -euo pipefail
SRC="$(cd "$(dirname "$0")/../.." && pwd)"
PROD="${PROD_ROOT:-$HOME/onetruedose-prod}"
ENV="$PROD/.env"
MODE="${1:-on}"
C=(docker compose -p otdprod -f "$PROD/infra/deployment/docker-compose.prod.yml" --env-file "$ENV" --profile tunnel)

. "$SRC/infra/scripts/lib/env-file.sh"
load_env_file "$HOME/.config/onetruedose/deploy.env" --strict
export CLOUDFLARE_ACCOUNT_ID USE_WRANGLER_LOGIN="${USE_WRANGLER_LOGIN:-0}"
# Check publishing access before touching anything live.
if [ "$USE_WRANGLER_LOGIN" = 1 ]; then
  (unset CLOUDFLARE_API_TOKEN; npx --yes wrangler@4 pages project list 2>&1) | grep -w onetruedose >/dev/null ||
    { echo "✗ not signed in: npx wrangler@4 login --scopes account:read user:read pages:write"; exit 1; }
else
  code="$(printf 'header = "Authorization: Bearer %s"\n' "${CLOUDFLARE_API_TOKEN:?}" |
    curl -sS -m 20 -o /dev/null -w '%{http_code}' -K - "https://api.cloudflare.com/client/v4/accounts/$CLOUDFLARE_ACCOUNT_ID/pages/projects/onetruedose")"
  [ "$code" = 200 ] || { echo "✗ the Cloudflare token cannot publish to Pages (HTTP $code)"; exit 1; }
fi

set_env() { # NAME VALUE: replace or append one line
  python3 - "$ENV" "$1" "$2" <<'P'
import os,sys
path,k,v=sys.argv[1:]
lines=open(path).read().splitlines()
out=[l for l in lines if not l.startswith(k+"=")]
out.append(f"{k}={v}")
tmp=path+".tmp"
with os.fdopen(os.open(tmp,os.O_WRONLY|os.O_CREAT|os.O_TRUNC,0o600),"w") as f: f.write("\n".join(out)+"\n")
os.replace(tmp,path)
P
}
restart_api() {
  "${C[@]}" up -d --no-deps api >/dev/null 2>&1 || return 1
  for _ in $(seq 1 40); do
    [ "$(docker inspect -f '{{.State.Health.Status}}' otdprod-api 2>/dev/null)" = healthy ] && return 0
    sleep 3
  done
  return 1
}

umask 077
BACKUP="$ENV.before-ordering-$(date +%Y%m%d-%H%M%S)"
cp "$ENV" "$BACKUP"
rollback() { echo "✗ failed: putting the API settings back"; cp "$BACKUP" "$ENV"; restart_api || echo "✗ API did not come back healthy: check 'docker logs otdprod-api'"; }

trap rollback ERR
if [ "$MODE" = --off ]; then
  LIMITED=false
  set_env FEATURE_ORDERING_ENABLED false; set_env PAYMENT_DRIVER none; set_env FEATURE_RX_SALES_ENABLED false
else
  LIMITED=true
  number="$(sed -nE 's/^WHATSAPP_BUSINESS_NUMBER=([^#]*).*/\1/p' "$SRC/.env" | tail -1 | tr -cd 0-9)"
  [ -n "$number" ] || { echo "✗ WHATSAPP_BUSINESS_NUMBER missing in $SRC/.env"; exit 1; }
  skus="$(grep -vE '^\s*(#|$)' "$SRC/infra/deployment/ordering-skus.txt" | paste -sd,)"
  set_env WHATSAPP_BUSINESS_NUMBER "$number"
  set_env ORDERING_ALLOWED_SKUS "$skus"
  set_env PAYMENT_DRIVER manual
  # Prescription sales: kept as they are unless enable-prescriptions.sh says so.
  RX="${RX_MODE:-$(sed -nE 's/^FEATURE_RX_SALES_ENABLED=(.*)$/\1/p' "$ENV" | tail -1)}"
  set_env FEATURE_RX_SALES_ENABLED "${RX:-false}"; export RX_ORDERING="${RX:-false}"
  set_env FEATURE_CUSTOMER_ACCOUNTS_ENABLED false
  set_env BRAND_NAME OneTrueDose
  set_env FEATURE_ORDERING_ENABLED true
fi
# Build check before anything live changes (settings above are not read yet).
LIMITED_ORDERING=$LIMITED SKIP_INSTALL=1 "$SRC/infra/scripts/deploy-frontend.sh" --build-only
restart_api
LIMITED_ORDERING=$LIMITED SKIP_INSTALL=1 "$SRC/infra/scripts/deploy-frontend.sh"
trap - ERR

want=200; [ "$LIMITED" = true ] || want=403
got="$(curl -s -o /dev/null -m 20 -w '%{http_code}' https://api.onetruedose.com/api/v1/cart)"
[ "$got" = "$want" ] || { echo "✗ published, but the live cart answers HTTP $got (expected $want)"; exit 1; }
echo "✓ live: limited ordering $LIMITED"

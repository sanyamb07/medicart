#!/usr/bin/env bash
# Builds the storefront for onetruedose.com and deploys it to Cloudflare Pages.
#
#   CLOUDFLARE_API_TOKEN=... CLOUDFLARE_ACCOUNT_ID=... infra/scripts/deploy-frontend.sh [--build-only]
#
# Token permissions needed: Account › Cloudflare Pages › Edit.
# Pages project: "onetruedose" (created on first deploy), custom domains
# onetruedose.com + www.onetruedose.com attached in the dashboard.
#
# SITE_INDEXING=noindex (default) sends X-Robots-Tag: noindex on every page.
# Keep it until counsel has reviewed the publicly displayed pharmaceutical
# content for the US, UK and AU (prescription-medicine advertising rules);
# then deploy with SITE_INDEXING=index.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
WEB="$ROOT/apps/web"
API_URL="${API_URL:-https://api.onetruedose.com}"
SITE_URL="${SITE_URL:-https://onetruedose.com}"
SITE_INDEXING="${SITE_INDEXING:-noindex}"
PROJECT="${PAGES_PROJECT:-onetruedose}"

cd "$WEB"
npm ci --no-audit --no-fund
VITE_API_BASE_URL="$API_URL" VITE_SITE_URL="$SITE_URL" VITE_CATALOGUE_ONLY=true \
VITE_BRAND_NAME=OneTrueDose VITE_REQUIRE_PUBLIC_API=true \
  npm run build

# A production bundle must not point at a developer server. (A bare
# "http://localhost" with no port is React Router's dummy base for URL
# parsing, not a destination, so the check looks for host:port.)
if grep -rqE 'https?://(localhost|127\.0\.0\.1):[0-9]+' dist; then
  grep -rlE 'https?://(localhost|127\.0\.0\.1):[0-9]+' dist
  echo "✗ localhost URL found in the production build — aborting"; exit 1
fi

API_ORIGIN="$(echo "$API_URL" | grep -oE '^https://[^/]+')"
ROBOTS_LINE=""
[ "$SITE_INDEXING" = noindex ] && ROBOTS_LINE="  X-Robots-Tag: noindex"

# Cloudflare Pages response headers. static.cloudflareinsights.com /
# cloudflareinsights.com: Cloudflare Web Analytics (cookieless), which
# Cloudflare injects at the edge when enabled for the zone.
cat > dist/_headers <<EOF
/*
  Strict-Transport-Security: max-age=31536000; includeSubDomains
  X-Content-Type-Options: nosniff
  X-Frame-Options: DENY
  Referrer-Policy: strict-origin-when-cross-origin
  Permissions-Policy: geolocation=(), microphone=(), camera=(), payment=()
  Content-Security-Policy: default-src 'self'; script-src 'self' https://static.cloudflareinsights.com; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; img-src 'self' data: $API_ORIGIN; connect-src 'self' $API_ORIGIN https://cloudflareinsights.com; frame-ancestors 'none'; base-uri 'self'; form-action 'self'; object-src 'none'
$ROBOTS_LINE

/assets/*
  Cache-Control: public, max-age=31536000, immutable

/img/*
  Cache-Control: public, max-age=86400
EOF
echo "→ dist/_headers written (indexing: $SITE_INDEXING)"

if [ "${1:-}" = "--build-only" ]; then
  echo "✓ built $(du -sh dist | cut -f1) in $WEB/dist (not deployed)"; exit 0
fi
# Credentials: the environment, else the local secure store (strict mode).
. "$ROOT/infra/scripts/lib/env-file.sh"
load_env_file "$HOME/.config/onetruedose/deploy.env" --strict
export CLOUDFLARE_API_TOKEN CLOUDFLARE_ACCOUNT_ID
: "${CLOUDFLARE_API_TOKEN:?set CLOUDFLARE_API_TOKEN (Pages:Edit)}"
: "${CLOUDFLARE_ACCOUNT_ID:?set CLOUDFLARE_ACCOUNT_ID}"
REV="$(git -C "$ROOT" rev-parse --short HEAD 2>/dev/null || echo manual)"
npx --yes wrangler@4 pages project create "$PROJECT" --production-branch main >/dev/null 2>&1 || true
npx --yes wrangler@4 pages deploy dist --project-name "$PROJECT" --branch main --commit-hash "$REV" --commit-dirty=true
echo "✓ frontend deployed ($REV)"

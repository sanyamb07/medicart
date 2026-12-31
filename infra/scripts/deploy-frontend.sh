#!/usr/bin/env bash
# Builds the storefront for onetruedose.com and deploys it to Cloudflare Pages.
#
#   infra/scripts/deploy-frontend.sh [--build-only]
#
# Publishes with your Cloudflare sign-in (once: npx wrangler@4 login). Set
# CLOUDFLARE_API_TOKEN (Account › Cloudflare Pages › Edit) to publish with a
# token instead, e.g. from CI. CLOUDFLARE_ACCOUNT_ID comes from the
# environment or ~/.config/onetruedose/deploy.env.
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

# LIMITED_ORDERING=true adds cart, guest checkout and the WhatsApp handoff for
# the products the API marks orderable (ORDERING_ALLOWED_SKUS). Left unset, it
# follows the live API, so a routine deploy can never disagree with it.
if [ -z "${LIMITED_ORDERING:-}" ]; then
  code="$(curl -s -o /dev/null -m 20 -w '%{http_code}' "$API_URL/api/v1/cart" || true)"
  case "$code" in
    200) LIMITED_ORDERING=true ;;
    403) LIMITED_ORDERING=false ;;
    *) echo "✗ cannot tell whether the API has ordering on (HTTP $code); set LIMITED_ORDERING"; exit 1 ;;
  esac
fi
# RX_ORDERING=true: prescription medicines can be ordered too. Left unset, it
# follows the live API. The licence shown in the footer comes from pharmacy.env.
if [ -z "${RX_ORDERING:-}" ]; then
  RX_ORDERING="$(curl -sf -m 20 "$API_URL/api/v1/products?orderable=true&rxOnly=true&pageSize=1&t=$(date +%s)" |
    python3 -c 'import json,sys; print("true" if json.load(sys.stdin)["meta"]["totalItems"] else "false")')"
fi
PH="$HOME/.config/onetruedose/pharmacy.env"
if [ "$RX_ORDERING" = true ] && [ -z "${VITE_PHARMACY_LICENCE:-}" ]; then
  ph() { sed -nE "s/^$1=(.*)$/\1/p" "$PH" | tail -1 | tr -d '"'; }
  VITE_PHARMACY_LICENCE="$(ph PHARMACY_LICENCE_NUMBERS)"; VITE_PHARMACIST="$(ph PHARMACIST_NAME) (Reg. no. $(ph PHARMACIST_REG_NO))"
  [ -n "$VITE_PHARMACY_LICENCE" ] || { echo "✗ licence details missing in $PH"; exit 1; }
fi
export VITE_PHARMACY_LICENCE="${VITE_PHARMACY_LICENCE:-}" VITE_PHARMACIST="${VITE_PHARMACIST:-}"
# MARKETPLACE=true (default): OneTrueDose connects buyers with licensed
# suppliers; with ordering off, every product is quoted (quote list → WhatsApp).
MARKETPLACE="${MARKETPLACE:-true}"
echo "→ marketplace: $MARKETPLACE, limited ordering: $LIMITED_ORDERING, prescription medicines: $RX_ORDERING"

REV="$(git -C "$ROOT" rev-parse --short HEAD 2>/dev/null || echo manual)"
cd "$WEB"
# SKIP_INSTALL=1 keeps node_modules as it is (npm ci deletes it, which breaks
# a dev server running from this folder).
[ "${SKIP_INSTALL:-0}" = 1 ] || npm ci --no-audit --no-fund
export VITE_API_BASE_URL="$API_URL" VITE_SITE_URL="$SITE_URL" VITE_CATALOGUE_ONLY=true VITE_LIMITED_ORDERING="$LIMITED_ORDERING" VITE_MARKETPLACE="$MARKETPLACE" VITE_RX_ORDERING="$RX_ORDERING" \
  VITE_BRAND_NAME=OneTrueDose VITE_REQUIRE_PUBLIC_API=true VITE_BUILD_REV="$REV"
# Home page design (apps/web/src/lib/homeVariant.ts): "counter" is Direction D,
# empty is the classic home. Set here, not only in a shell, because the nightly
# rebuild (.github/workflows/site-rebuild.yml) runs this script too: a value
# that lived only in someone's shell would be lost at the next 03:00 rebuild.
# To build the classic home: VITE_HOME_VARIANT= infra/scripts/deploy-frontend.sh
# 31 Dec 2026: the owner rolled the site back to 907636e (original wording);
# the classic home is the default again until a new design is approved.
export VITE_HOME_VARIANT="${VITE_HOME_VARIANT-}"
echo "→ home page: ${VITE_HOME_VARIANT:-classic}"
# The main photo of each page comes from the site's own address
# (apps/web/functions/files/products): one connection fewer before it starts.
export VITE_PHOTO_PROXY="${VITE_PHOTO_PROXY:-true}"
# Optional, from the environment (docs/SEO.md): VITE_GSC_VERIFICATION, VITE_GA4_ID.
export VITE_GSC_VERIFICATION="${VITE_GSC_VERIFICATION:-}" VITE_GA4_ID="${VITE_GA4_ID:-}"
ASSETS_DIR="assets/r$(date +%Y%m%d%H%M%S)"
export VITE_ASSETS_DIR="$ASSETS_DIR"
npm run build
# One HTML file per public page, sitemaps, 404 page and redirects. Reads the
# catalogue from the live API, so the API must be deployed first. Redeploy
# after catalogue changes: new products get their page then.
# Most of the time is spent waiting for the API across the ocean, not working:
# more workers than cores is fine, and the API easily serves 12 at once.
PRERENDER_WORKERS="${PRERENDER_WORKERS:-12}" npm run prerender

# Which commit this site was built from. The nightly GitHub rebuild
# (.github/workflows/site-rebuild.yml) reads it and refuses to publish over a
# site whose code isn't in master yet. "-dirty": built with uncommitted
# changes to the site or this script, which the nightly job also won't replace.
BUILD_COMMIT="$(git -C "$ROOT" rev-parse HEAD 2>/dev/null || echo unknown)"
[ -n "$(git -C "$ROOT" status --porcelain -- apps/web infra/scripts 2>/dev/null)" ] && BUILD_COMMIT="$BUILD_COMMIT-dirty"
echo "$BUILD_COMMIT" > dist/build-commit.txt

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
GA_SCRIPT="" GA_CONNECT=""
if [ -n "$VITE_GA4_ID" ]; then
  GA_SCRIPT=" https://www.googletagmanager.com"
  GA_CONNECT=" https://www.googletagmanager.com https://*.google-analytics.com https://*.analytics.google.com"
fi
cat > dist/_headers <<EOF
/*
  Strict-Transport-Security: max-age=31536000; includeSubDomains
  X-Content-Type-Options: nosniff
  X-Frame-Options: DENY
  Referrer-Policy: strict-origin-when-cross-origin
  Permissions-Policy: geolocation=(), microphone=(self), camera=(self), payment=()
  Content-Security-Policy: default-src 'self'; script-src 'self' https://static.cloudflareinsights.com$GA_SCRIPT; style-src 'self' 'unsafe-inline'; font-src 'self'; img-src 'self' data: blob: $API_ORIGIN; connect-src 'self' $API_ORIGIN https://cloudflareinsights.com$GA_CONNECT; frame-ancestors 'none'; base-uri 'self'; form-action 'self'; object-src 'none'
$ROBOTS_LINE

/assets/*
  Cache-Control: public, max-age=31536000, immutable

/fonts/*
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
# No token: publish with the browser sign-in (npx wrangler@4 login). A token
# that is set is used, unless USE_WRANGLER_LOGIN=1.
if [ "${USE_WRANGLER_LOGIN:-0}" = 1 ] || [ -z "${CLOUDFLARE_API_TOKEN:-}" ]; then
  unset CLOUDFLARE_API_TOKEN
  npx --yes wrangler@4 whoami 2>/dev/null | grep -q "associated with" || { echo "✗ not signed in to Cloudflare: run npx wrangler@4 login, or set CLOUDFLARE_API_TOKEN"; exit 1; }
fi
: "${CLOUDFLARE_ACCOUNT_ID:?set CLOUDFLARE_ACCOUNT_ID}"
npx --yes wrangler@4 pages project create "$PROJECT" --production-branch main >/dev/null 2>&1 || true
# Two steps. While a release rolls out, a visitor can get a new page and ask
# for its scripts from a location that does not have them yet; Cloudflare then
# keeps the wrong answer for up to a year (this broke the site on 2026-12-21).
# So the new files go up first, next to the pages that are live now.
LAST="$HOME/.cache/onetruedose/last-dist"
if [ -f "$LAST/index.html" ]; then
  mkdir -p "$LAST/$ASSETS_DIR"; cp -a "dist/$ASSETS_DIR/." "$LAST/$ASSETS_DIR/"
  mkdir -p "$LAST/fonts"; cp -a dist/fonts/. "$LAST/fonts/"
  npx --yes wrangler@4 pages deploy "$LAST" --project-name "$PROJECT" --branch main --commit-hash "$REV-files" --commit-dirty=true
  sleep 60
else
  echo "! no copy of the live site in $LAST: publishing in one step"
fi
npx --yes wrangler@4 pages deploy dist --project-name "$PROJECT" --branch main --commit-hash "$REV" --commit-dirty=true
mkdir -p "$LAST"; rsync -a --delete dist/ "$LAST/"
# Check the live entry files the way a browser asks for them (compressed,
# with an Origin header: Cloudflare keeps a separate copy for those).
# Wait first: asking during the rollout is what can make the edge cache
# index.html under a script's name.
sleep 60
bad=0
for a in $(grep -oE '/assets/[A-Za-z0-9_./-]+\.(js|css)' dist/index.html | sort -u); do
  ct="$(curl -s -o /dev/null -m 20 -H 'Accept-Encoding: gzip, deflate, br' -H "Origin: $SITE_URL" -w '%{content_type}' "$SITE_URL$a")"
  case "$ct" in *html*|"") echo "✗ $SITE_URL$a is served as '$ct'"; bad=1 ;; esac
done
# Search engines need the page text, the sitemap and real 404s.
grep -q 'rel="canonical"' <(curl -s -m 20 "$SITE_URL/products") || { echo "✗ $SITE_URL/products has no prerendered content"; bad=1; }
grep -q '<sitemapindex' <(curl -s -m 20 "$SITE_URL/sitemap.xml") || { echo "✗ $SITE_URL/sitemap.xml is not the sitemap"; bad=1; }
[ "$(curl -s -o /dev/null -m 20 -w '%{http_code}' "$SITE_URL/no-such-page-$REV")" = 404 ] || { echo "✗ unknown pages do not answer 404"; bad=1; }
[ "$bad" = 0 ] || { echo "✗ live checks failed (see above). For a broken entry file: purge it in Cloudflare (Caching › Purge) and redeploy"; exit 1; }
echo "✓ frontend deployed ($REV)"

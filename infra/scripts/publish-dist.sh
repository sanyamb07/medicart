#!/usr/bin/env bash
# Publishes an already built and checked site (apps/web/dist from
# `deploy-frontend.sh --build-only`) to Cloudflare Pages. Used by the nightly
# workflow so nothing is published until infra/seo/audit.mjs has passed.
#
#   infra/scripts/publish-dist.sh path/to/dist
#
# Same two-step rollout and live checks as deploy-frontend.sh (keep the two in
# step): the new files go up next to the live pages first, then the pages.
# Needs CLOUDFLARE_API_TOKEN and CLOUDFLARE_ACCOUNT_ID. Uses a copy of the
# last published site in $LAST (default ~/.cache/onetruedose/last-dist).
# Undo: Cloudflare dashboard → Workers & Pages → onetruedose → Deployments →
# the previous deployment → Rollback (instant), or redeploy that commit.
set -euo pipefail
DIST="$(cd "${1:?usage: publish-dist.sh path/to/dist}" && pwd)"
SITE_URL="${SITE_URL:-https://onetruedose.com}"
PROJECT="${PAGES_PROJECT:-onetruedose}"
LAST="${LAST:-$HOME/.cache/onetruedose/last-dist}"
: "${CLOUDFLARE_API_TOKEN:?set CLOUDFLARE_API_TOKEN}" "${CLOUDFLARE_ACCOUNT_ID:?set CLOUDFLARE_ACCOUNT_ID}"

COMMIT="$(cat "$DIST/build-commit.txt")"
[[ "$COMMIT" =~ ^[0-9a-f]{40}$ ]] || { echo "✗ $DIST/build-commit.txt is '$COMMIT': refusing to publish an unstamped build"; exit 1; }
REV="${COMMIT:0:7}"
ASSETS_DIR="$(grep -oE '/assets/r[0-9]+/' "$DIST/index.html" | head -1 | tr -d '/' | sed 's#^assets#assets/#')"
[ -d "$DIST/$ASSETS_DIR" ] || { echo "✗ cannot find the assets folder named in index.html"; exit 1; }
# Wrangler takes the Pages Functions (apps/web/functions: product photos from
# the site's own address) from the folder it runs in.
cd "$DIST/.."
[ -d functions ] || { echo "✗ no functions folder next to $DIST"; exit 1; }

if [ -f "$LAST/index.html" ]; then
  mkdir -p "$LAST/$ASSETS_DIR"; cp -a "$DIST/$ASSETS_DIR/." "$LAST/$ASSETS_DIR/"
  mkdir -p "$LAST/fonts"; cp -a "$DIST/fonts/." "$LAST/fonts/"
  npx --yes wrangler@4 pages deploy "$LAST" --project-name "$PROJECT" --branch main --commit-hash "$REV-files" --commit-dirty=true
  sleep 60
else
  echo "! no copy of the live site in $LAST: publishing in one step"
fi
npx --yes wrangler@4 pages deploy "$DIST" --project-name "$PROJECT" --branch main --commit-hash "$REV" --commit-dirty=true
mkdir -p "$LAST"; rsync -a --delete "$DIST/" "$LAST/"

sleep 60
bad=0
for a in $(grep -oE '/assets/[A-Za-z0-9_./-]+\.(js|css)' "$DIST/index.html" | sort -u); do
  ct="$(curl -s -o /dev/null -m 20 -H 'Accept-Encoding: gzip, deflate, br' -H "Origin: $SITE_URL" -w '%{content_type}' "$SITE_URL$a")"
  case "$ct" in *html*|"") echo "✗ $SITE_URL$a is served as '$ct'"; bad=1 ;; esac
done
grep -q 'rel="canonical"' <(curl -s -m 20 "$SITE_URL/products") || { echo "✗ $SITE_URL/products has no prerendered content"; bad=1; }
grep -q '<sitemapindex' <(curl -s -m 20 "$SITE_URL/sitemap.xml") || { echo "✗ $SITE_URL/sitemap.xml is not the sitemap"; bad=1; }
[ "$(curl -s -o /dev/null -m 20 -w '%{http_code}' "$SITE_URL/no-such-page-$REV")" = 404 ] || { echo "✗ unknown pages do not answer 404"; bad=1; }
[ "$(curl -s -m 20 "$SITE_URL/build-commit.txt?cb=$RANDOM")" = "$COMMIT" ] || { echo "✗ live build-commit.txt is not $COMMIT"; bad=1; }
[ "$bad" = 0 ] || { echo "✗ live checks failed (see above). Roll back in Cloudflare (Deployments → previous → Rollback) if the site is broken"; exit 1; }
echo "✓ published $REV"

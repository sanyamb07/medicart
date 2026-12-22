# SEO

Background: [audit](SEO_AUDIT.md), [implementation report](SEO_IMPLEMENTATION_REPORT.md).

## How it works

`npm run build` makes the app. `npm run prerender` then runs the same React app once per public page and writes real HTML files, so crawlers, link previews and visitors all get the content without waiting for JavaScript. The browser takes over that HTML when the script loads.

| Part | Where |
|---|---|
| Titles, descriptions, intros, breadcrumbs, photo alt text | `apps/web/src/lib/seoText.ts` |
| Head tags and structured data | `apps/web/src/lib/seo.ts` |
| Page addresses | `apps/web/src/lib/paths.ts` |
| Building the pages, 404 page, redirects | `apps/web/scripts/prerender.mjs`, `src/entry-server.tsx` |
| Which products may be indexed | database view `seo_products` (migration 22) |
| Sitemaps and the URL list | `services/api/internal/seo/sitemap.go` |
| Checking the result against the database | `apps/web/scripts/seo-check.mjs` (`npm run seo:check`) |

**New products get their static page at the next frontend deploy.** Until then their address opens for visitors but answers 404 to search engines. Redeploy after catalogue changes.

## Which products are indexed

| `index_status` | Meaning | Result |
|---|---|---|
| `index` | Normal listing | Indexed, in the sitemap |
| `duplicate` | Same product listed twice | Canonical link to the first one |
| `controlled` | Controlled substance | `noindex` |
| `unit_check` | Strength in mg that is almost certainly micrograms | `noindex` until the strength is corrected, then automatic |
| `demo` | Test or seed listing | `noindex` |

Carts, accounts, orders, quotes, searches, filters and staff pages are always `noindex`.

## Structured data

- Home: Organization and WebSite. Every catalogue page: BreadcrumbList.
- Medicines use schema.org `Drug` (a kind of Product) **without** price or offer. `Product` with an `Offer` is used only for non-prescription items that can really be ordered here.
- Never add ratings, reviews, GTINs or discounts that are not in the database. `seo:check` fails if they appear.

A quotes-only site has no prices, so Google will not show product price snippets. That is expected.

## Indexing switch

Indexing is on since 21 December 2026. Every deploy must keep it on: `SITE_INDEXING=index infra/scripts/deploy-frontend.sh`. Without the setting the script marks the whole site `noindex`.

## Google Search Console

Nothing has been registered or submitted. To set it up:

1. Open <https://search.google.com/search-console>, add a **Domain** property for `onetruedose.com`, and add the TXT record Google shows to the domain's DNS in Cloudflare. (Alternative: a URL-prefix property with the HTML tag; put only the tag's `content` value in `VITE_GSC_VERIFICATION` when deploying.)
2. Check that `curl -sI https://onetruedose.com/products` does not show `X-Robots-Tag`.
3. Sitemaps → submit `https://onetruedose.com/sitemap.xml`. It links to all the others.
4. URL Inspection → "Test live URL" for the home page, one category and three products. Request indexing for those.
5. Weekly for the first two months, look at Pages (why pages are not indexed), Core Web Vitals, and Performance.

"Excluded by noindex", "Alternate page with proper canonical tag" and "Page with redirect" are expected for the pages described above. "Crawled – currently not indexed" for many products means Google finds them too alike: add confirmed companies, real photos and descriptions.

## Google Analytics 4 (optional)

Off unless `VITE_GA4_ID=G-…` is set when deploying; the script then also opens the content security policy for it. It follows the site's analytics consent and sends only the path of public pages. In GA4, turn **Enhanced measurement off**, or it collects search words by itself. Update the privacy page before enabling it.

## Google Merchant Center

Do not submit the catalogue. Prescription medicines need Google's certification and are restricted by country, and products without a price cannot be listed. If non-prescription ordering is enabled later, only products with a real price, real stock and a real photo qualify.

## Not done

- **Per-market addresses** (`/in/…`, `/uk/…`): one live market, so none are needed yet.
- **Rules per country** for showing prescription medicines must be reviewed before a second market opens.
- **Pages per composition** (all brands of one generic). Probably the most useful next step, after spelling variants are cleaned up.

## Nightly rebuild (new products reach search automatically)

`.github/workflows/site-rebuild.yml` rebuilds and publishes the site every
night at 03:00 IST, with indexing on, but only when the catalogue (the API's
sitemaps: products, last changes, photos, categories, manufacturers) or the
live code changed since the last published build. It rebuilds the commit the
live site was built from (`/build-commit.txt`, written by `deploy-frontend.sh`),
never newer code on `master`: releasing code stays a deliberate deploy. It stops
with an error, publishing nothing, if the live site's commit isn't on `master`. It can also be run by
hand from GitHub: Actions → Nightly site rebuild → Run workflow.

One-time setup, in GitHub → the repository → Settings → Secrets and variables
→ Actions → New repository secret:

1. `CLOUDFLARE_API_TOKEN`: in Cloudflare, My Profile → API Tokens → Create
   Token → Custom token, permission **Account › Cloudflare Pages › Edit**,
   account resources: the OneTrueDose account. Copy the token once.
2. `CLOUDFLARE_ACCOUNT_ID`: Cloudflare dashboard → Workers & Pages → the
   Account ID on the right.

Until both exist the workflow stops at its first step and publishes nothing.
The push-triggered `deploy.yml` no longer deploys the site: its default would
have published with `noindex`.

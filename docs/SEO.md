# SEO

## What exists

- **Per-page metadata** (`apps/web/src/lib/seo.ts`): title, description, canonical URL, `hreflang` alternates (one per LIVE market locale, plus `x-default`) and Open Graph tags.
- **Indexing rules:**
  - Internal search and filter pages are `noindex, follow`.
  - Cart, checkout, account, order tracking, wishlist and prescription upload are `noindex, nofollow`.
- **Structured data:**
  - Organization and WebSite (with a site-search action) on the home page.
  - Product and BreadcrumbList on product pages. Price and currency come from the storefront's market, and availability from live stock.
  - No reviews or ratings markup: the app doesn't collect reviews.
- **`/sitemap.xml`** (API) is generated from `storefront_listings`, so it lists only products that can actually be sold, plus the categories that contain them. It is served by the API at `https://api.onetruedose.com/sitemap.xml` and referenced from `robots.txt`.
- **`robots.txt`** disallows private and transactional paths.
- **Settings:** `VITE_SITE_URL` (frontend) and `PUBLIC_SITE_URL` (API) set the canonical origin.

## Not done yet

1. **Pre-rendering.** The storefront is a client-rendered SPA. Google renders JavaScript, but other crawlers and link previews only see `index.html`. Pre-rendering the public catalogue at build time, or rendering it from the API, is the next SEO step.
2. **Per-market URL paths** (`/in/…`, `/uk/…`). There is one live market, so URLs stay unprefixed. `hreflang` already takes a locale list, so prefixed paths can be added when a second market opens.
3. **Prescription-medicine advertising rules.** Some countries restrict promoting prescription-only medicines to consumers (for example the UK and Australia). Product pages and sitemap inclusion for Rx products must be reviewed per market before that market opens.

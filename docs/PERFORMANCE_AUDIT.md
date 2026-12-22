# Performance audit

Work of 21–22 December 2026. Earlier notes: `PERFORMANCE_OPTIMIZATION.md`. Search engine work: `SEO.md`.

Targets: LCP ≤ 2.5 s, INP ≤ 200 ms, CLS ≤ 0.1.

## 1. Baseline (live site, before)

Lighthouse, mobile, simulated slow 4G, median of 3–4 runs from one laptop:

| Page | Score | FCP | LCP | TBT | CLS | Requests |
|---|---|---|---|---|---|---|
| Home | 89 | 2.8 s | 2.8 s | 125 ms | 0.001 | 48 |
| Products | 80 | 2.4 s | 4.6 s | 63 ms | 0.002 | 28 |
| Category | 84 | 3.4 s | 3.4 s | 62 ms | 0.002 | 29 |
| Product | 83 | 2.5 s | 3.6 s | 32 ms | 0.001 | 22 |

Some of these runs overlapped with other work on the laptop, so treat them as approximate. The like-for-like comparison is in section 4.

## 2. What was slow, and what changed

| Found | Change |
|---|---|
| The Google Fonts stylesheet blocked the first paint; fonts came from two extra domains | Two trimmed font files (56 KB) served from `/fonts/`, loaded after the first paint; the fallback fonts have the same widths |
| The home page asked for the same data again right after loading, including 14 single-product requests | Prerendered data counts as fresh while the page loads and is refreshed once the browser is idle; `GET /products?slugs=` fetches a list in one request |
| Every visit asked "who is logged in" and got a 401, though this mode has no customer accounts | Not asked in catalogue-only mode |
| Phones could be told to fetch the 1200 px photo for a small card | Accurate `sizes` per use; only the first photos get high priority |
| All browse pages were in one script | One chunk per page, asked for at the end of the HTML; the others are fetched when idle |
| Typing in search left old requests running | They are cancelled |
| Phones took the 1200 px file for the main product photo (63 KB for a typical pack) | An 800 px copy (33 KB) that the API makes from the display photo on first request and keeps next to it; the display photo is served if that fails. All 1,066 existing photos have one. No database change |
| Listing query read every wide row, then counted again | One pass: pick the page's rows with the total, then read only those |
| Search could not use its indexes because of `coalesce()` in the condition | Condition rewritten; the existing trigram and full-text indexes are used |
| The same public answers were computed for every request | 30-second in-memory cache (32 MB limit), one computation at a time, ETag and 304 |
| Listing answers carried long texts the cards never show | Left out of lists |

Also fixed: sideways scrolling on 320 px phones, button names for screen readers, contrast of the WhatsApp button (a darker green), heading order, and four advisories in build tools (none shipped to visitors).

No migration, no new index, no change to URLs, prices or product data.

## 3. API, before and after

Local copy of the catalogue, database limited to 2 CPUs:

| | Before | After |
|---|---|---|
| Search, not cached, one at a time (p50) | 71 ms | 3 ms |
| Listing, not cached, one at a time (p50) | 53 ms | 17 ms |
| Product page, not cached | 1 ms | 1 ms |
| Search, not cached, 10 at once | 18 req/s | 104–139 req/s |
| Listing, not cached, 10 at once | 23 req/s | 60–63 req/s |
| Listing, repeated, 10 at once | 35 req/s | about 29,900 req/s |
| Listing answer, 24 products | 46.0 KB | 16.5 KB |

187 requests were sent to the old and new versions; the answers were the same, apart from the texts left out of lists. The "repeated" figure is the in-memory cache on a laptop, not what the public can reach through the tunnel.

## 4. Pages, before and after

Live site, mobile Lighthouse, median of 3 (before: 3–4 runs):

| Page | Score | FCP | LCP | TBT |
|---|---|---|---|---|
| Home | 89 → 96 | 2.8 → 2.1 s | 2.8 → 2.1 s | 125 → 72 ms |
| Products | 80 → 98 | 2.4 → 1.8 s | 4.6 → 2.2 s | 63 → 28 ms |
| Category | 84 → 90 | 3.4 → 2.9 s | 3.4 → **2.9 s** | 62 → 20 ms |
| Product | 83 → 89 | 2.5 → 2.0 s | 3.6 → **3.7 s** | 32 → 22 ms |

After the 800 px photos (1c20228), median of 3: Category 99, LCP **1.7 s**; Product 90, LCP **3.4 s** (photo 34 KB instead of 63 KB). Lighthouse shows the product photo starting 1.4–1.7 s into the load: it waits for the page and then for a connection to api.onetruedose.com, a separate address. Chrome with real throttling shows the same page's main photo at 0.9 s, so the simulation is pessimistic here, but serving photos from the site's own address would remove that wait.

Main photo from onetruedose.com (764863e; `apps/web/functions/files/products`, one or two requests per page view, falls back to the API): with real throttling the photo shows at 1.49 s instead of 1.64 s on a product page and 0.74 s instead of 1.27 s on a listing. Lighthouse's simulation scores it worse (product LCP 4.1 s, listing 3.3 s), because it gives the photo's old separate connection its own bandwidth while real phones share one; the observed LCP in those same runs was 0.7–0.9 s. Kept, because Google ranks on real visitors. To undo: remove the function and set VITE_PHOTO_PROXY=false.

Builds: the prerender uses 12 workers (it mostly waits for the API), 4 min 10 s instead of 12 min 40 s.

Accessibility, best practices and SEO are 100 on all four. CLS is at most 0.002. Bold: still over the 2.5 s target.

Live site, Chrome with a slow phone's network and processor (150 ms, 1.6 Mbit/s, 4x slower CPU), median of 5, minutes before and after the release:

| Page | FCP | LCP | Interactive |
|---|---|---|---|
| Home | 1.15 → 0.81 s | 1.15 → 0.81 s | 3.88 → 3.95 s |
| Products | 0.97 → 0.65 s | 1.13 → 1.23 s | 2.95 → 2.86 s |
| Category | 0.98 → 0.69 s | 0.98 → 0.69 s | 2.89 → 2.88 s |
| Product | 1.01 → 0.59 s | 1.03 → 0.91 s | 2.30 → 2.34 s |

A first version preloaded the fonts and page scripts. That delayed the first paint by 0.3 s on a slow connection, so it was changed before release. Do not add those preloads back without measuring with real throttling: Lighthouse's simulation did not show it.

INP needs real visitors and cannot be measured in a lab. TBT is the lab stand-in.

## 5. Security

- `govulncheck`: nothing found. `npm audit`: 4 advisories in build tools before, 0 after.
- The content security policy no longer allows the two Google Fonts domains.
- Rate limits, CORS (named origins only), HSTS and the other headers were reviewed and left as they are.
- The response cache holds only public catalogue answers. Errors, accounts, orders and enquiries are never cached.

## 6. Not done, and why

- **Redis:** one API process on one server. The in-memory cache does the job without another service to run.
- **New indexes:** the existing ones were enough once the queries could use them.
- **AVIF, paid Cloudflare features:** no measured need.

## 7. Deploying

1. API first: `infra/scripts/deploy-api.sh deploy@<server>`. It reads the stack name from the server's `.env`, backs up the database, replaces only the API and rolls back if it is not healthy.
2. Then the site: `SITE_INDEXING=index infra/scripts/deploy-frontend.sh`. The new pages use `?slugs=`, so the order matters.
3. Undo: `infra/scripts/rollback-api.sh` for the API; Cloudflare Pages → Deployments → Rollback for the site. Roll the site back first.

`npm run seo:check` and `npx playwright test performance enquiry seo` cover the behaviour above. Released on 22 December 2026 as `bbe904c`.

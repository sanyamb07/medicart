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
| The Google Fonts stylesheet blocked the first paint; fonts came from two extra domains | Two trimmed font files (56 KB) served from `/fonts/`, preloaded |
| The home page asked for the same data again right after loading, including 14 single-product requests | Prerendered data counts as fresh while the page loads and is refreshed once the browser is idle; `GET /products?slugs=` fetches a list in one request |
| Every visit asked "who is logged in" and got a 401, though this mode has no customer accounts | Not asked in catalogue-only mode |
| Phones could be told to fetch the 1200 px photo for a small card | Accurate `sizes` per use; only the first photos get high priority |
| All browse pages were in one script | One chunk per page, preloaded by the page that needs it; the others are fetched when idle |
| Typing in search left old requests running | They are cancelled |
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

<!-- RESULTS -->

INP needs real visitors and cannot be measured in a lab. TBT is the lab stand-in.

## 5. Security

- `govulncheck`: nothing found. `npm audit`: 4 advisories in build tools before, 0 after.
- The content security policy no longer allows the two Google Fonts domains.
- Rate limits, CORS (named origins only), HSTS and the other headers were reviewed and left as they are.
- The response cache holds only public catalogue answers. Errors, accounts, orders and enquiries are never cached.

## 6. Not done, and why

- **Redis:** one API process on one server. The in-memory cache does the job without another service to run.
- **New indexes:** the existing ones were enough once the queries could use them.
- **800 px photos:** a 3x phone takes the 1200 px original for the main product photo, which keeps packs readable. A middle size would save data but means processing every photo again.
- **AVIF, paid Cloudflare features:** no measured need.

## 7. Deploying

1. API first: `infra/scripts/deploy-api.sh deploy@<server>`. It reads the stack name from the server's `.env`, backs up the database, replaces only the API and rolls back if it is not healthy.
2. Then the site: `SITE_INDEXING=index infra/scripts/deploy-frontend.sh`. The new pages use `?slugs=`, so the order matters.
3. Undo: `infra/scripts/rollback-api.sh` for the API; Cloudflare Pages → Deployments → Rollback for the site. Roll the site back first.

`npm run seo:check` and `npx playwright test performance enquiry seo` cover the behaviour above.

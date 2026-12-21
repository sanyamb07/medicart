# Performance Optimisation

The goal is a fast site in the US, UK and Australia from one inexpensive origin. Static files come from Cloudflare's edge anyway. The real work is keeping **dynamic API calls** off the long origin round trip.

## Done

| Area | Change | Effect (measured locally, 22 Nov 2026) |
|---|---|---|
| Edge caching of catalogue JSON | `httpx.PublicCache`: successful anonymous catalogue reads get `public, max-age=60, s-maxage=300, stale-while-revalidate=600`; everything else `no-store`; errors are never cached | Repeat views of a listing or product are served from the nearest edge instead of crossing to the origin (≈150–300 ms saved per request on a distant edge) |
| Cache safety | One allowed origin → CORS headers on every response; storefront slug in the URL (`?b=`) | Cached copies are valid for every browser and can't mix storefronts (unit-tested) |
| No CORS preflights | Catalogue GETs send no custom headers and no JSON content type | Avoids an extra uncacheable OPTIONS round trip to the origin per new URL |
| Images | Already WebP with a 400 px card variant (`srcset`); lazy-loaded; `public, max-age=604800, immutable`; HEAD supported | Edge-cached for a week; card images ~10–30 KB |
| Compression | Caddy `encode zstd gzip`; Cloudflare compresses at the edge | 24-product page: 42.8 KB → 6.5 KB (−85%) |
| Code splitting | Cart, Compare, Privacy and Enquiry are lazy; React and React Query vendor chunks are separate | Main chunk 486 KB → 334 KB (102 KB gzip); vendor chunks stay cached across deploys |
| Long-lived asset caching | `_headers`: `/assets/*` immutable for 1 year (hashed names) | Repeat visits download no JavaScript or CSS |
| Connection warm-up | `<link rel="preconnect">` to the API in `index.html` | The TLS handshake overlaps the JS download |
| PostgreSQL | Tuned for a small host (`shared_buffers=256MB`, `random_page_cost=1.1`, …); slow queries over 500 ms logged | 58 MB database fully in memory |
| Prerendered pages | Public pages are static HTML with their data included (`docs/SEO.md`); fallback fonts are scaled to the web fonts' widths | Timings in `docs/SEO_IMPLEMENTATION_REPORT.md` |
| API | Gin + pgx pool (10 connections); FEFO and catalogue queries were already indexed (existing migrations) | Local timings: list 54 ms, search 82–95 ms, product 35 ms, categories 20 ms, storefront/markets <2 ms |

## Not done (deliberately)

- **Redis:** catalogue reads are absorbed by the edge cache; there's no measured need.
- **Cloudflare Polish / Pro / Argo:** paid. Images are already optimised WebP.
- **Self-hosted fonts:** Google Fonts loads with `display=swap` and preconnect. Self-hosting would remove two third-party origins. This is a small, optional follow-up.

## To measure after go-live

These need the public URL, so there are **no numbers yet**:

- PageSpeed Insights (mobile and desktop) for `/`, `/products`, a product page.
- API timings from the US, UK and AU, for example with `curl -w '%{time_connect} %{time_starttransfer}'` from cloud shells in each region, or a free multi-location checker. Record `cf-cache-status` (HIT/MISS) alongside each timing.

Targets: LCP < 2.5 s, INP < 200 ms, CLS < 0.1, lightweight API < 300 ms (edge HIT should be well under 100 ms).

# SEO implementation report

21 December 2026. Starting point: [SEO_AUDIT.md](SEO_AUDIT.md). How it works and Search Console setup: [SEO.md](SEO.md).

**Status: live on onetruedose.com since 21 December 2026, with indexing on.** Checked on the live site that evening:

- The product sitemap lists exactly the 3,014 products marked for search.
- All 213 products held out or repeated, and 60 sampled others, have the right search setting and full page content.
- Unknown addresses answer 404; cart, quote and staff pages are `noindex`.

`deploy-frontend.sh` still defaults to `noindex`. **Deploy with `SITE_INDEXING=index`, or the whole site drops out of search.** The counts below are from the local catalogue before release; the live one lists 3,227 products.

## Coverage

| | Count |
|---|---|
| Products in the database | 3,312 |
| Products listed on the storefront, all checked, each with its own page | 3,230 |
| Indexable products | 3,015 |
| Held out: controlled substances | 129 |
| Held out: strength unit looks wrong | 62 |
| Held out: test or seed listings | 12 |
| Repeats that point to the first listing | 12 |
| Category pages | 7 |
| Manufacturer pages (companies with at least three listings) | 13 of 24 |
| Pages built / addresses in the sitemaps | 3,439 / 3,039 |

Manufacturer pages: Healing Pharma India (249), Knoll Healthcare (41), HAB Pharmaceuticals (39), American Remedies Healthcare (21), Cipla (13), GlaxoSmithKline Pharmaceuticals (8), Torrent Pharmaceuticals (7), Alkem Laboratories (6), Sun Pharmaceutical Industries (5), Abbott Healthcare (5), Ipca Laboratories (3), Abbott India (3), Sunrise Remedies (3).

## Missing information on the 3,015 indexable products

| Missing | Products |
|---|---|
| Confirmed manufacturer | 2,616 |
| Real photo | 2,622 |
| Pack size | 2,609 |
| Storage information | 2,382 |
| Category | 2,016 |
| Strength | 935 |
| Description | 40 |
| Composition | 26 |

Pages leave these out; nothing was invented to fill them. No product data was changed.

## What changed

- **Rendering:** every public page is a finished HTML file. Product pages have about 1,380 words in the HTML (lowest 432); before, none.
- **Per page:** unique title and description, one H1, canonical, Open Graph and Twitter tags, breadcrumbs, structured data.
- **Addresses:** `/category/…`, `/manufacturer/…`, `/manufacturers`, numbered pages. Product addresses are unchanged. Old category links redirect in the browser; renamed products redirect with 301.
- **Status codes:** unknown addresses answer 404.
- **Sitemaps:** an index with pages, categories, manufacturers and products (with photos), on the main domain. robots.txt points to it.
- **Links:** paginated lists use links, related products rotate, and every indexable product can be reached from the home page (median 4 clicks, at most 15).
- **Images:** size and alt text everywhere; the main photo loads first, the rest lazily.
- **Database:** migration 22 adds a slug-history table and trigger, two views and one function.
- **Tests:** `npm run seo:check` compares every built page with the database and runs in CI.
- **Resilience:** a product page stays visible if the API fails during its background refresh.

## Tests

| Check | Result |
|---|---|
| SEO check, all 3,439 pages against PostgreSQL | 25 of 25 pass |
| Same check on a freshly seeded database, as in CI | passes |
| Deliberately broken copies (duplicate titles, fake rating, broken link and others) | all caught |
| Go tests, vet, formatting | 17 packages pass |
| TypeScript, ESLint | clean; 9 warnings that were there before |
| Cloudflare's local Pages runtime: redirects, 404, private pages | as intended |
| Browser: 15 addresses on phone and desktop, new and returning visitor | no script errors |
| Playwright `storefront` and `seo` suites | 21 pass, 3 fail (see below) |

The three failures are two tests: "home renders with rupee prices" (phone and desktop) and "add to cart" (desktop). Both also fail on desktop with the code from before this work, against the same local database. The other suites (admin, orders, payments) were not run.

## Speed

Local lab test: slow connection (150 ms delay, 1.6 Mbit/s), processor slowed four times. Median of 5 runs before and 3 after. "Before" is the new app served the old way, as an empty shell. These are not field data.

| Page | Main content shown (LCP), before → after | Layout shift (CLS), before → after |
|---|---|---|
| Home, phone | 1.6 s → 1.2 s | 0.06 → 0 |
| Home, desktop | 1.7 s → 1.2 s | 0.41 → 0.00 |
| Category, phone | 2.2 s → **3.3 s** | 0.17 → 0 |
| Category, desktop | 2.7 s → 1.1 s | 0.12 → 0.00 |
| Product, phone | 3.0 s → 1.1 s | 0.06 → 0 |
| Product, desktop | 2.8 s → 1.6 s | 0.04 → 0.00 |

The category page on phones scores worse although its text appears sooner (first paint 1.6 s → 1.1 s): the intro is measured again when the web font arrives. Hosting the fonts on our own domain should fix it.

## Remaining, by owner

1. **Legal review** of the public prescription-medicine pages, which are now open to search engines.
2. **Pharmacist:** check the 62 strengths below. Since 2026-12-22 these products are hidden from customers (`is_active = FALSE`; SKUs in `docs/hidden-strength-skus.txt`) and their old addresses redirect to `/products` (`apps/web/scripts/withdrawn-products.txt`). After confirmation: correct name and strength, set the product active, remove its line from the redirect list, and redeploy the site.
3. **Pharmacist:** decide how the 53 veterinary products should be labelled.
4. **Catalogue:** confirm manufacturers, categories and photos; unify composition spellings.
5. **Engineering, optional:** self-hosted fonts, composition pages, a scheduled rebuild after catalogue changes. In ordering mode the page shows USD while structured data says INR; fix before ordering is switched on.

## Deployment

Production moved to a VPS on 21 December 2026.

1. `backup-db.sh` and `server-setup.sh` in this repository now match the server's.
2. The server runs compose project `otdprod`, but `deploy-api.sh` passes no project name and waits for a container called `medicart-api`. Fix that before using the script on this server.
3. Back up the database, then deploy the API. It applies new migrations when it starts.
4. Deploy the site with `SITE_INDEXING=index infra/scripts/deploy-frontend.sh`. Repeat after catalogue changes.

Rollback: redeploy the previous version in Cloudflare Pages, and use `rollback-api.sh` for the API. Migration 22 can stay.

## Strengths to check

All are stored in mg. Most are probably micrograms; confirm each against the pack. A corrected product becomes indexable by itself at the next frontend deploy.

| SKU | Name | Composition |
|---|---|---|
| IMP-0359 | BUDECORT 200MG INHALER | Budesonide |
| IMP-0365 | BUDENOL F 400MG INHALER | Budesonide |
| IMP-0612 | COBAFAST 2500MG INJ 1ML | Methylcobalamin |
| IMP-0675 | CYNOPIC FORTE 500MG INJ 30ML | Cyanocobalamine |
| IMP-0679 | CYTOHEAL 200MG | Misoprostol |
| IMP-0872 | ELTROXIN 100MG | Thyroxine |
| IMP-0922 | EUTHYROX 100MG | Levothyroxine Sodium |
| IMP-0924 | EUTHYROX 25MG | Levothyroxine Sodium |
| IMP-0926 | EUTHYROX 75MG | Levothyroxine Sodium |
| IMP-0927 | EUTHYROX 88MG | Levothyroxine Sodium |
| IMP-1103 | FORACORT 100MG INHR 120MD | Budesonide + Formoterol |
| IMP-1104 | FORACORT 200MG INHR 120MD | Budesonide + Formoterol |
| IMP-1105 | FORACORT 400MG INHALER 120MD | Budesonide + Formoterol |
| IMP-1107 | FORMONIDE 200MG INHALER | Budesonide + Formoterol |
| IMP-1227 | HEALTROXIN 100MG | Thyroxine |
| IMP-1228 | HEALTROXIN 12.5MG | Thyroxine |
| IMP-1229 | HEALTROXIN 25MG | Thyroxine |
| IMP-1230 | HEALTROXIN 50MG | Thyroxine |
| IMP-1231 | HEALTROXIN 75MG | Thyroxine |
| IMP-1523 | LETHYROX 100MG | Levothyroxine Sodium |
| IMP-1524 | LETHYROX 125MG | Levothyroxine Sodium |
| IMP-1525 | LETHYROX 150MG | Levothyroxine Sodium |
| IMP-1526 | LETHYROX 25MG | Levothyroxine Sodium |
| IMP-1527 | LETHYROX 25MG | Levothyroxine Sodium |
| IMP-1528 | LETHYROX 50MG | Levothyroxine Sodium |
| IMP-1529 | LETHYROX 75MG | Levothyroxine Sodium |
| IMP-1530 | LETHYROX 88MG | Levothyroxine Sodium |
| IMP-1531 | LETHYROX-125MG | Levothyroxine Sodium |
| IMP-1561 | LINORMA T3 20MG | Liothyronine Sodium |
| IMP-1677 | MECOEDGE 2500MG INJ 1ML | Methylcobalamin |
| IMP-1841 | MONORIN 150MG | Levonorgestrel |
| IMP-2450 | SEROFLO 125MG INHALER | Fluticasone+ Salmeterol |
| IMP-2451 | SEROFLO 250MG CIPHALER | Fluticasone+ Salmeterol |
| IMP-2452 | SEROFLO 250MG INHALER | Fluticasone+ Salmeterol |
| IMP-2477 | SHYTOMEL DUO 47MG | Levothyroxine & Liothyronine |
| IMP-2478 | SHYTOMEL DUO 70MG | Levothyroxine 57 & Liothyronine 13.50 |
| IMP-2650 | SYMBICORT TURBUHALER 160MG | Budesonide+ Formoterol |
| IMP-2651 | SYMBICORT TURBUHALER 320MG | Budesonide+ Formoterol |
| IMP-2872 | THYRONORM 100MG | Thyroxine Sodium |
| IMP-2873 | THYRONORM 112MG | Thyroxine Sodium |
| IMP-2874 | THYRONORM 112MG | Thyroxine Sodium |
| IMP-2875 | THYRONORM 125MG | Thyroxine Sodium |
| IMP-2876 | THYRONORM 137MG | Thyroxine Sodium |
| IMP-2877 | THYRONORM 150MG | Thyroxine Sodium |
| IMP-2878 | THYRONORM 200MG | Thyroxine Sodium |
| IMP-2879 | THYRONORM 25MG | Thyroxine Sodium |
| IMP-2880 | THYRONORM 75MG | Thyroxine Sodium |
| IMP-2881 | THYRONORM 88MG | Thyroxine Sodium |
| IMP-2882 | THYRORISE 200MG | Thyroxine Sodium |
| IMP-2883 | THYRORISE 88MG | Thyroxine Sodium |
| IMP-2884 | THYROTAG 100MG | Levothyroxine |
| IMP-2885 | THYROTAG 25MG | Levothyroxine |
| IMP-2887 | THYROX 150MG | Thyroxine Sodium |
| IMP-2888 | THYROX 200MG | Thyroxine Sodium |
| IMP-2889 | THYROX 50MG | Thyroxine Sodium |
| IMP-2890 | THYROX 62.5MG | Thyroxine Sodium |
| IMP-2892 | THYROXINOL 125MG | Thyroxine Sodium |
| IMP-2893 | THYROXINOL 150MG | Thyroxine Sodium |
| IMP-2894 | THYROXINOL 75MG | Thyroxine Sodium |
| IMP-3032 | UNWANTED 72MG | Levonorgestrel |
| IMP-3168 | WALCOBAL AMP 1500MG 1ML | Methylcobalamin |
| IMP-3169 | WALCOBAL AMP 2500MG 1ML | Methylcobalamin |

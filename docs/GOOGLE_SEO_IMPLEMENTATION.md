# Google SEO implementation — 22 December 2026

Goal: onetruedose.com appears for searches of its own name (OneTrueDose, One True Dose, OneTrueDose.com).

Most of the groundwork already existed (see [SEO.md](SEO.md)). This pass audited the live site, filled the gaps for brand searches, and checked the result. **Nothing has been deployed yet.**

## What the audit found on the live site

| Check | Result |
|---|---|
| Googlebot can fetch the site | Yes, HTTP 200 for the Googlebot user agent, no `X-Robots-Tag` header |
| HTTPS and one host | `http://` and `www.` redirect to `https://onetruedose.com/` in one step (301); `/index.html` and trailing slashes redirect once (308) |
| robots.txt | Blocks only private paths (admin, account, cart, checkout, orders, searches/filters); lists the sitemap |
| Sitemaps | Index with pages (4), categories (7), manufacturers (42), products (about 3,000) |
| Home page | One H1, canonical, description, Open Graph and Twitter tags, Organization and WebSite data, no noindex |
| Indexing switch | On since 21 December 2026 |
| Search Console | Not set up. The build already supports a verification tag (`VITE_GSC_VERIFICATION`) |
| Gap | No About page: `/about` and `/contact` answered 404, so there was no page about the brand itself |
| Gap | Organization data gave only the name: no alternate spellings, no logo |

## Changes made

| File | Change |
|---|---|
| `apps/web/src/pages/About.tsx` (new) | **About OneTrueDose** page at `/about`: what the service is and how it works, contact routes (enquiry form, WhatsApp), visible breadcrumb, AboutPage and BreadcrumbList data. The wording is taken from the site's existing business notice; it adds no licences, addresses, ratings or approvals |
| `apps/web/src/App.tsx` | Route for `/about` |
| `apps/web/src/components/Footer.tsx` | "About OneTrueDose" link on every page |
| `apps/web/scripts/prerender.mjs` | `/about` is built as a static HTML page |
| `apps/web/src/pages/Home.tsx` | Organization data now has an `@id`, `alternateName` ("One True Dose", "OneTrueDose.com") and `logo` |
| `services/api/internal/seo/sitemap.go` | `/about` added to `pages.xml` (needs an API deploy) |

### Deliberately not done

- **The requested home title "Trusted Online Pharmacy & Genuine Medicines in India", and the "Shop genuine medicines" description, were not used.** OneTrueDose does not sell, stock or deliver medicines and has no pharmacy licence on record. The site says so on every page. Calling it a pharmacy would be inaccurate, and [GLOBAL_AUDIT.md](GLOBAL_AUDIT.md) rules out compliance claims without evidence. The current title, "OneTrueDose — Medicine Quotes from Licensed Suppliers", already starts with the brand name, which is what matters for brand searches. If a pharmacy licence exists later, the title can change.
- **Terms, shipping and returns pages** were not written. Their content is a legal and business decision (and shipping and returns don't apply to a quotes-only service). They should not be invented.
- **Controlled, duplicate and demo product pages stay noindex** (151 pages), as designed.
- **The privacy page stays out of the index.** It is a settings page, not a policy document.

## Verification

- `npm run build` and the prerender: **passed**, 3,407 pages built, 3,067 URLs in the sitemaps.
- `npm run seo:check` against the **production** database (read-only): **all 25 checks passed**. These cover titles, descriptions, canonicals, H1s, Open Graph, alt text, no invented ratings, valid JSON-LD, sitemaps matching indexable pages, internal links and accidental noindex.
- Built `/about`: title "About OneTrueDose", unique description, canonical `https://onetruedose.com/about`, one H1, valid JSON-LD, no noindex. Home page links to it.
- ESLint passes on the changed files. The Go API compiles (`go vet` clean); the sitemap package has no tests of its own.
- Not tested: mobile rendering in a real browser, and Core Web Vitals (earlier figures are in [PERFORMANCE_OPTIMIZATION.md](PERFORMANCE_OPTIMIZATION.md)).

## To make it live

1. Deploy the frontend: `SITE_INDEXING=index infra/scripts/deploy-frontend.sh` (keep `SITE_INDEXING=index`, otherwise the whole site becomes noindex). **The working tree also holds other uncommitted work (quote chat, migration 000024) that this deploy would include. Commit or set it aside first.**
2. Deploy the API so `pages.xml` lists `/about`.

## Google Search Console (owner action)

1. Go to <https://search.google.com/search-console>. Add a **Domain** property: `onetruedose.com`.
2. Copy the TXT record Google shows and add it in Cloudflare › DNS for onetruedose.com. Click Verify.
3. Sitemaps › submit `https://onetruedose.com/sitemap.xml`.
4. URL Inspection › Test live URL, then Request indexing, for:
   - https://onetruedose.com/
   - https://onetruedose.com/about
   - https://onetruedose.com/products
   - https://onetruedose.com/categories
   - https://onetruedose.com/manufacturers
5. Check the Pages report weekly. "Excluded by noindex" for controlled, duplicate and demo products is expected.

The sitemap has not been submitted: there is no Search Console access from here.

## What to expect

A new domain usually shows for its exact name within days to a few weeks of being verified and submitted. Nobody can guarantee the first position. What helps most after this:

- Links to onetruedose.com from other places that use the name: a Google Business Profile (only with a real, verifiable address), social profiles, supplier and directory listings. Add their URLs to `sameAs` in the Organization data once they exist.
- A raster logo (PNG, at least 112×112) for the Organization `logo`. Google may not use the current SVG.

## Remaining weaknesses in the catalogue

From `seo:check`: 2,195 indexable products lack a confirmed manufacturer, 1,971 lack a real photo, and 26 lack a composition. Google may call similar pages "Crawled – currently not indexed". Fixing those helps product searches; it doesn't affect brand searches.

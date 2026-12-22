# SEO audit

State of the live site and catalogue **before** the December 2026 SEO work, checked on 21 December 2026. What was done about it is in [SEO_IMPLEMENTATION_REPORT.md](SEO_IMPLEMENTATION_REPORT.md).

## Summary

Search engines could not use the site. Three things blocked it, any one of which is enough:

1. Every page is sent with `X-Robots-Tag: noindex`. This is **deliberate**, pending a legal review of the public medicine content.
2. The HTML of every URL was the same empty shell; product text only existed after JavaScript had run and called the API.
3. The sitemap address on the main domain returned that same shell instead of a sitemap.

## Critical

| # | Finding | Evidence | Fix | Priority |
|---|---|---|---|---|
| C1 | Whole site is `noindex` | Response header on every page, set by `deploy-frontend.sh` (`SITE_INDEXING=noindex`) | Owner's decision after legal review. Not changed | P0, owner |
| C2 | No content in the HTML | Every URL returned an empty `<div id="root">` | Build one HTML file per public page | P0 |
| C3 | Unknown URLs answered 200 | `/no-such-page` returned the shell with status 200 (soft 404) | Real 404 status | P0 |
| C4 | No sitemap on the main domain | `onetruedose.com/sitemap.xml` returned HTML. The API's copy listed 3,237 URLs, including controlled substances and test products | Sitemap index on the main domain, only indexable pages | P0 |
| C5 | Strengths that look 1,000 times too high | 62 products such as "THYRONORM 100MG" (levothyroxine is dosed in micrograms) | Keep out of search until checked; a pharmacist corrects the data | P0, owner |

## Technical

| # | Finding | Fix | Priority |
|---|---|---|---|
| T1 | Categories existed only as `/products?category=…` | `/category/<slug>`, old links redirect | P1 |
| T2 | Pagination was buttons, so crawlers could not follow it | Links to `/products/page/2` and so on | P1 |
| T3 | Listing order had ties, so products could repeat or go missing between pages | Unique tie-break | P1 |
| T4 | Related products showed the same six items per category, leaving most products without links | Rotate through the whole group | P1 |
| T5 | Changing a product's slug broke its old URL | Record old slugs, redirect with 301 | P1 |
| T6 | No Twitter card tags; titles were the bare product name | Shared head builder for all pages | P1 |
| T7 | `HEAD /sitemap.xml` answered 404 | Answer HEAD | P2 |

## Content and catalogue

3,312 products, of which 3,230 are listed on the storefront.

| Finding | Count |
|---|---|
| No category | about two thirds of the catalogue |
| Marketing company not confirmed | about 87% |
| No approved real photo (an illustration is shown and labelled) | about 87% |
| Test or seed listings in the catalogue | 12 |
| Repeated listings of the same product | 12 |
| Controlled substances listed publicly | 129 |
| GTIN, barcode or MPN | none stored |
| Companies | 24 distinct, 13 with at least three products. The brief's figure of 331 does not match the database |

- 53 veterinary products (for example fenbendazole) are not labelled as veterinary on their pages.
- Some compositions are spelled in several ways ("Amoxycilin And Potassium Clavulante"), which splits them into separate groups.

## Legal limits on what SEO may do here

These need counsel, not engineering: public advertising of prescription medicines (Drugs Rules, rule 106), disease claims (Drugs and Magic Remedies Act), and erectile-dysfunction products in particular. Prescription medicines are not eligible for Google Merchant Center without certification.

---

# Re-audit, 23 December 2026, against the full SEO brief

Checked on the live site and on a full build from the live catalogue
(`npm run seo:check` against production: **25 of 25 checks pass**, 3,408
pages, 3,069 sitemap URLs). "Done" means live and checked; "Owner" means it
needs a person, data or an account that engineering cannot supply.

## Findings fixed in this round, by impact

| # | Finding | Fix | Status |
|---|---|---|---|
| R1 | Some products were 15 clicks from the home page (pagination jumped only every 25th page) | "Jump to page" row with every 5th page, plus two neighbours each side. Now at most 4 clicks, median 3 | Done |
| R2 | The contact page (`/enquiry`) was an empty `noindex` shell | Prerendered contact page: title "Contact OneTrueDose – Make an enquiry", H1, the public email, ContactPage data, in the pages sitemap. A form pre-filled for one product (`?product=`) stays `noindex` | Done |
| R3 | Listing pages described only their breadcrumbs | CollectionPage on all products, categories and manufacturers | Done |
| R4 | Home page had Organization and WebSite but no WebPage | WebPage added, linked to the Organization | Done |
| R5 | Names such as "Zyhcg Hp 10000iu Inj" | "Zyhcg HP 10000IU Inj": international units and HP in capitals, in titles, H1s and data | Done |
| R6 | Medicine data had no strength | `availableStrength` (DrugStrength) where the catalogue has one simple strength | Done |
| R7 | After the prescription labels were hidden, 7 products typed as Product (not Drug) no longer said they need a prescription | Their visible "Rx required" tag counts; the check was updated | Done |

## The brief, phase by phase

| Phase | State |
|---|---|
| 1 Audit | This document (first audit above, this re-audit) |
| 2 Home page | Title, description, canonical, Open Graph/Twitter, one H1, Organization (with alternate names), WebSite with search, WebPage. "Online pharmacy" is **not** used: OneTrueDose does not sell or dispense medicines, so the claim would be false |
| 3 Product pages | Every listed product has its own prerendered page (median 1,399 words in the HTML): unique title and description (checked), composition, strength, form, maker when known, safety sections from the medicine guide, "Rx required" tag, other brands with the same composition. Drug/Product data with no price, offer, rating or GTIN (none are real). Main photo preloaded with high priority, the rest lazy; WebP at 400/800/1200 px with width and height. Canonical is the slug; renamed slugs answer 301 |
| 4 Categories | 7 categories from the database, each with title, description, H1, an introduction counted from its products, breadcrumbs, CollectionPage, pagination |
| 5 Manufacturers | 42 manufacturer pages (companies with enough confirmed listings), same structure. No company histories or logos were invented |
| 6 URLs | `/products/<slug>`, `/category/<slug>`, `/manufacturer/<slug>`, `/about`, `/enquiry`. Existing product URLs were kept (the brief's `/product/` would have broken every indexed URL) |
| 7 Technical | robots.txt, sitemap index (pages, categories, manufacturers, products with photos), 404 status, `noindex` on cart, quote, account and admin. Search and filter addresses (`/products?…`) are both `noindex` and disallowed in robots.txt to save crawl budget. Trade-off: Google cannot read their `noindex`, so a linked one can appear as "Indexed, though blocked by robots.txt" in Search Console. If that happens, remove the `Disallow: /products?` line and let the `noindex` work |
| 8 Google | Ready for Search Console: see `docs/SEO.md` for domain verification, sitemap submission and URL inspection. **Not done:** verification needs the owner's Google account (Owner) |
| 9 Structured data | Organization, WebSite, WebPage, AboutPage, ContactPage, CollectionPage, BreadcrumbList, Drug/Product. All valid JSON and matching the page (checked) |
| 10 Content | **Not created.** Health articles need a named, qualified reviewer; none were invented. The help guides that exist are hidden on the quotes-only site. Plan below (Owner) |
| 11 Internal links | Breadcrumbs, product → category and manufacturer, other brands with the same composition, related products that rotate through each group, every product reachable from home in at most 4 clicks |
| 12 Images | Alt text on every image (checked), descriptive file names, WebP, sizes, lazy loading, image sitemap entries for real photos |
| 13 Performance | Prerendered HTML, preloaded main image, code split per page, long-cache assets; details in `SEO_IMPLEMENTATION_REPORT.md` |
| 20 Analytics | Google Analytics 4 is built in but off: deploy with `VITE_GA4_ID=G-…` to switch it on (Owner) |

## Still open, by owner

1. **Search Console** (owner): add a Domain property for onetruedose.com, put its TXT record in Cloudflare DNS, submit `https://onetruedose.com/sitemap.xml`. Steps in `docs/SEO.md`.
2. **Catalogue data** (owner): of 3,014 indexable products, 2,192 have no confirmed manufacturer, 1,962 no real photo, 26 no composition. Pages leave these out rather than guess; filling them is the biggest remaining SEO gain.
3. **Content** (owner and pharmacist): a guides section (dosage forms, reading a medicine pack, storage, prescription medicines), each article with a named reviewer and review date. Engineering can add the section once articles are written and reviewed.
4. **Analytics** (owner): a GA4 measurement ID, if wanted.

## How new products get SEO

Nothing is written by hand per product. Titles, descriptions, structured data,
sitemap entries and links are generated from the catalogue on every site
build (`scripts/prerender.mjs`). A new or changed product reaches search
engines at the next build and deploy (`SITE_INDEXING=index
infra/scripts/deploy-frontend.sh`).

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

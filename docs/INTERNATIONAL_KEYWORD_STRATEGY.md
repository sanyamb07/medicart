# International keyword and content strategy

This document is public (the repository is public), so it holds no Search Console data. It contains no search-volume figures. None have been measured, and the brief forbids inventing them. Once the Search Console monitoring (batch 2 of Phase 2) has credentials, demand is read from real impressions in the private reports.

## Who we write for
Licensed pharmaceutical businesses outside India: wholesalers, distributors, importers, pharmacies, hospitals and procurement agencies. Buyers in India come second. We never write for patients choosing a medicine.

## Keyword themes (intent, not volume)
| Theme | Example searches we want to answer | Page that answers it |
|---|---|---|
| Brand or composition lookup | "<brand> composition", "<composition> <strength> manufacturer" | Product pages, `/products?q=` |
| Manufacturer portfolios | "<manufacturer> products list" | `/manufacturer/<slug>` |
| Sourcing from India | "source generic medicines from India", "Indian pharmaceutical supplier checklist" | `/guides/sourcing-checklist-for-licensed-buyers` |
| Country rules (B2B) | "import medicines UK wholesaler licence", "TGA import prescription medicines business" | `/us`, `/uk`, `/au` and the guides |
| Advertising rules | "advertising prescription medicines UK rules", "TGA prescription medicine advertising" | `/guides/prescription-medicine-advertising-uk-australia` |
| Reading listings | "what does composition mean on medicine", "medicine strength vs pack size" | `/guides/reading-a-medicine-listing` |
| Trust | "is <site> legit", "<brand> licence" | `/trust/*`, `/about` |

Not targeted, ever:
- Searches from individuals in the US, UK or AU looking to buy a medicine ("buy <medicine> online UK").
- Symptom or treatment searches.
- "No prescription" searches.

## Editorial system (`apps/web/src/pages/Guide.tsx`, slugs in `src/lib/guides.ts`)
- **Byline:** the author is named ("OneTrueDose editorial team") and the publication and update dates are shown.
- **Review:** the reviewer is shown only after a real review. Until then, every guide says it has not been reviewed by a pharmacist or a lawyer.
- **References:**
  - Every statement about a law or regulator links to the regulator's own page.
  - Only sources already checked in `docs/INTERNATIONAL_ADVERTISING_COMPLIANCE.md` or on the country pages are used.
  - No studies, statistics, certifications or medical claims.
- **No clinical content:** no dosage, indications, "which medicine for…" or comparisons of effect.
- **Structured data:** `Article` (author, publisher, dates, citations), breadcrumbs, and a `CollectionPage` for `/guides`.
- **Checks:** the SEO audit's claims check (shipping, approval and legality promises, "no prescription") runs on every guide, as on every page.
- **Duplicates:** a guide may not repeat a country page or trust page. It links to them instead (the audit's duplicate-content check).

## First three guides (23 December 2026)
1. How to read a medicine listing: brand, composition, strength and pack.
2. Sourcing medicines from India: a checklist for licensed buyers.
3. Prescription medicines and advertising rules in the UK and Australia.

## Calendar (proposed; each guide needs the same checks before publishing)
| Month | Guide | Needs first |
|---|---|---|
| Jan 2027 | Documents to request from a pharmaceutical supplier (CoA, site licence, GMP certificate), and how to check them with the issuer | Official sources from CDSCO and state licensing authorities |
| Jan 2027 | Importing medicines into the US: why a buyer's licence doesn't make a product importable | FDA sources already cited on `/us` |
| Feb 2027 | Unlicensed medicines ("specials") in the UK: what the route requires of the buyer | MHRA guidance; lawyer review recommended |
| Feb 2027 | Australia: sponsors, the ARTG and the business importer | TGA sources |
| Mar 2027 | Manufacturer spotlight pages built from catalogue facts only (portfolio by form and composition) | Manufacturer data completeness (2,192 products have no known manufacturer) |

## Measuring
- Organic landing pages and enquiries per guide come from the first-party events (`docs/GLOBAL_MARKETING_ANALYTICS.md`) and the private Search Console report.
- No ranking targets are set or promised.

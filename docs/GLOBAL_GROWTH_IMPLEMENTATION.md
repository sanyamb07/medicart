# Global growth: implementation report

Kept up to date batch by batch. Each batch is inspected, built, tested, benchmarked, reviewed, and deployed only with the owner's approval.

Ground rules that apply to every batch:
- No international medicine sales are enabled. US, GB and AU markets stay `DISABLED`; no product is marked eligible abroad.
- No unverified regulatory, licence, certification, shipping or approval claims (see `INTERNATIONAL_ADVERTISING_COMPLIANCE.md`).
- Existing SEO URLs, product slugs and manufacturer-page responses are preserved.
- No ads are launched and no money is spent.

## Already in place before this work

- India-only live market with a per-country eligibility model that fails closed (migration 14).
- Prerendered pages with canonicals, structured data, breadcrumbs, sitemaps from the API, robots rules and `noindex` for private pages.
- Nightly rebuild of the live commit with an SEO audit that blocks publishing on P1 problems, a live check, Web Vitals and Search Console monitoring (`CONTINUOUS_SEO_SYSTEM.md`).
- Consent-gated first-party analytics and an optional GA4 hook that sends only public catalogue paths.
- A sitewide statement that listed medicines are not represented as approved or available in the visitor's country.
- Trust (`/trust`), about, privacy, enquiry and enquiry-status pages, and the OneTrueDose AI assistant (owned by the other session).

## Batch 0: compliance research (done 23 December 2026)

- Output: `docs/INTERNATIONAL_ADVERTISING_COMPLIANCE.md`, built from FDA, MHRA, ASA/CAP, GPhC, TGA and Google Ads policy pages.
- Main findings:
  - None of the three countries allows promoting prescription medicines to consumers.
  - Australia's TGA treats a consumer-searchable catalogue of prescription medicines as likely advertising.
  - The UK bans POM advertising to the public, and "buy now" style buttons on POM sites.
  - Google Ads needs pharmacy certification we don't have.
- Consequences for the plan:
  - Country pages become information and business pages. They do not link consumers into the prescription catalogue.
  - Product pages keep their India-only hreflang.
  - The SEO audit gains a forbidden-claims check.
- Open owner decisions are listed in section 6 of the compliance brief.
- Deployed: nothing (documentation only).

## Batch 1: technical SEO and international architecture (built 23 December 2026; site part awaiting deploy approval)

Done:
- **SEO audit, new checks** (`infra/seo/audit.mjs`, on master as `e11a5eb`; the nightly job uses them from now on):
  - P1 `hreflang`: invalid code, a language listed twice, a target that is missing, not indexable or off-site, a page that doesn't list itself, a one-way pair.
  - P1 `claims`: shipping abroad, regulator approval, "legal to import", GMP certification, guaranteed delivery, licensed abroad; and "no prescription needed" on a prescription medicine. Quoted label text like "an FDA-approved test" is allowed.
  - P1 `broken-link`: a link to a product, category or manufacturer page that wasn't built.
  - P2 `link-unknown`: a link to a path that is not a page, a file or an app route (read from `App.tsx`).
  - P2 `duplicate-content`: indexable pages with identical visible text.
- **Wording rules** added to the compliance brief (section 7): what is blocked automatically, what is checked by review, and approved phrasing.
- **Per-page language alternates** (`apps/web/src/lib/seo.ts`): `useSeo({ alternates })` for pages whose language versions are separate pages (the coming country pages). Every other page keeps `en-IN` + `x-default`. Languages left over from the previous page are removed during in-app navigation.
- **`/trust` breadcrumbs**: visible breadcrumb and BreadcrumbList, like `/about`.

Not changed, on purpose: product pages keep `en-IN` only; no URL, slug, title or sitemap entry changed; no API change, so manufacturer responses are untouched.

Tests and checks:
- TypeScript and ESLint clean.
- Each new audit check was tested by planting the problem in a copy of the build, with these results:
  - hreflang: 3 of 3 caught.
  - Claims: 3 of 3 caught.
  - Broken link: caught.
  - Unknown link: caught.
  - Duplicate page: caught.
  - The audit exited 1 each time, which blocks publishing.
- On the live build (2e2855c) all new checks are clean, with no false positives.
- Build of `497ee60` (branch `growth/batch1`): 3,409 pages, P1 0, P2 142 (the known long titles), P3 5,114 (catalogue gaps), P4 0 (was 1: `/trust`).
- Compared with the live build:
  - 0 pages added or removed, and 0 sitemap changes.
  - The only page whose SEO tags changed is `/trust`.
  - All 3,411 HTML files have identical canonical and hreflang tags.
- Browser check on a 390 px phone: `/trust` breadcrumb shows; hreflang stays correct across in-app navigation; no page errors.

Benchmark: no change expected; the site change only adds a breadcrumb to one page.

Deploy: approved by the owner and deployed on 23 December 2026 as site commit `9b5d0ae`.
- The audit before publishing showed P1 0; the only change was `/trust`.
- Checks after publishing passed: script and style files, `/products` content, the sitemap, and 404 for unknown pages.
- Live check: 113 URLs, 0 problems, median 513 ms.
- `/trust` now serves BreadcrumbList.
- No API deploy was needed.

Owner decision (same day): in the US, UK and Australia OneTrueDose serves licensed businesses only, not consumers (compliance brief, section 6).

## Batch 2: product and manufacturer SEO (deployed 23 December 2026 as `d5b2e32`)

Inspected first; already in place, so not rebuilt:
- Manufacturer pages already introduce the company with counted facts (products, forms, most common compositions) and list its products.
- Product pages already link "Other brands with the same composition" (same salt and form) in the prerendered HTML.
- The audit reports 0 orphan products and none deeper than 4 clicks.
- The statement that listing does not mean approval or availability in the visitor's country is already on every page.

Changed (branch `growth/batch2`, `a09c9fb`):
- **Product titles fit 70 characters and keep the composition.**
  - The title builder allowed 72 characters while the audit allows 70, so 142 titles were 71–72.
  - The rule now drops "– Composition & Uses" first, then "| OneTrueDose", and never the medicine name or composition.
  - 194 titles change:
    - the 142 long ones;
    - 52 short ones that had been leaving out their composition and now include it.
  - Every title is listed before and after in `docs/seo-title-preview-batch2.md`.
  - Nothing else on those pages changes.
- **Manufacturer pages** name the company in their CollectionPage structured data. Only the name is used: no address, licence or logo we can't verify. This affects 42 pages plus 18 paginated ones.

Not changed: URLs, slugs, descriptions, canonicals, hreflang, sitemaps, the API, and manufacturer API responses.

Checks:
- TypeScript and ESLint are clean.
- The audit shows P1 0, P2 0 (was 142), P3 5,114 (catalogue data gaps, unchanged) and P4 0.
- Tag-by-tag comparison with the live build:
  - Only the 194 product titles (with their og/twitter titles) changed.
  - Only the structured data on the 60 manufacturer pages changed.
  - 0 pages were added or removed, and 0 sitemap changes.

Deploy: approved by the owner and deployed as site commit `d5b2e32`.
- The audit before publishing showed P1 0 and P2 0, and the changes matched the preview exactly (254 pages, tags only).
- Checks after publishing passed.
- Live check: 113 URLs, 0 problems, median 570 ms.
- No API deploy was needed.

## Batch 3: international landing pages (deployed 23 December 2026 as `a468ab2`, API and site)

Owner decisions this batch follows:
- India stays live.
- In the United States, United Kingdom and Australia, OneTrueDose serves licensed businesses only, not individuals.

New pages (`apps/web/src/pages/CountryPage.tsx`), one each for `/us`, `/uk` and `/au`. Each page has:
- **Who it's for:** licensed pharmacies, wholesalers, importers and procurement teams. It states that OneTrueDose does not supply or take enquiries from individuals in that country.
- **What we can help with and what we can't.** We are not a pharmacy there and hold no licence there; listing does not mean approval or legality there; we can't arrange or advise on import.
- **Three rules specific to the country, each linked to the regulator's guidance:**
  - US: FDA approval and labelling; foreign establishment registration, listing and US agent; import alerts 66-41 and 66-57; personal importation.
  - UK: UK marketing authorisation or the specials route with MHRA notification; WDA(H) or a specials manufacturer's licence for import; no POM advertising to the public; GPhC registration for online pharmacies.
  - AU: ARTG inclusion and the sponsor; TGA GMP clearance for overseas sites; no POM advertising to the public; the Personal Importation Scheme is for individuals, and we don't take part in it.
- **How to send a business enquiry**, linking to `/enquiry` and `/trust`.
- A "last reviewed" date and "not legal advice".
- No link into the prescription catalogue.

Wiring:
- hreflang `en-US`/`en-GB`/`en-AU` between the three pages only; every other page keeps `en-IN` + `x-default`.
- Breadcrumbs, and a link from `/about`.
- Prerendered.
- Listed in the API's `pages.xml` on the OneTrueDose storefront only (`cmd/api/main.go`, like `/trust`).
- The pages exist only on the quotes-only storefront; Medikart doesn't get them.

Checks:
- TypeScript, ESLint and `go build`/`go vet` are clean.
- Audit after rebasing onto the redesign (351bb1d), with the API deployed:
  - P1 0, P2 0, P3 5,114 (catalogue data), P4 0.
  - Changes: 3 pages added, 3 sitemap URLs added, 0 SEO changes to existing pages.
  - The new claims and hreflang checks pass.
- Phone (390 px) check on each page:
  - One H1 and three hreflang alternates.
  - 0 links to products or categories in the page content.
  - Correct canonical after in-app navigation; `/about` keeps `en-IN`.
  - No page errors.
- After deploy:
  - API healthy (backup `pre-a468ab2-*.dump`); `pages.xml` lists `/us`, `/uk`, `/au`.
  - Checks after publishing passed.
  - Live check: 113 URLs, 0 problems, median 574 ms.

Known limits:
- The site-wide header, search box and bottom menu still lead to the catalogue from every page, these three included. Hiding the catalogue from non-India visitors, or a lawyer's review, is needed before UK or AU visitors are actively targeted (compliance brief, section 3).
- The enquiry action is `/enquiry`. It will switch to `/quote?country=US|GB|AU` once the other session's quote form with business fields is live.

Open with the owner: the other session relayed a strategy change (international as the primary market). Three compliance concerns were raised with the owner and that session:
- US supply needs FDA approval whoever the buyer is.
- Shared wording must not promise shipping.
- A public Rx catalogue aimed at UK or AU visitors risks counting as advertising.

## Batch 4: international B2B enquiries and trust pages (deployed 23 December 2026 as `f5ad621`, API and site)

The owner's instructions (23 December 2026):
- Keep all catalogues public for international visitors.
- Build a complete B2B enquiry workflow.
- Publish the trust pages, with unverified company credentials marked as pending.
- Implement and deploy.

Built:
- **Migration 30 `business_enquiries`** (additive, a new table):
  - Company legal name, country of registration, registration number, licence details, buyer type, contact name, business email and phone, products, expected quantities, destination market, optional message.
  - Status `new → verifying → verified/rejected → quoted → closed`, plus `verified_at`, staff notes and handler.
  - The check constraint `business_enquiries_quote_after_verify` refuses `quoted` without `verified_at`.
- **API (`internal/bizenquiry`):**
  - `POST /api/v1/business-enquiries`: per-IP limit (10/min), honeypot, all business fields required, phone normalised to 7–15 digits, `BE-XXXXXXXX` reference.
  - Staff get an email alert with the reference and company only.
  - `GET/PUT /api/v1/admin/business-enquiries` for admin, order-manager and customer-support roles. The allowed status moves are enforced (no quote before verification).
- **Web:**
  - `/business-enquiry`: the form; `?country=` preselects the country and makes the page noindex.
  - `/admin/business-enquiries`: the staff list with status and notes.
  - Seven trust topics (`pages/TrustTopic.tsx`, slugs in `lib/trust.ts`): how it works, supplier verification, buyer verification, product authenticity and documentation, regulatory transparency (company legal name, registration number, address and licences shown as **Pending verification**), data protection for business enquiries, and international B2B enquiries.
  - `/trust` and `/about` link to them.
  - `/us`, `/uk` and `/au` now link to the catalogue, with "a listing is not a statement that a product is approved in, or can be supplied to, {country}", and to `/business-enquiry?country=…`.
- **Sitemap and prerender:** the 8 new pages are added to `pages.xml` and the prerender list.

Tests:
- Go unit tests: allowed status moves, phone normalisation.
- `TestBusinessEnquiryWorkflow`:
  - Each of the 11 required fields; bad phone; "individual" rejected.
  - The honeypot stores nothing; the stored row is normalised; the staff list shows it.
  - Quoted before verified → 409; the full path passes.
  - The database refuses quoted without verification; reopening clears verification; unknown id → 404.
- The full integration suite passes on a throwaway Postgres.
- tsc and ESLint are clean.
- Phone (390 px) browser test of all new pages: one H1, canonical, no overflow, the empty form blocked, all 13 fields sent, the country preselected.
- That test found a hydration mismatch (React #418): `Intl.DisplayNames` names differ between Node and browsers. Fixed in `f5ad621`.
- Audit with the API live:
  - P1 0, P2 0, P3 5,114 (catalogue data), P4 0.
  - 8 pages and 8 sitemap URLs added, 0 removed.
  - The only existing page with SEO changes is `/`, the other session's home page (live at 9fc39f6).
  - The claims check passes on every new page.

Deploy and live checks:
- API backup `pre-f5ad621-20261223-104059.dump`; API healthy; migration version 30; the constraint is present.
- Live endpoint checks, with nothing stored (the row count stayed 0):
  - Incomplete enquiry → 422; buyer type "individual" → 422; honeypot → fake reference.
  - The admin list without a login → 401.
- Site published in two steps; after-publish checks passed; `/trust/<unknown>` → 404.
- Live check: 85 URLs, 0 problems, 3,081 sitemap URLs, median 502 ms.
- Live phone browser test, 16 URLs (new pages, country pages, `/about`, `/`, `/products`, `/products/page/2`): 0 failures.
  - The catalogue opened from `/us` shows 78 products; product search ("metformin") returns 20.
  - The live form, with submission intercepted, sent all 13 fields with GB preselected.

Not tested live: a real enquiry was not submitted on production, to avoid test data and a staff email. Storage and the staff workflow are covered by the integration test.

Remaining limits:
- **UK and Australia advertising rules:** a public catalogue of named prescription medicines with enquiry actions may count as advertising prescription medicines to the public. The owner chose to keep it public; a lawyer's review is recommended.
- **US:** commercial import of prescription medicines needs FDA approval and US labelling, which Indian-marketed products usually lack. The site says so; verifying a buyer doesn't change it.
- **Company credentials are pending:** legal name, registration number, address and licences. Supplier verification has not started, so no badges are shown.
- **Staff verification is manual.** There is no automated register lookup. Staff record what they checked in the notes.
- **The other session's links still point to `/#enquire` and `/quote`.** It will repoint them to `/business-enquiry` in its next deploy.

## End-to-end verification after `daed359` (23 December 2026)

`daed359` was deployed by the other session (backup `pre-daed359-20261223-111938.dump`). It points the header, home and assistant links to `/business-enquiry` and removes the home "Business enquiries" section. Afterwards the whole site was checked read-only:
- **Live check:** 86 URLs, 0 problems, 3,081 sitemap URLs, live commit `daed359`, median 501 ms.
- **Live browser test** at 390 px and 1,280 px, 22 of 22 passed:
  - `/`, `/products`, `/us`, `/trust`, `/business-enquiry` and `/about` load with no page errors at both sizes.
  - All 101 internal links on those pages return 200; anchor targets exist; no `/#enquire` link remains.
  - The home page and header link to `/business-enquiry`.
  - A product page shows its details; searching "metformin" shows 48 products.
  - `/us`, `/uk` and `/au` → business enquiry form with US, GB and AU preselected → complete submission (intercepted, nothing stored).
  - `/quote` loads.
- **API:**
  - An incomplete business enquiry → 422; the admin list without a login → 401.
  - The assistant's international answer links to `/business-enquiry`, `/us`, `/uk` and `/au`.
  - Migration version 30; `business_enquiries` has 0 rows, so the checks wrote nothing.

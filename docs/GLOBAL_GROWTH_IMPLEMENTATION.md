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

# Global growth audit (23 December 2026)

This audit covers the live site after the global growth programme. It is public (the repository is public), so it holds no Search Console data and no customer data.

## State of the live site
| Area | Finding | Evidence |
|---|---|---|
| Indexing | 3,424 prerendered pages, 3,273 indexable, 3,085 in sitemaps | `infra/seo/audit.mjs` on build `71e976b` |
| SEO errors | P1 0, P2 0 | same |
| Catalogue data gaps | 2,192 products without a known manufacturer, 934 without a strength, 1,962 without a real photo (P3) | same |
| Speed | Median 502 ms over 86 live URLs; manufacturer pages 11 ms on the server | `infra/seo/live-check.mjs`; batch 4 of Phase 2 |
| International pages | `/us`, `/uk`, `/au` linked to each other by hreflang; each cites its regulator's own guidance | live check 23 Dec 2026 |
| Claims | No forbidden claim on any page (shipping, approval, legality, "no prescription" on Rx pages) | audit claims check |
| Buyer journey | Catalogue, search, product pages, the country pages → business enquiry, `/quote`: all pass at phone and desktop size | live browser tests, 23 Dec 2026 |
| B2B workflow | Enquiries stored; no quote before verification (API + database); staff summary by market | integration tests; live 401/422 checks |
| Trust | 7 topic pages; company credentials "Pending verification"; no supplier badges | `/trust/regulatory-transparency` |
| Analytics | Consent-gated first-party events, codes only; GA4 limited to public catalogue paths | `docs/GLOBAL_MARKETING_ANALYTICS.md` |
| Advertising | Nothing launched; matrix and drafts only | `docs/SOCIAL_MEDIA_STRATEGY.md` |

## Risks, highest first
1. **UK/AU advertising law.** A public catalogue of named prescription medicines with enquiry actions may count as advertising prescription-only medicines to the public (MHRA; TGA). The owner chose to keep the catalogue public. **Legal review recommended.**
2. **US import law.** Commercial import of prescription medicines needs FDA approval and US labelling, which Indian-marketed products usually lack. Buyer verification does not change this. The site says so on `/us`, in the assistant and in the guides.
3. **Missing company credentials.** B2B buyers check legal name, registration and licences first. All are pending.
4. **Catalogue data gaps.** Missing manufacturers, strengths and photos limit both trust and search visibility.
5. **Unreviewed guides.** They say so; a pharmacist and a lawyer should review them.
6. **Indian export rules.** Not documented; they are the supplier's obligations, but buyers will ask.

## Recommended next steps
1. Supply the company credentials; publish them on `/trust/regulatory-transparency`.
2. Get the lawyer review (UK/AU catalogue, guides, country pages).
3. Start supplier verification so badges can be shown truthfully.
4. Fill in manufacturer data for the largest product groups.
5. Connect Search Console (private report) to measure real demand before writing more guides.

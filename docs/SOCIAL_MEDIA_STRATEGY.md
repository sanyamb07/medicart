# Social media and advertising readiness

**Nothing is launched and nothing is spent.** Launching any campaign, spending any money, installing any ad pixel or applying for any certification (LegitScript, Google healthcare certification) needs the owner's explicit decision. Each of these is listed in `docs/INTERNATIONAL_ADVERTISING_COMPLIANCE.md` §6.

## 1. What is allowed
The eligibility matrix for the USA, UK and Australia is in `docs/INTERNATIONAL_ADVERTISING_COMPLIANCE.md` §4, and the campaign structures (drafts) are in §5. In short:
- **Prohibited everywhere:**
  - Ads naming a prescription medicine or composition.
  - Ads sending consumers to the catalogue.
  - Retargeting people who viewed medicine pages.
  - Shopping or Merchant Center listings for medicines.
- **Conditional, with legal review:** B2B ads aimed at licensed pharmacies, wholesalers and importers (e.g. LinkedIn targeting by job and industry). They land on a page with no consumer medicine promotion: `/trust/international-enquiries` or `/guides/*`, never a product page.
- **Permitted (organic posts):** how verification works, which documents to ask a supplier for, how to read a listing, sourcing process explainers. No prescription medicine named or implied.

## 2. Channels
| Channel | Use | Status |
|---|---|---|
| LinkedIn company page | Organic B2B posts; later, B2B ads after legal review | Not created (needs the owner) |
| X / Facebook / Instagram | Not used: consumer audiences, high POM-advertising risk | Not planned |
| Google Search ads | Brand-only ads at most, after legal review | Not planned |

## 3. Organic post calendar (drafts; publish only after the owner approves each post)
| Week | Post (draft text) | Links to |
|---|---|---|
| 1 | "Buying medicines made in India for your business? Start with your own licence and your regulator's rules. Our checklist for licensed buyers sets out the steps." | `/guides/sourcing-checklist-for-licensed-buyers` |
| 2 | "Brand, composition, strength, form, pack: five things to match before you ask for a quotation." | `/guides/reading-a-medicine-listing` |
| 3 | "We check a buyer's company registration and licence before any quotation. Here is how." | `/trust/buyer-verification` |
| 4 | "Our regulatory transparency page lists what has and hasn't been verified about our own business." | `/trust/regulatory-transparency` |
| 5 | "Selling to the public in the UK or Australia? The rules on advertising prescription-only medicines apply to your own promotion. Links to MHRA and TGA guidance." | `/guides/prescription-medicine-advertising-uk-australia` |

## 4. Wording rules (from the compliance brief, §7)
Never write:
- "ships to", "delivered to" or "available in <country>".
- "FDA/MHRA/TGA approved", "legal to import", "licensed in <country>" or "GMP certified" (unless verified and attributable).
- "no prescription needed".
- Testimonials, star ratings or statistics we can't show to be true.

Every post names a page the reader can check.

## 5. Measuring
UTM parameters on post links (`utm_source=linkedin&utm_medium=organic&utm_campaign=<week>`). The first-party events record page views by path. Leads are measured as verified business enquiries (`docs/GLOBAL_MARKETING_ANALYTICS.md`). No ad-platform pixels.

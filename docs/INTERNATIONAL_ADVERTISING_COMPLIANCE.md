# International advertising and promotion: compliance brief (USA, UK, Australia)

Status: research brief, 23 December 2026. Written from official regulator and Google policy pages (sources at the end). **This is not legal advice.** Every "permitted" row below still needs review by a lawyer qualified in that country before money is spent or a page is aimed at that country. Nothing in this document has been launched, submitted or paid for.

## 1. What OneTrueDose is today (checked against the code and the live site)

- India is the only live market. US, GB and AU exist in the database as `DISABLED` markets; every product's eligibility for them is `UNKNOWN` by default, and the database refuses to sell a product in a market where it is not `ELIGIBLE` with a written basis (`docs/COUNTRY_FOUNDATION.md`).
- The site connects buyers with suppliers through quotes. It does not sell, stock, dispense or deliver medicines itself.
- Every page carries this statement: medicines listed "are not represented as approved or available in your country (including the United States…)". Good, and kept.
- The catalogue is mostly prescription medicines. Product pages show an "Add to quote" button. Many also show "What it is used for (from the US FDA label for the active ingredient)", which is indication text.
- No pharmacy registration exists in the US, UK or Australia, and no LegitScript, NABP or Google healthcare certification.

## 2. The rules that matter

### United States
- **Importation:** importing unapproved prescription drugs for personal use is generally illegal. FDA's personal-importation policy is enforcement discretion only, for serious conditions with no US treatment, with "no commercialization or promotion" to US residents, and it does not cover foreign versions of FDA-approved drugs. Most Indian generics of US-approved medicines are exactly that.
- **Import alerts:** FDA Import Alert 66-41 (unapproved new drugs promoted in the US) and 66-57 (foreign unapproved prescription drugs from online pharmacies) allow shipments to be detained without examination.
- **Pharmacy licensing:** dispensing to US patients needs state pharmacy licences. We have none.
- **Google Ads:** prescription drug promotion only by online pharmacies accredited by LegitScript or NABP, plus Google certification. Approved OTC medicines may be promoted. Prescription drug terms need certification to keyword-target.
- **FTC:** health and safety claims in advertising need competent and reliable evidence.

### United Kingdom
- **Advertising ban:** Human Medicines Regulations 2012, regulation 284, and CAP Code rule 12.12: no advertisement to the public likely to lead to the use of a prescription-only medicine (POM). ASA says this covers almost any reference to a POM, named or not, including own website and social posts.
- **MHRA Blue Guide (online services):** the home page must not name POMs or show their prices; a factual price list may sit on other pages; no special offers; no "buy now" style buttons on sites offering POM treatments; URLs should not name POMs.
- **Selling:** online pharmacies must be GPhC-registered and show the registration number. The GPhC logo scheme has been discontinued; the MHRA distance-selling logo now applies only in Northern Ireland.
- **Google Ads:** online pharmacies only if GPhC-registered and Google-certified; even then no prescription drug promotion in ads or landing pages.
- **Enforcement focus:** CAP/MHRA/GPhC joint notices (2025) on weight-loss POMs and botulinum toxin; ASA rulings on phrases like "weight loss injections" with no product named.

### Australia
- **Advertising ban:** advertising prescription-only (and most pharmacist-only) medicines to the public is prohibited; advertising unapproved goods to the public is prohibited.
- **What counts:** TGA lists "a form, catalogue or other facility that enables consumers to browse or search available medicines" for prescription medicines as likely advertising. A pharmacy website listing medicines with indications is advertising even without a buy button. Plain trade catalogues and price lists without claims fall outside, and a prescription price list is allowed only under strict Part 9 conditions (25+ registered medicines, retailer named, not steering choice).
- **Personal Importation Scheme:** individuals may import up to 3 months' supply for their own use, and prescription-only medicines need a valid Australian prescription. TGA does not endorse overseas sites that claim to support the scheme, and recently fined companies and individuals for importing and advertising POMs.
- **Google Ads:** online pharmacies need LegitScript or state registration plus Google certification; ads targeting Australia can't use prescription drug terms in the ad or its landing page.

## 3. What this means for OneTrueDose

1. **No consumer medicine promotion in any of the three countries.** We can't advertise, geo-target or build country pages that steer US, UK or Australian consumers to prescription products or an enquiry button for them.
2. **Country pages are information and business pages, not shop fronts.** They explain what we do, what we cannot do in that country, and serve businesses that are licensed to import (pharmacies, wholesalers, importers, procurement companies). They must not link consumers into the prescription catalogue as a call to action.
3. **Product pages stay as they are for India**, with the existing statement. They are not given US, UK or AU hreflang or country variants.
4. **Indication text on prescription product pages is the main exposure** if those pages are seen as aimed at UK or Australian consumers, especially erectile-dysfunction, weight-loss and similar lifestyle medicines. While the site stays India-only this is lower risk. It becomes a blocker before any UK or AU targeting. Owner decision needed (section 6).
5. **No claims we can't prove:** never "ships to the USA/UK/Australia", "FDA/MHRA/TGA approved" (for a product or for us), "legal to import", "certified", "licensed in" a country, "WHO-GMP" for a maker without a document on file, "guaranteed delivery". The SEO audit will block these phrases (Batch 1).
6. **Paid medicine ads are not possible** in any of the three countries without pharmacy registration and certification we don't have.

## 4. Advertising eligibility matrix

Legend: Permitted · Conditional (permitted subject to conditions) · Certification needed · Prohibited · Legal review.

| Proposed activity | USA | UK | Australia |
|---|---|---|---|
| Search ads naming a prescription medicine or salt | Prohibited (no LegitScript/NABP + Google certification) | Prohibited (POM advertising ban) | Prohibited (POM advertising ban; no Rx terms in ad or landing page) |
| Ads sending consumers to the product catalogue | Prohibited | Prohibited | Prohibited |
| Ads for OTC medicines | Certification needed + legal review (only FDA-approved OTC; our OTC items are Indian-labelled) | Prohibited (we are not a GPhC pharmacy) | Prohibited (unapproved goods) |
| Brand ads: "OneTrueDose" name, no medicine named, to an information page | Legal review | Legal review (landing page and site must not promote POMs) | Legal review (same) |
| B2B ads to licensed pharmacies, wholesalers, importers (LinkedIn targeting by job and industry), landing on a business page with no consumer medicine promotion | Conditional + legal review | Conditional + legal review (B2B to "persons qualified to prescribe or supply" is allowed under different rules) | Conditional + legal review |
| Educational content ads (how to verify a manufacturer, how sourcing works), no product named | Conditional | Conditional | Conditional |
| Social posts naming prescription medicines to the public | Legal review (FTC/FDA) | Prohibited | Prohibited |
| Social posts on manufacturer verification, documentation, sourcing process | Permitted | Permitted (no POM references, named or implied) | Permitted (same) |
| Retargeting people who viewed medicine pages | Prohibited (health data to ad platforms) | Prohibited | Prohibited |
| Google Merchant Center / Shopping for medicines | Prohibited | Prohibited | Prohibited |

Google's automated review may also disapprove ads when medicine names appear anywhere on the landing site. A separate, medicine-free domain or section for B2B ads is a legal question, not a workaround: it must not be used to hide what the business does.

## 5. Campaign structures (drafts only; nothing launched, no budget committed)

All three: objective is qualified B2B enquiries, not consumer sales.

- **Campaign A, B2B sourcing (LinkedIn first, Google Search second after legal review):** audiences are procurement, pharmacy owners, import and regulatory affairs roles at pharmacies, wholesalers and importers. Keyword themes: "Indian pharmaceutical manufacturer verification", "pharmaceutical sourcing India", "generic medicine manufacturers India". Landing page: the business page (Batch 8). Conversion: business enquiry submitted.
- **Campaign B, brand and education (content):** articles from Batch 6. Conversion: newsletter or business enquiry.
- **Budget scenarios:** to be set by the owner. Suggested test sizes are small fixed monthly caps per country, reviewed against cost per qualified enquiry. No figure is spent without written approval.
- **KPIs:** qualified business enquiries, cost per qualified enquiry, enquiry-to-quote rate. Not clicks.
- **Conversion tracking:** first-party events only (Batch 7). No product names, salts or health text sent to any ad platform.

## 6. Decisions and documents needed from the owner

1. ~~Consumers or businesses in US, UK and AU?~~ **Decided by the owner on 23 December 2026: licensed businesses only, not consumers.** Country pages, ads and social content address businesses (pharmacies, wholesalers, importers, procurement companies) and never invite consumers to obtain medicines.
2. A lawyer in each target country to review section 4 before any spend.
3. Whether indication text ("What it is used for") should be hidden on prescription product pages for visitors outside India.
4. Company documents for trust pages: legal entity, registration, address, any Indian drug licences (wholesale or export) and their numbers.
5. For any manufacturer we call "verified": the documents on file (licence, GMP certificate) and their dates.
6. Indian export rules (CDSCO, export licences) for any business-to-business supply: not researched here; needs an Indian regulatory adviser.

## 7. Wording rules for pages, posts and ads

The SEO audit blocks publishing (P1 "claims") when a page says any of the first list. The patterns are in `infra/seo/audit.mjs` (`CLAIMS`).

Never say (blocked automatically):
- "ships worldwide", "ships / delivers to the USA, UK, Australia", "international delivery".
- "FDA / MHRA / TGA / CDSCO approved, registered, certified or licensed" about us or a product. Quoted label text such as "an FDA-approved test" is allowed.
- "legal to import / buy / order".
- "GMP certified", "WHO-GMP certified" (until the certificate is on file and shown with its number and date).
- "guaranteed delivery", "guaranteed customs clearance".
- "licensed in the USA / UK / Australia".
- On a prescription medicine: "no prescription needed", "without a prescription".

Also never (checked by review, not by the audit): invented reviews or ratings, countdowns or scarcity, "cheapest", "best", cure or efficacy claims, and naming or showing prescription medicines in anything aimed at UK or Australian consumers.

Approved phrasing:
- "OneTrueDose helps you find product and manufacturer information and send an enquiry."
- "Medicines listed here are marketed in India. Being listed does not mean a medicine is approved or can be supplied in your country."
- "Whether a medicine can be imported depends on your country's rules. Check with your regulator or a licensed pharmacist."
- "We work with businesses that hold the licences their country requires."
- "Manufacturer details come from the product pack and public records" (only where that is true for the page).

## Sources

- Google Ads, [Healthcare and medicines](https://support.google.com/adspolicy/answer/176031?hl=en), [Prescription drug services](https://support.google.com/adspolicy/answer/15598647?hl=en), [Restricted drug terms](https://support.google.com/adspolicy/answer/15595717?hl=en), [Unapproved substances](https://support.google.com/adspolicy/answer/15595718?hl=en), [April 2026 update](https://support.google.com/adspolicy/answer/16990310?hl=en)
- FDA, [Personal importation](https://www.fda.gov/industry/import-basics/personal-importation), [Is it legal for me to personally import drugs?](https://www.fda.gov/aboutfda/transparency/basics/ucm194904.htm), [Import Alert 66-41](https://www.accessdata.fda.gov/CMS_IA/importalert_190.html), [Import Alert 66-57](https://www.accessdata.fda.gov/cms_Ia/importalert_197.html), [Administrative destruction authority](https://cacmap.fda.gov/industry/import-program-resources/fdas-administrative-destruction-authority)
- UK, [MHRA Blue Guide](https://assets.publishing.service.gov.uk/media/6012d7f2d3bf7f05b92f6cfc/BG_2020_Brexit_Final_version.pdf), [Blue Guide Appendix 6](https://assets.publishing.service.gov.uk/media/6012d8c9d3bf7f05c2040b4e/Appendix_6.pdf), [Advertise your medicines](https://www.gov.uk/guidance/advertise-your-medicines), [Medicinal treatment services, December 2025](https://www.gov.uk/government/publications/advertising-investigations-december-2025/medicinal-treatment-services-december-2025), [ASA: weight control POMs](https://www.asa.org.uk/advice-online/weight-control-prescription-only-medicines.html), [CAP Code](https://www.asa.org.uk/static/47eb51e7-028d-4509-ab3c0f4822c9a3c4/The-Cap-code.pdf), [Distance selling logo](https://www.gov.uk/guidance/register-for-the-distance-selling-logo), [GPhC premises registration](https://www.pharmacyregulation.org/pharmacies/registration-and-renewal/pharmacy-premises-registration)
- Australia, [Complying with restrictions on advertising prescription medicines](https://www.tga.gov.au/resources/guidance/complying-restrictions-advertising-prescription-medicines-public), [Determining if your content is advertising](https://www.tga.gov.au/resources/guidance/determining-if-your-content-advertising), [Understanding activities that represent advertising](https://www.tga.gov.au/resources/guidance/understanding-activities-represent-advertising), [Price information](https://www.tga.gov.au/resources/guidance/applying-advertising-code-rules-price-information), [Can I advertise this good to the public?](https://tga.gov.au/resources/can-i-advertise-therapeutic-good-public), [Infringement notices for POM importation and advertising](https://www.tga.gov.au/news/media-releases/more-126k-infringement-notices-unlawful-importation-and-advertising-prescription-only-medicines), [New packaging rules for personal imports](https://www.tga.gov.au/news/media-releases/new-packaging-rules-personal-imports)

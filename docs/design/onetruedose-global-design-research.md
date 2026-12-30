# OneTrueDose global design research

Research date: December 2026. Each home page was opened in a headless browser
(Playwright) at 1440×900 and 390×844. Screenshots are kept privately, not in
this repository: they are other companies' pages.

Where a site blocked automated visits, the block was respected:

- Blocked: Boots, Superdrug, CVS, Truemeds, Hims, McKesson, Medline, Henry
  Schein.
- Aesop served an unstyled page to the automated browser, so it was judged
  only from its photography.

## Sites studied

| Site | Strongest pattern | Weakness or caution | Worth adapting |
|---|---|---|---|
| Amazon Pharmacy | Display serif headline, one product hero on a tinted disc, three plain benefit ticks | Promotional banner at the very top | Benefit ticks under the hero; product inside a tinted shape |
| Walgreens | Consistent row of warm human photos | Dense promo grid | One photographic style across all sections |
| Chemist Warehouse | Category-first discovery | Discount-heavy, loud colour | Category entry points high on the page |
| Tata 1mg | Search with location, deep category menu | Pop-up advertising over the hero | Category depth; never a pop-up over the hero |
| Apollo Pharmacy | Search card first; "Browse by health condition" icon grid; WhatsApp near search | Cartoon illustrations look generic | Condition grid and WhatsApp close to search |
| PharmEasy | Search card first; call and WhatsApp right under it | Coupon banners | Contact routes under search |
| Apple | One subject, generous space, a filled and an outline pill button | — | Restraint: one message per screen |
| Airbnb | Real photography in consistent rounded cards; search as the hero | Modal on arrival | Rounded photo cards; search as the main action |
| Stripe | Light type, product UI as imagery, logo strip of real customers | Gradients would look wrong for pharmacy | Interface fragments (our quote list card) as imagery |
| Shopify | Full-bleed human photo hero with large type | Dark full-bleed is heavy for healthcare | Full-width photo with text on top, kept light |
| Aesop | Warm, cinematic interiors, muted palette | — | Warm grading, muted colour, no clinical blue |
| Headspace | Warm, friendly colour and rounded shapes | Pastel gradients feel like a wellness app | Rounded friendly shapes, sparingly |

## Patterns that suit OneTrueDose

1. Search is the hero's main action. Every pharmacy studied puts it first.
2. Photography with one clear subject, warm natural light and a consistent
   grade.
3. A tinted palette of one brand colour, not many colourful cards.
4. Trust shown as process (what happens next), never as badges.
5. Contact routes (WhatsApp, email) close to search.

## Patterns that do not suit OneTrueDose

- Discount badges, coupons and "Flat ₹200 off": there are no prices on the site.
- Pop-ups over the hero.
- Cartoon medical illustrations.
- Photos of pharmacists serving customers as if they were our own staff:
  OneTrueDose is not a pharmacy.
- Logo strips of partners: none can be claimed.

## Proposed direction

Premium, calm and photographic, in deep emerald, navy and ivory:

- A full-width warm photograph behind the headline (concept A in
  `onetruedose-design-strategy.md`).
- Search first.
- One consistent page header on every inner page.
- Process-based trust.

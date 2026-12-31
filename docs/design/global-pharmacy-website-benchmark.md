# Global pharmacy website benchmark

Research date: 31 December 2026. Each home page was opened in a headless
Chromium browser (Playwright) at 1440×900 (desktop) and 390×844 (iPhone
user agent). The whole page was scrolled to load lazy content, then captured
full length. The section headings (h2) and link counts were read from the
page.

Screenshots are other companies' pages. They are kept privately in
`~/onetruedose-media/design-research/` and are not part of this repository.

## Access

Where a site blocked the automated browser, the block was respected and
nothing was tried to get round it.

| Site | Result |
|---|---|
| Amazon Pharmacy | Opened |
| Capsule | Opened |
| Walgreens | Opened |
| Cost Plus Drugs | Opened |
| LloydsPharmacy | Opened (offer pop-up and cookie banner over the page) |
| TerryWhite Chemmart | Opened (location pop-up over the page) |
| Chemist Warehouse | Opened (cookie notice over the page) |
| Tata 1mg | Opened (location and offer pop-ups; desktop page stayed one screen tall) |
| Apollo Pharmacy | Opened |
| Netmeds | Opened |
| Cencora | Opened (cookie notice over the page) |
| CVS | Blocked: "Access Denied" |
| Boots | Blocked: security page and a notice that the request came from outside the allowed region |
| McKesson | Blocked: "Access Denied" (HTTP 403) |
| Medline | Blocked: "account temporarily locked due to suspicious activity" |
| Henry Schein | Blocked: blank page for the automated browser |
| Walmart Pharmacy | Blocked: "Robot or human? Press and hold" |
| Pharmacy2U | Blocked: "not available from your location" |
| Priceline Pharmacy | Blocked: security verification |
| Shoppers Drug Mart | Blocked: "Access Denied" |

Nothing below is said about a blocked site's design. Their scores are left
out rather than guessed.

Two non-pharmacy references were also captured for type and restraint:
Stripe (opened) and Hims (blocked).

## How the scores were given

Each score runs from 1 to 10 and is a judgement made from the captured
pages. Facts read from the page (headings, link counts, pop-ups, what is on
the first screen) are marked *observed*. Statements about intent or audience
are marked *assumed*.

- **Accessibility** was not measured on other companies' sites (no axe run
  on their pages), so it is shown as "–".
- **B2B procurement:** most of these sites are consumer pharmacies. A low
  score means "not built for wholesale buyers", not "badly built".

## Scorecard

| # | Criterion | Amazon Ph. | Capsule | Walgreens | Cost Plus | Lloyds | TerryWhite | Chemist WH | 1mg | Apollo | Netmeds | Cencora |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| 1 | Overall visual quality | 8 | 8 | 5 | 7 | 6 | 5 | 4 | 5 | 6 | 4 | 8 |
| 2 | Premium brand perception | 8 | 8 | 5 | 6 | 6 | 5 | 3 | 5 | 6 | 4 | 8 |
| 3 | International credibility | 8 | 6 | 7 | 6 | 6 | 5 | 6 | 6 | 7 | 5 | 9 |
| 4 | First-screen effectiveness | 8 | 7 | 5 | 8 | 3 | 4 | 4 | 3 | 6 | 3 | 6 |
| 5 | Hero design | 8 | 8 | 4 | 8 | 4 | 4 | 4 | 4 | 6 | 4 | 7 |
| 6 | Typography | 8 | 8 | 6 | 7 | 6 | 5 | 5 | 6 | 6 | 5 | 8 |
| 7 | Colour system | 8 | 8 | 6 | 7 | 6 | 6 | 4 | 6 | 7 | 5 | 8 |
| 8 | Photography and imagery | 8 | 6 | 5 | 6 | 5 | 4 | 4 | 5 | 5 | 4 | 8 |
| 9 | Navigation | 7 | 6 | 8 | 6 | 7 | 7 | 8 | 7 | 8 | 7 | 7 |
| 10 | Product discovery | 5 | 3 | 8 | 7 | 7 | 7 | 9 | 8 | 9 | 8 | 3 |
| 11 | Search experience | 8 | 2 | 8 | 9 | 7 | 7 | 8 | 8 | 8 | 8 | 4 |
| 12 | Category architecture | 5 | 2 | 8 | 6 | 7 | 7 | 9 | 8 | 9 | 8 | 5 |
| 13 | Product presentation | 6 | 3 | 7 | 6 | 6 | 7 | 7 | 7 | 8 | 7 | 3 |
| 14 | Buyer journey clarity | 9 | 8 | 5 | 9 | 5 | 5 | 5 | 6 | 6 | 6 | 6 |
| 15 | Trust and transparency | 8 | 7 | 6 | 9 | 7 | 6 | 5 | 6 | 7 | 5 | 8 |
| 16 | B2B procurement experience | 1 | 1 | 1 | 4 | 1 | 1 | 1 | 1 | 2 | 1 | 7 |
| 17 | Individual customer experience | 9 | 8 | 7 | 8 | 6 | 6 | 6 | 7 | 7 | 6 | 2 |
| 18 | Mobile responsiveness | 8 | 8 | 6 | 7 | 4 | 5 | 5 | 4 | 5 | 6 | 6 |
| 19 | Accessibility | – | – | – | – | – | – | – | – | – | – | – |
| 20 | Conversion experience | 9 | 8 | 7 | 8 | 6 | 6 | 7 | 7 | 7 | 7 | 6 |
| | **Total (of 190)** | **139** | **115** | **114** | **134** | **105** | **102** | **104** | **109** | **125** | **103** | **119** |

## Site notes

### Amazon Pharmacy (139): the clearest consumer pharmacy

- **Observed:**
  - The first screen has one headline, one sign-up button, one pack
    illustration and three benefit chips.
  - The sections below are "More ways to spend less", "More to explore",
    "You may be wondering" (FAQ) and "Your medication, delivered".
  - Only 4 header links and 9 footer links.
- **Learn:**
  - One promise and one action per screen.
  - Benefits written as short chips.
  - A FAQ near the end.
- **Avoid copying:**
  - Insurance and price claims; OneTrueDose shows no prices.
  - Their packaging illustration style; we use genuine packs only.

### Cost Plus Drugs (134): transparency as the design

- **Observed:**
  - "No middlemen. No price games." headline, with search in the hero.
  - Popular searches written as generic-for-brand chips.
  - Sections "How Cost Plus Drugs works", "How to create your account",
    "Here's exactly how we price your drugs".
- **Learn:**
  - Search is the hero.
  - Popular searches as chips.
  - A plain explanation of how the business works.
- **Avoid copying:**
  - Price promises.

### Apollo Pharmacy (125): Indian pharmacy commerce at its best

- **Observed:**
  - A teal hero band with a big "Search Medicines" box.
  - Service tiles (offers, doctor, insurance, lab tests).
  - "Browse by Health Conditions" as an icon grid.
  - Product shelves with an Add button on every card.
  - "Shop By Brand" row.
  - On phones, an app-install prompt fills the first screen.
- **Learn:**
  - Search band, quick tiles, condition icons, shelves.
- **Avoid copying:**
  - Discount-led banners.
  - App-install walls.

### Cencora (119): the B2B distribution standard

- **Observed:**
  - Large photography, a purple palette and a "Find solutions…" headline.
  - Sections "Why Cencora", "Featured story", "Resources", "How can we help?".
  - No product catalogue on the home page.
- **Learn:**
  - Calm, corporate confidence and resources for buyers.
- **Avoid copying:**
  - Hiding the catalogue. Our buyers come to find medicines.

### Capsule (115): brand-led simplicity

- **Observed:**
  - "Meds made easy" set in a bold serif, with flat colour shapes.
  - A single "Get started" button and a delivery check.
  - FAQ-style sections.
  - No navigation links found in the header markup.
- **Learn:**
  - Confidence and few words.
- **Avoid copying:**
  - Decorative shapes with no meaning.
  - No product discovery.

### Walgreens (114): breadth over clarity

- **Observed:**
  - A dense promo bar, 156 header links and quick links (vaccinations,
    prescriptions).
  - The first screen is dominated by large promotions.
  - "Deals of the Week", "Buy again", "Featured categories".
- **Learn:**
  - Quick links to the main tasks.
  - "Buy again" for returning customers.
- **Avoid copying:**
  - Discount clutter.

### 1mg (109), Netmeds (103), LloydsPharmacy (105), TerryWhite (102), Chemist Warehouse (104)

- **Observed:**
  - Strong category grids and search on all five.
  - On phones, the first screen is covered by a location request, an offer
    pop-up or a cookie banner: 1mg, Netmeds, TerryWhite, Lloyds and
    Chemist Warehouse.
  - Netmeds' page is 18,252 px tall, with repeated "Ordering made easy!"
    sections.
  - Chemist Warehouse's nav has 397 links.
- **Learn:**
  - Category depth and "shop by need" groupings.
- **Avoid copying:**
  - Pop-ups over the first screen.
  - Sale-driven red and yellow promo banners.
  - Very long, repetitive pages.

## What the best ones share (design principles)

1. **Search is the first thing on the page** (Amazon, Cost Plus, Apollo,
   Walgreens, Netmeds, Chemist Warehouse).
2. **One promise, one main action per screen** (Amazon, Capsule, Cost Plus).
3. **Category icons or tiles near the top** (Apollo, 1mg, Netmeds,
   LloydsPharmacy "What would you like to do today?").
4. **Product shelves with one clear button per card** (Apollo, Netmeds,
   Chemist Warehouse).
5. **A plain "how it works"** (Cost Plus, Amazon).
6. **A FAQ before the footer** (Amazon, Capsule).
7. **A quiet, restrained palette signals premium** (Amazon, Capsule, Cencora).
   Red and yellow promo colour signals discount (Chemist Warehouse,
   Walgreens, Netmeds).

## Where OneTrueDose can lead

- **Nobody shows the manufacturer's real pack photo as the hero of discovery.**
  OneTrueDose has 408 such listings, 23 of them checked for the home page.
- **No consumer pharmacy serves wholesale and international buyers.** The B2B
  leaders (Cencora; McKesson and Medline were blocked) don't show a
  catalogue. A searchable catalogue with a quote list sits in the gap
  between the two.
- **No pop-ups over the first screen.** Most of the pharmacies captured cover
  their phone first screen. OneTrueDose doesn't.

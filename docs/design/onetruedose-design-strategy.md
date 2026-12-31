# OneTrueDose design strategy

## The business, in one paragraph

OneTrueDose is a catalogue and quote service for medicines marketed in India:

- **What it covers:** more than 3,000 products, searchable by brand, salt
  and maker.
- **Who it serves:** licensed businesses abroad (pharmacies, distributors,
  importers) and buyers in India.
- **How it works:** visitors build a quote list and send an enquiry by form,
  email or WhatsApp. The supplier replies with price, stock and delivery.
- **What it does not do:** no payment is taken on the site. OneTrueDose is
  not a pharmacy, and it holds no licence abroad.

Design must make this clear and never suggest more.

## Priorities (from the owner)

1. Trust and credibility
2. Photography
3. Brand and colour
4. Simple discovery
5. B2B and B2C conversion
6. Mobile
7. Accessibility
8. Performance and SEO

## Decisions

| Area | Decision | Why |
|---|---|---|
| Palette | Keep palette D (emerald #08786B, navy #172B3A, ivory #FAF9F5, sage) | Compared against navy and teal, forest and graphite, and emerald and charcoal (`onetruedose-palette-comparison.png`). Emerald reads as pharmacy and health without hospital blue; navy text is crisp; ivory is warm. All text pairs pass AA. |
| Type | Plus Jakarta Sans display, Inter text | Already self-hosted (no extra download), friendly but precise |
| Hero | Three concepts built in the real page (below) | The owner asked to see them in the page, not as files |
| Inner pages | One `PageHeader` everywhere | Pages were plain white documents with mixed title sizes; one header makes them read as one brand |
| B2B | "What happens next" beside the business form | The biggest worry before an enquiry is what happens next; every step repeats wording already on the site |
| Category pages | Category photo in the header; photo thumbnails on /categories | Faster recognition. The photos are generic, never a product. |
| 404 and empty states | 404 gets search | A dead end becomes a way back into the catalogue |
| MediCart | Unchanged | Same code base; the new look is limited to the OneTrueDose build (`IS_OTD`) |

## Home hero concepts (compared in the real page)

| | A. At the counter | B. Pharmacy care | C. Care at home (current) |
|---|---|---|---|
| Composition | Full-width photo, text on a soft ivory fade at the left | Text left, photo to the right edge | Text left, arch photo with a real pack and an example quote list |
| Photo | Pexels 8657375, cottonbro studio | Pexels 30678215, Ninthgrid | Pexels 7551643, Kampus Production |
| First impression | Strongest, premium and calm | Bright and clearly pharmacy | Friendly, busier |
| False-impression risk | Low: she reads as a customer | Higher: looks like our premises and staff | Low |
| Palette fit | Excellent | Weak (hot pink) | Good |
| Explains the product | Through the text | Through the text | Best |

**Superseded (31 December 2026).** After the owner asked for a stronger hero
and colour identity, ten hero concepts and six palettes were compared in the
real page. Selected: concept 8, a deep teal colour field with a warm photograph
in an arch and the example quote list of real packs. Palette: A, pharmacy teal
on white. See `onetruedose-hero-comparison.md` and
`onetruedose-colour-system.md`. Awaiting owner approval before publishing.


---

## Full-homepage strategy (31 December 2026)

Based on `global-pharmacy-website-benchmark.md` and
`onetruedose-current-homepage-audit.md`.

### What OneTrueDose is, and isn't

| Model | Example | Is OneTrueDose this? |
|---|---|---|
| Consumer pharmacy | Amazon Pharmacy, Apollo, 1mg | **No.** It doesn't sell, stock, dispense or deliver medicines, and takes no payments. |
| Pharmaceutical retail | Chemist Warehouse, Walgreens | **No.** No prices, no offers, no cart. |
| Wholesale procurement | Cost Plus (partly), distributors | **Yes, in part.** A buyer builds one list and receives one quotation from a licensed supplier. |
| International distribution | Cencora, McKesson | **No.** No warehouses, offices or distribution network; none may be implied. |
| Healthcare technology | Stripe-like platforms | **Yes, in part.** A catalogue, a quote-list tool and an assistant. |

OneTrueDose is a **searchable medicine catalogue with a quotation workflow**.
Its page should borrow:

- **from consumer pharmacies:** discovery patterns (search first, group icons,
  shelves of packs);
- **from B2B leaders:** calm and credibility (restrained colour, facts, resources).

It should take nothing that suggests selling: no prices, discounts, ratings,
"in stock", delivery promises or a cart.

### What the first screen must say

| What the visitor needs to know | Where it comes from on the page |
|---|---|
| What it offers | H1 "Medicine quotes, in one list." and the intro line |
| Who it serves | Eyebrow "Medicine sourcing for licensed businesses" and the small print for buyers in India |
| How products are found | The large search, with popular searches, plus genuine packs from the catalogue |
| How a business enquires | A primary "Start a business enquiry" button, then quick tiles |
| Why it is useful | Real pack photos and live catalogue figures, then a factual trust strip |

### Two separate journeys

- **Businesses** (pharmacies, distributors, importers, hospitals, procurement
  teams):
  1. Find medicines.
  2. Build one list.
  3. Send details.
  4. Receive a quotation from a licensed supplier.

  This is the primary path, in the hero and in its own banner.
- **Individuals:**
  - In India: send an enquiry; prescription medicines need a valid prescription.
  - Outside India: individuals cannot order, because supply is for licensed
    businesses only.
  - Anyone can read listings and guides.

  This is a separate, clearly labelled card, never mixed with the wholesale
  steps.

### Section by section

| Section | What the visitor wants | Best presentation (what leaders do) | How OneTrueDose improves on it |
|---|---|---|---|
| Header | Get anywhere fast, and search | Walgreens and Apollo: search, account, quick links | Keep the existing header: search with voice, AI, saved items, quote list, Business enquiry |
| Hero and search | Understand the offer and start | Cost Plus and Apollo: search in the hero | Search plus genuine packs, with no pop-up covering it |
| Quick actions | Jump to a task | Lloyds "What would you like to do today?" | Four honest tiles: find, list, business enquiry, AI |
| Categories | Browse by need | Apollo "Browse by Health Conditions" icons | Seven medicine groups with real counts, plus an ingredients A–Z tile |
| Featured products | See real items | Apollo and Netmeds shelves | Manufacturer pack photos with an Rx label and Add to quote; no price |
| Manufacturers | Trust the source | Apollo "Shop by Brand" | Manufacturer tiles with real listing counts |
| Business journey | Know how to get a price | Cost Plus "How it works" | Four steps next to the business call to action |
| Individual journey | Know whether they can buy | Amazon "You may be wondering" | Plain eligibility rules by country |
| Why OneTrueDose / trust | Decide whether to trust it | Cost Plus "how we price" | Four verifiable facts (pack photos, listing details, licensed supplier, no payments) |
| International | "Can I buy from abroad?" | Cencora's global framing | One honest band: medicines marketed in India; for licensed businesses abroad, subject to local rules |
| Resources | Learn before buying | Cencora "Resources" | Six real buyer guides |
| Final conversion | Act | Amazon's closing band | One band with the two actions |
| Footer | Policies, contact | All | Catalogue, enquiry, learning and company columns; WhatsApp, email and AI; the full notice |

### Principles adopted, and avoided

- **Adopt:**
  - search first;
  - one main action;
  - category icons;
  - shelves with one button per card;
  - a plain "how it works";
  - a factual trust strip;
  - a FAQ near the end;
  - a restrained palette.
- **Avoid:**
  - discount banners;
  - pop-ups over the first screen;
  - app-install walls;
  - very long, repetitive pages;
  - decorative shapes;
  - stock photos that don't show medicines.

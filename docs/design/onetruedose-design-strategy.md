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

**Decision (owner, 31 December 2026): A.** The hero is a full-width
photograph:

- desktop: a wide crop behind the headline, with an ivory fade at the left
  only as far as the text needs;
- phones and tablets: a separate crop below the actions, 4:3 on phones and
  16:9 on tablets, so search and the buttons stay at the top.

C's example quote list (real pack photos, tagged "Example") moved into the
strip directly below the hero (tablet and desktop), so the "what it does"
explanation is kept. The concept switch and concept B were removed.

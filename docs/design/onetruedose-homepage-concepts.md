# OneTrueDose homepage concepts

Every concept is a complete homepage: header, hero, discovery, journeys,
trust, international, guides, help, closing and footer. All are local dev
previews, not live; the default homepage is unchanged.

| Concept | Name | Preview address | Brief |
|---|---|---|---|
| A | Pharmacy | `/?home=d` (teal variant `/?home=e`) | Best-in-class pharmacy commerce |
| B | Index | `/?home=a` | Premium pharma-technology |
| C | Catalogue Wall | `/?home=b` | Our own direction: genuine packs as the brand |
| Extra | Atelier | `/?home=c` | Editorial and warm (not shortlisted) |
| — | Current | `/?home=none` or no key | The live homepage, for comparison |

Screenshots (1440 and 390 px, full page): `assets/homepage-concepts/`.
All eight widths are kept privately in
`~/onetruedose-media/design-research/homepage-concepts/`.

## How each concept was checked

- **Headless Chromium:**
  - eight widths (1920 to 360 px);
  - overflow, broken images, the H1 line count and the position of the
    calls to action;
  - axe, Lighthouse and the interaction script.
- **Your own Chromium, through Claude in Chrome, on 31 December:**
  - looked through Concepts A, B, C and the current homepage;
  - typed into search, added to the quote list, opened the quote list
    page and removed the item;
  - no enquiry was submitted and no message was sent.
- **Two problems were found only in the real browser:**
  1. The local preview build asked for photos at port 8080, where nothing
     runs, so every pack showed as a grey box. This was local wiring, not
     the design: the preview was rebuilt to use the local photo proxy.
  2. **Concept A's hero search showed typed text in white on a white box,
     so it was invisible.** The automated check only counted suggestions,
     so it missed this. Fixed in `SearchBox.tsx` (the search box now always
     sets dark text). The live site was checked and was not affected.

## Measured results

| | A Pharmacy | B Index | C Wall | Atelier | Current |
|---|---|---|---|---|---|
| Calls to action fully visible, 1440 desktop (bottom edge, px) | 707 | 731 | 727 | 817 | 710 |
| Calls to action, 390 phone (px) | 555 / 615 | 554 / 614 | — | — | 576 / 636 |
| Page height, 1440 (px) | 5,268 | — | — | — | 7,286 |
| Page height, 390 (px) | 8,546 | — | 11,399 | — | 10,359 |
| Horizontal overflow, 8 widths | none | none | none | none | none |
| Broken images | 0 | 0 | 0 | 0 | 0 |
| Lighthouse mobile (performance / accessibility / best practices / SEO) | 73/100/100/100 | 74/100/100/100 | 70/100/100/100 | 71/100/100/100 | 70/100/100/100 |
| Mobile LCP | 5.1 s | 5.1 s | 5.2 s | 5.5 s | 4.2 s |
| CLS, mobile / desktop | 0.001 / 0.003 | 0.001 / 0.004 | 0.001 / 0.039 | 0.08 / 0.079 | 0.164 / 0.312 |
| Lighthouse desktop performance | 80 | 83 | 77 | 87 | 81 |

Lighthouse ran on a local build that was not prerendered, so LCP is slower
than on the live, prerendered site. Use it to compare the concepts with
each other.

All concepts work, at both sizes:

- search suggestions;
- Add to quote;
- the category link;
- the assistant;
- the business form;
- the quote list page.

WhatsApp and email links appear on every concept. The current homepage
reaches them through its help chooser instead.

## Scores (1–10, the brief's 20 criteria)

| Criterion | A Pharmacy | B Index | C Wall | Atelier | Current | Evidence |
|---|---:|---:|---:|---:|---:|---|
| Brand credibility | 8 | 7 | 7 | 7 | 7 | A looks like the pharmacies buyers already use; B and C are more unusual |
| Premium quality | 7 | 8 | 8 | 8 | 7 | B and C are more restrained; A is clean but conventional |
| First impression | 8 | 8 | 8 | 7 | 7 | A, B and C all show genuine packs on the first screen; the current hero shows a person |
| Hero | 8 | 8 | 9 | 7 | 7 | C's moving pack wall is the most striking; A pairs search with a 2×2 pack panel |
| Navigation | 8 | 7 | 7 | 7 | 7 | A adds four quick-action tiles under the hero |
| Product discovery | 9 | 7 | 8 | 6 | 6 | A has group icons with counts plus two pack shelves; the current home's shelf loads late |
| Search | 8 | 8 | 8 | 7 | 8 | Same search everywhere; A's invisible-text bug is now fixed |
| Product presentation | 9 | 7 | 8 | 7 | 6 | A's cards have the pack, an Rx label, the salt and one button |
| B2B | 8 | 8 | 7 | 7 | 7 | A and B put the four steps next to the business button |
| Individual | 7 | 7 | 7 | 7 | 6 | The directions give individuals their own card |
| Trust | 8 | 8 | 7 | 8 | 7 | A has a four-fact trust strip; B has "what a listing tells you" |
| Typography | 7 | 8 | 8 | 8 | 7 | B's Inter with Plex Mono is the most distinctive |
| Colour | 8 | 7 | 7 | 7 | 7 | A's blue reads as healthcare, but differs from the teal inner pages |
| Imagery | 8 | 7 | 9 | 7 | 6 | Genuine packs beat stock people photos |
| Hierarchy | 8 | 8 | 7 | 7 | 6 | A gives one clear block per task |
| Mobile | 7 | 7 | 6 | 7 | 7 | A's phone hero has no packs and its quick tiles are tall; C is the longest page |
| Accessibility | 8 | 9 | 8 | 8 | 8 | B scores 0 in axe; A needs a final axe sweep |
| Performance | 7 | 8 | 7 | 7 | 6 | Directions have near-zero CLS; the current home has 0.31 on desktop |
| Conversion | 8 | 7 | 7 | 6 | 6 | A repeats the business call to action in the hero, tiles, journey and closing |
| Differentiation | 6 | 8 | 9 | 8 | 6 | A follows the category's conventions; C leads with genuine packs, which no competitor does |
| **Total (of 200)** | **155** | **152** | **152** | **143** | **134** | |

The current homepage scores 132 in the audit file and 134 here. The two
criteria lists are not identical.

## What every concept still lacks (carried over from the current homepage)

- "Resume your quote list" and "Recently viewed" for returning buyers;
- the catalogue FAQ;
- on Concept A, genuine packs on the phone's first screen.

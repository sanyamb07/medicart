# OneTrueDose homepage: final recommendation

Date: 31 December 2026. Nothing has been deployed or pushed, and the default
homepage is unchanged, waiting for the owner's decision.

## Recommendation

**Concept A, Pharmacy (`/?home=d`)**, finished with two elements from the
other concepts:

- the genuine-pack signature from the Catalogue Wall;
- the returning-buyer and FAQ sections from the current homepage.

This is a new direction, not a polish of the current homepage. The current
homepage's main weaknesses are structural: products appear late, groups
have no icons, and many equal-weight cards compete. Fixing those means a new
layout. The current homepage's working parts (search, header, quote list,
assistant, wording) are all reused unchanged.

## Why A

1. **It looks like what you asked for**, an international professional
   pharmacy website. Its patterns come straight from the leaders:
   - a search band (Cost Plus, Apollo);
   - quick-action tiles (Lloyds);
   - group icons (Apollo, 1mg);
   - shelves with one button per card (Apollo, Netmeds);
   - a plain "how it works" (Cost Plus);
   - a restrained palette (Amazon, Cencora).
2. **It shows the most product.** The first screen has four genuine packs;
   the next screen has seven groups with real counts, then two shelves of
   six packs each.
3. **It has the clearest route to an enquiry.** The business call to action
   appears in the hero, a tile, the journey and the closing band. The
   individual route is its own card.
4. **It scores highest overall:** 155 of 200, against 152 for Index and
   Catalogue Wall, 143 for Atelier and 134 for the current homepage.
5. **It is stable:** CLS 0.001 on mobile and 0.003 on desktop, against
   0.164 and 0.312 for the current homepage.

## Where the others are better

The race is close.

- **Index (B)** is more premium and more distinctive, with the best
  accessibility (axe 0) and desktop performance (83).
- **Catalogue Wall (C)** has the most memorable hero and the strongest
  imagery. No competitor leads with genuine packs.
- **A is the most conventional of the three.** Its main risk is looking
  like a template.

## Remaining weaknesses of A, and the changes that make it exceptional

| Weakness | Change |
|---|---|
| Looks like a template (differentiation 6) | Bring the Catalogue Wall's signature into the hero panel: a slow, pausable column of genuine packs instead of a static 2×2 grid. Keep "Manufacturer pack photos" as the panel label. |
| No packs on the phone's first screen | Add a single row of 3–4 genuine packs under the phone hero buttons |
| Quick tiles are tall on phones | On phones, make them a two-by-two grid of compact tiles |
| No returning-buyer features | Add the current homepage's "Resume your quote list" and "Recently viewed" under the hero for returning visitors |
| No FAQ | Add the current homepage's catalogue FAQ before the closing band |
| Blue home with teal inner pages | **Owner decision:** blue site-wide (`?home=d`), or the same layout in today's teal (`?home=e`, built for this comparison) |
| Axe not yet swept on A | Run axe at 1440 and 390, and fix any finding, before release |

## Competitor principles adopted

- Search first.
- One main action per block.
- Category icons near the top.
- Shelves with one button per card.
- A plain "how it works".
- A factual trust strip.
- A FAQ near the end.
- No pop-ups over the first screen, unlike most of the pharmacies captured.

Things deliberately not copied: prices, discounts, ratings, stock claims,
delivery promises, app-install prompts, and stock photos of people.

## Comparison

| | Benchmark leader | Current | A Pharmacy | B Index | C Wall | Atelier |
|---|---|---:|---:|---:|---:|---:|
| Score (of 200) | Amazon Pharmacy 139 of 190 | 134 | **155** | 152 | 152 | 143 |
| Products on the first screen | Yes (most) | No | 4 packs | 6 packs | Pack wall | 1 pack |
| Group icons | Apollo, 1mg | No | Yes | Index rows | Pack fans | No |
| CLS, desktop | — | 0.312 | 0.003 | 0.004 | 0.039 | 0.079 |
| Lighthouse mobile performance | — | 70 | 73 | 74 | 70 | 71 |
| Phone page height (390) | — | 10,359 px | 8,546 px | — | 11,399 px | — |

Screenshots: `assets/homepage-concepts/` (1440 and 390, every concept and
the current homepage).

## Decisions for the owner

1. Approve Concept A as the direction, or choose B or C.
2. Blue or teal.
3. Then I build the changes in the table above as a local preview, run the
   full checks (TypeScript, lint, unit, e2e, axe, Lighthouse, SEO audit), and
   show it before anything becomes the default. Deployment needs separate
   approval.

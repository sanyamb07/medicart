# OneTrueDose accessibility audit (WCAG 2.2 AA)

31 December 2026, local builds only. Tools: axe-core (bundled with the app's
test dependencies) in headless Chromium, my own keyboard walks with Playwright,
and contrast ratios computed with the WCAG formula. No screen reader was used
(none is available in this environment), so screen-reader behaviour is
inferred from the markup, not heard.

## Scope

25 pages, each at 1440×900 and 390×844 (50 page views): home, all products, a
category, a product, search, categories, manufacturers, a manufacturer,
ingredients, business enquiry, enquiry form, enquiry status, trust, sourcing,
the US/UK/AU business pages, guides and a guide, about, contact, privacy, the
quote list, saved, and the 404 page.

## Results

| Run | Build | axe violations | Sideways overflow | Broken images |
|---|---|---|---|---|
| Before the redesign | dev server | 1 serious (target size, product breadcrumb, phone) | 0 | 0 |
| After page headers (checkpoint 99b8861) | production-style | 0 | 0 | 0 |
| After new hero and palette, first run | production-style | 5 serious: colour contrast of filter counts (grey-400 text at 3.62:1) on listing pages | 0 | 0 |
| After darkening grey-400 to #65747C | production-style | 0 (re-checked home, products, search, category, maker, manufacturers, quote, business) | 0 | 0 |

## Fixed in this redesign

1. **Target size (2.5.8)**: breadcrumb links on the product page were smaller
   than 24×24 px on phones. They now have a larger tap area without changing their look.
2. **Skip link (2.4.1)**: "Skip to content" is now the first Tab stop on every
   page (it used to come after the banner links).
3. **Focus not obscured (2.4.11)**: the search suggestion list stayed open after
   keyboard focus left the search box and covered the next controls (the
   "Popular" chips and the hero buttons). It now closes when focus moves
   outside (`SearchBox.tsx`, `focusin`). This bug existed before the redesign.
4. **Contrast of small grey text**: the new palette first made grey-400 text
   (filter counts) 3.62:1; it is now #65747C, 4.84:1 on white.
5. **Contrast**: in all six palette concepts, the muted grey on the section tint
   came out at 4.2–4.4:1. It was darkened to 5.08:1 before any concept was shown.

## Contrast of the final palette

Full table in `onetruedose-colour-system.md`. Every text pairing passes 4.5:1
(large text 3:1); the lowest is muted text on the section tint at 5.08:1. On the
dark hero: headline 12.64:1, intro 9.51:1, small print 7.79:1, chips 9.39:1.
Focus ring 3.48:1 on white, 3.63:1 on the dark hero (non-text, needs 3:1).

## Keyboard

- The home hero has 12 Tab stops in reading order: search, voice search,
  Search, the four popular searches, the two buttons, then the three example
  products. Each shows a 2 px teal ring with a 2 px white gap, visible on white
  and on the dark teal field.
- Earlier walks (home, business enquiry, a category page) found a visible focus
  ring on every element. Small inline text links use the browser underline plus the ring.

## Images and text alternatives

- Hero: "A smiling woman in a pink shirt using her phone at a table".
- The example quote list's pack photos have empty alt text, because the
  product name is written next to each one (decorative duplicate).
- Category and page-header photos have descriptive alt text, or empty alt when
  purely decorative. Decorative shapes have `aria-hidden`.

## Motion

- For visitors who ask for reduced motion, a global rule in `index.css` cuts
  every animation and transition to 1 ms, and the home entry animation uses
  `motion-safe:`. No autoplay, no parallax.

## Colour is never the only signal

- "Rx required", errors, warnings and success messages always carry an icon and
  words. The "Example" tag on the quote list is written, not only coloured.

## Known limits

- No screen reader test (NVDA, VoiceOver) was possible here; worth a manual pass
  before a big release.
- On phones, the eyebrow line above page titles is hidden to save height
  (`max-sm:!hidden`). It repeats information in the title, so nothing is lost.
- The primary button on the dark hero is 2.44:1 against the hero background; it
  is identified by its 5.18:1 white label and its shape.

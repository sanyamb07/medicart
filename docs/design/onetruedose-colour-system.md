# OneTrueDose colour system

31 December 2026. Research: `onetruedose-pharmacy-colour-research.md`.
All values below are **our proposals**; values observed on other sites are only
in the research document.

## How it is built

- Every colour is a CSS variable on `html[data-brand="otd"]` in
  `apps/web/src/index.css`. Tailwind reads them (`brand-*`, `ink-*`,
  `accent-*`, `canvas`, `sage`; `tailwind.config.js`). Components use only these
  names, so a palette change reaches every page, card, button, form and state.
- MediCart (the same code without the OneTrueDose brand) keeps its own values in
  `:root` and is not affected.
- Scales were generated in OKLCH (even steps of lightness, one hue per scale)
  from one anchor colour each, then checked for contrast by script. Scripts and
  raw results are outside the repository (design scratch folder `colours/`).
- Dev-server preview only: `?palette=a…f` switches between the six concepts
  (`src/styles/palette-preview.css`, loaded only by `import.meta.env.DEV` in
  `main.tsx`). Not part of production builds.

## Six concepts compared

Screenshots (same content and photography in all six):
`assets/palettes-six-home-desktop.jpg`, `assets/palettes-six-detail.jpg`,
`assets/palettes-six-home-mobile.jpg`.

| | Concept | Primary (600) | Text (900) | Accent | Page | Section tint |
|---|---|---|---|---|---|---|
| A | Pharmacy teal | #0B7A75 | #17252C | amber #CC9653 / #9A630A | #FFFFFF | mint #ECF6F4 |
| B | Healthcare green | #1E6B45 | #202622 | gold #C29A5C / #8C641B | #FFFFFF | #EEF4EF |
| C | International blue | #1F5FAE | #131E31 | coral #E58463 / #A2401C | #FFFFFF | pale blue #EEF3FA |
| D | Premium emerald (before) | #08786B | #172B3A | champagne #C6A46C / #7D5F2E | ivory #FAF9F5 | sage #E8F1EB |
| E | Warm pharmacy | #2C716E | #2A2B29 | amber #CC9553 / #986006 | warm ivory #FBF8F2 | #EDF1E8 |
| F | Navy and clinical teal | #0A7C86 | #162436 | coral #E48366 / #B04D2E | #FFFFFF | #EDF5F7 |

All six pass the AA checks below after two corrections. First,: muted grey text on the
section tint was 4.2–4.4:1 in every concept, so that grey was darkened one step. Second, the full-site sweep found grey 400
used as small text (filter counts) at 3.62:1, so it was darkened to #65747C
(the generated #798992 is replaced).

### Comparison (1 weak to 5 strong, judged from the screenshots)

| Criterion | A | B | C | D | E | F |
|---|---|---|---|---|---|---|
| Pharmacy trust | 5 | 4 | 4 | 4 | 4 | 5 |
| Premium appearance | 5 | 4 | 3 | 4 | 4 | 4 |
| International appeal | 5 | 3 | 4 | 4 | 3 | 5 |
| Human warmth | 4 | 3 | 3 | 5 | 5 | 3 |
| Product readability (white packs) | 5 | 5 | 5 | 3 | 3 | 5 |
| Differentiation | 4 | 3 | 2 | 4 | 4 | 3 |
| Accessibility | 5 | 5 | 5 | 5 | 5 | 5 |
| Mobile | 5 | 5 | 5 | 5 | 5 | 5 |
| Photography compatibility | 5 | 4 | 3 | 4 | 4 | 4 |
| Commercial suitability | 5 | 4 | 4 | 4 | 3 | 4 |
| **Total** | **48** | 40 | 38 | 42 | 40 | 43 |

Strengths and weaknesses:

- **A, Pharmacy teal**: white page, so packs look true; teal sits between medical
  blue and health green; warm amber adds care without looking like a sale.
  Weakness: teal is common in pharmacy (Amazon uses one), so the brand must
  also come from the arch hero, the typography and the amber details.
- **B, Healthcare green**: credible, but reads as "organic / wellness" more than
  medicine, and the deep green is heavy in large areas.
- **C, International blue**: trustworthy but cold; looks like a bank or a
  hospital, and blue is the most common colour in healthcare, so it barely
  stands out. Coral accent feels promotional.
- **D, Emerald and ivory (before)**: warm and elegant, but the ivory page makes
  white packs look grey beside it, and champagne text was the weakest contrast.
- **E, Warm pharmacy**: the cosiest, but the muted teal and ivory look a little
  dated, like a boutique pharmacy rather than an international platform.
- **F, Navy and clinical teal**: very professional, but the coral accent is close
  to Tata 1mg's discount coral and the whole feels cooler and more clinical.

**Selected: A, Pharmacy teal.** It scored highest. The research supports it
(white pages and one cool, saturated hue are the common pattern among the
pharmacy leaders). It shows medicine packs best, and it works with the warm
hero photograph.

## Final palette (A)

### Brand: OneTrueDose teal

| Token | HEX | Role |
|---|---|---|
| brand-50 | #EFF9F8 | Icon tiles, selected backgrounds |
| brand-100 | #DFF1EF | Hover tint, hero circle |
| brand-200 | #C0E3E0 | Borders on tint; "in one list." on the dark hero |
| brand-300 | #96CDC9 | Hover borders |
| brand-400 | #66B1AC | Decorative |
| brand-500 | #3C9791 | Focus ring (3.48:1 on white, 3.63:1 on brand-900) |
| **brand-600** | **#0B7A75** | **Primary buttons, active states** |
| brand-700 | #05615D | Button hover, links, eyebrow text |
| brand-800 | #014B48 | Pressed, strong links |
| brand-900 | #013A37 | Hero colour field, business card |
| brand-950 | #012624 | Footer |

### Ink: navy-charcoal neutrals

| Token | HEX | Role |
|---|---|---|
| ink-50 | #F2F8FB | Hover rows |
| ink-100 | #ECF1F4 | Quiet fills, skeletons |
| ink-200 | #DEE4E7 | Card and divider borders |
| ink-300 | #C9CFD2 | Footer text on brand-950 |
| ink-400 | #65747C | Counts and small labels, placeholders, input borders (4.84:1 on white, 4.51:1 on ink-50) |
| ink-500 | #5B6A73 | Muted text (5.59:1 on white) |
| ink-600 | #495860 | Secondary text (7.37:1) |
| ink-700 | #39474F | Chip text |
| ink-800 | #2A383F | Strong secondary |
| ink-900 | #17252C | Headings and body (15.7:1) |

### Surfaces

| Token | HEX | Role |
|---|---|---|
| canvas | #FFFFFF | Page background |
| sage (section tint) | #ECF6F4 | Page headers, soft sections |
| white | #FFFFFF | Cards, inputs, elevated panels (separated by ink-200 borders and shadow) |
| brand-900 | #013A37 | Hero colour field |
| brand-950 | #012624 | Footer, with an accent-400 top rule |

### Accent: warm amber (use sparingly)

| Token | HEX | Role |
|---|---|---|
| accent-50 | #FEF5EC | "Example" tag, business banner background |
| accent-100 | #F9EADA | |
| accent-200 | #F2D6B6 | |
| accent-300 | #E3B887 | |
| accent-400 | #CC9653 | Eyebrow dot, footer rule (decorative only) |
| accent-500 | #B47823 | |
| accent-600 | #A86E14 | |
| accent-700 | #9A630A | Smallest accent text (5.04:1 on white) |
| accent-800 | #805101 | Accent text on accent-50 |

Rule: amber is never a button or a large area. It marks one small detail per
screen ("Example", the eyebrow dot, a top rule). Used widely, it would read as
discount retail.

### Semantic colours (unchanged, Tailwind defaults used in the code)

| State | Text | Background | Always paired with |
|---|---|---|---|
| Error | red-700 #B91C1C | red-50 #FEF2F2 | an icon and a written message |
| Warning, "Rx required" | amber-700 #B45309 / amber-800 #92400E | amber-50 #FFFBEB | an icon and a label |
| Success | green-700 #15803D | green-50 #F0FDF4 | an icon and a label |
| Information | brand-700 #05615D | brand-50 #EFF9F8 | an icon |
| Disabled | ink-400 text on ink-200 | | the native `disabled` attribute |
| WhatsApp | WhatsApp green (kept) | | its icon and the word "WhatsApp" |

No state is shown by colour alone.

## Contrast (WCAG 2.2 AA)

| Foreground / background | Ratio | Needs | |
|---|---|---|---|
| ink-900 body text / white | 15.70 | 4.5 | pass |
| ink-600 secondary / white | 7.37 | 4.5 | pass |
| ink-500 muted / white | 5.59 | 4.5 | pass |
| ink-500 muted / section tint | 5.08 | 4.5 | pass |
| white / brand-600 button | 5.18 | 4.5 | pass |
| white / brand-700 button hover | 7.31 | 4.5 | pass |
| brand-700 link / white | 7.31 | 4.5 | pass |
| brand-700 link / section tint | 6.63 | 4.5 | pass |
| accent-700 / white | 5.04 | 4.5 | pass |
| ink-300 footer text / brand-950 | 10.23 | 4.5 | pass |
| Hero: white headline / brand-900 | 12.64 | 3 (large) | pass |
| Hero: brand-200 / brand-900 | 9.21 | 3 (large) | pass |
| Hero: white 85% intro / brand-900 | 9.51 | 4.5 | pass |
| Hero: white 75% small print / brand-900 | 7.79 | 4.5 | pass |
| Hero: chip text / white 10% on brand-900 | 9.39 | 4.5 | pass |
| Focus ring brand-500 / white | 3.48 | 3 (non-text) | pass |
| Focus ring brand-500 / brand-900 | 3.63 | 3 (non-text) | pass |
| ink-400 small text and input border / white | 4.84 | 4.5 | pass |
| ink-400 / ink-50 hover row | 4.51 | 4.5 | pass |

Note: the primary button on the dark hero (brand-600 on brand-900) is 2.44:1
against its background. The button is identified by its white label (5.18:1)
and its shape, and it sits next to an outlined secondary button.

## Typography with colour

| Use | Font | Colour |
|---|---|---|
| Display / H1 | Display face, bold, −0.03em | ink-900; on the hero white, with brand-200 for the second line |
| H2, section titles | Display face, bold | ink-900 |
| Body | Sans, 16–18 px, relaxed | ink-600 |
| Small print | 13 px | ink-500 |
| Eyebrow | 12 px, uppercase, 0.08em | brand-700, amber dot |
| Links | Medium | brand-700, hover brand-800 |

## Buttons

| Button | Default | Hover | Focus | Disabled |
|---|---|---|---|---|
| Primary | brand-600, white text, small shadow | brand-700 | 2 px ring brand-500 with a 2 px white offset | ink-200 fill, ink-400 text, no pointer |
| Secondary | white, ink-200 border, ink-800 text | ink-50 fill, ink-300 border | same ring | ink-300 text, no pointer |
| On dark hero, secondary | transparent, white 40% border, white text | white 10% fill | same ring | |
| WhatsApp | unchanged | | | |

Heights: 44 px (default), 48 px (large); radius 12 px; press scale 0.98
(instant, without the transition, for visitors who ask for reduced motion).

## Responsive notes

- The hero colour field fills the full width at every size; on phones the photo
  follows the actions.
- Section tints and cards are the same on all sizes; only spacing changes.

## Removed or replaced

- Ivory page (#FAF9F5) → white. Sage #E8F1EB → mint #ECF6F4. Champagne accent →
  amber. Emerald #08786B → teal #0B7A75. The old values exist only in the
  dev-only preview file (`?palette=d`) for comparison, and go when you approve.

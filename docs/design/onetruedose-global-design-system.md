# OneTrueDose global design system: three identities compared

Each identity is built and running locally. The colour tokens live in
`apps/web/src/styles/palette-preview.css` (dev preview only). The same token
names (`brand-*`, `ink-*`, `accent-*`, `canvas`, `sage`) drive the header,
every page and the footer, so whichever identity is chosen applies across
the site.

## Identity 1: Clinical Pharmacy (concept A, `?home=d`; teal variant `?home=e`)

| Token | Blue (`home-d`) | Teal (palette A, current brand) |
|---|---|---|
| brand-600 (buttons, links) | #0C5EAC | #0B7A75 |
| brand-700 (hero band) | #094E94 | #05615D |
| brand-900 / 950 (dark bands, footer) | #072F5C / #051E3C | #013A37 / #012624 |
| accent (Rx tag, highlights) | green #0E7E50 | amber #A86E14 |
| ink-900 (text) | #111924 | #17252C |
| sage (soft sections) | #F3F7FB | #ECF6F4 |

- **Type:** Inter throughout (blue). Plus Jakarta Sans headings with Inter
  body (teal). Headings 24–30 px for sections, 40–68 px for the H1.
- **Components:**
  - white product cards: 1 px border, square image, Rx label, Add to quote;
  - round group icons;
  - quick-action tiles with a soft shadow.
- **Why it fits pharma:** blue, white and green are the vocabulary of
  medicine and healthcare.
- **Why international buyers like it:** familiar from the pharmacies they
  already use (Apollo, Walgreens, Chemist Warehouse).
- **Against the competitors:** the same clarity, without their discount
  clutter and pop-ups.
- **Distinctive:** genuine manufacturer packs in the hero panel.
- **Weakness:** the layout follows the category's conventions, so it is less
  memorable.

## Identity 2: Index (concept B, `?home=a`)

| Token | Value |
|---|---|
| brand-600 (signal) | cobalt #2440C8 |
| ink-900 | graphite #111315 |
| sage (paper) | #F3F3F0 |
| accent | vermilion #E85C3C (dots only) |

- **Type:**
  - Inter 800 with tight tracking for headlines (up to 90 px);
  - IBM Plex Mono for catalogue data and labels (OFL, self-hosted).
- **Components:** numbered sections, hairline rules instead of cards, square
  paper plates for packs.
- **Why it fits pharma:** precision and data, like a scientific catalogue.
- **International appeal:** reads as enterprise and technology (Stripe,
  Cencora).
- **Distinctive:** live catalogue figures and the "what a listing tells you"
  section.
- **Weaknesses:**
  - less warm;
  - shows fewer products per screen;
  - the mono type may feel technical to pharmacy owners.

## Identity 3: Catalogue Wall (concept C, `?home=b`)

| Token | Value |
|---|---|
| brand-600 | teal #0B7A75 (palette A) |
| brand-900 | #013A37 |
| sage | #ECF6F4 |
| accent | amber #CC9653 |

- **Type:** Plus Jakarta Sans 800 headlines and Inter body.
- **Components:**
  - 5:4 white pack tiles with a soft shadow;
  - moving columns of packs (70–170 s loops, with pause, still when reduced
    motion is set);
  - fanned packs on the group cards.
- **Why it fits pharma:** the product itself, the genuine pack, is the brand.
- **International appeal:** "real products, real makers" is proven at a
  glance.
- **Distinctive:** no competitor leads with genuine packs.
- **Weaknesses:**
  - the hero carries motion;
  - fewer standard pharmacy cues (no group icons);
  - a long page on phones (11,399 px).

(An extra editorial identity, Atelier, `?home=c`, uses ink navy #1E3863,
saffron #A66C10 and Instrument Serif headlines. It is warm and premium, but
reads more like a magazine than a pharmacy, so it is not shortlisted.)

## Shared rules (every identity)

- **Grid:**
  - page width 80 rem;
  - 12 columns from 1024 px;
  - side padding 16, 24 and 32 px.
- **Breakpoints:** 360, 390, 430, 768, 1024, 1280, 1440 and 1920 px, all
  checked with no horizontal overflow.
- **Spacing:** sections 40–96 px tall, 12–16 px gaps in grids.
- **Buttons:**
  - 48 px for large calls to action;
  - one primary and one secondary per block.
- **Search:** the existing `SearchBox` (brand, salt, maker, voice, popular
  searches). The hero search sits inside `id="hero-search"`, so the header
  search hides on desktop and isn't shown twice.
- **Product images:**
  - only the manufacturer's genuine pack photos;
  - contain-fit, never cropped or distorted;
  - the 23 checked packs for the home page.
- **Icons:** lucide-react line icons at 20–28 px.
- **Motion:**
  - only the Catalogue Wall moves;
  - it pauses on hover, on focus and with the pause button;
  - it is still for prefers-reduced-motion.
- **Accessibility:**
  - one H1 per page;
  - labelled sections;
  - a visible focus ring on every Tab stop (119 checked per page);
  - decorative pack links removed from the Tab order.

## Selection

On the evidence in `onetruedose-homepage-concepts.md`, **Identity 1
(Clinical Pharmacy)** is selected as the structure. One owner decision remains
open: the blue palette or the current teal.

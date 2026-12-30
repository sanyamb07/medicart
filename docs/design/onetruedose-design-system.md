# OneTrueDose design system

Brand tokens live in `apps/web/src/index.css` (`html[data-brand="otd"]`) and are
used through Tailwind names (`brand-*`, `ink-*`, `accent-*`, `canvas`, `sage`).
Change a colour there, never in a component.

## Colour

| Token | Hex | Use |
|---|---|---|
| brand-600 (Deep Emerald) | #08786B | Primary buttons, links, key icons |
| brand-700 (Dark Emerald) | #075C53 | Hover, emphasis, H1 second line |
| brand-900 | #053B36 | Business card, dark bands |
| brand-100 (Muted Teal) | #D9EFEC | Highlight surfaces |
| brand-50 | #EEF7F5 | Hero wash, tinted tiles, support card |
| sage (Soft Sage) | #E8F1EB | Individuals' card, calm tiles |
| ink-900 (Rich Navy) | #172B3A | Headings and strong text |
| ink-600 | #46555B | Body text |
| ink-500 | #5E6B6C | Supporting text on any surface, including sage |
| ink-400 (Secondary Text) | #68746F | Supporting text on white or ivory only |
| ink-200 (Border Grey) | #E3E8E6 | Borders, separators |
| ink-100 (Light Grey) | #F2F4F3 | Neutral surfaces |
| canvas (Premium Ivory) | #FAF9F5 | Page background |
| accent-* (champagne) | #C6A46C at 400 | Small details only (eyebrow dot, "Example" tag) |

Semantic colours are unchanged: success `save-*`, warning and prescription
`rx-*`, error red, focus ring brand-600.

Checked contrast (WCAG 2.2 AA asks for 4.5:1 for body text):
emerald on white 5.4, emerald on ivory 5.1, white on emerald 5.4,
white on dark emerald 7.9, navy on ivory 13.8, #68746F on ivory 4.6,
#5E6B6C on ivory 5.3. #68746F on sage is 4.2, so text on sage uses ink-500.

Why: the brief's emerald is a little bluer and brighter than the old forest
green, which reads cleaner next to white product photos. Navy text replaces
warm black so headings feel crisp without adding a second accent colour.
Champagne stays as a tiny accent only.

## Type

Plus Jakarta Sans for display (H1 to H3, tight tracking), Inter for everything
else. Both are already self-hosted, so no new font downloads.
H1 36 / 48 / 64 px (phone / tablet / desktop), H2 24 to 32 px, body 16 to 18 px,
supporting 13 to 14 px, labels 12 px uppercase with 0.08em tracking.

## Photography

Two kinds, never mixed up:

1. **Product photos.** Only the manufacturer pack photos from the catalogue.
   Where a product has none, the existing labelled dosage-form illustration
   stays. A stock photo never stands in for a pack, a maker's logo or a
   licence.
2. **Lifestyle photos.** These come from Pexels; sources are in
   `onetruedose-image-inventory.md`. They show:
   - people at home with their own medicines;
   - people helping a family member;
   - a customer reading a label at an ordinary counter;
   - a business buyer at a shelf of stock.

   They never present anyone as OneTrueDose staff, a OneTrueDose pharmacist,
   or OneTrueDose premises. Alt text describes what is in the picture, never a
   role at OneTrueDose.

One light grade on all of them: brightness +1%, saturation −5%. Choose warm,
natural light, avoid clinical blue, and prefer images with one clear subject.
Component: `apps/web/src/components/Photo.tsx` (WebP; widths 160 to 2400 px
depending on the slot; `srcset` and `sizes`; lazy loading except above the
fold; fixed width and height so nothing jumps). The home hero uses a single
`<picture>` with a wide desktop crop and a 4:3 phone crop.

## Spacing, radii and shadows

| Token | Value | Use |
|---|---|---|
| Page gutter | 16 / 24 / 32 px (`.page`: phone / tablet / desktop) | Every page |
| Section rhythm | 48 to 80 px between home sections | Home |
| Card padding | 20 px phone, 24 to 32 px larger screens | Cards, page headers |
| Radius | 12 px inputs and chips; 16 px small cards; 24 px (`rounded-3xl`) cards and page headers; 32 px (`rounded-4xl`) home bands | |
| Shadow `card` | Hairline | Resting cards |
| Shadow `cardHover` | Soft lift | Hovered cards |
| Shadow `pop` | Large and soft | Menus, the hero pack card |
| Shadow `search` | Emerald-tinted | The search box |

## Components

- **Buttons** (`.btn`):
  - Primary: emerald fill, white text.
  - Secondary: white with a border.
  - Sizes: `btn-sm`, default and `btn-lg`, all at least 40 px tall (44 px
    for the main actions).
  - One primary button per view, wherever possible.
- **Page header** (`components/PageHeader.tsx`): the title block of every
  inner page. A sage card holding an optional label, a display-font title and
  an intro, plus the category photo on category pages. Compact on phones (no
  label) so the first action stays near the top. The MediCart build keeps its
  plain header.
- **Cards:** white, a 1 px `ink-200` border, 16 to 24 px radius. Hover adds
  `cardHover` and a brand-tinted border.
- **Inputs** (`.input`): 44 px tall, a 1 px border, and the focus ring.
- **Badges:**
  - "Rx required" (amber, `rx-*`) is the only coloured product badge.
  - "Example" uses champagne.
  - Never use discount or "bestseller" badges: there are no prices on the site.
- **Icons:** lucide line icons at a 1.75 to 2 px stroke, 16 to 22 px.
- **Navigation:**
  - Desktop: a top bar plus a category row.
  - Phones: a bottom tab bar (Home, Categories, Products, Saved, Quote).
  - The skip link is the first focusable element on every page.

## Breakpoints

`sm` 640, `md` 768, `lg` 1024, `xl` 1280. Design phone-first. Layouts become
two columns at `lg`.

## Interaction states

- **Hover:** a colour shift or a 2 to 3% image zoom (`motion-safe` only).
- **Focus:** a 2 px `brand-500` ring with a 2 px offset (3.97:1 on ivory,
  4.18:1 on white).
- **Disabled:** reduced opacity, with no pointer.
- **Loading:** skeleton blocks the size of the final content.
- **Reduced motion:** every animation drops to 1 ms (`index.css`).

## Palette decision

Four directions were rendered on the same hero
(`onetruedose-palette-comparison.png`): A premium emerald with charcoal,
B navy and teal, C dark forest and graphite, D hybrid emerald and navy.
D was chosen. It keeps OneTrueDose's existing emerald, navy headings read
crisper than charcoal, B looked like any pharmacy chain, and C's dark green
buttons felt heavy.

## Benchmark (December 2026, headless browser visits)

| Site | What is worth learning |
|---|---|
| Amazon Pharmacy | Real people and products set inside tinted rounded shapes; pale tinted section bands; a product on a coloured disc |
| LloydsPharmacy | Everyday-life photography of people on their phones |
| Walgreens | A row of consistent, warm human photographs |
| Capsule | Few colours, bold confident type |
| PharmEasy | Search card first; WhatsApp and call shown right under search |
| Cencora | Editorial human hero; three simple pillar cards with line icons |
| Amazon Business | Explains features with small product-interface cards (like our quote list card) |
| Apple | One product, lots of space, a filled and an outline pill button |
| Stripe, Linear | Interface fragments as imagery; process shown as connected steps |

Blocked automated visits: Boots, Superdrug, CVS, McKesson, Medline, Henry
Schein, Sephora, Nike, Truemeds, Hims. Nothing from any of these sites is used
on OneTrueDose.

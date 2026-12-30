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
1. Product photos: only the manufacturer pack photos from the catalogue.
2. Lifestyle photos: people using their own phone or laptop. They show how
   an enquiry is made; they never show staff, pharmacists, premises,
   warehouses or a medicine pack. One gentle colour grade on all of them.

Photos sit inside rounded frames (an arch in the hero, 16:9 bands on the two
customer cards, a square on "Talk to us") so their 1024 px sources stay sharp.
Component: `apps/web/src/components/Photo.tsx` (WebP, 480 and 800 px, lazy
except in the hero, fixed width and height so nothing jumps).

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

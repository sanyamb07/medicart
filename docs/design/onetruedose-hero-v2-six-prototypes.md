# OneTrueDose hero, round 2: six prototypes from a blank page

31 December 2026. Local only, not published. Owner brief: "Stop using the
existing hero as your design template… Build six genuinely different working
prototypes. Show me the actual browser screenshots before selecting the winner."

None of the six reuses the previous hero's markup, grid, arch frame, colour
band or floating card. Each one shares only these with it:

- the owner's words: the headline, intro, button labels and small print;
- the site search box;
- real catalogue pack photos.

Compare them on the dev server at `http://localhost:5175/?hero=n1` through
`?hero=n6` (palette A).

Screenshots:

- `assets/hero-v2-six-desktop-1440.jpg`
- `assets/hero-v2-six-tablet-1024.jpg`
- `assets/hero-v2-six-phone-390.jpg`
- `assets/hero-v2-below-fold.jpg`

## The six directions

| # | Name | Composition | Photography | Background | Typography |
|---|---|---|---|---|---|
| 1 | Cinematic | One photo edge to edge, words on its shadow side, no boxes | Lifestyle, dark kitchen, woman with laptop (Pexels 7190930) | The photo itself, dark ink scrim | Jakarta semibold, 76 px, white |
| 2 | Catalogue wall | Centred and symmetrical; a slowly moving row of real packs below | None: real manufacturer pack photos only | Mint | Jakarta extra-bold, 96 px, very tight |
| 3 | Editorial split | 50/50 magazine spread, photo bleeds off the right edge, square buttons | Environmental portrait, man with phone, green wall (Pexels 4307664) | Warm paper #F6F1E9 | Instrument Serif with italics, 88 px (new open-licence font) |
| 4 | Bento | Tiles: the promise and search, photo, "How it works", 3,000+ with packs | Candid outdoor, two women and a phone (Pexels 3791664) | White with mint, teal and amber tiles | Jakarta bold, 72 px |
| 5 | Panorama | Stacked: headline and actions in two columns, then a 21:9 photo with the search lying on its edge | Documentary wide, young man helping an older man (Pexels 7551643) | White | Jakarta bold, 80 px |
| 6 | Live demo | Copy left; the service itself on the right, in three numbered steps (search, list, quotation) | None: interface built from real packs | Deep ink, soft teal glow, faint grid | Jakarta bold, 72 px, teal-to-amber gradient |

## Measured in the browser

Widths: 1440, 1280, 1024, 430, 390 and 360 px. No version scrolls sideways
at any width.

"CTA" is the bottom edge of "Start a business enquiry", measured from the top
of the page. A phone shows the first 844 px, minus the bottom bar (about 70 px).
At 1024 px the test window is 768 px tall.

| # | H1 lines (1440 / 390) | CTA at 1440 | CTA at 1024 | CTA at 390 | CTA at 360 |
|---|---|---|---|---|---|
| 1 | 2 / 2 | 755 | 755 | about 770 | 772 |
| 2 | 2 / 2 | 788 | 788 | 626 | 642 |
| 3 | 3 / 3 | 828 | 886 | 890: **below the first phone screen** | 889 |
| 4 | 2 / 2 | 722 | 822 | 627 | 643 |
| 5 | 3 / 2 | 479 | 419 | 551 | 567 |
| 6 | 2 / 2 | 743 | stacked under the copy | 623 | 639 |

## Strengths and weaknesses (my reading of the screenshots)

| # | Strongest | Weakest |
|---|---|---|
| 1 | Biggest first impression; the most premium and calm; one clear subject | The same woman and kitchen also appear in the "For individuals" card further down, so that card needs a new photo; on phones the button sits near the bottom of the first screen |
| 2 | Clearest about the product; no stock photo, fastest; the moving pack row is unusual for pharmacy sites | Less human warmth; the packs sit below the first desktop screen |
| 3 | Most distinctive; reads like a brand, not a template | The serif adds a 21 KB font; three-line headline; on phones the button falls below the first screen (breaks the phone-first rule) |
| 4 | Most information without clutter; good on phones | Busiest; tiles compete with the headline |
| 5 | Calm and confident, the buttons appear earliest | On desktop the search box is below the first screen |
| 6 | Explains how the service works before anyone reads; uses real packs | Dark and techy, less like a health brand; no people |

## Recommendation (owner to choose)

1. **Cinematic (1)**: the strongest complete first impression. Choosing it means replacing the "For individuals" card photo with a different one.
2. **Live demo (6)**: runner-up; the clearest explanation of the service.

The owner sees all six before anything is chosen. Nothing replaces the current
hero until the owner picks one.

## Images

All four photos are from Pexels, under the Pexels Licence (free commercial use,
no credit required, no implied endorsement). They were downloaded earlier from
the photo pages below.

| Photo | Photographer | Page | Files |
|---|---|---|---|
| 7190930 | Pavel Danilyuk | https://www.pexels.com/photo/woman-sitting-beside-white-table-holding-white-box-7190930/ | n1-*, n1-m-* |
| 4307664 | Ketut Subiyanto | https://www.pexels.com/photo/young-bearded-man-of-eastern-origin-texting-on-mobile-phone-4307664/ | n3-*, n3-m-* |
| 3791664 | Andrea Piacquadio | https://www.pexels.com/photo/cheerful-senior-mother-and-adult-daughter-using-smartphone-together-3791664/ | n4-*, n4-m-* |
| 7551643 | Kampus Production | https://www.pexels.com/photo/young-man-helping-older-man-7551643/ | n5-*, n5-m-* |

What none of the photos shows:

- a pharmacy, warehouse, laboratory, logo or certificate;
- medicine packaging. The box in 7190930 is plain white and unbranded.

The Instrument Serif font (concept 3 only) is under the SIL Open Font Licence
1.1, from Google Fonts. It is in `public/fonts/instrument-serif*-v1.woff2`.

The hero images are all eager, high priority and never lazy-loaded. Phones get
their own 4:3 or 4:5 crops (about 19–25 KB).

## Clean-up once one is chosen

- Make the chosen one the default.
- Delete the other five components and their photos.
- Delete the old concepts (`?hero=1…10`, `a`) and their photos.
- Remove the serif font unless concept 3 is chosen.

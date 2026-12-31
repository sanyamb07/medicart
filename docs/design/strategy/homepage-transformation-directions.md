# OneTrueDose homepage: creative directions (Stage 1)

These directions build on the Stage 0 audit
(`homepage-transformation-stage0.md`). None of them has been built yet. Stage 2
(free prototyping with stand-ins) starts only after the owner picks a direction.

**Rules for every direction:**

- All words, search, cards, lists and badges are real HTML using catalogue
  data.
- Generated photos supply the setting only.
- Inner pages keep their teal identity.
- Every current feature stays.

## Shared foundations (all directions)

**Palette** (homepage only):

| Colour | Hex | Use |
|---|---|---|
| Warm white | #F7F4EE | Background |
| Navy | #0B1F3A | Headings and dark bands |
| Teal | #0B7A75 | Actions, the brand link to inner pages |
| Oak | #D9C3A0 | Surfaces |
| Ink | #17252C | Text |

- The refined blue #1F5FA8 is kept only for links.

**Type:**

- Plus Jakarta for headings, as now.
- A larger body size, 17–18 px on desktop.
- One editorial accent: tabular figures for strengths and quantities.

**Navigation** (from the current 13 visible links):

- **Medicines**, which opens the 7 groups and links to "All medicines" and
  "Ingredients";
- **Manufacturers**;
- **Countries**: US, UK, AU notes, plus "Enquire from India";
- **Guides**;
- **How it works**;
- a **Quote list** button with its count.
- The sideways-scrolling category row goes. Search stays in the header on
  every page.

**Honesty rules:**

- No "popular", "bestseller" or "trending" labels.
- No customer counts or testimonials.
- No "available in your country".
- Every product card carries the existing Rx tag.

## Direction A: "The Dispensary" (one dominant hero, quiet page)

**Hero:** counter-final as built, with the release fixes.

**Page:**

1. hero with search, two real packs on the counter and the list;
2. one row of 7 medicine groups;
3. a genuine-pack shelf of 8–12 real packs (only products with verified
   photos);
4. how it works, using the four-step strip with the real quote list as the
   illustration;
5. manufacturers, as a list of the 13 with product counts (no logos unless
   verified);
6. guides, with 3 real guides;
7. countries, with US, UK and AU notes;
8. FAQ;
9. closing band.

That is 9 sections, down from 12.

**Photography:** the hero image only. No new paid images needed.

**Mobile:**

- headline → counter photo with one card and the main button → intro → a
  swipe row of packs;
- then compact sections.

**Strengths:**

- the fastest to ship and the cheapest;
- the clearest page;
- best performance;
- uses work that already scores 89.

**Weaknesses:**

- Emotional depth ends at the hero; below it the page is good but plain.
- It does not fully meet the brief's wish for a photography system.

## Direction B: "Five Reasons" (several photographic stories)

**Hero:** counter-final. Below it, four full-width photo bands. Each answers
one question and is paired with real HTML:

1. **"Find it"**: an empty oak counter stage (photo X2), with 4 real
   verified packs placed on it as HTML cards and a group switcher.
2. **"Know what you're asking for"**: hands and documents (X3), next to the
   real WHO-GMP, CoA and supplier-evaluation guides.
3. **"People who check lists"**: two pharmacists reviewing a list (X1),
   next to the four-step enquiry process and the live quote list.
4. **"From anywhere, honestly"**: a buyer on a call (X4), next to the
   US, UK and AU notes and the "licensed businesses only" wording.
5. A closing band with a close-up of a hand writing a list (X5).

**Photography:** hero plus 5 scene images, with phone versions.

**Mobile:** each band becomes photo, then heading, then 2–3 lines and a
control. Phone versions are composed separately for X1 and X2.

**Strengths:**

- the warmest, most human story;
- every step of the journey gets a picture;
- strong brand building.

**Weaknesses:**

- A long page on phones (risk of returning to 9,000+ px).
- More images to load, which needs lazy loading and careful byte budgets.
- Too many people pictures can start to feel staged.

## Direction C: "The Catalogue Journal" (editorial)

**Hero:** split editorial layout.

- Left: oversized headline and search on warm white.
- Right: a tall portrait crop of the pharmacist (counter-final's phone image)
  above a "specimen tray" of 3 genuine packs set in HTML, with name,
  composition, strength and maker in tabular type like a museum label.

**Page:**

- a magazine grid that mixes large type statements ("3,312 medicines. 13
  manufacturers. One list.", all real figures), pack specimens, two
  photographs (X3, X5) and guide "features" laid out like articles;
- manufacturers as a typographic index.

**Photography:** existing hero images reused, plus 2 new ones (X3, X5).

**Mobile:**

- headline and search first, then a specimen tray of one large pack card;
- the pharmacist portrait sits below the first screen.

**Strengths:**

- the most distinctive and memorable;
- puts real catalogue facts and genuine packs at the centre.

**Weaknesses:**

- It depends heavily on pack photography, and only 12% of products have real
  photos, all with unconfirmed licences.
- The editorial grid is harder to scan for a buyer in a hurry.
- The most front-end work.

## Direction D (recommended): "Counter to Catalogue"

This takes A's clarity and adds B's emotional depth in just three photo
moments, each tied to one step of the journey. The page reads as one walk:
from the counter, through the catalogue, to the list.

**Page:**

1. **Hero: the counter (counter-final).** Search, two real packs and the
   list. Release fixes, plus a three-way switch under search: Medicines /
   Manufacturers / Countries.
2. **Discover: "The catalogue on the counter."**
   - Photo X2 (empty oak counter stage) as the backdrop.
   - 4–6 genuine verified packs stand on it as real HTML cards.
   - Group chips (the 7 groups) swap which real products stand there, with
     a gentle fade that respects reduced motion.
   - Phones get a horizontal swipe row on an oak strip.
3. **Explore: what a listing tells you.**
   - One real product page fragment (composition, strength, maker, pack
     photo or honest illustration).
   - Beside it, photo X3 (documents) and links to the WHO-GMP, CoA and
     supplier guides.
4. **Add and review: the list.**
   - Photo X1 (two pharmacists reviewing a list) next to the live quote list
     component and the four honest steps (business check → supplier quote →
     your regulator).
5. **Manufacturers and countries:** a typographic index of the 13
   manufacturers and the US, UK and AU notes. No photo.
6. **FAQ and closing band:** photo X5 (hand writing a list) and two actions,
   "Search medicines" and "Start a business enquiry".

**Photography:** the hero plus 4 new scenes (X1, X2, X3, X5) and 2 phone
versions (X1, X2). Photo X4 (global buyer) is optional and only if it passes
the honesty test.

**Mobile:**

- the hero as today (real card and main button on the first screen);
- each later section opens with real controls first and the photo second, so
  a phone never scrolls through decoration to reach something to tap;
- target length about 6,000 px at 390, down from 10,359.

**Interactions:**

- a short "settles into the list" animation when a pack is added (pack
  thumbnail to the list chip);
- group chips swapping the counter products;
- hover lift on cards;
- all of it off under reduced motion.

**Why D wins** (1 = weakest, 5 = strongest):

| | A | B | C | D |
|---|---:|---:|---:|---:|
| Brand identity | 3 | 4 | 5 | 5 |
| Customer comprehension | 5 | 3 | 3 | 5 |
| Emotional engagement | 3 | 5 | 4 | 4 |
| Trust | 4 | 4 | 4 | 5 |
| Product discovery | 4 | 4 | 5 | 5 |
| Conversion potential | 4 | 3 | 3 | 5 |
| Mobile usability | 5 | 3 | 3 | 4 |
| Performance | 5 | 3 | 4 | 4 |
| **Total (of 40)** | **33** | **29** | **31** | **37** |

D keeps the proven hero and adds only photos with a job:

- one to show the catalogue;
- one to show careful checking;
- one to show the list.

It ends with a real action. A carousel is not used: every story stays on the
page, and nobody waits for a slide.

## Next step after the owner's choice

Stage 2 is free. Build the chosen direction at `?home=g` using the stand-in
images and the existing generated photos in place of X1–X5. Check it in Chrome
and at all widths. The default homepage stays as it is.

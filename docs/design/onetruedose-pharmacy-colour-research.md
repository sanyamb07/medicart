# OneTrueDose pharmacy colour research

31 December 2026. Captured with a headless browser at 1440×900 and 390×844.
Screenshots and raw measurements are kept outside the repository (design
scratch folder: `research5/`, `colours/result.txt`, `colours/result2.txt`).

## How the values were measured

A script opened each home page and read the **computed** colours of
the page background, the header, buttons larger than 40×20 px (weighted by area,
first 2,000 px of the page) and the most frequent link colour. White and black
were left out of the button list. These are values seen on one visit on
30–31 December 2026: seasonal campaigns change them, and they are not taken
from any brand guideline. Where a value is a reading, it is marked
**observed**; everything in the concepts section is **proposed** by us.

Sites that showed a bot check or "access denied" were left alone (not
retried, not worked around): CVS, Boots, Superdrug, Hims, Ro. Costco's pharmacy
URL returned "page not found".

## Observed: pharmacy sites

| Site | Page background | Main brand or action colour (observed) | Warm or second colour (observed) | Link / text (observed) | Hero approach (from the screenshot) |
|---|---|---|---|---|---|
| Amazon Pharmacy (US) | #FFFFFF | teal #0C8281, links #037575 | orange button #FFB447 | navy #232F3E | Product-led: a rendered pill bottle and pack on a large teal circle; no people |
| Walgreens (US) | #FFFFFF | charcoal buttons #413D3C | red #E62600, maroon promo bands | #413D3C | Promotion grid, coupons; retail and discount look |
| Chemist Warehouse (AU) | #FFFFFF | blue #0053A3 | yellow promotional panels | #171717 | Sale banner with product packs |
| Apollo Pharmacy (IN) | #FFFFFF | deep teal #165D59 (band and headings) | pastel tiles #E9FAEE, #FFF3D6, #FCEDF2 | #121414 | Teal band with illustrations and a central search |
| Tata 1mg (IN) | #FFFFFF | coral #FF6F61, #FF5443 | light grey #F0F2F5 | #181A1F | Advertising carousel |
| PharmEasy (IN) | #FFFFFF | grey-blue #4F585E, teal-green headline | — | #30363C | Discount headline, doctor cut-out, central search |
| Netmeds (IN) | #FFFFFF | aqua #1ECCB0 | teal header band | #141414 | Advertising carousel |
| LloydsPharmacy (UK) | #FFFFFF | green #29873C | lime #93C846, red #B6181F | #29873C | Photo hero (dimmed by sign-up overlay) |
| Capsule (US) | #FFFFFF | navy blue field; teal links #007566, #008573 | red button #E72608, yellow shapes | — | Bold colour field with geometric shapes, no photo |
| Truepill / Fuze Health (US) | #FFFFFF | deep green #226D54, #004D40 | neon green #69FF47 | — | Full-bleed deep green with a pill bottle held in a hand |

## Observed: premium design references

| Site | Background | Action colour (observed) | Text (observed) | Lesson |
|---|---|---|---|---|
| Apple | #FFFFFF, header #FAFAFC | blue #0071E3, links #0066CC | #1D1D1F | One action colour, near-black text, a lot of white |
| Stripe | #FFFFFF | violet #533AFD | slate #50617A | A single distinctive hue makes the brand recognisable |
| Airbnb | #FFFFFF | near-black #222222 buttons | #222222, grey #6C6C6C | Neutral interface, so the photographs carry the colour |
| Aesop | #FFFFFF, cream #FFFEF2 | grey #EFEFEF | — | Warm off-white for a premium, calm feel |
| Headspace | #FFFFFF, warm #F9F4F2 | blue #0061EF, charcoal #2D2C2B | #44423F | Warm neutrals beside one bright action colour |

## Patterns, and why they work

1. **White page.** Every pharmacy site measured uses #FFFFFF as its page
   background. Packaging photography is shot on white, so a white page makes
   packs look clean and true to colour. An ivory page (our current #FAF9F5)
   makes white packs look slightly grey beside it.
2. **One cool, saturated hue carries the brand.** Six of the ten use a teal or
   green (Amazon, Apollo, Netmeds, Lloyds, Truepill; Capsule's links). Teal sits
   between "medical blue" and "health green": calm, clean, and not the blue
   of banks and hospitals.
3. **A warm colour is used sparingly.** Amazon's orange, Capsule's red,
   1mg's coral. It marks one thing (a button, a badge) and adds human warmth to a
   cool palette. Used widely (Walgreens, 1mg), it reads as discount retail.
4. **Dark, near-black text, often tinted toward navy or charcoal** (#232F3E,
   #1D1D1F, #181A1F): softer than pure black, still high contrast.
5. **Tints for sections**, not colour blocks everywhere (Apollo's pastel tiles,
   Apple's #FAFAFC). Large saturated areas are kept for one hero band or footer.
6. **Heroes are product-led or colour-led more often than people-led.** The
   strongest (Amazon, Truepill, Capsule) use one big shape or colour field and a
   single product image; stock "people in a pharmacy" photos were rare.

## What to avoid (seen in the sample)

- Several loud colours at once and dense coupon grids (Walgreens, Tata 1mg):
  discount-market feel.
- Hospital blue on white everywhere: clinical and cold.
- Neon accents (Truepill's #69FF47): tech start-up, not pharmacy.

## What this means for OneTrueDose

OneTrueDose sells by quotation to businesses, with no prices or sales. A
discount-retail palette (red and yellow) would be wrong for it. The research
points to: a white page, one confident teal or green, deep navy or charcoal
text, light tints for sections, and one small warm accent. The six concepts
in `onetruedose-colour-system.md` test this against the alternatives (blue,
forest green, warm ivory) in the real site.

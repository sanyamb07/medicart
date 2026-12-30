# OneTrueDose image inventory

Every lifestyle photograph on the site, where it came from and where it is used.
Contact sheet of the final crops: `onetruedose-photo-contact-sheet.jpg`.

## Licence

All photos below come from Pexels and are used under the Pexels License
(https://www.pexels.com/license/):

- free for commercial use
- no attribution required (credit is kept here anyway)
- allowed to be cropped and edited

Two limits apply:

- The people shown must not appear to endorse OneTrueDose.
- Unaltered copies must not be sold or redistributed as stock.

The Pexels API was not available, so each photo was found by searching
pexels.com in a browser. Each photo page was opened to record its photographer
and title. Downloads use the Pexels CDN at up to 2400 px wide
(`https://images.pexels.com/photos/<id>/pexels-photo-<id>.jpeg?w=2400`).

## How the files were processed

- Cropped for each slot.
- Light grade: brightness +1%, saturation −5%; colours otherwise unchanged.
- Metadata stripped.
- Saved as WebP, quality 80.
- Files live in `apps/web/public/img/photos/` and are named `<slot>-<width>.webp`.
- The `Photo` component (`src/components/Photo.tsx`) serves them with `srcset`
  and `sizes`, so each screen loads the smallest file that fits.
- All 47 files total about 1.0 MB. A visitor loads only a few. Photo weight on
  the home page, measured on the production build:
  - desktop (1x screen): 88 KB for the whole page;
  - high-density phone (390 px wide, 3x screen): 188 KB, of which the hero is
    35 KB.

## Photos in use

| Slot (files) | Used in | Pexels ID and page | Photographer | Alt text |
|---|---|---|---|---|
| hp8 (480/800/1200, 4:5) and hp8-m (480/800/1200, 4:3) | Home hero: photo in an arch on the teal colour field (from 1024 px), a 4:3 band below the actions on smaller screens | 8972319 https://www.pexels.com/photo/8972319/ | SHVETS production | A smiling woman in a pink shirt using her phone at a table |
| individuals (480/800/1200, 16:9) | Home "Looking for a medicine?" card; Contact "For individuals" card (tablet and desktop only) | 7190930 https://www.pexels.com/photo/woman-sitting-beside-white-table-holding-white-box-7190930/ | Pavel Danilyuk | A woman at her kitchen table reading the label on a medicine box |
| business (480/800/1200, 16:9) | Home "Buying for a business?" card; Contact "For businesses" card (tablet and desktop only) | 13119976 https://www.pexels.com/photo/professional-pharmacist-in-modern-drugstore-space-for-text-13119976/ | Abdul batin | A man taking a medicine box from a shelf of stock |
| support (480/800/1200, 1:1) | Home "Talk to us" | 4307664 https://www.pexels.com/photo/young-bearded-man-of-eastern-origin-texting-on-mobile-phone-4307664/ | Ketut Subiyanto | A smiling man reading a message on his phone |
| about (480–1600, 2:1) | About page header | 3791664 https://www.pexels.com/photo/cheerful-senior-mother-and-adult-daughter-using-smartphone-together-3791664/ | Andrea Piacquadio | A young woman showing an older woman something on her phone on a park bench |
| guides (480–1600, 2:1) | Guides index header | 8670519 https://www.pexels.com/photo/woman-holding-a-medicine-container-8670519/ | Mikhail Nilov | A woman reading the label on a medicine bottle |
| cat-antibiotics (160/480/800) | Categories page row | 3850681 https://www.pexels.com/photo/bowl-of-medication-pills-3850681/ | ready made | decorative (category name is beside it) |
| cat-cold-immunity | Categories page row | 36689348 https://www.pexels.com/photo/ginger-lemon-tea-with-honey-for-a-healthy-boost-36689348/ | Lusynda | decorative |
| cat-diabetes-care | Categories page row | 11081349 https://www.pexels.com/photo/close-up-of-a-glucometer-11081349/ | Towfiqu barbhuiya | decorative |
| cat-digestive-care | Categories page row | 128865 https://www.pexels.com/photo/red-strawberry-and-raspberry-on-white-ceramic-bowl-128865/ | Life Of Pix | decorative |
| cat-pain-relief | Categories page row | 10965801 https://www.pexels.com/photo/clear-drinking-glass-with-water-10965801/ | Engin Akyurt | decorative |
| cat-skin-care | Categories page row | 7691160 https://www.pexels.com/photo/close-up-shot-of-skincare-products-7691160/ | ROMAN ODINTSOV | decorative |
| cat-vitamins-supplements | Categories page row | 13534590 https://www.pexels.com/photo/a-close-up-of-softgel-capsules-13534590/ | Odin Mcraig | decorative |

The three photos used on more than one page are individuals, business and
support. The alt text describes what is in each photo. It never calls the people
staff, customers, pharmacists or suppliers of OneTrueDose.

## Replaced

On 31 December 2026 the hero changed again, to Pexels 8972319 (SHVETS
production), after ten concepts were compared in the real page
(`onetruedose-hero-comparison.md`). The previous hero, 8657375 (cottonbro
studio), is kept only as a dev-server preview (`?hero=a`).

The first Pexels hero (7551643, Kampus Production, "young man helping older
man") was replaced by 8657375 on 31 December 2026 after three hero concepts
were compared (`onetruedose-design-strategy.md`). Its files were removed.

These rawpixel CC0 photos from the earlier visual pass have been replaced. Their
files were removed from `public/img/people/`:

- moment (rawpixel 5925230)
- individuals (5925904)
- business (11515755)
- support (5928182)

## Slots deliberately left unchanged

| Slot | Why |
|---|---|
| Pharmaceutical suppliers India page header | The good candidates are all warehouses or stockrooms. A warehouse photo there would suggest OneTrueDose runs its own warehouse, so the page keeps its current design. |
| Home category tiles | They already show real pack photos from the catalogue. Real packs beat stock. |
| Product pages, catalogue, manufacturer pages | Real manufacturer pack photos only. No stock photos. |
| Business enquiry form, quote list, AI page, trust pages, country pages, enquiry status, 404 | Kept minimal, as the image audit decided. Country pages get no photo of any place, because OneTrueDose has no premises there. |

## Not used

Product photos come from the catalogue (manufacturer pack photos) and are not
listed here. No AI-generated images are used. No stock photo stands in for a
medicine pack, maker logo, licence or premises.

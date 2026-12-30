# OneTrueDose image audit (31 December 2026)

Customer-facing pages checked in the browser and in the code. Admin, platform,
affiliate, cart/checkout and payment pages are not shown on OneTrueDose
(quotes-only build) and are out of scope.

## Image types found in the code

| Type | Where | Decision |
|---|---|---|
| Real manufacturer pack photos (`ProductImage`) | Product cards, product pages, search suggestions, quote list, compare, home rails and tiles, manufacturer cards | Keep. Never replaced by stock. |
| Drawn dosage-form pictures (`public/img/forms/*.svg`), labelled "Illustration, not the pack" | Products with no photo | Keep: honest placeholder |
| Demo product drawings (`public/img/products/*.svg`) | MediCart demo data only | Leave |
| Lifestyle photos (`public/img/people`, `Photo.tsx`) | Home hero, two customer cards, "Talk to us" | Replace with better Pexels photos |
| Maker monograms | Manufacturer cards without a photo | Keep |

## Page by page

| Page | Today | Needs photography? | Plan |
|---|---|---|---|
| Home | Hero arch, two card photos, support photo, real packs | Yes | Better, more personal photos for each spot; category tiles may get one consistent photo set |
| Product page | Real pack photo | No stock | Keep real pack only |
| Catalogue, search, manufacturer pages | Real packs, monograms | No | Keep |
| Categories page (/categories) | Icon list | Yes | One photo per category from one consistent set |
| About | Text only | Yes | One warm header photo (care at home) |
| Contact (/enquiry, /businesses) | Two text cards | Yes, small | One photo per card (individual at home, business buyer) |
| Guides index | Text list | Yes, small | One editorial header (hands reading a medicine box) |
| Finding suppliers in India | Text and table | Yes, small | One header showing a pharmaceutical business setting, with no claim it is OneTrueDose |
| Business enquiry form | Form | No | Keep focused on the form |
| Quote list (empty) | Icon | No | Keep minimal |
| Assistant page (/ai) | Input | No | Keep minimal |
| Trust & safety | Text | No | Stays plain: it is about facts |
| Country pages (/uk, /us, /au) | Text | No | A photo could suggest a local presence that does not exist |
| Enquiry status, not found | Small forms | No | Keep minimal |

Pexels photos must not be used for any specific product, manufacturer or as
OneTrueDose staff, customers or premises.

# OneTrueDose UX audit

Audit date: 31 December 2026. 25 customer-facing pages were opened in a real
browser at desktop (1440 px) and phone (390 px) widths and checked for:

- broken images and console errors;
- sideways overflow;
- heading structure;
- accessibility, with axe-core 4 against WCAG 2.0, 2.1 and 2.2 AA.

## How the site works today (checked in the running app)

- **Search:** an autocomplete in the header (and the hero on desktop) matches
  brand, salt and maker. Misspellings still match.
- **Discovery:**
  - category pages, manufacturer pages and ingredient pages;
  - filters by category, form, maker and "has pack photo".
- **Enquiry:**
  - "Add to quote" builds a list (/quote);
  - the list goes out by the enquiry form, email or WhatsApp;
  - businesses use /business-enquiry;
  - the reference (QR-…) can be checked at /enquiry-status.
- **Help:**
  - OneTrueDose AI (/ai) is an automatic assistant and says so;
  - the WhatsApp channel has fixed opening messages that never name a medicine.
- **Country pages:** /us, /uk and /au explain who may enquire and what
  OneTrueDose cannot do there.
- **SEO:** titles, descriptions, canonicals, breadcrumbs JSON-LD, prerendered
  pages, and noindex on the 404 page.

## Findings and what was done

| # | Finding | Priority | Action |
|---|---|---|---|
| 1 | Inner pages looked like plain documents, and title sizes varied (24 to 36 px) | Trust and brand | One `PageHeader` on 14 page types |
| 2 | Category pages gave no visual cue | Discovery | Category photo in the header; photo thumbnails on /categories |
| 3 | The business form gave no sense of what happens after sending | Conversion | "What happens next" panel, built from existing wording only |
| 4 | The 404 page was a dead end | Usability | Search box added |
| 5 | The skip link came after the top banner in the tab order | Accessibility | Skip link is now the first focusable element |
| 6 | Product page breadcrumb links were too small to tap on phones (axe target-size) | Accessibility | Taller tap area |
| 7 | /ingredients/cetirizine returns "page not found" | Content | Not a bug: there is no single-ingredient cetirizine page. Left alone. |
| 8 | The Privacy page says "used only to fulfil your orders and meet pharmacy record-keeping rules", but OneTrueDose takes no orders | Content accuracy | **Owner decision needed.** The wording was not changed. |
| 9 | The home hero line "Outside India, for licensed businesses only…" is live wording | Content | Unchanged (owner wording) |
| 10 | Tapentadol, an opioid, is listed while the banner says "We do not deal in NRx or narcotic products" | Compliance | **Owner decision needed.** Never delist without approval. |

## Not changed, on purpose

- Product pages, product cards and manufacturer cards: these are real pack
  photos and an already clear layout. Another session owns parts of the
  product page.
- Quote list, enquiry status, AI page and forms: these are functional pages,
  kept minimal.
- Header, footer and mobile tab bar: consistent and accessible already.

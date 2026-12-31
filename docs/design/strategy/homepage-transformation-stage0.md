# OneTrueDose homepage transformation: Stage 0 audit and research

Written 31 December 2026 on branch `otd/batch1-enquiry`. Everything here was
checked locally:

- the local test API on port 8091;
- the preview build on port 5177;
- headless Chromium;
- the owner's Chrome.

Nothing was deployed, pushed or sent. Competitor screenshots are kept privately
in `~/onetruedose-media/design-research/` and are not in the repository.

## 1. What OneTrueDose actually is (from the code and data)

### Catalogue (local test copy of the database)

- **Products:** 3,312, all marketed in India and listed for enquiry in the
  India market.
- **Market rows:** US, GB, AU, NZ and AE exist in the database but are
  disabled. Only IN is live.
- **Genuine pack photographs:** only 409 products (12%).
  - The other 2,903 show a drawn placeholder: "Illustration, not the pack".
  - All 412 genuine photos have licence status UNCONFIRMED.
- **Manufacturers:** 13 on the public manufacturer list, including Healing
  Pharma India, Cipla, GSK Pharmaceuticals, Torrent and Alkem.
- **Medicine groups:** 7. There are also 1,018 drug monographs and 23 FAQs.

### Public surfaces

- search with voice input;
- product pages;
- `/ingredients`;
- `/manufacturers`;
- country notes at `/us`, `/uk` and `/au`;
- three sourcing landing pages;
- eight guides, including WHO-GMP checks, Certificates of Analysis, supplier
  evaluation and an enquiry template;
- trust topics;
- the quote list (`/quote`);
- the business enquiry form;
- enquiry status;
- the AI assistant;
- WhatsApp in link mode.

### Journey, as built

Search or browse → product page → Add to quote → `/quote` → enquiry form → a
reference number → a reply by email.

The checks that follow are stated honestly on the enquiry page:

1. business check;
2. supplier quote;
3. the buyer's own regulator.

This is the DISCOVER → EXPLORE → ADD → REVIEW → SEND flow the brief describes.
The homepage has to explain it, not invent it.

### What this means for the design

- **Genuine packs are scarce, and their licence is unconfirmed.**
  - A homepage can feature the 409 real packs, but it must never look as if
    every product has one.
  - Before packs become a dominant visual element, the owner should confirm
    the licensing position (decision D3 below).
- **International ambition is real but early.**
  - The honest international story is "licensed businesses abroad can find
    Indian-marketed medicines and enquire".
  - "We supply your country" would not be honest.
  - The US, UK and AU notes are real pages and must stay visible.

## 2. Current homepage (live 907636e, the default)

### Sections, in order

1. hero with arch photo;
2. benefit strip;
3. two paths;
4. medicine groups;
5. product rail;
6. business banner;
7. manufacturer showcase;
8. assistant band;
9. quality guides;
10. talk to us;
11. FAQ;
12. closing band.

That is 12 sections. The page is 10,359 px long at 390.

**Strengths:**

- the best search in the field;
- honest wording;
- the business journey;
- accessibility (Lighthouse 100);
- no pop-ups.

**Weaknesses** (from `docs/design/onetruedose-current-homepage-audit.md`,
re-confirmed today):

- The hero photo (a woman smiling at a phone) says nothing about medicines.
- No product appears until about 2,800 px on desktop and about 3,700 px on
  phones.
- Many cards of equal weight compete with the two main actions.
- The category row scrolls sideways at 1440.
- The page is very long on phones.

**Site-wide bug found today:** on some loads the footer briefly sits near the
top before the page content arrives, then jumps down.

- Lighthouse layout shift: 0.16 on mobile and 0.31 on desktop.
- The same happens on every version tested. It is not caused by any hero.
- Fix it before release, for example by reserving the height of the main
  content while the route loads.

## 3. Dispensary Counter experiments (all in the real page)

Checked at 2560, 1920, 1440, 430, 390, 375 and 360. Screenshots are in
`docs/design/assets/final-decision/`, including `mobile-375-all.jpg` and
`desktop-2560-default-vs-final.jpg`.

| Version | Score | First medicine card on a phone (390) | Main button (390) | Notes |
|---|---:|---|---|---|
| counter-final (high) | **89** | 641 px, first screen | 711–759 px | Plain wall carries the headline with no overlay; same pharmacist on desktop and phone |
| counter-a (medium) | 86 | 664 px | 718–766 px | Needs a CSS fade behind the headline |
| counter-b (medium) | 84 | 664 px | 718–766 px | Its desktop pharmacist doesn't match the phone image |
| counter (stand-in) | n/a | 652 px | 716–764 px | Flat drawing; fallback only |
| Current default | 7/10 on the old scorecard | 3,704 px (about 4.4 screens down) | 527–575 px | Faster to the button; no product until far down |

### Lighthouse (preview build, one run each, not prerendered)

| | Perf. mobile | Perf. desktop | LCP mobile | LCP desktop | CLS mobile / desktop | Page weight |
|---|---:|---:|---:|---:|---|---:|
| Current default | 76 | 67 | 3.8 s | 2.1 s | 0.164 / 0.311 | 522 / 626 KB |
| counter-final | 78 | 84 | 4.2 s | 2.0 s | 0.002 / 0.003 | 513 / 582 KB |
| counter-a | 79 | 87 | 4.1 s | 1.9 s | 0.002 / 0.003 | 505 / 602 KB |
| counter-b | 73 | 82 | 4.0 s | 2.1 s | 0.164 / 0.002 | 505 / 582 KB |
| stand-in | 79 | 71 | 4.0 s | 1.6 s | 0.002 / 0.312 | 462 / 491 KB |

- Accessibility, best practices and SEO scored 100 on every run.
- The performance differences come mostly from the footer bug landing in some
  runs and not others. They are not caused by the hero images.

**Images:**

- WebP with `srcset`.
- Desktop file sizes: 92 KB at 1440 and 222 KB at 2560.
- Phone file size: 79 KB.
- Correct intrinsic dimensions; layout shift from the hero is about zero.

**Accessibility:**

- axe found no violations at 1440, 1920, 390 or 360.
- Text sits on plain wall, so contrast passes.

**Function** (in Chrome on counter-final, nothing submitted):

- search for "amlo" gives suggestions, then a results page;
- Add to quote and remove both work, and the counter list and header count
  update;
- `/quote` and the business enquiry form load;
- no console errors.

### Verdict

counter-final is the strongest hero so far and the only one above 85. It
improves the first screen over the current homepage:

- a real medicine card and the list are visible on phones;
- the photo is about pharmacy, not phones.

**To fix before release:**

1. At 2560 the photo stops at 1920 px and shows hard edges. Feather the edges,
   or extend the image wider.
2. The "Popular" search chips are hidden between 1366 and 1699 px.
3. The phone hero has no search of its own; only the header search box is
   there, as on today's homepage.
4. Fix the footer bug described in section 2.

## 4. Research: what the best sites do

**Sources:**

- Chrome visits today:
  - Cardinal Health, PharmEasy, Alibaba, Apple, Linear, Stripe and One Medical;
  - Monocle and Mayo Clinic, seen behind their cookie banners;
  - Hims (bot check; skipped).
- Earlier sessions: Boots, PharmEasy, Capsule, Apollo, Lloyds, Cost Plus,
  1mg, Netmeds, Chemist Warehouse, Walgreens, McKesson, Cencora and Amazon
  Pharmacy.

| Question | What the leaders do | Lesson for OneTrueDose |
|---|---|---|
| Trust | Alibaba: "Verified Supplier", "order protection" in a strip under search. Cardinal Health: calm type, real lab people. Cost Plus: shows its pricing rule. | Trust comes from concrete, checkable statements placed next to the action. OneTrueDose has real ones: "An enquiry is not an order", the four-step check, guides on WHO-GMP and CoA. Put them beside the list, not in a far-off section |
| Emotional connection | One Medical: one large human portrait, a warm palette, generous serif type. Mayo: cinematic image, one sentence. | One human, doing one real thing, is stronger than collages. Counter-final already does this |
| Real products | Alibaba and Chemist Warehouse: product grids from the first screen. Apple: one product, huge and isolated. | Show a few genuine packs large and well lit, not a dense grid. Only 12% have real photos, so curate |
| Search discoverability | PharmEasy and Alibaba put search at the centre of the first screen, with modes (image or file search, WhatsApp, upload prescription). | Search stays the main control; voice and "add by name" are OneTrueDose's equivalents |
| Guiding new visitors | Alibaba: tabs for Products / Manufacturers / Worldwide. Stripe: one sentence, one button, proof logos. | A three-way switch (Medicines / Manufacturers / Countries) answers "what can I find here" in a second |
| Complex information made simple | Linear and Stripe: one claim per section, the real product interface as the illustration. | Use the real quote list and real product cards as the illustrations, not drawings |
| Approachable professional service | Cardinal Health stays corporate-cold. One Medical makes care feel personal. | OneTrueDose can be the warm professional: pharmacy craft plus business clarity |
| Photography and conversion | The best sites leave copy space in the photo and keep text off busy areas; PharmEasy's cartoon doctor shows the cheap alternative. | Compose each photo for its exact text block and breakpoint, as with counter-final |

**Gap no competitor fills:** a premium, human, pharmacy-craft experience with
genuine packs and an honest business enquiry flow. Consumer pharmacies are
promotional; B2B suppliers are corporate and show no catalogue. OneTrueDose
can own the space between them.

## 5. Owner decisions this audit raises

- **D1:** Keep counter-final as the homepage hero (recommended), or try a new
  hero direction?
- **D2:** Approve the release fixes in section 3: the 2560 edges, the search
  chips, phone search and the footer layout shift.
- **D3:** Pack-photo licensing. All 412 real photos are UNCONFIRMED. Is the
  owner comfortable featuring them prominently?
- **D4:** Approve the creative direction and the image exploration batch (see
  the directions and image production plan documents).

# Direction D — complete readiness audit

31 December 2026 · audit only, nothing changed · preview `http://localhost:5177/?home=g&hero=g-final` at local commit `9acc572`

Screenshots: `docs/design/assets/direction-d/readiness-audit/` (33 files; names are listed beside each finding).

**How this was checked, and its limits**

- **Chrome (the owner's browser, the extension):** I read the whole Direction D page top to bottom at 1440 px, inspected and used the hero, the medicine-group chips, the cards, the list and the country box, and looked at the benchmark sites. Chrome could not be resized below the window's size, so the **1920, 768, 390 and 360 px views come from headless Chromium (Playwright)**, not from the extension.
- **Headless Chromium:** screenshots at five widths, measurements, the journeys, keyboard order, a 55-link sweep, axe, Lighthouse (three runs of the preview, two of the live site).
- **Repository and data:** code, the five guide content files plus three built-in guides, the country pages, the server configuration, the local catalogue database (read-only), and the live API's public contact settings (read-only).
- **Not done:** no testing with real buyers, screen-reader listening, or devices other than emulated ones. No enquiry was sent; no images were generated; nothing was spent.

---

## 1. Executive summary

Direction D has the strongest first screen OneTrueDose has had: a real-looking pharmacy, the owner's headline, search, a real catalogue card and the enquiry button all within the first phone screen (the current homepage reaches its first "Add to quote" at about 3,700 px). Search, the list, the product pages and the country pages all work, and the regulatory wording is careful and honest.

**It is not ready to be the default homepage yet.** Not because it looks wrong, but because of four concrete things:

1. **Three placeholder photos are visible**, each with a "Stand-in photo" label, and two of them no longer match the new hero (a different room and pharmacist; a lifestyle stock shot of a woman in denim holding a pill bottle). Shipping that would undo the credibility the hero builds.
2. **Direction D only exists as a preview switch.** Several parts depend on the `?home=g` query setting (`document.documentElement.dataset.home === "g"`) and on decisions made from the browser width at first render. The live site serves each page as prerendered HTML and then hydrates it (`hydrateRoot`); this page has never been prerendered or hydrated, and as written it would produce hydration mismatches on phones.
3. **The enquiry path is muddled at the moment of action.** The page offers "Start a business enquiry", "Review and send", "Open your list", "Enquire from India", WhatsApp and Email, and it never says plainly which one a pharmacy should press, or what an individual should do.
4. **The local WhatsApp number differs from live** (configuration, not code; details in section 11). It must be checked in the release build before going live.

None of these needs a new image. With the P0 list in section 13 done, I would expect the page to score in the low-to-mid 80s on the scale below. Today it scores **70/100**.

**Verdict: NOT READY — SIGNIFICANT WORK REQUIRED** (bounded work, not a redesign; see section 15).

---

## 2. What OneTrueDose actually is

From the code, the content and the configuration:

- **A catalogue of medicines marketed in India.** 3,312 products in the local database; the page reports 3,230 visible, 408 with the maker's own pack photo, and the rest with a clearly marked illustration. 13 manufacturers, 7 groups, about 1,018 ingredient (monograph) pages. Market switches: only India (IN) is live; US, GB, AU, NZ and AE are disabled.
- **A quote list and enquiry service.** Visitors add medicines with quantities. The list is stored on the device until it is sent. Sending goes through the quote page (`/quote`: list → details → review and send; WhatsApp is the visible send channel) or the business enquiry form (`/business-enquiry`). Staff check business enquiries; a licensed supplier quotes. OneTrueDose does not sell, stock, dispense or deliver, and takes no payment.
- **Who it serves.** Licensed businesses outside India (pharmacies, wholesalers, importers, procurement teams), and buyers in India. The US page says plainly that it does not take enquiries from US individuals.
- **Trust content.** Eight buyer guides (five content files: WHO-GMP, documents to request, evaluating a supplier, the enquiry template, reading a CoA; three built into the pages: reading a listing, the sourcing checklist, prescription-medicine advertising in the UK and Australia). Every guide is honestly marked "Not yet reviewed by a pharmacist or a lawyer". Country pages (US, UK, Australia) are excellent: specific, sourced, and full of "listing does not mean approval" statements.
- **Channels.** WhatsApp, email and SMS, all from server settings. The AI assistant and voice search are present.

What it is not: a pharmacy, a manufacturer, a shipper, or an open marketplace. Direction D's copy mostly respects that.

---

## 3. Full-page visual audit

Files: `desktop-1440-00-full-page.jpg`, `mobile-390-00-full-page.jpg`, `tablet-768-00-full-page.jpg`, `desktop-1920-00-full-page.jpg`, `mobile-360-00-full-page.jpg`.

| | 1440 | 1920 | 768 | 390 | 360 |
|---|---|---|---|---|---|
| Page height | 5,270 px | 5,286 px | **8,069 px** | 7,204 px | 7,292 px |
| Main headings (h1) | 1 | 1 | 1 | 1 | 1 |
| Visible "Stand-in photo" labels | 3 | 3 | 3 | 3 (two photos are hidden on phones; one is still shown) | 3 |
| Console errors | 0 | 0 | 0 | 0 | 0 |
| Sideways scrolling | none | none | none | none | none |

Section order (headings h2): The catalogue, set out on the counter · Know exactly what you're asking for · One list. One enquiry. · Browse by manufacturer · What you need to know for your country · Start with one medicine.

**What works as a whole:** a clear story in the right order (find → check → list → who can buy → start); consistent warm ivory background; honest numbers; restrained typography.

**What breaks the whole:**

- **The photographic language changes below the hero.** The hero is the emerald-lacquer pharmacy with two pharmacists in tunics. Below it: an oak-drawer room with a man in navy (List it), a woman in denim holding a pill bottle (Check it), and the counter-final pharmacist (closing). That makes three settings and four people in one scroll, which reads as stock, not campaign.
- **The colour story drifts.** The hero's emerald, walnut and stone appear nowhere else; the counter in Find it is pale oak in CSS; the country box is navy.
- **Tablet is long** (8,069 px at 768) because the phone layout runs up to the large breakpoint.
- **The floating "Ask OneTrueDose AI" button** sits over content while scrolling. At rest at 1440 it covers part of the last card's "Add to quote" in Find it. This button is shared with the rest of the site.

---

## 4. Section-by-section assessment

### A. Header and navigation (`desktop-1440-02-header.jpg`, `mobile-390-02-header.jpg`)

- **Verified:** The brand mark and name are clear. The skip link comes first in keyboard order (Tab order: Skip to content → top-banner link → logo → OneTrueDose AI → Quote list → Saved → groups). Phones show the logo, AI, Saved and the list, with a bottom tab bar.
- **Defects and problems:**
  - **Two rows at desktop:** 7 medicine groups plus Business enquiry, Manufacturers, Trust & safety and Help. The group row is cut at 1440 ("Ski…" plus an arrow). Groups duplicate the Find it chips.
  - **The header list count includes past requests** (`useQuoteList().length + useQuoteRequests().length`). In the owner's Chrome it said "Quote list 1" while the list on the page said "0 medicines". That is confusing.
  - **Guides and countries are not in the header,** although they are the main trust content.
  - **The top banner** ("Send an enquiry to the seller 1-on-1 · 100% contact privacy") is owner wording; leave it. On phones it takes three lines (about 60 px) above the logo.
- **Judgement:** The header is the site-wide component and still looks like the older, busier site next to the new hero. It doesn't need redesigning for launch, but trimming it is the second-biggest visual win.

### B. Hero — see section 5.

### C. Find it (`desktop-1440-04-find-it.jpg`, `mobile-390-04-find-it.jpg`)

- **Verified:**
  - Seven group chips with real counts switch the cards (Antibiotics → Diabetes Care tested: "Amoxyheal Cv 1000mg" became "Acarboz 25 Tab").
  - Cards are real listings with the maker's own pack photo, "Rx required", name, composition and Add to quote; add and remove work.
  - The "All 265 in Antibiotics" link works. Phones get a swipe row.
- **Problems:**
  - **Uneven cards:** one tall pack photo (Cefasign) makes its card taller than the rest, and the buttons don't line up.
  - **Empty slots:** groups with fewer than 6 photographed items leave a gap (Cold & Immunity has 5).
  - **Narrow selection:** only medicines with photos are shown. That flatters the catalogue but hides 88% of it; the counts say so, which is honest.
  - **No popular medicines or manufacturer entry point** here; manufacturers come three sections later.
  - **The heading "The catalogue, set out on the counter" is decorative;** it doesn't say what to do.
  - **Text links are small:** "All medicines" and "Ingredients A–Z" are 20 px tall (product names use a stretched link, so they are fine).

### D. Check it (`desktop-1440-05-check-it.jpg`)

- **Verified:**
  - **One real listing:** Metform SR 1000mg — composition Metformin Hcl, strength 1000MG, marketed by Knoll Healthcare Pvt Ltd, prescription medicine (Rx), with Add to quote and "Open the full listing".
  - **Three guide links work.** The product page shows composition, strength, form, manufacturer, Add to quote, WhatsApp and the "Get price and availability" box.
- **Problems:**
  - **The photo is a lifestyle stock image** (a woman in denim holding a pill bottle), a consumer-health image on a business-buyer page, with a visible stand-in label.
  - **The data shows raw formatting** ("1000MG", "Metformin Hcl"). Product pages say "Manufacturer" but this card says "Marketed by"; correct for this listing, but unexplained here.
  - **Missing from the homepage:** nothing explains what the listing does *not* tell you (that is in the country box and the guides, two scrolls away).
  - **Unreviewed guides:** the guides are good but unreviewed, and the homepage links to them as "Checking a supplier" without that caveat. The guide pages themselves carry it.

### E. List it (`desktop-1440-06-list-it.jpg`, `mobile-390-06-list-it.jpg`, `mobile-390-10-quote-list.jpg`)

- **Verified:**
  - Adding three medicines shows them with "Qty 10" and a remove button. "Review and send" opens `/quote` with quantities editable (3 fields), details and review, all in **4 taps from the homepage**.
  - "After you send it" (business checked → licensed supplier quotes → your regulator decides) is the clearest trust copy on the page.
  - No request was sent during any test; the only network writes were none.
- **Problems:**
  - **Too many equal buttons.** On phones, three outlined buttons of equal weight sit stacked: "Open your list", "Start a business enquiry", "Enquire from India". Who should press which is not said.
  - **Individuals and businesses aren't separated.** The difference between the quote list (`/quote`, used by anyone) and the business enquiry form (`/business-enquiry`) is never explained on the page.
  - **The quote page is consumer-shaped.** It asks for an optional prescription photo with consent, and it shows only "Send on WhatsApp". Email is offered on the homepage but not as a send button on that step.
  - **"Qty 10" is a default the buyer didn't choose,** and units ("tablets") only appear on the quote page.

### F. Manufacturers and countries (`desktop-1440-07-makers-countries.jpg`)

- **Verified:**
  - Twelve real manufacturers with listing counts (Healing Pharma India 249 … Ipca 3), plus "A listing is not a partnership with the company."
  - The country box says "Being listed does not mean a medicine is approved or can be supplied in your country", with US, UK and Australia links. The US page wording is precise and sourced (every "approved" or "FDA" mention on it is a limitation, with FDA references).
- **Problems:**
  - **The maker list is a plain text list,** handsome but the least visual part of the page.
  - **Big names imply weight:** GlaxoSmithKline and Abbott appear with 8 and 5 listings, which could read as endorsement despite the line; that line is in small grey text.
  - **The country box is navy,** the only dark block, and visually unrelated to the hero.

### G. Guides, trust and education

- **Coverage:** Eight guides exist; the homepage shows three. The topics you named (evaluating suppliers, product information, WHO-GMP, CoA, enquiry preparation) are all covered by real guides of about 1,100–1,600 words each.
- **Not reviewed:** none has been reviewed by a pharmacist or lawyer, and the guide page says so. Recommend no stronger claims until a named review happens.
- **Missing:** a short FAQ. The current default homepage has one (`CatalogueFAQ`: does OneTrueDose sell, how to get a price, how to pay); Direction D dropped it.

### H. Closing and footer (`desktop-1440-08-closing.jpg`, `desktop-1440-09-footer.jpg`)

- **Closing:** clear ("Start with one medicine.", Search medicines, Start a business enquiry, "Free to search and enquire", AI link). Its photo is the old counter-final pharmacist with a stand-in label.
- **Footer:**
  - Complete: groups, enquiry routes by country, contact (info@onetruedose.com), help, privacy, report a concern, staff login.
  - The first heading says **"Shop"**, wrong for a business that does not sell.
  - The legal paragraph is a dense block of about 150 words in small type: accurate, hard to read.

---

## 5. Human visual review of the Emerald Counter final

Source files read at full size: `docs/design/assets/generated/hero/f2/emerald-desktop-2560x1440-high-20261231T081053.png` and `emerald-phone-1024x1280-high-20261231T081206.png`.

| Aspect | Finding |
|---|---|
| Faces | Natural, attentive, not posed, not looking at the camera. The woman's expression mid-sentence is convincing. The man's face is slightly smooth for a photograph. |
| Hands | Five fingers each; pointing gesture and clipboard grip are anatomically right at 100%. |
| Clothing | Oat linen and charcoal-navy tunics with mandarin collars read as a pharmacy uniform, not lab coats. No badges or logos. |
| Setting | Emerald lacquer, walnut shelving of blank white boxes, stone counter, arched window. Believable as a high-end independent pharmacy. The rows of identical blank boxes are the giveaway that this is staged or generated. |
| Balance | Desktop: the left half is calm wall for the headline and search; the counter gives the cards somewhere to stand. Phone: pair on the right, card on the left; the card touches the woman's shoulder at 360–390 px, not her hands. |
| Legibility | Headline, copy and search sit on the plain wall: high contrast, no scrim needed. |
| Authenticity risk | It is AI-generated, and an expert eye may notice the uniform boxes and the slight smoothness. No law requires disclosure here, but presenting generated people as "our pharmacists" would be wrong. The page doesn't do that, so keep it that way: no captions naming staff. |
| Fit with the business | It shows a pharmacy, people checking a list together, and the counter where products appear. That is the business in one picture. |

**Verdict on the hero: keep it.** It is the best asset on the page. A human (not me) should look at it at full size before launch.

---

## 6. Stand-in replacement strategy (no new images)

The rule I'd apply: **use a photograph only where people or place matter; let real data carry the rest.**

| Section | Today | Recommended treatment | Why |
|---|---|---|---|
| Find it | No photo; real cards on a pale-oak CSS counter | Keep, but restyle the CSS counter in the hero's materials (walnut front, warm stone top, emerald edge) so the cards visibly sit on the same counter as the hero; fix card heights | The real catalogue is the visual; tying the materials links it to the hero without a photo |
| Check it | Stock photo, woman in denim with a pill bottle | **Replace the photo with an annotated listing:** the real Metform SR card enlarged, with 4–5 typographic callouts (composition, strength, marketed by, Rx status, "what this doesn't tell you → your regulator / the CoA guide"), drawn in HTML/CSS/SVG | Shows exactly what a buyer learns, uses real data, can't be mistaken for packaging we invented, and is the most distinctive idea available |
| List it | Photo of a man in navy at the old drawers | **Use a crop of the approved emerald final** (hands and clipboard, about 1,000 px wide from the 2560 original), or drop the photo and let the live list fill the width, styled as a paper list on stone | Reuses the approved campaign image (cohesive, already paid for, already ours); or puts the actual tool centre stage |
| Closing | Old counter-final pharmacist | **No photo:** an emerald-lacquer colour panel with a thin walnut and stone base (CSS), or a no-people crop of the emerald final (shelving and plant) | Ends on the brand colour; avoids a third pair of faces |

Things I rejected: catalogue pack photos as decoration (all 412 photo files are marked licence **UNCONFIRMED** in the database, fine on their own listings by earlier owner decision, risky as large decorative art); generic stock; interface screenshots of the quote page (it is consumer-shaped today, see 4E).

---

## 7. Content and messaging audit

**Five-second test:**
- **Desktop:** yes. Headline, the line "Search more than 3,000 medicines marketed in India… receive a quotation from a licensed supplier", search, a card. Clear.
- **Phones:** partly. The eyebrow "Medicine sourcing for licensed businesses" and the supporting sentence are hidden or below the photo, so a phone visitor sees "Medicine quotes, in one list." and a search box and must infer the rest.

**Unsupported claims found:** none on the homepage. Checked: "licensed supplier", "Free to search and enquire", "Nothing is charged on OneTrueDose", the manufacturer counts, the photo counts. All match the code, data or business rules. Wording that needs care:
- "A licensed supplier quotes" is fine as a process description; never add "verified" or "approved" to it unless that is a recorded check.
- "Your business is checked" is fine, since staff do check business enquiries.

**Proposed copy changes (not implemented):**

| Where | Now | Proposed |
|---|---|---|
| Find it h2 | The catalogue, set out on the counter | Find a medicine by brand, ingredient or maker |
| Find it intro | 3,230 medicines marketed in India… 408 show the maker's own pack photo… | Keep, but move the photo sentence to small print under the cards |
| Check it h2 | Know exactly what you're asking for | Keep |
| Check it, new line | (none) | "A listing describes the pack. It doesn't say a medicine is approved where you are." |
| List it buttons | Open your list · Start a business enquiry · Enquire from India | One primary: **"Review and send your list"**. Then a line: "Licensed business outside India? Use the business enquiry form." Then "Buying in India? Send your list here." |
| Closing note | Free to search and enquire | Keep |
| Footer heading | Shop | Browse |
| Footer legal block | one 150-word paragraph | split into 3 short lines + "Read the full terms" |
| Phones, hero | eyebrow hidden | show a one-line version: "For licensed pharmacies and medicine buyers" |

Language is mostly natural and plain. Two headings ("set out on the counter", "One list. One enquiry." next to the H1 "…in one list.") are a little clever and repeat the hero.

---

## 8. User journeys (headless Chromium, nothing sent)

| Journey | Steps | Result | Friction |
|---|---|---|---|
| 1. New visitor | look → read → scroll | Understands "quotes for medicines" on desktop in seconds; on phones the "licensed businesses" context is not visible | Who it is for is unclear on phones; individual vs business unclear everywhere |
| 2. Pharmacy buyer | search "Amloheal" → results → product → Add to quote → list → quote page | Works; product page has composition, strength, form, manufacturer, Rx status and the price box | Quote page asks for a prescription photo (consumer-shaped); only WhatsApp is offered to send |
| 3. Specific medicine | type "Metform" → suggestion → product | Suggestions appear in about 0.2 s; one tap opens Metform SR 1000mg | None found |
| 4. International (US) | homepage country box → "Businesses in the US" | Clear, specific, sourced; says US individuals cannot enquire; every "approved" or "FDA" mention is a limitation | The homepage box is the only route; header has none |
| 5. Multi-item enquiry | 3 × Add to quote → "Review and send" → `/quote` | **4 taps** to the send step; quantities editable; nothing sent; no network writes | Default "Qty 10"; the business form is a separate route the page doesn't explain |

Other checks: 55 internal links on the page all render (none reach the not-found page); keyboard order is logical with a skip link; 0 console errors at all widths.

---

## 9. Competitive benchmarking (Chrome)

Seen today in Chrome: Tata 1mg, Netmeds, Apollo Pharmacy, Walgreens, PharmEasy, Cardinal Health, Stripe. Boots stayed behind a cookie banner (not accepted). McKesson returned "Access Denied" (not retried). Earlier in the project: Apple, Linear, One Medical, Monocle, Mayo Clinic, Alibaba (notes in `homepage-transformation-stage0.md`; screenshots kept privately).

| Observation | Who | How it translates to OneTrueDose |
|---|---|---|
| Indian pharmacies lead with promotions, delivery prompts and cartoon or illustration heroes; none uses editorial photography of people | 1mg, Netmeds, Apollo, PharmEasy | The emerald hero is already distinctive; don't add discount-style badges or banners |
| Search is the single biggest element on the first screen, with "You can also order via WhatsApp" directly under it | PharmEasy | Put the WhatsApp/email alternative as one quiet line under the hero search, instead of a separate section |
| Corporate pharma uses lab-coat stock photos and a red CTA; generic | Cardinal Health | Avoid; our tunics and real data are the difference |
| One primary action per screen, repeated consistently ("Request an invite"); everything else secondary | Stripe | Choose one primary enquiry action and make every other one secondary |
| Calm editorial typography, generous spacing, one accent colour | Stripe, Linear, Apple | Use emerald as the one accent below the hero; drop navy blocks |
| Health category browsing by condition with icons | Apollo | Not right for B2B; keep composition, maker and group |

---

## 10. Technical and performance audit

**Lighthouse, phone (simulated slow 4G):**

| Run | Perf. | First paint | Largest paint |
|---|---|---|---|
| g-final, runs 1–3 | 78 / 75 / 75 | 3.3 / 3.5 / 3.4 s | 4.3 / 4.5 / 4.6 s |
| Live onetruedose.com, runs 1–2 | 96 / 62 | 2.0 / 6.1 s | 2.3 / 6.1 s |

Desktop g-final: 81 (largest paint 2.2 s). Accessibility, best practices and SEO were 100 on every run. Layout shift was 0.001–0.018 at all widths. The live site swung from 96 to 62 between consecutive runs, so one run proves nothing.

**Why the preview is slow on phones:**

1. The local preview has no prerendered HTML. The first paint waits for the 95 KB main bundle, then the 39 KB home chunk, then React rendering. Lighthouse's breakdown at real speed: time to first byte 302 ms, image load delay 71 ms, render delay 409 ms.
2. **Production is different:** it prerenders every public page (`npm run prerender`) and hydrates. The live homepage HTML already contains the h1 and preloads product images. So the local 4.3 s overstates production, *but* Direction D has never been through the prerenderer.
3. **Unused JavaScript:** about 68 KB (38 KB of the main bundle, 30 KB of the home chunk), for example the six other home directions bundled in the same chunk.
4. **Fonts:** both text fonts are preloaded. Fine.
5. **Hero photo:** one request per page (89 KB phone, 84 KB at 1440, 185 KB at 2560), preloaded on the preview route. Fine.

**Opportunities (no rewrite):**

- **Prerender Direction D** like the current homepage. The hero `<img>` and headline would then be in the HTML, which should bring the largest paint close to the live site's best runs. This requires fixing the hydration hazards:
  - `useState(() => matchMedia("(min-width: 640px)"))` in the hero picks the compact or large search box at first render, so prerendered HTML can differ from a phone's first render.
  - The Header's `phoneHeroSearch` reads `document.documentElement.dataset.home` during render.
  - The `?home=g` and hero switches are preview-only (`VITE_DESIGN_PREVIEW`) and must become the real default path, not a query setting.
- **Split the six old preview directions** out of the home chunk, or drop them from production builds.
- **Optional:** `modulepreload` the home chunk from the HTML.

**SEO:** title, description, canonical and the Organization and WebPage structured data are set in `Home()` before the direction switch, so they are identical for Direction D. One h1, h2s in order, all images have alt text (decorative ones empty). Losing the FAQ removes some indexable Q&A text; there is no FAQ structured data on either version.

**Accessibility:** axe found nothing at six widths. The skip link works; focus is visible on the elements tested. Text links of 20 px height ("All medicines", "WhatsApp", "Email" and similar) are under the 24 px target size, though spacing probably satisfies WCAG 2.5.8's exception. The floating AI button overlaps content while scrolling.

**Data quality:** 2,459 products have dosage form "TABLET". A name check found only 5 obvious conflicts, but this field is known to be unreliable. Direction D deliberately doesn't show the form; product pages do.

**Dead buttons and broken links:** none found.

---

## 11. WhatsApp configuration

- **Source of the number:** server setting `WHATSAPP_BUSINESS_NUMBER`, read in `services/api/internal/config/config.go:195` (digits only, **no default**). It feeds the order handoff (`cmd/api/main.go:158`), the business-enquiry flow (`:145`) and the support channel list (`:224`), which the site reads from `GET /api/v1/support/config`.
- **Frontend:** no hardcoded number. `apps/web/src/lib/support.ts:105` builds `https://wa.me/<digits>` from whatever the API returns. The only literal `918149400150` in the repository is a unit-test fixture (`services/api/internal/whatsapp/whatsapp_test.go:63`).
- **Local value:** `~/medicart/.env` has `WHATSAPP_BUSINESS_NUMBER=918149400150`. The local API (started by `~/.cache/otd-hero6/api-e2e.sh`, which loads that file) therefore returns **+91 81494 00150**.
- **Live value:** `https://api.onetruedose.com/api/v1/support/config` returns **+91 93225 70178** for WhatsApp, and it offers email where local offers SMS. Per project notes the live setting is in `/opt/medicart/.env` on the server; I did not open it.
- **Before deployment, verify:**
  - The live API still returns the intended number (the owner decides which; I haven't assumed).
  - The release build has no `VITE_*` override.
  - The local `.env` is updated or clearly marked as a test value, so local screenshots and tests stop showing the old number.
  - Nothing was changed, and no message was sent.

---

## 12. Weighted score

| Category | Weight | Score | Reason (V = verified, J = judgement, A = assumption) |
|---|---:|---:|---|
| Brand positioning and clarity | 10 | 7 | V: clear headline and supporting line on desktop. V: "for licensed businesses" hidden on phones. J: individual vs business never resolved |
| Visual design and premium quality | 15 | 10 | J: hero is excellent. V: three labelled stand-ins, three different settings, uneven cards, navy block off-palette |
| Human connection and credibility | 10 | 7 | J: hero people convincing. V: the stock pill-bottle photo and repeated stand-in faces undercut it. A: viewers won't spot generation |
| Medicine discovery | 15 | 11 | V: fast suggestions (about 0.2 s), working chips and cards, 4-tap path. V: only photographed items shown; gaps; no maker entry near the top |
| Product information and trust | 10 | 7 | V: accurate listing fields; strong country pages. V: guides unreviewed; photo licences unconfirmed |
| Enquiry and conversion | 15 | 10 | V: list works, quantities editable, nothing sent accidentally. V: competing buttons; consumer-shaped quote step; WhatsApp only to send; local number mismatch |
| Mobile and responsive | 10 | 7 | V: excellent first screen at 360–430. V: 7,200 px page; 8,069 px tablet; floating button overlaps; three equal stacked buttons |
| Content quality | 5 | 3.5 | V: honest and plain, no unsupported claims. J: two clever headings; "Shop"; dense legal block |
| Accessibility and performance | 5 | 3.5 | V: axe clean, keyboard fine, layout stable. V: phone Lighthouse 75–78 without prerender; prerender and hydration unverified |
| International buyer | 5 | 4 | V: clear country box; excellent sourced country pages; not in the header |
| **Total** | **100** | **70** | |

---

## 13. Roadmap

None of the items below needs new images.

### P0 — before Direction D can be the default

| # | Problem | Evidence | Solution | Impact | Complexity | Files | Dependencies | Risk |
|---|---|---|---|---|---|---|---|---|
| P0-1 | Visible stand-in photos that clash with the hero | 3 labels at every width; `desktop-1440-05/06/08` | Section 6 treatments: annotated listing (Check it), emerald crop or full-width list (List it), emerald panel (closing) | High credibility | Medium | `DirectionCounter.tsx`, small CSS | Owner picks treatments | Low |
| P0-2 | Direction D only works as a preview switch | `dataset.home === "g"` in `Header.tsx` and `DirectionCounter.tsx`; `?home=` gated by `VITE_DESIGN_PREVIEW` | Make Direction D a real home component behind one build flag; remove query dependence from Header | Required for launch | Medium | `Home.tsx`, `Header.tsx`, `DirectionCounter.tsx`, `main.tsx` | P0-3 | Medium: shared Header |
| P0-3 | Not prerender or hydration safe | `useState(matchMedia…)` for the search variant; render-time dataset read; live site uses `hydrateRoot` | Render both search variants with CSS show/hide (no width decision in JS); run `npm run prerender` on Direction D; check for hydration warnings at 360/768/1440 | Required; also the best performance win | Medium | `PharmacyHeroes.tsx`, `Header.tsx`, `scripts/prerender.mjs` (run only) | — | Medium |
| P0-4 | Enquiry choice unclear at the moment of action | 3 equal buttons on phones; 3 enquiry buttons per page; route difference unexplained | One primary "Review and send your list"; one explicit line each for businesses abroad and buyers in India (copy in section 7) | High conversion | Low | `DirectionCounter.tsx`, hero CTA in `PharmacyHeroes.tsx` | Owner wording approval | Low |
| P0-5 | WhatsApp number differs between local and live | Section 11 | Confirm the intended number on the live API and in the release; update or label the local `.env` | Avoids sending buyers to the wrong number | Low | server `.env` (owner), no code | Owner | None |

### P1 — high value

| # | Problem | Solution | Impact | Complexity | Files | Risk |
|---|---|---|---|---|---|---|
| P1-1 | Phones don't say who the service is for | Show a short eyebrow on phones | Clarity | Low | `PharmacyHeroes.tsx` | Low |
| P1-2 | FAQ dropped | Reuse `CatalogueFAQ` before the closing | Trust, SEO text | Low | `DirectionCounter.tsx`, export from `Home.tsx` | Low |
| P1-3 | Header count includes past requests | Show the list count only; past requests in the menu | Removes "1 vs 0" confusion | Low | `Header.tsx` (site-wide) | Low–medium |
| P1-4 | Quote step is consumer-shaped (prescription photo, WhatsApp only) | For business visitors, hide the prescription step and offer email alongside WhatsApp | Conversion for pharmacies | Medium | `Quote.tsx` | Medium (live flow) |
| P1-5 | Uneven cards, empty slots | Fixed image box height; fill with the next listing or show 5 cleanly | Polish, discovery | Low | `DirectionCounter.tsx` | Low |
| P1-6 | Unused JS and the six old directions in the home chunk | Lazy-load or exclude preview directions from production | Performance | Low–medium | `Home.tsx` | Low |
| P1-7 | Floating AI button covers buttons | Add bottom padding or hide it while the list section is in view | Usability | Low | AI button component | Low |
| P1-8 | Find it heading is decorative | Copy in section 7 | Clarity | Low | `DirectionCounter.tsx` | None |

### P2 — polish

- Restyle the Find it counter and the country box in emerald, walnut and stone, so one palette runs through the page.
- Trim the header to one row on desktop (groups move into "All products").
- Footer: rename "Shop" to "Browse", split the legal block.
- Tablet layout: two columns from 768 to shorten the 8,069 px page.
- Format strength and composition consistently in display (1000 mg, Metformin HCl).
- Raise small text links to 24 px tap height.
- Typographic manufacturer wall with logos? **No**: no logos without permission. Keep names.

---

## 14. Recommended final visual direction

Keep the emerald counter as the single campaign image and build everything else from its materials and from real data:

- **Hero:** the emerald final as is.
- **Find it:** real cards standing on a CSS counter in the same walnut, stone and emerald.
- **Check it:** an annotated real listing.
- **List it:** the live list as the hero object, optionally with a hands-and-clipboard crop of the emerald final.
- **Countries:** an ivory card with an emerald accent instead of navy.
- **Closing:** an emerald panel.

Result: one photograph, one palette, one voice, and every other visual is either the actual product or the actual list.

---

## 15. Launch-readiness verdict

**NOT READY — SIGNIFICANT WORK REQUIRED**

Why: the page's best parts are verified and strong, but it cannot become the default as built.
1. It shows three placeholder photos with "Stand-in photo" labels.
2. It exists only as a preview switch that has never been prerendered or hydrated, which the live site depends on.
3. The enquiry choice is unclear exactly where buyers act.
4. The WhatsApp number must be verified.

The work is bounded: five P0 items, no new images, no architecture change, perhaps one to two focused days plus owner decisions on copy and the stand-in treatments. It is not a redesign.

### Answers

1. **Is Direction D better than the current homepage?** Yes, for discovery and first impression. On phones the first product and the enquiry button are on the first screen instead of about 3,700 px down, and the page is about 3,100 px shorter. The current homepage still wins on two things: it has the FAQ, and it is prerendered.
2. **Is the Emerald Counter the right hero to keep?** Yes. It is the strongest and most distinctive asset, it shows the business in one picture, and its source images hold up at full size. Have a person review the faces and hands before launch.
3. **Weakest part?** The middle of the page: the stand-in photos (especially the denim pill-bottle stock shot in Check it) and the cluster of competing enquiry buttons in List it.
4. **Three biggest improvements:** (1) replace the stand-ins with the annotated listing, the live list and an emerald panel; (2) one primary enquiry action with explicit business and India lines; (3) prerender Direction D (credibility on the first paint, and the largest performance gain).
5. **What to avoid changing:**
   - The hero image and its composition.
   - The owner's H1.
   - "After you send it" (three steps).
   - The country box wording and the country pages.
   - The honest photo and illustration counts.
   - The owner's fixed wording (top banner, Rx tag, price box).
   - WhatsApp buttons; inner-page branding.
6. **Must fix before making it the default:** P0-1 to P0-5.
7. **Would I confidently show it to an international pharmacy buyer?** Today, only the first screen, the product pages and the country pages. After P0-1 and P0-4, yes, the whole page.

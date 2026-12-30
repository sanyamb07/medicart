# OneTrueDose: experience audit against reference sites

Date: 2026-12-30. Method: each site's public home page opened in a headless
Chromium browser at desktop (1440×900) and phone (390×844) sizes, with the
full page and first screen captured; no sign-in and no forms submitted.
Screenshots are kept outside the repository (private research).

**Observed:** Amazon Pharmacy, Capsule, Walgreens, NHS, Cencora, Alibaba
(phone only), Apple, OneTrueDose.
**Not observed:** CVS, GoodRx, McKesson and Thomasnet refused automated
visits (HTTP 403); Boots served an empty challenge page. Nothing below is
said about them beyond their known business model, and their rows are left
out of the findings.

Scores are one reviewer's judgement on a 1–10 scale, not user research.
Nothing behind a sign-in was seen.

## 1. What the reference sites do well (observed)

**Amazon Pharmacy.** One job up front ("See if we have your medication" with
search); three plain reassurances under the hero (low prices, automatic
refills, pharmacists on call 24/7); a "How it works" in three illustrated
steps; real pharmacists shown with accreditation marks (URAC, NABP); FAQ that
answers the anxious questions (insurance, transfer, delivery). Learn: lead
with the buyer's first question, and pair every claim with a named way to
check it. Avoid: testimonials and accreditation badges (we have none that
are real), price promises.

**Capsule.** Warm, plain language ("Meds made easy"); a "check if we deliver
to you" box right after the hero; the phone number in the footer as the
first way to get help ("Call or text us"). Learn: make the human route
visible and specific. Avoid: playful shapes and colours that would clash
with a B2B pharmaceutical tone.

**NHS.** Accessibility as a design feature: large type, underlined links,
plain verbs ("Order a repeat prescription"), cookie choice asked once and
explained. Learn: write tasks as verbs; never rely on colour alone.

**Cencora.** B2B credibility through structure: "What we do / Who we are /
Our global reach / Our expertise", a persistent "Contact us" button, and
services named by buyer type. Learn: name buyer types explicitly and give
them their own paths. Avoid: stock lifestyle photography; it says nothing
about pharmaceuticals.

**Walgreens.** Pharmacy tasks in the nav (Manage prescriptions, Vaccinations)
next to shopping; local store context. Learn: put tasks before
merchandising. Avoid: deal banners and clearance messaging.

**Alibaba (phone).** Search first, "Manufacturers" as a top-level tab,
minimum-order quantities shown on product tiles. Learn: B2B buyers want
maker and quantity information early. Avoid: prices, discounts and
dense promotional tiles.

**Apple.** One product per screen, generous space, consistent type scale, a
country selector offered once. Learn: restraint; fewer, larger, clearer
things.

## 1b. Second round (observed the same way)

**Observed:** One Medical, Cleveland Clinic, IKEA, Airbnb, Sonos, Dyson,
Linear, Stripe, Faire, IndiaMART, Global Sources, Medline, Thermo Fisher,
Notion, Vercel. **Refused automated visits (403), not observed:** Mayo
Clinic, Nike, Sephora. **Not captured (the visit stalled):** Henry Schein,
Sigma-Aldrich, Zappos.

| Site | Idea worth taking | Used in OneTrueDose |
|---|---|---|
| Thermo Fisher | Search box says what it searches by ("catalog number, product name, keyword"); "Order Status" and "Quick Order" in the header | Search now reads "Search by brand, salt or manufacturer"; "Your enquiries" in the header once a buyer has sent one |
| IndiaMART | "Post Requirement" next to search: say what you need when you can't find it | Close-match results offer "Ask the supplier for … anyway" |
| Stripe | One sentence says what the business does, then one action | Proposal: tighten the home intro (owner-led) |
| One Medical | Warm photography of real people, one primary action | Needs real photos of the team (owner) |
| Linear / Vercel | Precise, quiet interface; every control does one thing | Category strip arrows appear only when there is more to see |
| Airbnb / IKEA | Search is the hero; categories as a scannable strip | Kept: search-first header and category strip |
| Medline | Professional catalogue with specifications up front | Product page panel separates what is and isn't confirmed |
| Avoid | Logo walls, user counts, award badges (IndiaMART "21 Cr+ buyers", Stripe customer logos) | We have no such verified numbers; none added |

## 2. Amazon Pharmacy and OneTrueDose compared

Different businesses: Amazon dispenses prescriptions to US patients;
OneTrueDose takes quotation enquiries from licensed businesses and does not
sell. Rows where that difference decides the score are marked †.

| Dimension | Amazon Pharmacy | OneTrueDose | Why OneTrueDose scores this |
|---|---:|---:|---|
| First impression | 9 | 7 | Clear H1 and search, calm palette; a long red-tinted notice band takes the top line |
| Visual quality | 9 | 7 | Consistent system; few real photos, many illustrated packs |
| Brand identity | 9 | 6 | Distinct mark and colours, but little memorable beyond them |
| Emotional connection | 8 | 4 | No people, no named team, no voice of the business |
| Human touch | 8 | 4 | Phone/WhatsApp exist but are not presented as "talk to a person" |
| Navigation | 8 | 7 | Clear; the category bar is truncated on desktop ("Skin C…") |
| Search experience | 8 | 7 | Salt, brand and typo-tolerant; before today unrelated results for misspellings |
| Product discovery | 7 | 7 | Categories, makers, salts compared; no country filter † |
| Product information | 7 | 8 | Composition, label text, interactions; better than most |
| Trust | 9 | 6 | Honest notices, but no company details or verified credentials |
| Customer support | 8 | 5 | Assistant and forms; no hours, no named team |
| Mobile experience | 8 | 7 | Bottom nav works; product page doubled its buttons (fixed today) |
| Accessibility | 8 | 8 | Lighthouse accessibility 99–100 on key pages |
| Simplicity | 8 | 6 | Many notices repeat the same caveats |
| International readiness | 4 † | 6 | Country pages exist; no verified per-country rules yet |
| B2B experience | 2 † | 6 | Business form and quote list; no account, no order history |
| Enquiry experience | – † | 7 | List, quantities, review step, reference, status page |
| Conversion experience | 8 | 5 | The 15 stored enquiries are all tests (owner); not enough data to judge |

## 3. Biggest weaknesses (in order)

1. **No visible people.** Nothing says who answers an enquiry, when, or how.
   This needs the owner: real names or roles, hours, and a photo only if
   they agree. Nothing will be invented.
2. **Trust without company facts.** Registration and address are still
   pending (owner decision).
3. **Repeated caveats.** The same "not approved in your country" message
   appears in the top band, the hero, the product box and the footer. Say
   it once, well, where it matters (product page, enquiry review).
4. **Thin manufacturer data.** 73% of products have no maker link (see the
   business readiness audit); maker pages cannot become rich profiles
   without verified data.
5. **Photos.** Many listings show an illustration; real pack photos carry
   more trust than any layout change.

## 4. Changes made in this round (local, tested, not deployed)

| Change | Evidence |
|---|---|
| Product page: "What this listing confirms" panel, separating listed / photo checked / ingredients matched / manufacturer verified / approval in your country / availability and price, from real data only | e2e `listing.spec.ts` |
| Search: a misspelt name plus a form word ("zzqxv tablets") no longer lists unrelated tablets; form words lift products of that form instead | Go unit test; e2e |
| Search: when results are only close names, the heading says "Close matches for …" and offers to ask the supplier by name | e2e with a mocked response |
| Phone product page: the bottom bar steps aside while the page's own buttons are on screen | e2e (mobile) |
| Desktop category strip: arrows and fades only where categories are hidden (before: "Skin C…" cut off with no way to scroll by mouse) | Checked at 1024, 1366 and 1920 px |
| Header: "Your enquiries" link once a buyer has sent an enquiry from this browser | Screenshot check |
| Search placeholder says what can be searched: brand, salt or manufacturer | e2e suites pass |
| Search ranking never trusts the default TABLET form | Go test |

## 5. Proposals that need the owner

| Proposal | Needs |
|---|---|
| "Talk to a person" block (home, product page, confirmation) with the real phone/WhatsApp, email, hours and who answers | Hours and how the owner wants the team presented |
| Home headline test: "Better connections. More confident pharmaceutical sourcing." against the current "Medicine quotes, in one list." | Owner chose the current H1; only as an experiment, once traffic allows |
| One trust notice instead of four (shorter top band, one product-page panel, one review-step line) | Owner wording approval |
| Company facts on Trust and footer | Registration details |
| Assistant in Hindi/Hinglish replies | Decision and review of medical-safety wording in those languages |
| Country filter on the catalogue | Verified per-country rules first, or it would imply approval |

## 6. Roadmap

1. Owner inputs: team presentation, hours, company details (unblocks the
   human touch and trust items).
2. Data: maker links and pack photos for the top 300 viewed products.
3. Trim repeated notices; one clear trust panel per page.
4. Maker profiles from verified data only.
5. Accounts and enquiry history (see business readiness audit).

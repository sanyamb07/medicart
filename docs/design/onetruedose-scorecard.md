# OneTrueDose: competitive scorecard and next features

Written 2026-12-24 for the "global market leader" brief. Scores are judgements
backed by what was built and tested, not targets awarded automatically. The
competitor notes draw on the published, well-known behaviour of each product,
not on fresh crawling.

## Where competitors lead, and what we did about it

| Area | Best in class | Where OneTrueDose fell behind | Done | Still behind |
|---|---|---|---|---|
| Search | Amazon, 1mg: typo-tolerant, brand + salt + maker in one box | Manufacturer names returned nothing | Search box suggests manufacturers; empty results offer matching makers; typo, brand and salt search work | "pan 40" ranks Pan 80 first: strength-aware ranking needs server work |
| Filters | Amazon Business, Faire: facets with counts from the result set | Category, photo and maker only; no form | Dosage-form facet with real counts from the current results (`/product-facets`); only forms with products are offered | Strength and pack-size facets: the data is free text, so it needs normalising first |
| Manufacturer discovery | Faire, Global Sources: supplier directory and supplier pages | A plain 40-row list | Searchable, sortable directory grid; home strip; maker pages with products | Maker profiles (who they are, licences) need verified data we do not hold |
| Product page | 1mg, GoodRx: composition, alternatives, clear Rx | Good already: composition, form, maker, alternatives, Rx tag, honest photo labels | Arrow on alternative rows | Pack size is often missing in the source data |
| Enquiry journey | Amazon Business quotes, Alibaba RFQ | Stacked toasts, a floating button over the form, a wrapping stepper | One toast per message, round launcher on forms, stepper on one line | Saved lists across devices need accounts (see proposals) |
| Trust | Wise (explains fees), GoodRx (sources) | Strong Trust page; long notices | About page structured; nothing invented | No company registration or address published: owner to supply |
| International | Wise: country-aware without hiding anything | Footer said "India · INR" | Market picker hidden on the quotes site | Country notices live on /us, /uk, /au; no per-country catalogue gating (owner's decision pending) |
| Mobile | Apple, Airbnb: purpose-built phone layouts | Bars touched the edge; landscape had about 140px of content | Safe-area bars, header scrolls away in landscape, intro clamps, icons never squash | |
| Performance | Apple, Vercel | Hydration error after a second page load | Fixed (GET gate until hydration); CLS 0.001 | Desktop Lighthouse 89–98; images need smaller server variants |

## Scores (1–10), with the evidence

| Category | Score | Evidence | Gap to 10 |
|---|---:|---|---|
| Brand identity | 7 | One emerald accent, one display face, consistent tokens across pages | No brand mark beyond the cross logo; no photography of our own |
| Visual design | 8 | Consistent cards, spacing and type; screenshots reviewed at 21 sizes | A few legacy screens (admin) use older styles |
| Homepage | 7 | Clear proposition, search first, categories, makers, real pack photos | No published company identity or contact address to show |
| Product discovery | 8 | Typo-tolerant search, salt comparison, maker suggestions, form facet | Strength-aware ranking; strength and pack facets |
| Product detail | 8 | Composition, form, maker, alternatives, Rx tag, honest photo labels | Missing pack sizes in data; no maker profile |
| Manufacturer experience | 7 | Directory with filter and sort, maker pages, home strip | No verified maker profiles |
| Enquiry journey | 8 | List, quantities, add-by-name, business fields abroad, review step, reference number, status page; tested end to end | No saved lists across devices; no email confirmation (no SMTP) |
| Trust and transparency | 8 | Trust centre, what is and is not checked, privacy, report a concern, no invented claims | No company registration details published |
| International positioning | 7 | Licensed businesses abroad first; US/UK/AU pages; import notes; India welcome | UK/AU public Rx catalogue question open with the owner |
| Mobile experience | 8 | Safe areas, landscape, bottom nav, intro clamp, no overflow at 320–2560 | Tablet-specific layouts are mostly scaled desktop |
| Accessibility | 8 | Labels, focus rings, 40px targets, reduced motion, AA tokens | No screen-reader user testing |
| Performance | 7 | Mobile Lighthouse 100 (home); CLS 0.001; hydration fixed | Desktop 89–98: TTFB and image sizes |
| Consistency | 8 | Shared tokens and components; design-direction doc | Admin and platform screens |
| Overall | 8 | | Mostly data and owner-supplied information, not UI |

## Proposed features (not built: each needs backend work or owner input)

| Feature | Buyer value | Business value | Complexity | Privacy / regulatory | Architecture |
|---|---|---|---|---|---|
| Saved enquiry lists across devices | High for repeat buyers | Repeat enquiries | Medium: buyer accounts or magic links | Stores business contact data: retention rule needed | Auth exists for staff only |
| Email confirmation with the reference | High | Fewer "did it send?" questions | Low once SMTP is configured | Sends personal data by email | Notifications package exists; SMTP not configured |
| Strength-aware search ranking | Medium | Fewer wrong-strength enquiries | Medium | None | Search SQL in `catalog/business.go` |
| Strength and pack-size filters | Medium | Faster narrowing | Medium: normalise free text first | None | Needs a data migration (owner approval) |
| Verified manufacturer profiles | Medium | Credibility | Low UI, high data | Only verified facts may be shown | New table or fields |
| Re-order from a past reference | Medium | Repeat business | Medium | Needs the buyer to prove the reference is theirs | Enquiry status lookup exists |

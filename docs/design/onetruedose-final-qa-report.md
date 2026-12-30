# OneTrueDose redesign: final QA report

31 December 2026. Branch `otd/batch1-enquiry`, local only. **Not pushed, not
deployed. Production is unchanged** (live is still 907636e).

## What changed (since live 907636e)

Local commits not yet published: 71bbd99 (visual pass), 21df99d (design
notes), 2f1edd0 (Pexels photos), 99b8861 (page headers, skip link, design
docs checkpoint), and the hero and colour commit this report describes.

### Pages redesigned

Home (hero, strip, all sections through the new palette); product listing,
category, maker and search results; categories; manufacturers; ingredients;
business enquiry (with a "what happens next" column); trust; US, UK and AU
business pages; sourcing; enquiry status; contact; about; guides index;
privacy; 404 (now with a search box). Every other page (product detail, quote
list, saved, AI assistant, enquiry forms, footer, header, loading and empty
states) takes the new palette through the shared tokens.

### Components and files

| File | Change |
|---|---|
| `src/index.css` | OneTrueDose palette A tokens (teal, navy-charcoal ink, white page, mint tint, amber accent). MediCart values untouched |
| `src/styles/palette-preview.css` (new) | Dev-only: six palettes for `?palette=a…f` |
| `src/main.tsx` | Dev-only preview switch (`?palette=`, `?hero=`), removed from builds |
| `src/pages/Home.tsx` | Hero concept 8 (colour field + arch photo + example quote list), dark-tone `HeroCopy`, nine other concepts for the dev preview, strip adjusted |
| `src/components/SearchBox.tsx` | Suggestion list closes when focus leaves (WCAG 2.4.11) |
| `src/components/PageHeader.tsx` (new, 99b8861) | Shared inner-page title band |
| `src/App.tsx`, `Header.tsx` | Skip link first |
| `src/components/NotFound.tsx` | Search on the 404 page |
| `src/pages/BusinessEnquiry.tsx` | "What happens next" column (existing wording only) |
| `src/pages/ProductDetail.tsx` | Larger breadcrumb tap areas |
| `public/img/photos/hp8-*` | Selected hero photo (Pexels 8972319) |
| `public/img/photos/hc*, hp7/9/10-*, hero-counter-*` | Concept preview photos (dev only; remove after approval) |
| `docs/design/*` | Research, strategy, design system, colour research and system, hero comparison, image inventory and licences, UX and accessibility audits, this report, and `assets/` comparison sheets |

## Tests

| Check | Result |
|---|---|
| TypeScript | passes |
| ESLint | no errors; no warnings in changed files (10 older warnings elsewhere, unchanged) |
| Unit tests | 18 visit-code and 9 home-showcase cases pass |
| Playwright end-to-end (desktop and mobile, production-style build) | 131 passed, 43 skipped, 4 failed: the same four performance tests that failed before the redesign. They time out waiting for "network idle" because some product photos are fetched from the live server and time out from this machine. Not a site fault |
| axe-core, 25 pages × 2 sizes | 0 violations after fixing grey-400 contrast (re-checked on the 8 affected page types) |
| Keyboard | Every hero control focusable in order with a visible ring; suggestion list no longer hides focus |
| Sideways overflow | none at 1440, 1280, 1024, 430, 390, 360 |
| Production build contains preview code? | No (concepts and palettes are removed by the build) |

## Performance (Lighthouse 13.9.1, local)

Both versions were built the same way: pre-rendered pages, served by the
same local preview server, two runs each. These are **simulated slow-4G
numbers on a local server**. They are useful for comparison, not as live
figures. The live site measured 98 / 100 / 100 / 100 (mobile) earlier.

| | Perf | A11y | FCP | LCP | CLS | TBT | Page weight |
|---|---|---|---|---|---|---|---|
| Before (live 907636e), mobile | 74–75 | 100 | 4.2 s | 4.2 s | 0.001 | 80–170 ms | 345 KiB |
| After, mobile | 69–72 | 100 | 4.6–4.9 s | 4.6–4.9 s | 0.001 | 50–80 ms | 508 KiB |
| Before, desktop | 71–72 | 100 | 2.6 s | 2.6 s | 0.001 | 0 ms | 345 KiB |
| After, desktop | 70–71 | 100 | 2.5–2.6 s | 2.7 s | 0.001 | 0 ms | 501 KiB |

Reading:

- **Desktop: no meaningful change.**
- **Mobile: about 0.4–0.7 s slower in the simulation.** On phones the hero photo
  is now the largest element (LCP); its own load is short (about 10 ms in the
  breakdown), but more bytes now sit on the first screen.
- The extra weight is mostly from the earlier photo commit (two card photos,
  35 KB and 20 KB, and a larger product list request of 33 KB), plus the 25 KB
  phone hero.
- **Layout shift is 0.001.** A non-pre-rendered build showed a footer jump
  (0.16–0.31). That comes only from the empty shell before the page code
  loads, and production always serves pre-rendered pages.

Possible further gains, if you want them:

- a smaller phone hero (a 640 px file, or quality 60), about 8 KB less;
- loading the two card photos later;
- a smaller first product request.

## Not done, and why

- **Adobe Stock, Shutterstock, Getty, iStock, Freepik, Unsplash**: not
  searched (blocked to automated or AI visits, or blocked in this session).
  Nothing was bought.
- **AI-generated imagery**: no image-generation tool here.
- **PageSpeed Insights**: needs a public URL; the local Lighthouse runs above
  stand in for it.
- **Screen reader test**: no screen reader available.
- **No pharmacist, lawyer or customer review** of the new look or wording.

## Owner decisions still open

1. Approve or change the hero (concept 8) and the palette (A). Compare the
   options on the dev server: `?hero=1…10`, `?palette=a…f`.
2. After approval: remove the unused concept photos and the dev-only switches,
   then publish (push to master and deploy) on your word.
3. From earlier: the Privacy page line about "fulfil your orders and meet
   pharmacy record-keeping rules" (OneTrueDose takes no orders); Tapentadol
   listed despite "We do not deal in NRx or narcotic products"; the business
   card photo shows readable third-party brand packs.

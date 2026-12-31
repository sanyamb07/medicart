# Direction D: P0 implementation report

31 December 2026 · branch `otd/batch1-enquiry` · local only (nothing pushed or deployed) · checkpoint tag `checkpoint-before-p0-fixes` → fea6a9a

The default homepage is unchanged. Direction D is still reached through its preview route (`?home=g&hero=g-final`) and is not the default. No images were generated, nothing was bought, no production setting was touched, no message or enquiry was sent.

## 1. The exact five P0 items (from `direction-d-complete-readiness-audit.md`)

| # | Audit wording | Status now |
|---|---|---|
| P0-1 | Visible stand-in photos that clash with the hero | **Prototyped, waiting for your choice** (stand-ins stay until then) |
| P0-2 | Direction D only works as a preview switch | **Implemented** |
| P0-3 | Not prerender or hydration safe | **Implemented and verified** |
| P0-4 | Enquiry choice unclear at the moment of action | **Wording prototyped in the preview, waiting for your approval** |
| P0-5 | WhatsApp number differs between local and live | **Investigated; local change prepared, not applied** |

**The "fifth item".** Your brief described four issues: placeholders, server rendering, enquiry clarity and WhatsApp. It asked me to take the fifth from the report. The audit splits "server rendering" into two items: P0-2 (the page exists only behind a preview switch) and P0-3 (the page breaks when pre-built on the server and handed to the browser). So the fifth item is the second half of server rendering. Both halves are done.

## 2. What was implemented

**P0-2: one build setting, no dependence on the address bar**
- New setting `VITE_HOME_VARIANT=counter`. A build with it serves Direction D as `/`. Without it (the default), the build serves the classic homepage. I built both and checked: the default build's home HTML contains no Direction D markup.
- New `lib/homeVariant.ts` gives one answer to "is this the counter home?", the same on the server and in the browser. `Home.tsx` and `Header.tsx` now use it, so the header no longer reads the page address (`dataset.home`) to decide.
- The `?home=` and `?hero=` preview switches still work, and still only in dev and preview builds.

**P0-3: safe to pre-build and hand over**
- The hero search no longer picks phone or desktop with `matchMedia` in JavaScript. Both boxes are in the HTML, and CSS shows the right one (`sm:hidden` / `hidden sm:block`). No decision is made from the screen width.
- The page's colours used to be set by script on `<html>` after load. They now sit on the page's own wrapper (`data-home-palette`, rules in `index.css`), so they are right in the first byte of HTML. Header, footer and inner pages keep their own colours.
- The hero choice reads `?hero=` only in preview builds. Production always uses the approved emerald hero (`g-final`); the counter-final hero is kept as a fallback.
- `entry-server.tsx` now includes Direction D's catalogue data (counts, makers, group cards), so the pre-built page arrives with real content instead of placeholders.
- Fixed one bug this exposed: between 640 and 767 px, the header's "Search medicines" button would have focused the hidden phone search box. It now focuses the visible one.

## 3. Decisions needed from you

1. **Visual treatment (P0-1):** option A or option B for List it (section 6). Also yes or no on the Find it, Check it and Closing treatments, which are the same in both options.
2. **Enquiry wording (P0-4):** approve, change or reject the wording in section 7, and answer the question there about individuals.
3. **WhatsApp number (P0-5):** which number is intended (section 8).

## 4. Files changed

- `apps/web/src/lib/features.ts`: `HOME_VARIANT` setting
- `apps/web/src/lib/homeVariant.ts` (new): `isCounterHome`, `previewHome`, `previewCounterHero`, `previewTreatment`
- `apps/web/src/pages/Home.tsx`: picks the home page from the setting (preview switch unchanged)
- `apps/web/src/components/Header.tsx`: no address-bar read; focuses the visible hero search box
- `apps/web/src/pages/home-directions/PharmacyHeroes.tsx`: both search boxes rendered, CSS picks one
- `apps/web/src/pages/home-directions/DirectionCounter.tsx`: colours on the wrapper; preview-only hero switch; `gv` proposals wired in
- `apps/web/src/pages/home-directions/CounterTreatments.tsx` (new): the P0-1 and P0-4 proposals
- `apps/web/src/index.css`: Direction D colours scoped to its wrapper
- `apps/web/src/entry-server.tsx`: Direction D data included in pre-built pages
- `apps/web/src/main.tsx`: new preview key `gv`
- `apps/web/public/img/generated-preview/f2/emerald-detail-{640,1000}.webp` (new): a crop of the approved emerald hero for option B. Cut from the original PNG, which is unchanged.
- `docs/design/assets/direction-d/p0/`: 28 screenshots

## 5. Rendering and hydration results

These results come from the production-style build: `VITE_HOME_VARIANT=counter`, full `npm run prerender` (3,516 pages in 37 s), then served and tested in headless Chromium.

| Width | First HTML, JavaScript off | After the browser takes over |
|---|---|---|
| 360, 390, 430 | headline, emerald hero photo, search box, 10 product cards | no React errors, layout shift 0, no sideways scroll, 1 search box visible |
| 768, 1024 | same | no errors, layout shift 0.004 |
| 1440, 1920 | same | no errors, layout shift 0.002 / 0.001 |

- React logged no hydration mismatch (#418/#423) at any width.
- Two small parts are swapped once the browser takes over, both deliberately browser-only and identical on today's live homepage. The "/" keyboard hint becomes the microphone button when the browser supports speech, and the header search waits until the screen width is known.
- Title, description and structured data are in the first HTML.
- One trap I found: pre-building through the local API wrote photo links to port 8080, where nothing is running. Pre-building through the photo proxy (8092) fixed it. Production uses the real API, so this affects local testing only.

## 6. Visual proposals (P0-1)

Preview links (local preview server on port 5177):
- current: `http://localhost:5177/?home=g&hero=g-final&gv=none`
- option A: `http://localhost:5177/?home=g&hero=g-final&gv=a`
- option B: `http://localhost:5177/?home=g&hero=g-final&gv=b`

(The `gv` choice is remembered for the browser tab; use `gv=none` to go back to the current page.)

| Section | Now | Proposal |
|---|---|---|
| Find it | oak counter, cards of uneven height | the hero's materials: a stone wall with a walnut counter edge; every card the same height, with a reserved Rx row and two-line titles |
| Check it | stand-in photo "X3, documents" | the real Metform SR listing, each line numbered and explained, plus a green panel "What a listing doesn't tell you" (approval where you are; price, stock and delivery come in the quotation; licences, linking to the documents guide). The small duplicate listing card is removed. |
| List it, **option A** | stand-in photo "X1" | your live list itself, as white paper on a green panel with the walnut and stone base. No photo. |
| List it, **option B** | stand-in photo "X1" | a close-up of the approved hero (hands, clipboard, counter, faces out of frame). No new image. |
| Closing | stand-in photo "X5" | a green panel with the three steps (Find it, Check it, List it) on the walnut and stone base |

Results: no stand-in labels in either option, no broken images, no sideways scroll, no console errors, no accessibility violations at 6 widths, and no requests sent. Option A makes the page about 370 px shorter on desktop than now; option B is about the same height.

Things to know before choosing:
- **Option A on phones** puts the list after the "After you send it" steps, because the panel follows the text. If you choose A, I would move it above the steps on phones.
- The **green** is the hero's lacquer tuned for screens (#163B2D). The photo's own pixels are darker and more olive (about #1F2D0F).
- The floating "Ask OneTrueDose AI" button still covers content near the bottom-right edge. That is a separate audit finding, not one of the P0s.

Screenshots: `docs/design/assets/direction-d/p0/{current,a,b}-{1440,390}-{find,check,list,close}.jpg`

## 7. Enquiry wording and journey (P0-4)

What each route does today (from the code):
- `/quote` serves everyone. In India it asks no business details. Outside India it asks for company, business type and licence, and blocks controlled medicines. You send it by WhatsApp, email or text.
- `/business-enquiry` is for licensed businesses only ("We don't take business enquiries from individuals"). Staff check the business, and replies come by email.

Proposed wording (from audit section 7). It is now shown in the List it card when `gv` is set:

> **[Review and send your list →]** (the one primary button; it says "Open your list" when the list is empty)
> Licensed business outside India? **Use the business enquiry form.**
> Buying in India? **Send your list here.**

Intended journey: a buyer adds medicines and presses the single primary button, which leads to `/quote`. The country on that page decides which details are asked. A licensed business abroad that prefers a staff-checked email route takes the first line. A buyer in India takes the second, which opens `/quote` with India already selected.

Not changed and still waiting for approval: the hero button, the closing section's "Start a business enquiry" button, and the other audit copy (Find it heading, footer "Shop" → "Browse", phone eyebrow).

**Question for you:** neither line speaks to **individuals**. In practice the code accepts individuals only from India (`/quote` asks businesses abroad for licence details, and `/business-enquiry` refuses individuals). Should the card say so, for example "Buying for yourself? We can only take enquiries from individuals in India."? Or should individuals not be mentioned?

## 8. WhatsApp findings (P0-5)

| | Local test API (:8091) | Live API (api.onetruedose.com) |
|---|---|---|
| WhatsApp | +91 8149400150 | +91 9322570178 |
| Text message | +91 8149400150 | +91 9322570178 |
| Email channel | none | info@onetruedose.com |
| Where it comes from | `WHATSAPP_BUSINESS_NUMBER` in `~/medicart/.env` (shared by all local worktrees) | the server's own settings (`/opt/medicart/.env`; not opened) |

- No number is written into the site's code. The site builds its `wa.me` link from the API's `/api/v1/support/config` (`lib/support.ts`). The API reads `WHATSAPP_BUSINESS_NUMBER`, which has no default (`config.go`). `918149400150` appears only in a Go test.
- **Risk:** low for the live site, which answers with the number you announced on 29 December. The risk is local: screenshots, tests and previews made locally show 8149400150, which would mislead anyone reviewing them. The 4 failing contact-page WhatsApp tests are a separate, older problem.
- **Prepared, not applied** (change to the shared local file, only after you confirm the number):
  `~/medicart/.env`: `WHATSAPP_BUSINESS_NUMBER=919322570178`, then restart my local test API on 8091 (not the otdprod one). Other worktrees on this machine would pick up the same number.

## 9. How the fifth P0 was resolved

The fifth P0 is P0-3 (pre-building and hydration), the half of "server rendering" that your brief didn't list separately. Sections 2 and 5 cover what was done and how it was checked.

## 10. Before and after screenshots

- Before: `docs/design/assets/direction-d/readiness-audit/` (the audit's 33 screenshots, including `desktop-1440-05/06/08` with the stand-in labels)
- After (pre-built page, JavaScript off and on): `p0/after-nojs-{390,1440}.jpg`, `p0/after-hydrated-{390,1440}.jpg`
- Proposals: `p0/{current,a,b}-{1440,390}-*.jpg`

## 11. Tests

| Check | Result |
|---|---|
| Type check | passes |
| Unit tests | pass |
| Full browser suite (178 tests, preview build) | 131 passed, 43 skipped, 4 failed: the same contact-page WhatsApp tests as before this work |
| Home, voice and enquiry browser tests (final code) | 86 / 86 passed |
| Direction D phone checks (390 / 768) | 37 / 37 |
| Accessibility (axe), current page, option A, option B | no violations at 2560, 1440, 1024, 768, 390, 360 |
| Journeys | search suggestions for "Metform" in 204 ms, then the product page; 55 internal links OK; logical keyboard order; no forms or tracking sent |
| Pre-build and hydration | section 5 |

Widths 1440, 1920, 768, 1024, 360, 390 and 430 were tested in headless Chromium, not in a visible Chrome window.

## 12. Performance

Lighthouse, phone settings, 3 runs each, both served with gzip by the same local static server:

| Build | Score | First paint | Main image | Layout shift | Blocking time |
|---|---|---|---|---|---|
| Before: preview build, page drawn in the browser | 73 / 76 / 76 | 3.4–3.6 s | 4.3–4.6 s | 0.001–0.002 | 110–160 ms |
| After: pre-built production build | 74 / 72 / 79 | 3.7–4.6 s | 4.0–4.6 s | 0.001 | 50–60 ms |

Performance is roughly even within Lighthouse's noise. Blocking time fell by about two-thirds. First paint is a little later and more variable, because the pre-built HTML is larger (172 KB) and the local server is slow to send it. Accessibility, best practices and SEO scored 100 on the pre-built page. The architecture was not rewritten.

## 13. Blockers and risks

- None of the remaining work is technically blocked. P0-1, P0-4 and P0-5 wait only for your decisions.
- `apps/web/undefined/` is not mine and was left alone.
- Releasing Direction D as the homepage would need a separate approval: build with `VITE_HOME_VARIANT=counter`, then the SEO audit.

## 14. Next step

Choose a List it option (A or B) and say yes or no to the other three treatments; approve or change the enquiry wording and answer the question about individuals; confirm the intended WhatsApp number. Then I will:
1. make the chosen treatments the page (no `gv` needed) and remove the stand-in photos and labels;
2. apply the approved wording;
3. update the local `.env` if you confirm;
4. retest at all widths.

Making Direction D the default stays a separate decision.

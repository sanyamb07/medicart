# OneTrueDose release readiness: Direction D home page

Date: 31 December 2026. Prepared from the repository and the live systems as they are today, not from earlier notes.

**Verdict: not yet ready.** The code passes every check below. Three decisions in the "Blockers" section need the owner before deployment can start.

| | |
|---|---|
| Release candidate | `6537b5f` on branch `otd/batch1-enquiry` (local only, not pushed) |
| Live now | `907636e` (site, from `https://onetruedose.com/build-commit.txt`); same as `origin/master` |
| Relationship | `origin/master` is an ancestor of the candidate, which is 30 commits ahead. Pushing is a fast-forward. |
| What is deployed | Frontend only (Cloudflare Pages). No change under `services/` or `infra/deployment/`, no database migration, no API restart. |
| Home page | Direction D ("counter") through `VITE_HOME_VARIANT=counter`, now the default in `infra/scripts/deploy-frontend.sh` |

## Blockers (owner decisions)

1. **No approved release commit yet.** The deployment approval refers to a reviewed release. This document is that review, and `6537b5f` is the commit it proposes. Nothing can be deployed until the owner approves this commit by its hash.
2. **The release is larger than Direction D.** These 30 commits (30 Dec to 31 Dec) also change pages other than the home page. They add page headers on country, business-enquiry and product pages, CC0/Pexels photos across the site, the "What happens next" panel on `/business-enquiry`, larger tap areas for breadcrumbs, and "Browse" in place of "Shop". None of these were deployed before. The full list is under "What the release contains".
3. **Deployment needs a push to GitHub master.** `deploy-frontend.sh` stamps `/build-commit.txt`, and the nightly rebuild (03:00 IST) rebuilds that commit from GitHub. Deploying a commit that is not on master would make the nightly job fail. Every instruction so far says "do not push", so the push needs its own explicit yes.

Points for the owner, not blockers:

- **Who can enquire.** On 31 Dec the owner asked that the home page not say "for licensed businesses only", because it is for businesses and individuals. The home page now follows that. The rest of the site still works as it does today. Outside India, `/quote` asks for company, type and licence number and says enquiries are accepted from licensed businesses only. `/business-enquiry` says "For licensed businesses only … We don't take business enquiries from individuals". The footer says the same on every page. The home page no longer states the rule, but it does not promise anything the forms refuse. Changing the rule itself is a policy, legal and backend decision. It is not part of this release.
- **Licence on `/quote`.** On 30 Dec the owner ruled that the business enquiry form must not ask for a licence (b3e33b3, live). `/quote` outside India still requires a licence or registration number. That is today's live behaviour and this release does not change it.
- **Preview files ship.** 47 preview images (3 MB) in `public/img/generated-preview` and `public/img/counter-standin` are published with every build. The paths are also in the JavaScript. Only `f2/emerald-*` is shown in production; preview mode is switched off unless `VITE_DESIGN_PREVIEW=1`. No preview image appears on any product page. Removing the rest would mean deleting images, which the standing rules forbid without approval.
- **The title still says "Medicine Sourcing for Licensed Businesses".** This is the site-wide `<title>` and meta description. The owner's wording change covered the page text only. The title is unchanged here because it is the live SEO title (5fd26ce).

## Regulatory wording review

| Question | Finding |
|---|---|
| Was the country-approval disclaimer removed from the intended home page section? | Yes. The paragraph in "What you need to know for your country" (`{SMALL} Being listed does not mean a medicine is approved or can be supplied in your country.`) is gone, along with "After you send it" and "Individual enquiries are currently accepted only in India." |
| Is the distinction still available where it matters? | Yes. On the same home page, the listing panel says "What a listing doesn't tell you: Whether the medicine is approved where you are". The site footer on every page carries the full international notice. Each country page (/us, /uk, /au) says "A medicine being listed here does not mean it is approved, or may be imported or sold, in [country]". Every product page says "Being listed does not mean it is approved or available in your country". `/quote` outside India and `/business-enquiry` keep their notices. All of these were checked in the prerendered HTML. |
| Duplicates or leftovers? | None. No duplicate imports or declarations, no unused icons (`ShieldCheck` and `SMALL` were removed from the imports), and no orphaned JSX. Comments match the code. `npx tsc -b` passes for both projects. |
| Are the two route lines redundant? | No. "Buying for a business? Use the business enquiry form." opens `/business-enquiry`, which pre-fills the quote list (controlled medicines excluded). "Buying in India? Send your list here." opens `/quote?country=IN`. The main button, "Review and send your list", opens `/quote`, where the country is detected. |
| Do the journeys match the backend? | Yes. `/business-enquiry` requires medicines, name, email and phone. Staff ask for licence details by email, and a quotation needs a verified company, which a database check enforces (migration 30/31). `/quote` in India asks for name, email and mobile. Outside India it adds required company, type and licence number. Controlled medicines are blocked outside India, which the API enforces. |
| Does any wording promise purchase or supply? | No. The list section says "An enquiry is not an order." The FAQ says "We do not sell, stock or deliver medicines and take no payments." The journey script checks that the list card contains no "guarantee", "approved" or "authoris…". |
| FAQ on the home page | Five of the seven published classic-home answers, unchanged (`lib/catalogueFaqs.ts`). "Who can send an enquiry?" and "Are these products approved in my country?" are left out on the counter home, following the owner's removal of that wording there. No FAQ structured data. |

## What the release contains

| Commit | What it does |
|---|---|
| 71bbd99 … 2f1edd0 | Visual pass: emerald/ivory palette tokens, CC0 and Pexels photos (`public/img/photos`, 128 files), photo cards |
| 99b8861 | Page headers on inner pages, skip link, quote-list strip, the business-enquiry "What happens next" panel |
| 75ddcbf … 7122d1f | Hero explorations. These stay behind preview mode in production. |
| f98809d … 9acc572 | Direction D page and the emerald-counter hero images (owner-approved) |
| fea6a9a, 486c780, 0e10483, e8e5c5c | Readiness audit, P0 fixes, the owner-approved option A and enquiry wording |
| 76df0de | Release hardening: e2e API guard, AI button, tap targets, "Browse", FAQ, the owner's 31 Dec wording, `VITE_HOME_VARIANT` default in `deploy-frontend.sh` |
| 6537b5f | Fixes the two type errors that stopped the production build |

572+ files change. Most are images and design documents; `tools/image-gen` and `docs/` are not deployed.

## Release hardening (task list from 31 Dec)

1. **The four contact-page WhatsApp failures.** The cause was test setup. `E2E_API_URL` was `:8091`, but the site was built against `:8092`, so the tests' `page.route()` mocks for analytics and the support config never matched. Analytics events looked missing, and the "config fails, so no links" mock did not apply: 2 links appeared where 0 were expected. The fix does not weaken any assertion. `expectSiteCallsApi()` (e2e/helpers.ts) now fails at the start with that explanation if the two addresses differ, and the address mismatch was confirmed to trigger it. With matching addresses: 4 passed, 2 skipped (WhatsApp-reference tests that run only with `E2E_ALLOW_ORDERS=1`). CI already sets both to the same address.
2. **AI button.** On the counter home the launcher is a 48 px round button. While it would cover a link, button or field it fades away. It stays reachable by keyboard focus, and it still opens the assistant: checked in Chrome, where it opened and Escape closed it. Covered controls at 360, 390, 430, 768, 1024 and 1440: 0 at every width (before: covered at every width). Chrome's window could not be resized below about 500 px, so the widths were measured headless; the full-width view was checked in real Chrome. The classic home is unchanged.
3. **Tap targets.** Effective tap height under 24 px went from 43 controls to 0 at 360, 390, 430 and 768. Taps landing on a neighbouring control: 0. The visual size is unchanged (the hit area is padding or an invisible `::after`).
4. **Footer terminology.** "Shop" became "Browse" on the catalogue site, along with the header nav label and the /categories title ("Browse by category"). MediKart keeps "Shop". The classic home's "Shop the catalogue by category" heading was left alone because the home page is owner-led.
5. **FAQ.** The existing classic-home answers are reused word for word on the counter home (see above). No new claims.

## Test results (current code)

| Check | Result |
|---|---|
| TypeScript, `npx tsc -b` (app + node) | Pass. Earlier "TSC-OK" results used `tsc --noEmit -p .`, which checks nothing here (`tsconfig.json` has `"files": []`). The production build rehearsal caught two real errors, fixed in 6537b5f. |
| Production build rehearsal: `deploy-frontend.sh --build-only` from a clean checkout of 6537b5f, live API, nothing published | Pass. "→ home page: counter"; 3,471 pages (3,154 products, 42 manufacturers); 374 MB; `build-commit.txt` = 6537b5f…, not dirty |
| SEO release gate: `infra/seo/audit.mjs` on that build | Exit 0. No P1 or P2. P3: catalogue-data gaps (the same data as live), plus one new note: the phone hero `<img>` has no width or height. It is decorative (`alt=""`) and its CSS box is fixed, so measured layout shift is 0. |
| Backend: `go vet ./...`, `go test ./...` (services/api) | Pass: 23 packages ok. The API is unchanged against master. |
| Unit tests (`npm run test:unit`) | Pass |
| Browser suite (Playwright, full, `E2E_API_URL` = build's API) | 135 passed, 43 skipped, 0 failed. Before: 131 passed, 4 failed. The skips are order and WhatsApp-sending tests gated by `E2E_ALLOW_ORDERS`. |
| Accessibility (axe) | No violations: home at 360, 390, 430, 640, 767, 768, 1024, 1440, 1920 and 2560; `/quote`, `/business-enquiry`, `/us` and a product page at 390 and 1440 |
| Responsive, 9 widths (360 to 1920) | No horizontal overflow, no broken images, one `h1`, no "Stand-in" labels, no "licensed businesses only" or "Individual enquiries" on the home page, no console errors, no non-GET requests |
| Initial HTML, JavaScript off (9 widths) | h1, hero image, search and 10 product cards are present in the server HTML |
| Hydration (9 widths, empty list and saved list) | 0 errors, layout shift ≤ 0.004, no overflow |
| Journeys (phone script, 33 checks) | All pass: the four audience journeys, list carry-over, the optional prescription attachment in India, `/quote?country=IN`, send options present but not pressed |
| Phone checks (37) and search/links (55 links, search 159 ms earlier) | All pass. Keyboard order is correct. |
| Classic home (variable unset) | Same h1, title and description; main-content text hash identical to the earlier classic build; no Direction D markup; footer shows "Browse" |
| MediKart build | Home page renders at 390 and 1440 with no page errors |
| Secrets in the frontend | None. No key patterns, no server variable names, no `localhost`, no `example.com` |
| WhatsApp | Live API contact channel `+919322570178`. Local links on the home page, phone and desktop, and on `/enquiry` all read `https://wa.me/919322570178`. Nothing was sent. |

Test data: the local database holds about 20 enquiries from the existing e2e suite (`example.com` addresses). The local `.env` has no email settings, so nothing was sent. No production enquiry was submitted.

## Production configuration

| Setting | Value / check |
|---|---|
| Home page | `deploy-frontend.sh` exports `VITE_HOME_VARIANT="${VITE_HOME_VARIANT-counter}"` and prints `→ home page: counter`. If the variable is set to empty, the classic home is built. The nightly workflow runs the same script, so the setting survives the 03:00 rebuild. |
| Preview parameters | Ignored in production. `?home=`, `?hero=` and `?gv=` work only in dev or with `VITE_DESIGN_PREVIEW=1`, which deploy-frontend.sh never sets. |
| Other build settings | Set by the script: `VITE_API_BASE_URL=https://api.onetruedose.com`, `VITE_SITE_URL=https://onetruedose.com`, `VITE_CATALOGUE_ONLY=true`, `VITE_MARKETPLACE=true`, `VITE_BRAND_NAME=OneTrueDose`. The deploy needs `SITE_INDEXING=index`. |
| WhatsApp | Production uses the VPS `/opt/medicart/.env` (`WHATSAPP_BUSINESS_NUMBER`). The live API already answers `+919322570178`, so no production setting changes. `~/onetruedose-prod/.env` (old number) is the stopped local fallback and is not used. |
| Production health (read-only, 31 Dec) | `otdprod-api`, `-db` and `-clamav` healthy, `-cloudflared` up; `/healthz` 200, `/readyz` `{"status":"ready"}`; disk 55%; about 2.1 GB of memory available; nightly backup ran 03:22 UTC today, `Result=success` |

## Screenshots

`docs/design/assets/direction-d/release/`: full pages at 1440, 768 and 390 (`home-counter-*.jpg`); JavaScript-off and hydrated views at 390 and 1440 (`final-nojs-*`, `final-hydrated-*`); the same with a saved list (`with-list/`).

## Remaining risks

- Cloudflare uploads from this laptop sometimes drop with ECONNRESET. The runbook says how to rerun only the upload.
- The first nightly rebuild after deployment (03:00 IST) builds the new commit with the counter default. The release checks include it, but nobody has watched one yet.
- The guides are still marked "Not yet reviewed by a pharmacist or a lawyer" (unchanged).
- If the home page is rolled back from the Cloudflare dashboard, master still contains the Direction D commits. A later deploy from master would bring Direction D back. See the rollback runbook.

Deployment: [DEPLOYMENT_RUNBOOK.md](DEPLOYMENT_RUNBOOK.md). Rollback: [ROLLBACK_RUNBOOK.md](ROLLBACK_RUNBOOK.md).

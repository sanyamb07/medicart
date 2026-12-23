# Continuous SEO system

How onetruedose.com keeps its SEO current, checks it every night, and tracks
what still needs doing. Set up on 23 December 2026. Related documents:
docs/SEO.md (how pages get their SEO), docs/SEO_AUDIT.md (the audits so far).
The nightly report and backlog are on the `seo-reports` branch:
`docs/SEO_NIGHTLY_REPORT.md`, `docs/SEO_BACKLOG.md`, and `docs/seo-reports/<date>.md`
for each night.

## 1. Existing architecture (what was already there)

- **Catalogue → SEO data.** The Go API (`services/api/internal/seo`) decides each
  product's search status (`index`, `duplicate`, `controlled`, `unit_check`, `demo`),
  its canonical slug and last change, and serves the sitemaps and
  `/api/v1/seo/urls`, the list of every public URL.
- **Pages.** `apps/web/scripts/prerender.mjs` renders every public page (3,408:
  3,165 products, categories, manufacturers, listings, informational pages)
  to static HTML with its title, description, canonical, robots, Open Graph,
  structured data (Drug/Product, BreadcrumbList, CollectionPage, Organization,
  WebSite, ContactPage), the sitemaps, a real 404 page and `robots.txt`. Titles,
  descriptions and structured data are generated from catalogue data in
  `apps/web/src/lib/seoText.ts`, so a product change updates its SEO on the next build.
- **Checks.** `apps/web/scripts/seo-check.mjs` (25 checks against the production
  database), run by hand after a build.
- **Deploys.** `infra/scripts/deploy-frontend.sh` builds and publishes to Cloudflare
  Pages in two steps (new files next to the live pages first). Since 23 December
  it stamps the commit it built from into `/build-commit.txt` (with `-dirty` for
  uncommitted changes).
- **Nightly job.** `.github/workflows/site-rebuild.yml` at 03:00 IST rebuilds the
  live commit when the catalogue changed. It never builds newer master.

## 2. What the nightly run does now

```
03:00 IST  .github/workflows/site-rebuild.yml
 1  Version check   /build-commit.txt → that commit must be on master, clean.
                    Otherwise: STOP, publish nothing, the run fails (email).
 2  Catalogue       fingerprint of the live code + the API's sitemaps
                    (every product, its last change and photo, categories,
                    manufacturers) → compared with the last published build.
 3  Decide          unchanged → no rebuild (steps 4–7 skipped).
 4  Build           deploy-frontend.sh --build-only from the LIVE commit
                    (indexing on). Every product's title, description,
                    canonical, structured data, breadcrumbs, links, category
                    and manufacturer pages and sitemaps regenerated from data.
 5  Audit           infra/seo/audit.mjs on the build: 37 checks, P1–P4.
                    Change detection against last night's state.
 6  Gate            any P1 → STOP, publish nothing, the run fails.
 7  Publish         infra/scripts/publish-dist.sh: two-step rollout, then live
                    checks of entry files, /products, sitemap, 404, stamp.
 8  Live checks     infra/seo/live-check.mjs as Googlebot, every night.
 9  Web Vitals      infra/seo/vitals.mjs (PageSpeed Insights, else Lighthouse).
10  Search Console  infra/seo/search-console.mjs: only if connected AND the
                    repository is private (its data is private).
11  Report          infra/seo/report.mjs → seo-reports branch + run summary.
```

Manual run: GitHub → Actions → Nightly site rebuild → Run workflow ("force"
rebuilds even when nothing changed). Pause: Actions → Nightly site rebuild →
⋯ → Disable workflow.

## 3. Change detection

Per URL, the audit stores two hashes in `state/seo-state.json` on the
`seo-reports` branch:

- **data hash**: the product's catalogue entry (search status, canonical, last
  change, composition) plus its record on the page (name, strength, form, pack,
  manufacturer, description, uses, storage, photos, categories, SEO fields);
- **SEO hash**: what Google reads (title, description, canonical, robots, H1,
  structured data, image alt text).

Each run reports pages added and removed, product data changed, generated SEO
changed, and sitemap URLs added and removed. The state only moves forward after
a successful publish, so it always describes the live site, and a failed or
retried run never skips a change. Every step is idempotent: the build is a
fresh copy, publishing replaces the site atomically, and the report commit is
skipped when nothing differs.

**Incremental, honestly.** The site is regenerated as a whole (3–7 minutes):
every page links to the build's own script files, so a partial rebuild would
mix two builds, the failure that broke the site on 21 December. What is
incremental: the run is skipped entirely when nothing changed. Cloudflare
uploads only files whose content changed (by hash). The audit and live checks
single out the changed products: every changed product is fetched live as
Googlebot after publishing.

## 4. Product SEO quality engine (`infra/seo/audit.mjs`)

| Priority | Checks | Effect |
|---|---|---|
| P1 | indexable product without a page; page for an unlisted product; missing, multiple, off-site or broken canonical; robots or canonical differ from the catalogue; noindex on a public page; invalid structured data; product page without Drug/Product data; invented ratings, reviews or codes; price or offer on a prescription medicine; template leftovers; invalid or duplicate sitemap entries; indexable page missing from the sitemaps; robots.txt blocking public pages; site-wide X-Robots-Tag noindex; indexable 404 or app shell; missing or dirty build stamp; page count down over 10% | **blocks publishing** |
| P2 | missing or multiple title or description; duplicate titles or descriptions; title over 70 or description over 160 characters; missing or multiple H1; Open Graph missing | reported |
| P3 | no manufacturer, strength, real photo or composition (catalogue data); thin page (under 150 words); image without alt text or size; H1 or title not starting with the product name | reported, human |
| P4 | product not linked from another page; more than 4 clicks from home; no breadcrumbs; empty category or manufacturer page | reported |

**What is fixed automatically:** anything derived from catalogue data. A new,
renamed or re-photographed product, a new manufacturer or category, or a
withdrawn product gets its page, title, description, canonical, structured
data, breadcrumbs, links and sitemap entry (or loses them) on the next nightly
run. **What is never automatic:** pharmaceutical facts (manufacturer, strength,
composition, uses), photos, medical or regulatory claims, reviews,
certifications. Those are listed for a person in the backlog. **Code-level
improvements** (for example shortening long titles) are recommendations: they
reach the site only through a normal, approved deploy, never the nightly run.

## 5. Platform-wide checks

- **Homepage, categories, manufacturers, informational pages:** title, description,
  canonical, H1, breadcrumbs, structured data and indexability are audited on
  every page in the build. The live check fetches /, /products, /categories,
  /about, /enquiry, a category and a manufacturer as Googlebot every night.
- **Search and filtering:** `robots.txt` disallows `/products?` and `/compare?`
  (endless filter combinations). Paginated listings (`/category/x/page/2`) are
  crawlable and self-canonical but kept out of the sitemaps, by design.
- **Errors and private pages:** unknown URLs must answer 404 with a noindex page.
  Admin, account, cart and similar pages are disallowed and noindex. http→https
  and www are checked for chains and loops.
- **Content section:** none yet. It needs original, sourced articles with a
  named, real reviewer (backlog standing item). Nothing is generated.
- **Privacy policy, terms, shipping and returns:** the quotes-only site has none
  of these routes; the backlog lists them for the owner to decide. No legal
  text was written automatically.

## 6. Sitemaps and indexing readiness

The API writes the sitemaps from the catalogue (index → product and URL lists,
`lastmod` from the last change). The build copies them and refuses a sitemap
that lists a page it didn't build. The audit checks the XML structure, the
50,000-URL limit, `lastmod` format, duplicates, and that every listed URL is an
existing, indexable, self-canonical page and every indexable page is listed.
The live check reads every sitemap file and fetches 20 random sitemap URLs as
Googlebot.

Google learns about the sitemap from `robots.txt` (`Sitemap:` line). The old
ping endpoint (`google.com/ping`) was retired by Google in 2023 and is not used.
The Indexing API is not used: Google allows it only for job postings and
livestreams. New URLs are listed in each night's report. Being in a sitemap does
not mean a page is indexed; only Search Console can say that.

## 7. Monitoring and growth

- **Live technical checks** (nightly, as Googlebot): status codes, 5xx, redirect
  chains and loops, X-Robots-Tag and meta robots, canonical, H1, title,
  description, mobile viewport, response time over 2.5 s, robots.txt, all
  sitemaps, 404s, private pages, broken links from the home page, and the
  expected live commit. A P1 failure fails the run.
- **Core Web Vitals** (nightly, mobile): PageSpeed Insights gives Google's field
  data (real Chrome users: LCP, INP, CLS at the 75th percentile) once the site
  has enough visits, plus a lab run. When PSI's shared keyless quota is used up
  (it often is), Lighthouse runs on the GitHub machine for lab numbers. Only
  measured values are reported. First measurements, 23 December (lab, mobile):
  home LCP 1.6–1.9 s, score 97–98; /products LCP 2.4 s, score 94; one product
  page LCP 4.1 s, score 78 (the pack photo; served from Cloudflare's cache, 7 KB),
  logged in the backlog. No field data yet.
- **Search Console** (`infra/seo/search-console.mjs`): clicks, impressions, CTR,
  position, branded and non-branded queries, landing pages, pages with
  impressions but CTR under 1%, pages at positions 11–20, pages losing 40% of
  clicks, sitemap status. Real data only.

## 8. Safety mechanisms

1. Rebuilds only the live, approved commit (`/build-commit.txt`), which must be on
   master. Unapproved code on master, such as pending features, is never released.
2. Stops and publishes nothing when the live commit is unknown, dirty or not on
   master, or when the audit finds any P1 problem. GitHub emails on failure.
3. The build is complete before publishing (the prerender refuses a catalogue
   that changes mid-build, and retries once). The audit blocks a page count that
   falls by more than 10%, so partial output never goes live.
4. Publishing replaces the site atomically, in two steps so script files exist
   before the pages that use them. Undo: Cloudflare → Workers & Pages →
   onetruedose → Deployments → previous deployment → Rollback.
5. No database writes at all: the nightly run reads the public API only.
6. The Cloudflare token can only edit Pages, on one account.
7. `SITE_INDEXING=index` is set explicitly: the deploy script's default
   (noindex) can never reach production from this job.
8. Search Console data is never written to the public repository or its logs.

**Manual deploys:** deploy from pushed master with a clean `apps/web` and
`infra/scripts`. A deploy from an unpushed branch or with uncommitted changes
makes the next nightly run stop (safely) until that work is on master and
deployed again.

## 9. What the owner needs to do

1. **Search Console** (essential): verify the domain property `onetruedose.com`
   (DNS TXT record at Hostinger), then Sitemaps → submit
   `https://onetruedose.com/sitemap.xml`. Use URL Inspection → Request indexing
   for the most important pages.
2. **Search Console data in the nightly run** (optional): Google Cloud → new
   project → enable "Google Search Console API" → service account → JSON key;
   Search Console → Settings → Users and permissions → add the service
   account's email (Restricted). Add the key as repository secret
   `GSC_SERVICE_ACCOUNT_JSON`. **The repository is public**, so the nightly run
   won't use it until the repository is made private (Settings → General →
   Danger Zone → Change visibility). Until then, run it locally:
   `GSC_SERVICE_ACCOUNT_JSON="$(cat key.json)" node infra/seo/search-console.mjs --out /tmp/gsc`.
3. **PageSpeed key** (optional, recommended): Google Cloud → enable "PageSpeed
   Insights API" → API key → repository secret `PSI_API_KEY`. Gives field data
   and avoids the shared quota.
4. **Catalogue data:** manufacturers (2,192 indexable products), photos (1,962),
   strength (934), composition (26). These are the biggest content gaps, and only
   a person can fill them correctly.

## 10. Testing (23 December 2026)

| Test | Result |
|---|---|
| Audit on the published build (3,408 pages) | P1 0, P2 142 (titles over 70 characters), P3 5,114 catalogue gaps, P4 0; matches the database-backed seo-check (manufacturer 2,192, photo 1,962, composition 26) |
| Audit gate, deliberately broken copy (site-wide noindex header, deleted product page, truncated sitemap, broken canonical, dirty stamp) | all 5 caught, exit 1 (would not publish) |
| Change detection (two titles changed, one page removed) | exactly those 3 reported |
| Live check against onetruedose.com | 113–115 URLs, 0 problems, median 485 ms |
| Live check with the wrong expected commit | caught, exit 1 |
| Full local run on the live commit 0b3855a: build (no publish) → audit → live checks → vitals → report | all pass; build stamped 0b3855a |
| Core Web Vitals | PSI keyless quota exhausted (as expected without a key); Lighthouse fallback measured home, /products and a product page |
| Search Console script | not connected (no credentials); request signing checked against Google with a throwaway key ("account not found", as expected). **Not tested with real data.** |
| publish-dist.sh | refuses without credentials and with an unstamped build; publishing tested by the first CI run (below) |
| Workflow | actionlint clean |
| First CI run | see the run linked in the first report on the seo-reports branch |

## 11. Limitations

- Whole-site regeneration, not per-page (section 3): about 4–7 minutes a night,
  only when something changed.
- No database-backed checks in CI. The nightly audit uses the public API and the
  HTML. `seo-check.mjs` (database facts) remains for manual deploys.
- Search Console needs the owner's setup, and a private repository for the
  nightly run. Indexing status (indexed or excluded pages) comes only from
  there.
- Field Core Web Vitals appear only once Google has enough real visits. Lab
  numbers from a US GitHub machine differ from what visitors in India see.
- No SEO page in the admin dashboard yet: that is application code and needs a
  normal, approved deploy. The report on the seo-reports branch serves until then.
- Keyword rankings and search volumes are not tracked: there is no honest source
  without Search Console or a paid tool.

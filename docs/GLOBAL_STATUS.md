# OneTrueDose — Global Programme Status

Updated 2026-11-17. This companion to `GLOBAL_AUDIT.md` records what was built, how it was verified, and what is still outstanding.

## Implemented and verified

| Step | What | Key files | Verification |
|---|---|---|---|
| 1. Country foundation | Markets, currencies, per-market product eligibility and prices. Fail-closed DB view `storefront_listings` plus cart/order guards (MK001/002/003) | migrations 000014–000015, `internal/markets` | Sellable set byte-identical before/after on live data; 11 integration tests |
| 2. Localisation | `Intl` money from the storefront market (identical output for INR over 20k values), translation catalogue with locale fallback, `lang`/`dir` (RTL-ready), country selector listing live markets only, suggestion banner (never auto-switches) | `apps/web/src/hooks/useMarket.tsx`, `src/i18n/`, `CountrySelector`, `CountrySuggestion` | Browser: desktop and mobile; E2E |
| 3. Multi-currency orders | Orders, lines, payments and refunds carry the market currency, enforced by triggers. Shipping coverage is explicitly India-only (other markets are not serviceable) | migration 000016, `internal/shipping` | Integration tests (GB checkout refused, mismatched payment refused) |
| 4. Security | Staff TOTP MFA (encrypted secrets, replay protection, recovery codes; mandatory in production). ClamAV scanning of prescription uploads (fail closed). Go 1.26.11 and module upgrades (govulncheck 39 → 0). React Router 7, Playwright 1.65 (npm audit 11 → 0). CI security job | migration 000017, `internal/auth/{mfa,totp}.go`, `internal/malware` | RFC 6238 vectors; full sign-in flows; real ClamAV detected EICAR; production config refuses missing MFA/scanner/mock payments |
| 5. Payments | Razorpay adapter: orders, Checkout signature plus server-side re-fetch, signed webhooks with de-duplication, partial/full refunds capped under lock. Amount/currency mismatches are never applied | `internal/payments/razorpay*.go`, `docs/PAYMENTS.md` | Tested against a local server implementing Razorpay's documented API; **not yet against Razorpay itself** |
| 6. Privacy | Consent history, JSON data export, deletion requests (anonymise; retain orders/prescriptions for legal record-keeping), per-market analytics opt-in, privacy page | migration 000018, `internal/privacy`, `PrivacySettings` | Integration tests; browser: analytics 2 requests before opt-out, 0 after |
| 7. SEO | Per-page title/description/canonical/hreflang/OG, Product and Breadcrumb JSON-LD, noindex on private and search pages, sitemap from sellable products, robots.txt | `src/lib/seo.ts`, `internal/seo`, `docs/SEO.md` | Sitemap test; browser metadata check |
| 8. E2E and accessibility | Playwright suite (desktop and mobile) with axe WCAG A/AA; CI job on a seed-only disposable stack. Fixed 10–19 contrast failures per page, typo search in long names, an info 404 and a broken fresh-database seed | `apps/web/e2e`, `.github/workflows/ci.yml` | 22/22 on a seed-only stack and on a copy of live data; 18/18 read-only on live |
| Backups | GPG public-key encrypted dumps (refuses to run unencrypted) plus a restore drill script | `infra/scripts/{backup,restore}-db.sh` | Ciphertext verified; restored counts matched live |

**Totals:** 89 Go tests (unit and integration, `-race`), 22 E2E scenarios × 2 viewports, 0 reachable Go vulnerabilities, 0 npm vulnerabilities.

**India regression guard:** every migration was applied with a backup taken immediately beforehand, and the full sellable set plus the row counts were compared afterwards. Every comparison was identical.

## Not done, and why

| Item | Blocked by |
|---|---|
| Production deployment | A domain, VPS and Cloudflare/R2 accounts (`docs/DEPLOYMENT.md` has the runbook) |
| Razorpay live | A merchant account approved for online pharmacy, plus a test-mode run (`docs/PAYMENTS.md`) |
| Stripe/Adyen for other markets | No non-India market is live; healthcare merchant eligibility must be confirmed per country |
| Email/SMS providers, email login | Provider accounts; OTP still uses the development echo locally |
| LLM shopping assistant | API key plus a safety evaluation set. The rule-based assistant and its clinical-escalation guard stay |
| Arabic copy | Translation reviewed by a qualified native speaker (the RTL switch is wired) |
| Pre-rendering, `/xx/` market URLs | Planned SEO follow-ups (`docs/SEO.md`) |
| Tax engine, carriers, international addresses | Needed only when a non-India market opens |
| Data-retention purge job | Legal retention periods per market must be confirmed first |

## Before any country goes live

1. Regulatory counsel signs that country's checklist. The sign-off is then recorded on the `markets` row (`legal_basis = 'SIGNED_OFF'`, who, when). The database refuses LIVE without a legal basis, and refuses Rx without a sign-off.
2. A licensed local pharmacy partner is onboarded as a `business` in that market, with its licence verified.
3. Each product to be sold gets an ELIGIBLE listing with an evidence-backed basis and a price in local currency (`PUT /platform/products/:id/markets/:code`). Everything else stays UNKNOWN, which means not sellable.
4. Payment provider eligibility is confirmed and its adapter implemented. Carrier coverage data is loaded. Tax display and rates are confirmed.
5. Privacy notice and consent defaults are reviewed (`analytics_opt_in_required`). Rx advertising rules are reviewed for product pages and the sitemap.
6. A translated and reviewed message catalogue exists for the market's locale.

**India itself** still needs its e-pharmacy checklist signed off before prescription sales are enabled. It also needs a review of the 53 veterinary products that are on sale today.

# OneTrueDose: business readiness audit

Date: 2026-12-24. Inputs: the "Customer love & retention", "Global conversion
excellence" and "B2B platform" briefs. Production was read only (database
read-only, GET-only probes). Nothing was written to production data and no
enquiries or messages were sent.

Labels used below: **Measured** (a query or test run on this date),
**Done + tested**, **Proposal** (needs a decision, a schema change or an
external integration), **Compliance** (needs the business's compliance owner).

## 1. Journey audit (what exists, verified)

| Step | State | Evidence |
|---|---|---|
| Discover, search | Works. Autocomplete for products, salts, makers and categories; typo tolerance; strength-aware ranking added today | Local API run: "pan 40" → 40 mg first; "atorvastatin 10" → 10 mg products ranked above 20/40/80 mg |
| Product page | Works. Name, generic, strength, form, pack and maker shown where the data has them | See §3: many records lack pack and maker |
| Manufacturer | Works for products that have a maker (26%) | §3 |
| Enquiry list | Works: quantities, undo on remove, notes, names typed freely, prescription upload (private storage) | `e2e/enquiry.spec.ts`, 20 tests |
| Business details | Outside India the form asks for contact person, business email, company, type of business and licence/registration number | e2e "kept on this device" test fills these as a UK buyer |
| Submit | Idempotency key per list (a retry never makes a second enquiry); clear "nothing was sent" error that keeps the details | e2e |
| Internal workflow | Admin enquiries list with status, event history and attachments; statuses NEW → UNDER_REVIEW → QUOTE_PREPARED → QUOTE_SENT → WON / LOST / NO_RESPONSE / CANCELLED. Business enquiries: new → verifying → verified / rejected → quoted → closed | `internal/enquiries`, `internal/bizenquiry` |
| Buyer confirmation | Reference, list, what happens next, the chosen channel. No email confirmation (SMTP not configured, owner decision) | Proposal |
| Progress | `/enquiry-status`: reference + email/phone (both needed). New today: enquiries sent from this device listed there, with "Check status" and "Enquire again" | Done + tested |

Missing steps found:
1. A buyer had no way back to an earlier enquiry without the reference. **Done + tested** (device list).
2. Repeat buyers retyped whole lists. **Done + tested** ("Enquire again").
3. Buyers could not keep a manufacturer they source from. **Done + tested** (Save manufacturer, Saved page).
4. No status "additional information required". **Proposal** (needs a status value and an admin action; no schema change made).
5. No account history across devices. **Proposal** (§6).

## 2. Changes in this batch

| Change | Status |
|---|---|
| "Your enquiries" (device-only: reference, date, channel, items; no contact details stored) with Check status, Enquire again, remove + Undo | Done + tested (e2e desktop + phone) |
| Home: returning visitors with no open list see "N enquiries sent from this device" | Done |
| Confirmation links to Your enquiries | Done |
| Save manufacturer on maker pages; Saved page lists makers and products | Done + tested |
| Footer: contact email (when configured), Your enquiries, Saved | Done |
| Search: typed strength lifts that strength ("pan 40", "pan40", "amoxicillin 500mg") | Done + unit test + local API check |
| Analytics: quote funnel, search selection, assistant, contact, home (see measurement doc) | Done + Go test of the allow-list |

## 3. Product data quality (Measured, 3,168 active listed products)

| Attribute | Missing | Share |
|---|---:|---:|
| Generic name | 28 | 0.9% |
| Strength | 954 | 30% |
| Dosage form | 0 | 0% |
| Pack size / units | 2,750 | 87% |
| Manufacturer link | 2,328 | 73% |
| Description | 44 | 1.4% |
| Country of origin | 3,168 | 100% |
| Image | 0 | 0% (2,034 have exactly one) |

**Quality score** (generic 20, strength 20, form 15, pack 15, maker 20,
description 10; 100 = complete): average **65.9**, median 65.
90–100: 17 products · 70–89: 760 · 50–69: 1,887 · under 50: 504.

**Likely duplicates** (same name and form, for review, not changed): 12
groups, 25 rows. AMPOXIN 500MG ×3; ECOSPRIN 325MG, FAMONEXT 40MG, HCQS
300MG, LIPVAS 10MG, NORTROP 25MG, SPECTRA 75MG, TRICLABEND 250MG, TRIPSOOTH
25MG TAB., VARNITOP 1MG, VENTAB DXT 100MG, ZOPIMAXX 20MG ×2.

**Conflicting record:** PRAMIPEX ER O.375MG has strength "375MG" (the name
says 0.375 mg; "O" typed for zero). Needs review before correcting.

Nothing was corrected: the brief requires review for uncertain changes.
Highest-value fixes, in order: manufacturer links (powers maker pages and
buyer trust), pack sizes (B2B quantities), then strengths.

## 4. Security review (Measured where marked)

| Check | Result |
|---|---|
| Admin endpoints without login (enquiries, attachments, business enquiries, orders) | **Measured: 401** on all |
| Enquiry list or read by public API | Not exposed (no public GET; 404) |
| Prescription/attachment files | Stored under `private/enquiry-attachments`, malware-scanned, one-time token; no public URL (**Measured: 404**) |
| Enquiry status lookup | Needs reference **and** the email/phone used; `strict` rate limiter |
| Device enquiry list | Holds reference and items only; e2e asserts the name and email are not stored |
| Analytics | Closed event list; property values limited to primitives; no search text, names or messages (Go test) |
| Headers on onetruedose.com | **Measured:** HSTS, CSP (self + Cloudflare Insights), frame-ancestors none, nosniff, referrer policy |
| Findings | None critical or high found in this pass. Low: the in-memory rate limiter resets on API restart (single VPS; acceptable now, use a shared store if more API instances are added) |

## 5. Claims that need the compliance owner (Compliance)

Not claimed anywhere on the site today. Each needs evidence before it can be:

1. That OneTrueDose (or its supplier) holds an export licence / drug licence, and its number.
2. That any product may be imported into the US (FDA), UK (MHRA), Australia (TGA), Canada (Health Canada) or France (ANSM); including personal-import rules.
3. Shipping, export or delivery to any of those countries; delivery times.
4. GMP or WHO-GMP status of any manufacturer.
5. Which buyer types are accepted per country, and what licence evidence is required.
6. Controlled-substance handling outside India (today: quoted only to licensed buyers in India).
7. Company registration details and a contact address (owner decision pending).
8. Whether the public UK/AU catalogue pages need extra wording (open legal question).

## 6. Proposals (need approval, a schema change or an integration)

| Proposal | Why | Needs |
|---|---|---|
| Buyer accounts (email link sign-in) with enquiry history across devices | Repeat buyers on more than one device | New tables, email delivery (SMTP), approval |
| "Additional information required" status with a buyer reply link | Verification without email ping-pong | Status value, admin action, SMTP |
| Email confirmation with the reference | Buyers keep a record | SMTP (owner) |
| Verification record per buyer (licence evidence reviewed, by whom, when) | No badge without real verification | Tables, admin review screen, compliance rules from §5 |
| Data-fix queue for §3 | Maker and pack completeness | Admin review screen; no silent edits |

## 7. Experiments (none to run until traffic allows)

Current volume (§ measurement doc: 14 quote enquiries ever) cannot reach
significance in any reasonable time. Run these when the funnel shows at least
~200 list views a week; never declare a winner below the planned sample.

| # | Hypothesis | Audience | Now | Change | Metric | Risk | Effort |
|---|---|---|---|---|---|---|---|
| 1 | Showing "N on your list" on cards raises list → review | Buyers with a list | Ring on listed cards | Count in sticky bar | List → review | Visual noise | S |
| 2 | "Request quote" beats "Add to quote" for first-timers | First visit | "Add to quote" | Wording | Product → list | Implies instant quote | S |
| 3 | Search in the hero (phone) speeds first product view | Phone, first visit | Search in header | Larger hero search | Time to first product view | Pushes content down | M |
| 4 | Short "who can enquire" line above the form lowers abandonment | Outside India | Fields only | One line + link | Review → sent | Must not read as a legal promise | S |
| 5 | Maker name on cards raises maker page visits | All | Maker on PDP only | Maker on card | Maker views, list adds | Only 26% have makers | S |

## 8. Competitive notes (based on public pages, not measured)

Large B2B pharma marketplaces (e.g. directory-style sourcing sites) list many
suppliers but bury product detail behind sign-up and push sales calls.
Retail pharmacies are clear and fast but are not B2B. OneTrueDose can lead on: no sign-up to
build and send a list, salt-level comparison, a reference and status page
without an account, and plain statements of what is not promised. It is
behind on: manufacturer completeness (§3), pack sizes, and email
confirmation.

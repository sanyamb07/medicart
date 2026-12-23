# OneTrueDose AI — Batch 1: voice, editable list, unmatched requests, spelling, enquiry outcomes

Branch `otd/batch1-enquiry`, based on `b18d5a5`. Not deployed. The business model is unchanged:
the buyer builds a list, sends it by WhatsApp / email / text, and OneTrueDose quotes by hand.

## What a buyer can do now

| Feature | Where | How it works |
|---|---|---|
| Speak a list | `/ai` (large mic) and the mic in the site search box | Browser speech recognition (Web Speech API): free, no audio reaches or is kept by OneTrueDose. Chrome/Edge/Safari; Firefox has none, so typing stays. Languages: English (India, US, UK, Australia, Singapore) and Hindi; default from the browser's language/region. |
| Lists without commas, number words, Hindi | `internal/medai/rules.go`, `translit.go` | "dolo 650 two strips pan 40 five strips and azithral 500" → three items. Hindi pack words (patte, dabba, goli), number words (do, teen…), Devanagari is transliterated before matching. |
| Check and correct the list | `/ai` → "Check your list" | Edit the transcript; per medicine: choose the product (never pre-chosen when there is more than one or the reading was unclear), "None of these: send as written", quantity in strips (10) / boxes (100) / tablets, remove, add another. Nothing reaches the quote list until "Add N to my quote list". |
| Unmatched medicines are kept | quote list, quote page, enquiry | Anything not found (or not in the strength asked) is sent as written under "Also requested · checked by hand", stored in `enquiries.requested_items`, shown to staff, included in the WhatsApp/email/text message. Buyers can also add a medicine by name on the quote page or from an empty search. |
| Did you mean | empty search results, unmatched AI items | `GET /api/v1/search/suggest?q=`: listed products whose brand word starts with the same letter and is spelled close (trigram ≥ 0.4). "zudna" → Zudena; "crocin" → nothing (Nitrocin/Neomycin are not offered). Only shown; the buyer chooses. |
| Strict matching | `internal/medai/medai.go` | A named brand matches only that brand, whole word ("Dolo" ≠ Dolokind). A written strength must match exactly; a different strength is never offered. |

## What staff can do now (`/admin/enquiries`)

- Statuses: NEW → UNDER_REVIEW → QUOTE_PREPARED → QUOTE_SENT → WON / LOST / NO_RESPONSE / CANCELLED.
- Quote amount + currency (INR, USD, GBP, SGD, AUD, EUR; defaults from the buyer's country), lost reason, internal notes.
- Times stamped automatically: reviewed (first move off NEW), quote sent, won, closed. A sale (WON) is only ever set by a person.
- Every status change logged with who made it (`enquiry_status_events`), shown as history.
- Search (name, phone, email, reference, medicine, unmatched item); filters: status, country, source, date range; status counts; CSV export of what is shown (formula-safe; contains contact details: keep it private).
- Each enquiry shows its reference, source (search / AI typed / AI microphone / AI photo / WhatsApp button / form), matched products and "Not in catalogue" items separately.

## API changes

| Endpoint | Change |
|---|---|
| `POST /api/v1/enquiries/quote` | `items` may be empty if `requests` is not; new `requests: [{text ≤120, qty}]` (max 20), `source: search\|ai_text\|ai_voice\|ai_photo`. Stores `quote_reference`, `requested_items`, `input_source`. |
| `POST /api/v1/enquiries/whatsapp` | Also stores `quote_reference`, `input_source=search`. |
| `GET /api/v1/admin/enquiries` | Filters `q, status, country, source, from, to` (dates `YYYY-MM-DD`, `to` inclusive); newest first; max 2000. New fields on each row. |
| `PUT /api/v1/admin/enquiries/:id` | Adds `quoteAmount, quoteCurrency, lostReason`; new statuses; logs the change. |
| `GET /api/v1/admin/enquiries/:id/events` | New: status history. |
| `GET /api/v1/search/suggest?q=` | New: did-you-mean names (public, cached). |
| `POST /api/v1/ai/ask`, `GET /api/v1/ai/status` | The AI helper (from MediCart). Items now carry `qtyUnit` and `didYouMean`. |

## Database: migration `000025_enquiry_outcomes`

- Replaces the enquiry status check; maps old values (CONTACTED/INTERESTED → UNDER_REVIEW, AWAITING_RESPONSE → QUOTE_SENT, CONVERTED → WON). Production has only NEW.
- Adds `quote_reference` (IF NOT EXISTS; back-filled from the message text), `requested_items`, `input_source`, `quote_amount`, `quote_currency`, `lost_reason`, `reviewed_at`, `quoted_at`, `won_at`, `closed_at`, indexes, and `enquiry_status_events`.
- Additive except the status check. Down migration provided and tested.
- **Numbering:** the unfinished quote-chat work in `~/medicart` uses `000024_quote_chat` and also adds `quote_reference`. If 25 reaches production first, quote chat must be renumbered (26+) and use `ADD COLUMN IF NOT EXISTS`, or golang-migrate will skip it.

## Configuration

- `AI_HELPER_ENABLED=true` in production `.env` shows `/ai`, the header link and the search-box microphone. Off by default in production.
- `AI_DRIVER=mock` (current): typed and spoken lists are read by rules, free. Photo/prescription reading needs `AI_DRIVER=anthropic` + `ANTHROPIC_API_KEY` (Claude Console credits) and stays hidden until then.
- No other new variables. Nothing else in production config changes.

## Privacy and safety

- No audio is recorded or stored; the browser converts speech to text (Chrome/Edge use their own speech service; stated on the page).
- No diagnosis, dosing or substitution: clinical questions get a referral; products are never chosen for the buyer when there is a choice; different strengths are never offered.
- Admin endpoints stay behind the existing ADMIN / ORDER_MANAGER / CUSTOMER_SUPPORT roles. Free text from buyers is stored and shown as text.

## Tests

- Go unit tests: `internal/medai` (spoken lists, Hindi, number words, pack units, transliteration, strict brand/strength, did-you-mean), `internal/enquiries` (request cleaning) — pass.
- Integration (`test/integration`, fresh database, all 25 migrations): 64 pass, 1 skipped as before; new `TestEnquiryOutcomes` covers requests-only lists, filters, the workflow, timestamps, validation, history and 404s.
- Browser (Playwright, desktop 1366px and Pixel 7, OneTrueDose mode): did-you-mean on search; spoken list via a stand-in for speech recognition → 4 items, choose/remove/quantity, add to list; quote page with by-name items; send; confirmation list; search-box mic → `/ai`; admin sign-in, filters, search, quote sent → won with history, CSV export. No page errors, no horizontal scroll.
- Frontend: `tsc -b`, eslint (no new warnings), production build.

Not testable here: a real microphone (needs a person and a browser), Hindi recognition quality, photo reading (no Claude credits).

## Remaining (later batches)

Batch 2 dashboard (demand, unmet demand, country/channel, funnel, response times), Batch 3 prescription attachments and status lookup for buyers, Batch 4 My Enquiries / repeat, Batch 5 AI features that need credits.

---

# Batch 2: Insights dashboard (`/admin/insights`)

For staff (ADMIN / ORDER_MANAGER / CUSTOMER_SUPPORT); linked from Enquiries and Orders. Built only from recorded enquiries: counts and totals, no contact details. No migration.

- Period: 7 / 30 / 90 days / 12 months or custom dates (up to three years).
- Tiles: enquiries (and buyers who asked more than once), quotes sent, won (share of closed), median time to first review and to quote.
- Alert when enquiries have waited over 24 hours without review.
- Value: won and quoted totals per currency (not converted; only amounts staff entered).
- Funnel: received → reviewed → quote sent → won; open / lost / no response / cancelled.
- Enquiries over time (per day, per week beyond three months; table view).
- **Asked for, not in the catalogue**: unmatched names with enquiry count and quantity, the list of medicines to source or list.
- Most requested catalogue products; country; how buyers sent it (search, AI typed/microphone/photo, WhatsApp button, form); lost reasons.

API: `GET /api/v1/admin/enquiries-insights?from=YYYY-MM-DD&to=YYYY-MM-DD` (default last 30 days). Tested in `TestEnquiryOutcomes` (counts, unmet demand, funnel, no contact details, bad period) and in the browser on desktop and phone.

Times before batch 1 went live were not recorded, so response times and the funnel fill in as staff set statuses.

---

# Microphone permission fix and new "Find your medicines" panel

- **Why buyers saw "Microphone access is blocked":** the site's `Permissions-Policy` header said `microphone=()`, which makes every browser refuse the microphone without asking. Now `microphone=(self), camera=(self)` (in `infra/scripts/deploy-frontend.sh`), so the browser shows its "Allow microphone?" prompt on onetruedose.com pages only.
- **Permission flow** (`lib/speech.ts`): tapping Speak first explains "Allow microphone access", then asks the browser (getUserMedia, released at once; no audio kept). Blocked: steps for the buyer's browser (iPhone/iPad Safari, Android, Mac Safari, desktop Chrome/Edge), Try again, Type instead (focuses the text box). Other failures (no speech, no microphone, network, language, https) have their own messages; typed text and the list are never cleared.
- **Panel** (`pages/AiHelper.tsx`): "Find your medicines, effortlessly."; one composer card (large text box, Speak/Stop, language, prescription when photo reading is on, Find my medicines); listening state with live words and sound bars (still for reduced motion); "Reading what you said…" while matching; example chips; three short trust lines (you check everything; how speech-to-text works; prices from the supplier, no medical advice).
- **Speaking again adds to the list** instead of replacing it.
- Search-box microphone: same permission and blocked help.
- Tested (Playwright, fake speech recognition): desktop, Pixel 7, iPhone SE, microphone allowed and blocked, no page errors or sideways scroll.

## Batch 3 — list editing, prescriptions, review and confirmation (2026-12-23)

**Buyer side**
- *Changes by typing or voice* on `/ai` (`apps/web/src/lib/listCommands.ts`, rule-based, no AI cost):
  "make Dolo three strips", "add two more strips of Dolo", "remove Pan 40", "change the quantity to five",
  Hinglish ("Pan 40 hatao", "Dolo teen strip kar do"). Only the named item changes; every change is
  announced with **Undo**; a name that fits two items (Glycomet 500 / 1000) or no name with several
  items asks "Which one?". Anything that isn't a change is looked up as a new medicine.
  Unit test: `npm run test:unit` (18 phrasings).
- *Status colours* on each card: green "Confirmed match", amber "Needs your choice", grey
  "Not in catalogue · sent as written". A product is never chosen silently.
- *Edit name or strength* (pencil): re-looks up that one item in place.
- *Prescription upload* on `/quote` (`components/PrescriptionAttach.tsx`): consent tick first;
  camera (phones), gallery or file; JPG/PNG/WebP/PDF up to 10 MB, 3 files; progress, preview,
  replace, remove. Unticking consent deletes the uploads.
- *Notes for the supplier*; *"Ready to send?"* review (counts, prescription, notes, method) with
  Continue editing / Send enquiry; *confirmation screen* with reference + Copy, time, items,
  what happens next. No response time is promised; no prices are shown.
- *Duplicate sends*: each list carries an idempotency key; a retry or double tap returns the same
  reference and stores one enquiry (unique partial index + `ON CONFLICT DO NOTHING`).

**Server** (migration 26, additive: `enquiry_attachments`, `enquiries.idempotency_key`, `enquiries.original_input`)
- `POST /api/v1/enquiries/attachments` — real type sniffed (must match the name), size limit,
  ClamAV scan (production `MALWARE_SCANNER=clamd`), stored under `private/…`; the buyer gets a
  one-time token (only its hash is kept). `DELETE …/attachments/:token` while unsent.
- Tokens link to the enquiry inside the send transaction; expired (24h), reused or foreign tokens → 422.
- Unsent uploads are purged hourly after 24h. Linked files live as long as the enquiry.
- Staff: `GET /api/v1/admin/enquiries/:id/attachments` → short-lived signed links. Unsigned or
  altered links → 403; responses are `private, no-store`. No public URL exists.
- Admin enquiries list shows **Buyer's own words** (what they typed or said) and
  **Prescription attached · view**.

**Not done (needs credentials):** AI reading of prescription images stays off (`photos:false`);
real-microphone testing needs a person with a microphone.

## Batch 4 — matching that never assumes (2026-12-23)

**Root causes fixed**
1. The AI page ticked a product whenever the catalogue held exactly one product of the brand typed,
   even without a strength: "pan" → PAN 80MG, "para" → PARA 500MG, "paracetamol" → one product.
2. Salt names were treated as brands ("paracetamol" matched the one product named after it).
3. Dosage form was ignored ("glycomet 500 syrup" offered tablets).
4. Two-letter input was searched ("az" offered unrelated "AZ" products).
5. Prefixes found nothing ("gly", "glyc") because search was whole-word or spelling based.
6. Enter in a suggestion list could choose a row that only sat under the mouse.
7. The server accepted any listed product with no record of how the buyer chose it.

**The engine** (`services/api/internal/medai/match.go`, used by `/ai/ask`, `/ai/match`, voice and photos)
- `exact`: brand + strength written, one product with that brand as first word and that strength
  (and form if written), not a salt name. Only this is ticked; the buyer still reviews it.
- `choose`: possible matches (brand without strength, salt names, several strengths, prefixes).
- `incomplete`: fewer than `MATCH_MIN_LETTERS` (default 3) letters and no number: nothing searched.
- `none`: kept exactly as written; "not in this strength/form" says so, nothing else is offered.
- Every product carries its catalogue ID, match method and confidence (1 only for exact).
- Spelling suggestions need `MATCH_TYPO_SIMILARITY_PCT` (default 40) and are never chosen.
- AI-read items (when Claude is on) must also pass the rule check before anything is ticked.

**Page**: three groups — Needs clarification (Select buttons), Your medicine list (selected or exact,
with Change product), Not found in catalogue (kept as written). Suggestions while typing
(`MedicineAutocomplete`, 250 ms pause, stale requests cancelled) on the AI page and quote page.
Corrections: "No, I meant Pan 80", "not Pan 40 but Pan 80" keep the old entry as history (undo).
Header search suggests products from three letters; prefix search uses the existing trigram index.

**Server enforcement** (migration 27, additive: `enquiries.item_details`): each item records what
the buyer wrote, method (exact / selected / product_page / as_written) and corrections. An item sent
as `exact` is re-checked with the same rules; a mismatch is refused (422). The supplier message adds
"(buyer wrote “…”)" when a selected product's name differs from the buyer's words; staff see
"How each medicine was chosen".

**Tests**: `go test` (unit + 67 integration, incl. `TestMedicineMatchingNeverAssumes`,
`TestQuoteItemsKeepTheBuyersIntent`), `npm run test:unit` (23 list commands),
`node scripts/matching-check.mjs <api>` (33 real-catalogue cases, read-only).

## Batch 5: support centre, trust and accuracy (migration 28)

**Customer side (OneTrueDose only, `SUPPORT_CHAT_ENABLED`, default on):**
- "Chat with OneTrueDose" help chat (`internal/support`). It answers only from the
  knowledge base (`faqs`, editable in Admin → Support → Help answers) and the live
  settings (WhatsApp number, quote email, SMS number). No AI and no cost per message.
  It understands English, Hindi (common words) and Hinglish; answers are in English.
- The chat never adds medicines: a medicine name gets a link to OneTrueDose AI.
  Medical questions are referred to a doctor or pharmacist. Anything without an answer
  gets the fixed reply "I don't have confirmed information about that at the moment.
  Let me help you contact our support team." The header says nobody from the team
  is in the chat.
- Talk to a human: a saved request (SR-…) with category, contact details, preferred
  channel and an optional summary of the chat questions, plus direct links to the
  configured channels. Staff are e-mailed only if SMTP and ENQUIRY_NOTIFY_TO are set
  (they aren't in production yet), so staff check Admin → Support.
- Enquiry status check (`/enquiry-status`, and in the chat): reference plus the
  email or phone used. A mismatch gets the same "not found" answer.
- Trust & safety page (`/trust`): how it works, what is and isn't checked, suppliers
  (no badge: no verification has been recorded), privacy, channels, report a concern.
  Product pages link to the report form.
- Quote page: only channels with a configured number or address are offered.

**Staff side:** Admin → Support (requests, reports with review status and outcome,
help answers with "needs business input" flags, matching corrections). Insights
gains support, accuracy (`match_events`: how each name given to OneTrueDose AI matched,
typed/spoken/photo) and trust figures. Stored questions have emails, phone numbers and
references removed; usage events are deleted after 180 days. Corrections never change
matching automatically.

**Needs business input (the chat says it has no confirmed information):** supplier
verification, payment methods, delivery, returns and refunds, terms and conditions.

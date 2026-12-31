# Direction D: release readiness

The full review, with test results, regulatory wording, configuration and blockers, is in [docs/deployment/RELEASE_READINESS.md](../../deployment/RELEASE_READINESS.md). Deployment and rollback steps are in the two runbooks next to it.

Summary (31 Dec 2026):

- **Original four failures** (contact-page WhatsApp e2e): test setup. `E2E_API_URL` (8091) did not match the API the site was built with (8092), so the route mocks never applied. A guard now fails early with that explanation. The browser suite has 0 failures (135 passed, 43 skipped).
- **AI button:** a 48 px round launcher on the counter home that fades while it would cover a control. It covers 0 controls at the six widths and still opens by click or keyboard.
- **Links:** no control with an effective tap height under 24 px (43 before), none overlapping, and the visual size unchanged.
- **Footer:** "Shop" becomes "Browse" (plus "Browse by category"), catalogue site only.
- **FAQ:** the classic home's existing answers, reused unchanged. On the counter home, the two answers that repeat the wording the owner removed are left out.
- **Owner wording, 31 Dec:** "After you send it", the "Outside India, for licensed businesses only…" paragraph and "Individual enquiries…" are removed from the counter home. The business line reads "Buying for a business?" and the hero eyebrow "Medicine sourcing from India". Country, product, quote and enquiry pages and the footer keep their notices.
- **Found by the production build rehearsal:** two type errors that would have stopped the deploy build (fixed in 6537b5f). The old `tsc --noEmit -p .` check was empty.
- **Proposed for staging/production:** `6537b5f`, after the owner's decisions listed in RELEASE_READINESS.md.

Screenshots: `docs/design/assets/direction-d/release/`.

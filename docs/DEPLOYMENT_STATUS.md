# OneTrueDose: Deployment Status

Live record of what is done, verified, blocked or awaiting approval. Every "Done" line was verified independently at the time shown. Nothing here is an estimate.

**Last updated:** 22 Nov 2026 · branch `deployment/onetruedose-production`

**Overall:** **LIVE since 25 Nov 2026 at https://onetruedose.com** (catalogue-only, noindex). Hosted on the owner's computer through a Cloudflare Tunnel, so the site is only fully working while that computer is on and online. Not yet configured: encrypted backups (R2 + GPG) and enquiry email alerts (Resend).

## Verified state

| Area | Item | Status | Evidence |
|---|---|---|---|
| Repo | Branch, clean tree | Done | latest commits `c0e26c8` → `78de2c7` → `033aa23` → `2345340`; `master` untouched at `92e17be` |
| Repo | Go tests | Done | 99 passed, 0 failed (unit + integration) |
| Repo | Production frontend build | Done | builds; no dev-server URLs; `_headers` written with noindex + CSP |
| Repo | Catalogue seed | Done | `prod-seed/` checksums OK. 3,312 products / 3,228 visible, all flagged demo, no customer data, image URLs rebased to `https://api.onetruedose.com/files` |
| Sandbox | Full production stack | Done | 63/63 browser checks, ClamAV EICAR detection, Caddy edge, persistence, encrypted backup + restore drill, email alerts over STARTTLS |
| DNS | Nameservers → Cloudflare | Done | `.com` registry delegates to `elias`/`savanna.ns.cloudflare.com`. Some public resolvers still cache the old answer; this clears by itself |
| DNS | Incoming mail (MX), SPF, DMARC | Done | served correctly by Cloudflare |
| DNS | DKIM / autodiscover / autoconfig | Done (approved 24 Nov) | 5 records set DNS only, 2 Reach DKIM created; verified on Cloudflare + 1.1.1.1, 8.8.8.8, 9.9.9.9, OpenDNS (7/7 CNAMEs, MX 2, SPF, DMARC); DKIM keys resolve end to end |
| TLS | Cloudflare edge certificate | Done | Let's Encrypt (via Cloudflare), `onetruedose.com` + `*.onetruedose.com`, valid until 20 Feb 2027 (auto-renewed); HTTPS 200, verified |
| TLS | HTTP → HTTPS, www → apex, TLS ≥ 1.2, SSL Full (strict) | Done (approved 24 Nov) | verified externally: http→301 https, www→301 apex (path+query kept), TLS 1.0/1.1 refused, 1.2/1.3 OK |
| Site | Current content | Info | Hostinger's parked page (served through Cloudflare) until the frontend is deployed |
| Hosting | Hostinger inventory | Done | Hostinger API (read-only), 22 Nov: Premium Web Hosting (shared, in trial to 16 Nov 2027), Reach 100 (trial), Starter Business Email (active), .COM and .IN domains. **No VPS** |
| Hosting | **Decision: Oracle Cloud Always Free** | Decided | Shared hosting cannot run Docker/PostgreSQL/ClamAV. A Hostinger VPS would be a new purchase (≈ ₹16,964 for 24 months, KVM 1); Oracle A1 1 OCPU / 4 GB is ₹0 and fits the measured ~1.1 GB stack |
| Cloudflare | **API token exposed** | **Action needed** | 22 Nov: the `OneTrueDose-Deployment` token was pasted into the chat. Verified still **active** and with **no expiry**. It must be rolled; it is not used by any tooling |
| Cloudflare | Configuration as code | Ready | `infra/scripts/configure-cloudflare.py` + `fix-email-dns.sh`, both tested against a mock API |
| Cloudflare | API token (stored) | Done | active, expires 6 Dec 2026, sees only onetruedose.com, cannot manage R2. Earlier blocks were IP filtering, then TTL start dates set to "tomorrow" (Cloudflare `not_before` at midnight IST). **Note:** its zone permissions are broader than specified (created from a template: Firewall, Page Rules, Workers Routes, Email Routing…). Still bounded to one zone and 12 days; trim to the 5 required zone permissions when convenient |
| Cloudflare | Tunnel `onetruedose-api` | Done (created) | id 903b3aef-…; ingress api.onetruedose.com → http://api:8080, else 404; inactive until the server's cloudflared connects |
| Cloudflare | Pages project `onetruedose` | Done (created) | onetruedose.pages.dev, no deployment yet (nothing served) |
| Cloudflare | Cache rules | Done | otd_api_catalogue + otd_api_files (origin Cache-Control decides); an existing rule in that phase kept |
| Cloudflare | R2 | Not started | bucket + bucket-scoped key needed |
| Resend | `notify.onetruedose.com`, sending-only key | Not started | needs account + domain |
| Backups | GPG key | Not generated | generate locally with a passphrase |
| Server | Provisioned | Not started | depends on the hosting decision |

## Production (24–25 Nov)

| Item | Status | Evidence |
|---|---|---|
| Host | Owner's computer (12 threads, 14 GB RAM, Docker 24, x86_64). Docker enabled on boot; sleep/suspend masked | owner chose the ₹0 option after Oracle signup was impossible. Site is offline whenever this computer is off or disconnected |
| Stack | `~/onetruedose-prod`, `STACK_NAME=otdprod` (containers `otdprod-*`, volumes `otdprod_*`), fully separate from the dev stack | db, api, clamav healthy; cloudflared: 4 tunnel connections (bom03/bom10/bom11) |
| Ports | none published to the host; reachable only through the Cloudflare Tunnel | `docker port` empty for every container |
| Catalogue | 3,312 products / 3,228 visible, 1,842 images, schema v19 | restore-catalogue.sh from the verified seed |
| API smoke test (internal) | Pass | health/ready OK; search; pagination; images 200; public cache header; CORS https://onetruedose.com; cart/checkout/OTP/prescriptions/affiliate/pay all 403; enquiry stored; admin 401 without session; ClamAV EICAR detected |
| Persistence | Pass | restart of all containers: products, enquiries, staff and images identical; restart policy unless-stopped |
| Staff | `admin@onetruedose.com` (staff + platform admin); password in `~/.config/onetruedose/admin-credentials` (600, never displayed); TOTP enrolment forced at first sign-in | seed run in a one-off container; running API has no bootstrap variables |
| Frontend | Deployed to Pages: https://onetruedose.pages.dev (catalogue-only, noindex, CSP, HSTS) | HTTP 200, deep links 200 |
| Public DNS | Done (25 Nov, run by the owner) | apex + www → Pages (custom domains attached), api → tunnel; 11 email/TXT records untouched |

## Live verification (25 Nov)

| Check | Result |
|---|---|
| HTTPS / redirects | https 200; http→301 https; www→301 apex (path+query kept); TLS 1.0/1.1 refused |
| API through tunnel | /healthz and /readyz 200 (GET and HEAD); catalogue 3,228; search; images |
| Browser, desktop + mobile (from India) | all checks pass: catalogue, cards+photos (24/24, 0 broken), pagination, search, product page enquiry box, no price/cart/Offer, transactional routes → /enquiry, no commerce wording, 404 page, no horizontal overflow, no CSP violations or console errors after the fixes. Desktop LCP 1.2–1.7 s, CLS 0.018 |
| Enquiry | one labelled test enquiry submitted on the live site and stored |
| Staff auth + MFA | correct password → mfaEnrollmentRequired, no session before MFA; wrong password → 401 |
| Security | no host ports published; Postgres only on the Docker network; commerce/sign-up/upload routes 403; Cloudflare Browser Integrity Check active |
| Persistence | full container restart: data and images identical; restart policy unless-stopped; Docker enabled at boot |
| Geography (independent probes: Globalping, check-host.net) | homepage: London 105–162 ms, LA 163 ms, Buffalo 338 ms, Sydney 487 ms, Mumbai/Bengaluru 360–404 ms. Catalogue repeat (edge cache HIT): London 60–73 ms, LA 80 ms, Sydney 34–37 ms. First request at an edge / uncached: 0.3–2.5 s (Sydney cold 2.5 s): the origin is this computer on a home connection |
| Fixes from live testing | Cloudflare Web Analytics beacon blocked by CSP → allowed; country banner caused mobile CLS 0.169 → hidden in catalogue mode; health endpoints answered HEAD with 404 → fixed |

## Waiting on you

| # | What | How | Why I can't do it |
|---|---|---|---|
| 1 | Hostinger API token (7-day expiry) | hPanel › Account › API › New token, then in **your terminal**: `~/medicart/infra/scripts/collect-deploy-secrets.sh hostinger` | Account credential; no browser in this session |
| 2 | Cloudflare API token + account ID | The script prints the exact least-privilege permissions: `collect-deploy-secrets.sh cloudflare` | Same |
| 3 | **Approve the email DNS fix** | After item 2, I run the preview and show the exact 7 changes; you reply "approve" | You asked to approve email DNS changes |
| 4 | R2 bucket `onetruedose-backups` + bucket-scoped key | Cloudflare › R2 (the token deliberately has no R2 rights), then `collect-deploy-secrets.sh r2` | Least privilege |
| 5 | Resend account, domain `notify.onetruedose.com`, **Sending access** key | Resend dashboard, then `collect-deploy-secrets.sh resend` | Account creation |
| 6 | Backup GPG key with a passphrase | `gpg --quick-gen-key "OneTrueDose backups" rsa4096 encr never` | The passphrase must be yours alone |
| 7 | Server | Hostinger VPS (if item 1 shows one with ≥ 4 GB) **or** Oracle Always Free (`docs/PRODUCTION_DEPLOYMENT.md`, Step 1) | Account and identity |
| 8 | **Approve going public** | After the full test run | Your rule |

## Done by Claude (log)

- 22 Nov: production stack, catalogue-only mode, enquiry form + email alerts, deployment/backup/restore scripts, docs; sandbox-verified (`2345340`).
- 22 Nov: least-privilege credential intake + read-only checker (`033aa23`, `78de2c7`).
- 22 Nov: Hostinger read-only API inspection, registry-based DNS checks, email-record diagnosis, `fix-email-dns.sh` (`c0e26c8`).
- 22 Nov: re-verified everything above; confirmed the edge certificate is issued.
- 22 Nov: checked the token pasted in chat: still active, no expiry. Not used further; rolling it is required.
- 22 Nov: `configure-cloudflare.py` covers the whole Cloudflare setup as code (dry-run by default, idempotent): zone settings, www→apex redirect, cache rules, Tunnel + ingress, Pages project, approval-gated go-live DNS, and tunnel token to the server over SSH (never printed). Strict SSL is withheld while email CNAMEs are proxied, because it would break autodiscover/DKIM. 20 mock-API tests.
- 24 Nov: approved and applied: email DNS fix (7 records) and zone settings/redirect/cache rules; all verified externally.
- 24 Nov: Cloudflare token working; Tunnel + Pages added and expiry set to 6 Dec via a temporary admin token that then deleted itself (`cf-token-grant.py`). Tunnel and Pages project created. Email-fix and zone-settings previews shown; awaiting approval.
- 22 Nov: Hostinger inspected through its API: no VPS, so hosting goes to Oracle Always Free.
- 22 Nov: **bug fixed in `fix-email-dns.sh`**: the auth header was never sent (process-substitution file closed before curl ran), so it would have failed against the real API. 7 mock-API tests now cover preview, apply, idempotency, MX/SPF/DMARC untouched, no deletes, no token output.

## Costs so far

₹0/month. Nothing purchased or upgraded (hosting on the owner's computer; Cloudflare Free; Pages free).

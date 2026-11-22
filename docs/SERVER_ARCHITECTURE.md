# OneTrueDose: Server Architecture

## Components

| Layer | What | Where |
|---|---|---|
| DNS, TLS, CDN, WAF | Cloudflare (free plan) | Global edge |
| Frontend | React 19 + Vite static build: code-split, immutable hashed assets, security headers via `_headers` | Cloudflare Pages |
| Origin entry | `cloudflared` tunnel (free tier) **or** Caddy 2.8 on 443 with a Cloudflare Origin CA certificate (paid VPS) | API host |
| API | Go 1.26 + Gin, a single static binary in Alpine. Runs as non-root UID 10001. Migrations embedded and applied at start | API host |
| Database | PostgreSQL 16.4-alpine, tuned for a small host, **not published to any network** | API host |
| Upload scanning | ClamAV 1.4.7 (Debian image, amd64 + arm64). The API refuses uploads while it is unavailable | API host |
| Product images | `medicart_files` volume, served at `/files` with a 7-day immutable cache, cached by Cloudflare | API host |
| Backups | Nightly GPG-encrypted `pg_dump` and files archive, to Cloudflare R2 | systemd timer |

All containers have health checks, `restart: unless-stopped` and size-capped JSON logs (5 × 10 MB per container). They talk to each other only over the private Compose network.

## Request paths

- **Static pages** (`onetruedose.com`): always served by the nearest Cloudflare edge. The origin is never contacted.
- **Catalogue reads** (`GET /api/v1/products…`, `/categories`, `/brands`, `/markets`, `/storefront`, `/businesses`):
  - The API marks successful anonymous responses `public, max-age=60, s-maxage=300, stale-while-revalidate=600`.
  - Cloudflare serves repeat requests from the edge and refreshes them in the background.
  - Errors and anything personal are `no-store`.
  - Storefront-specific reads carry the slug in the URL (`?b=`) so cache entries can never mix storefronts.
- **Images** (`/files/products/…`): `public, max-age=604800, immutable`, cached at the edge.
- **Everything else** (staff sign-in, admin, enquiry POSTs): `no-store`, always forwarded to the origin.
- **Cross-origin calls:** catalogue GETs are "simple" CORS requests (no custom headers), so a page view never pays for a preflight round trip to the origin. With a single allowed origin, the API sends the CORS headers on every response, which keeps edge-cached copies valid for every browser.

## Origin location

Typical round-trip times in milliseconds. These are public-internet approximations, not measurements:

| Origin | US East | US West | UK | Australia | Worst case |
|---|---|---|---|---|---|
| US West (San Jose / Phoenix / Hillsboro) | ~65 | ~10 | ~140 | ~150 | **~150** |
| US East (Ashburn) | ~10 | ~65 | ~75 | ~200 | ~200 |
| UK (London) | ~75 | ~140 | ~5 | ~260 | ~260 |
| Germany / Finland | ~90 | ~150 | ~15 | ~280 | ~280 |
| Australia (Sydney) | ~200 | ~150 | ~260 | ~5 | ~260 |

**Choice:**
- **Free tier:** Oracle home region **US West**. It has the lowest worst-case latency and is chosen once at signup.
- **Paid upgrade:** Hetzner's cheap CX plans exist only in Germany and Finland. That's acceptable because anonymous catalogue traffic is served from Cloudflare's edge. Only cache misses, enquiries and staff screens reach the origin.

**When to go multi-region:** only when measured origin-bound traffic (enquiries, signed-in use, cache-miss rate) from one region is large and its p95 latency hurts. For example, once ordering opens with Australian customers. The first step is then a read replica or a second API host near that region, not a full copy of the stack.

## Host sizing

| Host | Shape | Why |
|---|---|---|
| Oracle free tier | VM.Standard.A1.Flex **1 OCPU / 4 GB**, 50 GB boot, Ubuntu 24.04 ARM64 | The stack uses ~1.1 GB, about 35% of memory. That keeps it above Oracle's 20% idle-reclamation line, and 2 GB of swap absorbs ClamAV reloads |
| Paid VPS | Hetzner CX23, 2 vCPU / 4 GB | Same measured needs |

## Security controls

- **Network:**
  - Free tier: only SSH (from your IP) is reachable; the tunnel is outbound-only.
  - Paid VPS: 80/443 accept Cloudflare's IP ranges only, so the origin can't be reached around the WAF or with a forged `CF-Connecting-IP`.
  - PostgreSQL and the API are never published.
- **TLS:** Cloudflare "Full (strict)", HSTS, TLS 1.2 minimum.
- **Application:**
  - Production config refuses to start with dev secrets, insecure cookies, mock payments, no virus scanner, optional staff MFA, or a bootstrap password present.
  - Staff need an authenticator app (TOTP).
  - Per-IP rate limits on sign-in and enquiries; a honeypot on the enquiry form.
  - Catalogue-only mode blocks every transactional route on the server.
  - Strict Content-Security-Policy on the frontend; `default-src 'none'; sandbox` on API responses.
- **Host:** SSH keys only, no root login, fail2ban, unattended security upgrades.
- **Data:** backups are encrypted to an offline key before they leave the host.

## Scaling path (not built yet; nothing here needs rework to add it)

| When | Step |
|---|---|
| Uploads open / second API host | `STORAGE_DRIVER=s3` (R2): images and uploads move off the host disk |
| CPU or memory pressure | Resize the VPS (CX23 → CX33); same compose file |
| Database contention | Move PostgreSQL to its own host/volume; change `DATABASE_URL` only |
| Many concurrent writers | Add more API containers behind Caddy (the API is stateless; sessions live in PostgreSQL) |
| Background jobs (expiry sweep, purge) | Add a `worker` service built from the same image |
| Hot cache misses | Introduce Redis only after measuring; the edge cache already absorbs catalogue reads |

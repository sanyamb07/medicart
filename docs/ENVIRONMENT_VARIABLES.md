# Environment Variables

The template is `.env.production.example`. It lives on the server as `/opt/medicart/.env` with `chmod 600` and is never committed. `infra/scripts/deploy-api.sh` never overwrites it.

## API host (`/opt/medicart/.env`)

| Variable | Production value | Notes |
|---|---|---|
| `APP_ENV` | `production` | Turns on the startup safety checks |
| `CORS_ALLOWED_ORIGINS` | `https://onetruedose.com` | **Exactly one**, https. `www` redirects at Cloudflare |
| `PUBLIC_SITE_URL` | `https://onetruedose.com` | Used in the sitemap |
| `POSTGRES_PASSWORD` | `openssl rand -hex 32` | Compose builds `DATABASE_URL` from it |
| `DB_MAX_CONNS` / `DB_MIN_CONNS` | `10` / `2` | API connection pool |
| `SESSION_SECRET` | `openssl rand -base64 48` | ≥ 32 characters; the dev placeholder is refused |
| `MFA_ENCRYPTION_KEY` | `openssl rand -base64 32` | Encrypts staff TOTP secrets. Losing it means staff re-enrol |
| `SESSION_TTL_HOURS` | `720` | |
| `COOKIE_DOMAIN` / `COOKIE_SECURE` | `onetruedose.com` / `true` | Secure cookies are mandatory in production |
| `FEATURE_ORDERING_ENABLED` | **`false`** | Catalogue-only mode. Blocks cart, checkout, orders, payments, customer OTP, prescription uploads and affiliate sign-up |
| `FEATURE_RX_SALES_ENABLED` | **`false`** | Refused together with ordering off |
| `PAYMENT_DRIVER` | **`none`** | Allowed only while ordering is off; `mock` is refused in production |
| `FEATURE_DEMO_DATA_BANNER` | `false` | |
| `STORAGE_DRIVER` | `local` | Switch to `s3` (R2) when uploads open or a second API host is added |
| `STORAGE_PUBLIC_BASE_URL` | `https://api.onetruedose.com/files` | |
| `MAX_UPLOAD_BYTES` | `10485760` | Caddy caps request bodies at 12 MB |
| `CLOUDFLARE_TUNNEL_TOKEN` | from Zero Trust | Compose profile `tunnel` only |
| `WHATSAPP_DRIVER` / `WHATSAPP_BUSINESS_NUMBER` | `link` / empty | The number is required only when ordering is on |
| `AI_DRIVER` | `mock` | The chat widget is hidden in catalogue mode |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_TLS` | `smtp.resend.com`, `587`, `starttls` | Enquiry alerts. `tls` for port 465. `none` is refused in production. Empty host = alerts off |
| `SMTP_USERNAME`, `SMTP_PASSWORD` | `resend`, Resend API key (sending access only) | |
| `EMAIL_FROM` | `OneTrueDose alerts <alerts@notify.onetruedose.com>` | Must be on a domain verified with the provider |
| `ENQUIRY_NOTIFY_TO` | your inbox (comma-separated for several) | Required when `SMTP_HOST` is set, and refused without it |
| `R2_BACKUP_BUCKET`, `R2_ENDPOINT` | `onetruedose-backups`, `https://<account>.r2.cloudflarestorage.com` | Backups |
| `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`, `AWS_DEFAULT_REGION=auto` | R2 token scoped to the backup bucket | Read by `backup-db.sh` |
| `BACKUP_RETENTION_DAYS` | `14` | Applies locally and in R2 |
| `BACKUP_GPG_RECIPIENT` | e.g. `OneTrueDose backups` | Public key only on the server; spaces are fine |

**Never in this file:** `BOOTSTRAP_ADMIN_PASSWORD`. The API refuses to start if it's present. `infra/scripts/create-admin.sh` passes it to a one-off container instead.

Set by Compose (don't add them to `.env`): `DATABASE_URL`, `API_PORT`, `MALWARE_SCANNER=clamd`, `CLAMD_ADDRESS`, `MFA_REQUIRED_FOR_STAFF=true`, `STORAGE_LOCAL_DIR`.

Optional overrides: `API_IMAGE` (use a pushed multi-arch image instead of building on the host) and `CLAMAV_IMAGE`.

## Frontend build (`infra/scripts/deploy-frontend.sh`)

The script sets these at build time; Vite inlines them into the bundle.

| Variable | Value |
|---|---|
| `VITE_API_BASE_URL` | `https://api.onetruedose.com` (the build fails on a non-https or localhost value) |
| `VITE_SITE_URL` | `https://onetruedose.com` |
| `VITE_CATALOGUE_ONLY` | `true` |
| `VITE_BRAND_NAME` | `OneTrueDose` |
| `VITE_REQUIRE_PUBLIC_API` | `true` (turns on the guard above) |
| `VITE_GSC_VERIFICATION` | Optional: Search Console HTML-tag value |
| `VITE_GA4_ID` | Optional: GA4 measurement ID (`docs/SEO.md`) |
| `PRERENDER_API_URL`, `PRERENDER_WORKERS` | Optional: read the catalogue from another address of the same API; number of parallel workers |
| `SITE_INDEXING` (script) | `noindex` until counsel clears public indexing |
| `CLOUDFLARE_ACCOUNT_ID` | Cloudflare account for Pages (deploy.env) |
| `CLOUDFLARE_API_TOKEN` | Optional Pages:Edit token, e.g. for CI; without it the deploy uses your `wrangler login` sign-in |

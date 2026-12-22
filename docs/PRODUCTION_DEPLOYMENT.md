# OneTrueDose: Production Deployment

This guide supersedes `docs/DEPLOYMENT.md` for the current setup. It covers the free testing deployment and the upgrade to a paid VPS later.

**Status (22 Nov 2026):** everything below was tested end to end in a local production sandbox. Nothing has been deployed to a public server yet.

**The site runs in catalogue-only mode.** The API refuses carts, checkout, payments, customer sign-up and prescription uploads, and the UI shows no prices. Deploying the site is not regulatory approval. See "Before ordering is ever switched on" at the end.

## Architecture in one picture

```
 Visitors (US / UK / AU)
        │  HTTPS
        ▼
 Cloudflare edge (free plan): DNS, TLS, CDN, WAF
   ├── onetruedose.com ─────────► Cloudflare Pages (static React build)
   ├── www.onetruedose.com ─────► 301 redirect to onetruedose.com
   └── api.onetruedose.com
         │   cached at the edge: catalogue JSON (5 min), product images (7 days)
         │   everything else: no-store, always forwarded to the origin
         ▼
   Origin edge: Cloudflare Tunnel (free tier)   or   Caddy on :443 (paid VPS)
         ▼
   One host · Docker Compose
     api (Go)  ──  db (PostgreSQL 16, never exposed)
       │
       └──────  clamav (upload scanning)          volumes: pgdata, files, clamav
   Nightly: encrypted pg_dump + files archive ──► Cloudflare R2
```

Details are in [SERVER_ARCHITECTURE.md](SERVER_ARCHITECTURE.md) and costs in [COST_COMPARISON.md](COST_COMPARISON.md).

## Two ways to run the API host

| | Testing (now) | Upgrade path |
|---|---|---|
| Host | Oracle Cloud Always Free, Ampere A1 (ARM64) | Paid VPS (Hetzner CX23, or Hostinger KVM 1/2) |
| Compose profile | `tunnel` | `caddy` |
| Public entry | `cloudflared` makes an outbound-only tunnel; no inbound web ports | Caddy on 443 with a Cloudflare Origin CA certificate; firewall admits Cloudflare IPs only |
| Monthly cost | ₹0 | See COST_COMPARISON.md |

Both use the same compose file, `.env`, volumes, scripts and data. Moving hosts means restoring a backup on the new host and changing one DNS record.

---

## A. Free testing deployment (Oracle Always Free + Cloudflare)

### What you need to do yourself

None of these steps involve sharing a password or private key with anyone. Secrets go straight into the server's `.env` or your own shell.

#### 1. Domain: registered at Hostinger, DNS moves to Cloudflare

The registration and ownership **stay at Hostinger**. Only the nameservers change, which is what lets Cloudflare serve the site, the CDN and SSL.

1. Create a free Cloudflare account › **Add a domain** › `onetruedose.com` › **Free** plan.
2. Cloudflare scans your existing DNS records. **Review them before continuing.** If the domain receives email through Hostinger (MX records, `mail`, `autodiscover`), make sure those records are listed. Otherwise email to `@onetruedose.com` stops when you switch.
3. Cloudflare shows two nameservers (`xxx.ns.cloudflare.com`).
4. In **Hostinger hPanel › Domains › onetruedose.com › DNS / Nameservers › Change nameservers**, choose "Use custom nameservers" and enter Cloudflare's two.
5. Wait for Cloudflare to show the domain as **Active**. This is usually minutes, but can take up to 24 h.

**Undo:** set Hostinger's nameservers back in the same screen.

#### 2. Oracle Cloud Free Tier account

1. Sign up at oracle.com/cloud/free. A card is needed for identity verification; Always Free resources are not charged. **Don't** upgrade to Pay As You Go.
2. **Home region (permanent):** choose **US West (San Jose)**, or **US West (Phoenix)** if San Jose isn't offered.
3. Create the VM exactly as specified below and send me **only its public IP**.

#### 3. Credentials, least privilege, entered by you in a terminal

Run `infra/scripts/collect-deploy-secrets.sh` in your own terminal. It shows exactly what to create at each provider, takes every secret with hidden input, validates the format, and stores it in `~/.config/onetruedose/deploy.env` (directory 700, file 600, outside the repo). Re-run it with `cloudflare`, `r2`, `resend` or `oracle` to fill in one group at a time.

| Credential | Scope (nothing more) |
|---|---|
| Cloudflare API token | Account: Cloudflare Tunnel Edit, Cloudflare Pages Edit. Zone **onetruedose.com only**: Zone Read, DNS Edit, Zone Settings Edit, Cache Rules Edit, Single Redirect Edit. Recommended: IP filter + 14-day TTL. No R2, Workers, user or billing rights. Revoke it after deployment |
| R2 token | Object Read & Write on bucket `onetruedose-backups` only. Create the bucket yourself in the dashboard first |
| Resend key | **Sending access**, domain `notify.onetruedose.com` only. Add the domain in Resend's dashboard; its DNS records are public values that the deployment adds to Cloudflare. No full-access key is used |

Then `infra/scripts/check-deploy-prereqs.sh` verifies each credential **and its scope**. For example, it confirms the Cloudflare token can't touch R2 or Workers, the R2 key can't list other buckets, and the Resend key is sending-only. It also reports which resources already exist. It prints only OK / pending / warning / fail, never a value.

#### 4. Resend domain

In Resend, go to **Domains › Add** and enter `notify.onetruedose.com`. Leave the DNS records it shows for the deployment to add to Cloudflare. They're public; you can paste them into the chat or leave the Resend page open.

#### 5. Backup key

On your own machine:

```bash
gpg --quick-gen-key "OneTrueDose backups" rsa4096 encr never
```

Keep the private key off the server, and keep a copy of it somewhere safe. Without it, backups cannot be restored.

### Step 1: The Oracle VM (exact configuration)

| Setting | Value | Why |
|---|---|---|
| Region | Home region (US West recommended) | Always Free compute exists only there |
| Image | **Canonical Ubuntu 24.04** (the aarch64 build is picked automatically for A1) | Docker's official packages support it on ARM |
| Shape | **VM.Standard.A1.Flex: 1 OCPU, 4 GB memory** | Measured stack ~1.1 GB. 4 GB keeps memory use around 35%, above Oracle's 20% idle-reclamation line, leaves room for ClamAV reloads (plus 2 GB swap), and stays within the free 2 OCPU / 12 GB allowance |
| Boot volume | 50 GB (default), in-transit encryption on | ~5 GB used; counts toward the 200 GB free |
| Networking | VCN wizard "with Internet Connectivity", public subnet, **assign a public IPv4** | For SSH and outbound traffic (tunnel, updates, ClamAV signatures, R2) |
| Ingress rules (security list) | **Only TCP 22 from your IP/32**. Delete the default `0.0.0.0/0` rule for port 22 | The tunnel is outbound-only, so no web ports are needed. PostgreSQL is never exposed |
| SSH key | Your public key, e.g. `~/.ssh/id_rsa.pub` on this machine | The public half only |
| Monitoring | Leave "Oracle Cloud Agent" enabled | Oracle measures utilisation with it |

All containers in the stack are published for ARM64 and were verified on 22 Nov 2026:

| Image | Architectures |
|---|---|
| `postgres:16.4-alpine` | amd64, arm64, … |
| `clamav/clamav-debian:1.4.7` | amd64, arm64 (the Alpine `clamav/clamav` image is amd64-only, which is why it's not used) |
| `cloudflare/cloudflared:2025.11.1` | amd64, arm64 |
| `caddy:2.8-alpine` (paid VPS only) | amd64, arm64 |
| API | Built on the host from `golang:1.26.11-alpine` + `alpine:3.20` (both multi-arch). The Go binary was also cross-compiled for arm64 in testing |
| `amazon/aws-cli:2.22.0` (backup uploads) | amd64, arm64 |

**Optional, saves Step 2:** paste `prod-seed/cloud-init.yaml` (generate it with `infra/scripts/make-cloud-init.sh tunnel > prod-seed/cloud-init.yaml`) into **Show advanced options › Management › Paste cloud-init script**. The server then runs `server-setup.sh tunnel` on its first boot. Watch progress with `sudo tail -f /var/log/medicart-setup.log`; it's finished when `/var/lib/medicart-setup.done` exists.

If creating the instance fails with **"Out of host capacity"**, try another availability domain, or retry later. Oracle doesn't guarantee free capacity.

### Step 2: Prepare the host (once)

```bash
scp infra/scripts/server-setup.sh ubuntu@<IP>:~
ssh ubuntu@<IP> 'sudo ./server-setup.sh tunnel'
# Log out and back in so the docker group applies.
```

This installs Docker, hardens SSH (keys only, no root login), enables fail2ban, automatic security updates and 2 GB of swap, creates `/opt/medicart`, and installs the daily backup timer. Oracle's own iptables rules (SSH only) are left in place.

### Step 3: Cloudflare Tunnel

1. Go to **Zero Trust › Networks › Tunnels › Create a tunnel** › Cloudflared. Name it `onetruedose-api`.
2. Copy the **token**. It goes into `.env` as `CLOUDFLARE_TUNNEL_TOKEN`; don't paste it anywhere else.
3. Under **Public Hostname › Add**: subdomain `api`, domain `onetruedose.com`, service **HTTP** `api:8080`. This creates the proxied DNS record `api` → `<tunnel-id>.cfargotunnel.com` for you.

### Step 4: Production `.env` on the server

```bash
scp .env.production.example ubuntu@<IP>:/opt/medicart/.env
ssh ubuntu@<IP>
chmod 600 /opt/medicart/.env
openssl rand -hex 32        # → POSTGRES_PASSWORD
openssl rand -base64 48     # → SESSION_SECRET
openssl rand -base64 32     # → MFA_ENCRYPTION_KEY
nano /opt/medicart/.env     # also: tunnel token, R2 endpoint/keys, BACKUP_GPG_RECIPIENT
```

Every variable is described in [ENVIRONMENT_VARIABLES.md](ENVIRONMENT_VARIABLES.md).

### Step 5: Load the catalogue (first deploy only)

On your machine, build the seed. It contains the catalogue only: no customers, orders, accounts or test businesses. Image URLs are rebased onto `https://api.onetruedose.com/files`. The script checks this and refuses to finish if any development URL remains.

```bash
infra/scripts/prepare-production-data.sh                    # → ./prod-seed/
infra/scripts/deploy-api.sh ubuntu@<IP> tunnel --sync-only  # copy code only; start nothing yet
rsync -a prod-seed/ ubuntu@<IP>:/opt/medicart/prod-seed/
ssh ubuntu@<IP>
cd /opt/medicart/infra/deployment
docker compose -f docker-compose.prod.yml --env-file ../../.env up -d db     # database only
../scripts/restore-catalogue.sh /opt/medicart/prod-seed                      # refuses if the DB already has products
```

The order matters: the catalogue is restored into an empty database *before* the API first starts. Otherwise the API would create an empty schema first.

### Step 6: Start everything and create the first admin

```bash
# from your machine
infra/scripts/deploy-api.sh ubuntu@<IP> tunnel      # builds natively on ARM, waits until healthy

# on the server
/opt/medicart/infra/scripts/create-admin.sh you@yourdomain.com   # password typed, not stored
```

The first ClamAV start downloads its signatures, which takes 3–5 minutes. The API waits for it.

When you sign in at `https://onetruedose.com/admin`, you'll be asked to enrol an authenticator app. Staff two-step login is mandatory in production.

### Step 7: Frontend on Cloudflare Pages

```bash
npx wrangler@4 login          # once; or export CLOUDFLARE_API_TOKEN for CI
SITE_INDEXING=index infra/scripts/deploy-frontend.sh
```

Then go to **Workers & Pages › onetruedose › Custom domains** and add `onetruedose.com` and `www.onetruedose.com`. Cloudflare creates the DNS records.

### Step 8: Cloudflare zone settings

| Where | Setting |
|---|---|
| SSL/TLS › Overview | **Full (strict)** |
| SSL/TLS › Edge Certificates | Always Use HTTPS: **On**. Minimum TLS: **1.2**. Automatic HTTPS Rewrites: **On** |
| Rules › Redirect Rules | *When* hostname equals `www.onetruedose.com` → *Then* dynamic 301 to `concat("https://onetruedose.com", http.request.uri.path)`, preserve query string |
| Caching › Cache Rules: "API catalogue" | *When* hostname eq `api.onetruedose.com` AND method eq `GET` AND (URI path starts with `/api/v1/products` OR path is in {`/api/v1/categories` `/api/v1/brands` `/api/v1/markets` `/api/v1/storefront` `/api/v1/businesses`}) → **Eligible for cache**; Edge TTL: **use cache-control header if present**; Browser TTL: **respect origin** |
| Caching › Cache Rules: "API files" | *When* hostname eq `api.onetruedose.com` AND URI path starts with `/files/products/` → Eligible for cache; Edge TTL: respect origin |
| Caching › Tiered Cache | Enable **Smart Tiered Cache** if your plan shows it. It reduces origin trips from distant edges |
| Security › WAF › Rate limiting (Free: 1 rule) | URI path in {`/api/v1/enquiries` `/api/v1/staff/login`} AND method POST: 20 requests / 10 s per IP → Block 1 min. The API also limits these itself |

The API marks only anonymous catalogue reads as public. Everything else returns `Cache-Control: no-store`, so these rules cannot cache a session, a staff page or an enquiry.

### Step 9: Backups

On your machine:

```bash
gpg --quick-gen-key "OneTrueDose backups" rsa4096 encr never
gpg --armor --export "OneTrueDose backups" > backup-public.asc
scp backup-public.asc ubuntu@<IP>:~
```

On the server:

```bash
gpg --import ~/backup-public.asc
gpg --edit-key "OneTrueDose backups" trust    # 5 = ultimate, then quit
sudo systemctl start medicart-backup.service && journalctl -u medicart-backup -n 20
sudo systemctl start medicart-backup.timer
```

Then do a restore drill (see [DATABASE_BACKUP_RESTORE.md](DATABASE_BACKUP_RESTORE.md)).

### Step 10: Verify the live site

```bash
curl -sI https://www.onetruedose.com | grep -i '^location'                 # 301 → https://onetruedose.com/
curl -s  https://api.onetruedose.com/healthz                                # {"status":"ok"}
curl -sI "https://api.onetruedose.com/api/v1/products?pageSize=1" | grep -iE 'cf-cache-status|cache-control'
curl -s -o /dev/null -w '%{http_code}\n' -X POST https://api.onetruedose.com/api/v1/checkout   # 403
```

In the browser, check: home → search → product → images → "Enquire" → submit → the enquiry appears under **/admin › Enquiries**.

---

## B. Upgrading to a paid VPS later

1. Create the VPS (Ubuntu 24.04), then run `sudo ./server-setup.sh caddy`. That sets up ufw with 22 open plus 80/443 from Cloudflare's IP ranges only.
2. Create a certificate: **SSL/TLS › Origin Server › Create certificate**, hostname `api.onetruedose.com`, 15 years. Save it on the VPS as `/opt/medicart/infra/deployment/certs/origin.pem` and `origin.key` (chmod 600).
3. Copy `.env` across and clear `CLOUDFLARE_TUNNEL_TOKEN`. Run `infra/scripts/deploy-api.sh root@<vps> caddy`. Stop `api` and restore the latest backup into the new database ([DATABASE_BACKUP_RESTORE.md](DATABASE_BACKUP_RESTORE.md)).
4. Switch DNS: delete the tunnel's public hostname, and add an **A** record `api` → VPS IP, **proxied**.
5. Verify (step 10), then shut the free VM down.

## Before ordering is ever switched on

Ordering needs **all** of the following, per market (US, UK, AU), recorded in the `markets` table: a legal sign-off, a licensed pharmacy partner, per-product eligibility with a written basis, a payment provider that accepts the category, and carriers and tax settings. Then `FEATURE_ORDERING_ENABLED=true` and a real `PAYMENT_DRIVER`. See `docs/GLOBAL_STATUS.md`.

Until then, keep `SITE_INDEXING=noindex` on frontend deploys. UK and Australian law prohibit advertising prescription medicines to the public, and counsel should review the product pages before they are indexed.

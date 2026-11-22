# OneTrueDose: Infrastructure Cost Comparison

Prices were read from each provider's **official pricing page on 22 Nov 2026**, except where marked. They change often, so re-check at checkout.

**Currency.**
- EUR → INR uses **€1 = ₹110.14**, the latest *dated* reference rate found (Policybazaar, July 2026). Today's rate may differ by a few percent.
- USD prices are shown in USD. Hostinger's INR prices are quoted directly from its India page.

## What the application actually needs (measured)

Measured in a local production sandbox, 22 Nov 2026:

| Component | Memory | Notes |
|---|---|---|
| ClamAV 1.4.7 (signatures loaded) | ~966 MB | Briefly up to ~2× during a signature reload, which swap covers |
| PostgreSQL 16 | ~103 MB | Whole database is 58 MB, so it lives in memory |
| Go API | ~8–25 MB | |
| Caddy (paid VPS) or cloudflared (free tier) | ~12–30 MB | |
| **Stack total** | **~1.1 GB** | Plus the OS, about 0.3 GB |

- **Disk:** about 5 GB in total, made up of the OS and images (~3 GB), the database (58 MB), product images (54 MB) and ClamAV signatures (~300 MB).
- **CPU:** idle at about 0%. Catalogue requests take 1–95 ms on one core.
- **Traffic:** a 24-product page is 6.5 KB compressed. Catalogue JSON and images are served mostly from Cloudflare's cache, so origin traffic stays far below any plan's allowance.

**Conclusion:** 2 vCPU / 4 GB is ample. 8 GB (CX33 / KVM 2) is headroom for growth, not a current need.

## Providers compared

| Provider / plan | vCPU | RAM | Disk | Traffic | Network | Regions (relevant) | Price | Renewal | Backups | Notes |
|---|---|---|---|---|---|---|---|---|---|---|
| **Oracle Always Free**, A1 Flex (ARM) | up to 2 OCPU total | up to 12 GB total | 200 GB block storage total | 10 TB/mo outbound | not stated | home region only, chosen at signup | **₹0** | ₹0 | 5 volume backups; 20 GB object storage | No capacity guarantee ("out of host capacity"). Idle instances (CPU, network and memory all <20% for 7 days) may be reclaimed. ARM64 |
| Hetzner **CX23** (cost-optimized) | 2 | 4 GB | 40 GB NVMe | 20 TB | | Nuremberg, Helsinki only | **€5.99/mo** excl. VAT, incl. IPv4 (≈ ₹660) | same (hourly billing, no term) | from €1.098/mo | **Shown "currently unavailable" on 22 Nov** |
| Hetzner CX33 | 4 | 8 GB | 80 GB NVMe | 20 TB | | Nuremberg, Helsinki | €8.99/mo (≈ ₹990) | same | add-on | Unavailable on 22 Nov |
| Hetzner CPX22 / CPX21 (US) | 2 / 3 | 4 GB | 80 GB | 20 TB EU / 2 TB US | | EU / Ashburn, Hillsboro | €16.99–19.99 EU; €32.49 US | same | add-on | Unavailable on 22 Nov |
| Hostinger **KVM 1** | 1 | 4 GB | 50 GB NVMe | 4 TB | 1 Gbps | US, UK, EU, Asia (no Australia) | **₹599/mo**, paid 24 months upfront = ₹14,376 | **₹999/mo** | free weekly | Page doesn't mention GST; Hostinger India normally adds 18% at checkout |
| Hostinger KVM 2 | 2 | 8 GB | 100 GB NVMe | 8 TB | 1 Gbps | same | ₹779/mo × 24 = ₹18,696 | ₹1,199/mo | free weekly | |
| Contabo Cloud VPS 4 | 4 | 8 GB | 100 GB SSD | "unlimited" (fair use) | **200 Mbit/s** | EU, UK, US, AU, Asia | €4.40/mo effective on a 24-month term (≈ ₹485) | must match the first term | paid add-on (price not shown) | 1-month price and the monthly setup fee are not shown. Slower disk |
| DigitalOcean Basic 4 GB | 2 | 4 GB | 80 GB SSD | 4,000 GiB | | NYC, SFO, London, Sydney… | **$24/mo** | same | +20% (weekly) / +30% (daily) | Most expensive option |
| Vultr | | | | | | | page returned 403 | | | Not verified |

**Not suitable** (from provider terms I know of, *not re-verified today*):
- Google Cloud e2-micro (1 GB): too small for ClamAV.
- AWS Free Tier: now time-limited credits.
- Render, Koyeb, Fly free tiers: they sleep, have no persistent disk, or no longer exist.
- Free PostgreSQL services: Supabase free projects pause when inactive; Neon free compute scales to zero. These break the "no sleeping, no temporary database" rule, and the database fits comfortably on the VM anyway.

## Shared services (all plans)

| Service | Plan | Cost | Limits that matter |
|---|---|---|---|
| Cloudflare DNS, CDN, Universal SSL, WAF managed rules, DDoS | Free | ₹0 | 70 rules (redirect + cache + …), 1 rate-limiting rule |
| Cloudflare Pages (frontend) | Free | ₹0 | 500 builds/mo, 20,000 files, 25 MiB per file. The build is ~980 KB, ~60 files |
| Cloudflare Tunnel (free-tier origin) | Free | ₹0 | |
| Cloudflare R2 (encrypted backups) | Free tier | ₹0 expected | 10 GB-month storage, 1M Class A + 10M Class B operations/mo, free egress. **We use about 0.7 GB** (14 days × 4.4 MB dump + 45 MB files archive) and about 60 Class A ops/month. Overage would be $0.015/GB-month. A payment method may be required to enable R2 |
| SSL certificates | Cloudflare Universal SSL + Origin CA | ₹0 | Origin CA certificates last 15 years, so there is nothing to renew |
| Monitoring | Docker health checks + Cloudflare analytics | ₹0 | An external uptime monitor (e.g. UptimeRobot free) is optional |
| Email (enquiry alerts) | Resend Free, over SMTP | ₹0 | 3,000 emails/month, 100/day, 3 domains, SMTP included ([resend.com/pricing](https://resend.com/pricing), 22 Nov 2026). Any SMTP provider can replace it via `.env` |
| Domain `onetruedose.com` | Registration and renewal | ₹0 if already paid | At Cloudflare Registrar, .com is **$10.46/yr at cost** (third-party mirror cfdomainpricing.com, 22 Nov 2026). Other registrars charge more on renewal |

## The three plans

### Plan A: completely free testing (recommended now)

Oracle A1 (1 OCPU / 4 GB, ARM) + Cloudflare (Pages, DNS, CDN, SSL, Tunnel) + R2.

| Period | Infrastructure | Domain renewal | Total |
|---|---|---|---|
| 1 month | ₹0 | n/a | **₹0** |
| 12 months | ₹0 | $10.46 if renewed at Cloudflare | **₹0 + domain** |
| 24 months | ₹0 | 2 × $10.46 | **₹0 + domain** |

**Risks:**
- Free capacity is not guaranteed.
- Idle reclamation (mitigated by right-sizing to 4 GB so memory use is about 35%).
- Single host.
- Oracle can change its free tier.
- Everything is portable to Plan B in under an hour: restore a backup, change one DNS record.

### Plan B: cheapest reliable paid

**Hetzner CX23** (2 vCPU / 4 GB, Nuremberg or Helsinki) + the same Cloudflare services.

| Period | Cost (excl. any tax) | If 18% GST applies |
|---|---|---|
| 1 month | €5.99 ≈ ₹660 | ≈ ₹778 |
| 12 months | €71.88 ≈ ₹7,917 | ≈ ₹9,342 |
| 24 months | €143.76 ≈ ₹15,834 | ≈ ₹18,684 |

- Hourly billing with no commitment.
- The price includes the IPv4 address.
- Hetzner's prices exclude VAT. Whether tax is added depends on your status: a GST-registered Indian business accounts for 18% under reverse charge (as input credit). **Confirm at checkout.**
- **Blocker today:** the plan is shown as unavailable.

**Fallback: Hostinger KVM 1** (1 vCPU / 4 GB):

| | Cost |
|---|---|
| Upfront (24 months) | ₹14,376, or ≈ **₹16,964 incl. 18% GST** |
| Effective monthly | ≈ ₹707 |
| Renewal (24 months) | ₹23,976, or ≈ ₹28,292 incl. GST (≈ ₹1,179/mo) |

### Plan C: best-value production (when traffic grows)

**Hetzner CX33** (4 vCPU / 8 GB):

| Period | Cost |
|---|---|
| 1 month | €8.99 ≈ ₹990 |
| 12 months | ≈ ₹11,882 |
| 24 months | ≈ ₹23,764 (+GST if applicable) |

**Alternative: Hostinger KVM 2** (2 vCPU / 8 GB):

| | Cost |
|---|---|
| Upfront (24 months) | ₹18,696, or ≈ ₹22,061 incl. GST (≈ ₹919/mo) |
| Renewal | ₹1,199/mo + GST ≈ ₹1,415/mo |

**Recommendation:** start on **Plan A**. Move to **Plan B (CX23)** when the site needs guaranteed capacity or ordering is legally cleared. Go to Plan C only when measurements show the 4 GB host is constrained.

## Costs that are easy to miss

| Item | Avoided? |
|---|---|
| Cloudflare Pro ($20–25/mo) for image optimisation | Yes. Images are already WebP with a 400 px card size |
| Argo Smart Routing (from $5/mo) | Yes. The edge cache covers anonymous catalogue reads |
| Managed PostgreSQL | Yes. PostgreSQL runs on the host and is backed up to R2 |
| Hetzner backup add-on | Yes. Encrypted R2 backups replace it |
| Hostinger renewal jump: 67% for KVM 1 (₹599 → ₹999/mo) | Prefer hourly-billed Hetzner |
| GST on foreign-provider invoices | Check with your accountant |
| Domain renewal price at your current registrar | Transfer to Cloudflare Registrar (at cost) if it's higher |

## Sources

- [Hetzner Cloud](https://www.hetzner.com/cloud/) · [cost-optimized](https://www.hetzner.com/cloud/cost-optimized) · [regular performance](https://www.hetzner.com/cloud/regular-performance) · [locations](https://docs.hetzner.com/cloud/general/locations/)
- [Hostinger VPS (USD)](https://www.hostinger.com/vps-hosting) · [Hostinger VPS (India)](https://www.hostinger.com/in/vps-hosting)
- [DigitalOcean Droplets](https://www.digitalocean.com/pricing/droplets) · [Contabo VPS](https://contabo.com/en/vps/)
- [Oracle Always Free resources](https://docs.oracle.com/en-us/iaas/Content/FreeTier/freetier_topic-Always_Free_Resources.htm) · [Oracle Free Tier](https://docs.oracle.com/en-us/iaas/Content/FreeTier/freetier.htm)
- [Cloudflare plans](https://www.cloudflare.com/plans/) · [Pages limits](https://developers.cloudflare.com/pages/platform/limits/) · [R2 pricing](https://developers.cloudflare.com/r2/pricing/) · [Cloudflare Registrar](https://www.cloudflare.com/products/registrar/) · [cfdomainpricing.com](https://cfdomainpricing.com/) (third party)
- EUR→INR: [Policybazaar](https://www.policybazaar.com/currency/converter/eur-to-inr/) · [Wise](https://wise.com/gb/currency-converter/eur-to-inr-rate)

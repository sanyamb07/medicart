# Production infrastructure health

Audit, hardening and operating guide for the OneTrueDose production server.
First audit and changes: 24 December 2026. Commands run on the production server as the `deploy` user (host address kept out of Git).

## Server architecture

| Part | What it is |
|---|---|
| Host | RackNerd KVM VPS, 3 vCPU (Xeon E5-2697 v2), 3.8 GB RAM, 4 GB swap (2 GB file + 2 GB partition), 57 GB disk, Ubuntu 26.04 LTS |
| Website | Static React build on Cloudflare Pages (not on this server) |
| API | Go/Gin container `otdprod-api`, reached only through the Cloudflare Tunnel (`api.onetruedose.com`) |
| Database | `postgres:16.4-alpine` container `otdprod-db`, volume `otdprod_medicart_pgdata`, never exposed |
| Tunnel | `cloudflare/cloudflared` container `otdprod-cloudflared`; no inbound web ports on the server |
| Antivirus | `clamav/clamav-debian:1.4.7` container `otdprod-clamav`, scans uploads |
| Compose | `/opt/medicart/infra/deployment/docker-compose.prod.yml`, project `otdprod`, profile `tunnel` |
| Host security | UFW (SSH only), SSH keys only, no root login, fail2ban |
| Self-healing | `onetruedose-watchdog.timer` (every 5 min; restarts an unhealthy container at most once per 15 min) |

## Initial measurements (24 Dec 2026, 06:55 UTC, before any change)

| Metric | Value |
|---|---|
| CPU | ~3% busy, load 0.15–0.30 on 3 cores, CPU pressure ~0 |
| Memory | 773 MB used, 3,136 MB available; memory pressure 0; no OOM kills ever |
| Swap | 1,070 MB used, of which 971 MB ClamAV; swap-in/out 0 pages/s (idle pages, harmless) |
| Disk | 26 GB of 57 GB (45%); Docker build cache 17.2 GB, unused images 4.3 GB |
| Containers | 4/4 running, 0 restarts, all logs rotated (10 MB × 5) |
| Peak memory since 21 Dec | API 92 MB, DB 257 MB, tunnel 43 MB, ClamAV 2,065 MB (signature reload) |
| PostgreSQL | 48 MB database, 100% cache hits, 4 of 50 connections, no deadlocks |

## Problems found

1. Off-site backups only on the 1st and 16th of the month (up to 15 days of enquiries at risk); restore never tested on a production backup.
2. No alerting: the watchdog repairs but tells no one.
3. Automatic security updates installed but their timers disabled.
4. ~21 GB of reclaimable Docker data (old API images, build cache), growing with every deploy.
5. Tunnel connector 13 months old (2025.11.1).
6. No container memory limits.
7. ClamAV briefly needs ~2 GB during its daily signature reload (largest memory spike).
8. No query statistics; no idle-in-transaction timeout.
9. App bug (not changed here): a search containing a NUL byte makes Postgres raise `invalid byte sequence for encoding "UTF8": 0x00`. Fix in the API by stripping `\x00` from search input.

## Changes made (all on 24 Dec 2026, no reboot, no application deploy)

| # | Change | Interruption | Verified |
|---|---|---|---|
| C | Security updates on (`apt-daily*.timer`), `Automatic-Reboot "false"`; needrestart restarts ordinary services but never docker/containerd | none | timers scheduled; config parses; containers untouched |
| D | `docker-cleanup.sh` + weekly timer (Sun 03:30 UTC); first run removed 25 old API images | none | disk 26 → 23 GB; running, `:local`, `:previous` and 5 newest API images kept |
| A | Backups daily 03:15 UTC (was 1st/16th); 60-day retention unchanged | none | fresh backup uploaded; R2 copy downloaded and checksum identical to the server copy (see restore test) |
| G | `idle_in_transaction_session_timeout = 5min` | none | no session was idle in a transaction when applied; API normal |
| E | Memory limits applied live (`docker update`) and in compose | none | see table below |
| B | `server-health-check.sh` every 5 min, Telegram on change | none | simulated API outage: 1 alert after 2 failures, no repeat, 1 recovery message |
| H | `pg_stat_statements`, `track_io_timing`, `log_lock_waits`, `log_temp_files=10MB` | DB restart ~1 s | 3,312 products / 15 enquiries before and after; settings active; API 0 errors |
| I | ClamAV `ConcurrentDatabaseReload no` (owner's request): signatures reload one copy at a time | ClamAV restart, scans back after 34 s; each daily reload pauses scans ~20 s (API scan timeout 30 s) | reload peak 2,065 → 1,193 MB; 0 OOM kills; healthy |
| F | cloudflared 2025.11.1 → 2026.12.2 | ~1 s (2 failed probes at 0.5 s interval) | 4 ready edge connections before and after |

### Memory limits (checked against measured peaks)

| Container | Measured peak | Limit | Notes |
|---|---|---|---|
| API | 92 MB | 512 MB RAM + 512 MB swap | 5.5× headroom |
| ClamAV | 1,193 MB (reload, since 24 Dec; was 2,065 MB) | 2,560 MB RAM + 1.5 GB swap | over the RAM limit it swaps (slower), it is not killed |
| Tunnel | 43 MB | 256 MB RAM + 256 MB swap | |
| Database | 257 MB | no cap; 512 MB reservation, `oom_score_adj -500` | reclaimed from last, killed last |

Recheck ClamAV's peak every quarter (signatures grow): `cat /sys/fs/cgroup/system.slice/docker-$(docker inspect -f '{{.Id}}' otdprod-clamav).scope/memory.peak`.
The health check alerts if any container is killed for reaching its limit.

## Before and after

| Metric | Before | After |
|---|---|---|
| Disk used | 26 GB (45%) | 23–24 GB (41%); build cache ages out from 3 Jan |
| Memory used / available | 773 MB / 3,136 MB | 777 MB / 3,132 MB |
| Swap | 1,070 MB, 0 activity | 1,036 MB, 0 activity |
| Backups | twice a month | daily, off-site, encrypted |
| Alerts | none | Telegram on problem and recovery |
| Security updates | off | daily, no reboots |
| Containers with memory limits | 0 | 3 (+ DB protection) |
| cloudflared | 2025.11.1 | 2026.12.2 |

Memory use was not the problem and was not reduced on purpose: the swapped ClamAV pages are idle and cost nothing.

## Monitoring and alerts

`/usr/local/lib/onetruedose-ops/server-health-check.sh` (`server-health-check` on the PATH). Read-only: it never restarts or reboots anything.

```bash
server-health-check                  # concise report (does not change alert state)
server-health-check --test-alert     # one Telegram test message
journalctl -u onetruedose-health -n 50 -o cat   # alerts sent
```

Runs every 5 minutes (`onetruedose-health.timer`, as `deploy`). A message is sent only when a check starts failing, changes severity, or recovers, plus one reminder a day while a problem stays open.

| Check | Alert when |
|---|---|
| CPU | > 80% for 15 min |
| Memory | > 85% used for 15 min |
| Swap | swap-in > 300 pages/s or memory pressure ≥ 10% on 2 checks in a row |
| Disk | ≥ 80% (warning), ≥ 90% or inodes ≥ 90% (critical) |
| Containers | not running, unhealthy, restarted, or killed at their memory limit |
| PostgreSQL | not answering twice in a row; ≥ 80% of connections used |
| API (via tunnel) | not HTTP 200 twice in a row; slower than 3 s for 15 min |
| Tunnel | ≥ 20 tunnel errors in 10 min |
| Website | not HTTP 200 twice in a row |
| Backup | newest database backup older than 30 h |
| System | failed systemd units, kernel OOM kills, watchdog repairs, reboot required |

Monitoring choice: Netdata (150–300 MB RAM) was too heavy for 4 GB; Uptime Kuma on the same server cannot report the server itself being down. Recommended addition: a free external uptime monitor (e.g. UptimeRobot) on `https://onetruedose.com/` and `https://api.onetruedose.com/healthz`, so a dead server is noticed too.

### Telegram setup (owner)

1. In Telegram, talk to @BotFather → `/newbot` → copy the token.
2. Send any message to the new bot, then open `https://api.telegram.org/bot<TOKEN>/getUpdates` and copy `"chat":{"id":…}`.
3. On the server (the token never goes in Git, logs or chat):
   ```bash
   sudo install -m 640 -o root -g deploy /dev/null /etc/onetruedose/telegram.env
   sudo nano /etc/onetruedose/telegram.env
   #   TELEGRAM_BOT_TOKEN=123456:ABC...
   #   TELEGRAM_CHAT_ID=123456789
   server-health-check --test-alert
   ```

## Backups

| Item | Setting |
|---|---|
| Database | `pg_dump -Fc`, GPG-encrypted to the offline backup key (`BACKUP_GPG_RECIPIENT`), daily 03:15 UTC (`medicart-backup.timer`) |
| Files volume | tar.gz, encrypted, uploaded only when changed; newest 2 kept |
| Off-site | Cloudflare R2 `onetruedose-backups` (`db-backups/`, `files-backups/`); 5 GB cost cap |
| Retention | 60 days (`BACKUP_RETENTION_DAYS`), locally and in R2 |
| Pre-deploy | `deploy-api.sh` also dumps before every API deploy (`/opt/medicart/backups/pre-*.dump`) |
| Config | compose file in Git; `/opt/medicart/.env` is in the owner's password store (not backed up to R2 on purpose: it holds the secrets) |

Restore test (24 Dec 2026): the newest backup was downloaded from R2 and is byte-identical (SHA-256) to the server copy. Decrypt-and-restore into a throwaway database: see "Restore test result" below.

Restore drill and disaster recovery: [DATABASE_BACKUP_RESTORE.md](DATABASE_BACKUP_RESTORE.md).

### Restore test result

Pending: needs the owner's GPG passphrase on the laptop (the key is deliberately not on the server).

## Recovery procedures

| Situation | Do |
|---|---|
| A container is unhealthy | The watchdog restarts it (once per 15 min). Otherwise: `cd /opt/medicart/infra/deployment && docker compose -p otdprod -f docker-compose.prod.yml --env-file ../../.env --profile tunnel up -d --no-deps --no-build <service>` |
| API release is bad | `infra/scripts/rollback-api.sh` (uses `otdprod-api:previous`) |
| Tunnel upgrade is bad | set `image: cloudflare/cloudflared:2025.11.1` in the compose file (image kept on the server) and run the `up -d --no-deps --no-build cloudflared` command above |
| Undo memory limits | `docker update --memory 0 --memory-swap -1 otdprod-<svc>` and remove `mem_limit`/`memswap_limit` from the compose file |
| Undo DB settings | remove the added `-c` lines from the compose file, then recreate `db` as above (~1 s) |
| Undo daily backups | `/etc/systemd/system/medicart-backup.timer.bak-20261224` |
| Compose before today | `/opt/medicart/backups/docker-compose.prod.yml.bak-20261224` |
| Disk filling up | `sudo /usr/local/lib/onetruedose-ops/docker-cleanup.sh --dry-run`, then without `--dry-run`; `docker builder prune` is safe (cache only) |
| Server lost | DATABASE_BACKUP_RESTORE.md → Disaster recovery, then `sudo infra/scripts/install-ops.sh` |
| Reboot required | the health check says so; reboot at a quiet time (`sudo reboot`): all containers restart by themselves |

Never: `docker compose down -v`, `docker volume rm`, `docker system prune --volumes`.

## Rebuilding this setup

`sudo /opt/medicart/infra/scripts/install-ops.sh` installs the health check, cleanup, daily backup schedule and update settings (verified to reproduce the live files exactly). Scripts are copied to `/usr/local/lib/onetruedose-ops/` so that a code sync cannot delete them.

## Remaining risks

1. Single server: a host failure means downtime until restore (RTO ≈ 1–2 h with the procedure above; RPO ≤ 24 h). The static website stays up on Cloudflare Pages.
2. No external uptime monitor yet (the health check cannot report its own server being down).
3. Restore decrypt test needs the owner's passphrase (see above).
4. ClamAV pauses scanning ~20 s during its daily reload; an upload in that window waits, and would fail only if the pause passed the API's 30 s scan timeout (signatures grow slowly; recheck quarterly). Undo: remove `CLAMD_CONF_ConcurrentDatabaseReload` from the compose file and recreate `clamav`.
5. Build cache of 17 GB until it ages out (first weekly runs on 27 Dec and 3 Jan).
6. The NUL-byte search error (app fix).
7. The deploy pipeline builds images on this 4 GB server; a large build at the same time as a ClamAV reload is the most memory-hungry moment.

## Maintenance schedule

| When | What |
|---|---|
| Automatic, every 5 min | health check, watchdog |
| Automatic, daily | database backup (03:15 UTC), security updates |
| Automatic, weekly | Docker cleanup (Sun 03:30 UTC) |
| Monthly | restore drill (DATABASE_BACKUP_RESTORE.md); look at `server-health-check` and the slow-query list below |
| Quarterly | ClamAV peak vs limit; cloudflared and Postgres minor versions; reboot if a kernel update waits |

Slowest queries:

```bash
docker exec otdprod-db psql -U medicart -d medicart -c "SELECT calls, round(mean_exec_time) AS ms, left(query, 80) FROM pg_stat_statements ORDER BY total_exec_time DESC LIMIT 10"
```

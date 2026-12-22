# Production Runbook

`EDGE` is `tunnel` (Oracle free tier) or `caddy` (paid VPS). On the server:

```bash
cd /opt/medicart/infra/deployment
C="docker compose -f docker-compose.prod.yml --env-file ../../.env --profile $EDGE"
```

## Deploy an update

| What changed | Command (from your machine) |
|---|---|
| API / database migrations | `infra/scripts/deploy-api.sh ubuntu@<host> $EDGE`: syncs code, builds on the host, restarts, waits until healthy, and logs the revision to `/opt/medicart/deployments.log` |
| Frontend | `infra/scripts/deploy-frontend.sh` with `SITE_INDEXING=index` (publishes with your Cloudflare sign-in, `npx wrangler@4 login`; a `CLOUDFLARE_API_TOKEN` is used instead when set). Deploy the API first; repeat after catalogue changes, because it builds the product pages |

Migrations run automatically when the API starts. Take a backup first (`sudo systemctl start medicart-backup.service`) before any deploy that adds a migration.

## Roll back

- **API:** `infra/scripts/rollback-api.sh ubuntu@<host> $EDGE` re-tags `medicart-api:previous` and restarts. Migrations are additive and are not rolled back.
- **Frontend:** Cloudflare dashboard › Workers & Pages › onetruedose › Deployments › pick a previous one › *Rollback*.
- **Database:** restore a backup ([DATABASE_BACKUP_RESTORE.md](DATABASE_BACKUP_RESTORE.md)). Never run `migrate down` on production without reading that migration's `.down.sql`.

## Restart

```bash
$C restart api               # one service
$C up -d                     # everything (recreates only what changed)
sudo reboot                  # the stack comes back by itself (Docker restart policies)
```

## Check health and logs

```bash
$C ps                                        # every service should be "healthy"
curl -s https://api.onetruedose.com/healthz
curl -s https://api.onetruedose.com/readyz   # includes the database check
$C logs api --since 1h | grep -v '"level":"INFO"'
$C logs db --since 1h                        # slow queries (>500 ms) are logged
$C logs clamav --tail 50
docker stats --no-stream
```

## SSL

- **Edge:** Cloudflare Universal SSL renews itself.
- **Free tier:** the tunnel needs no certificate on the host.
- **Paid VPS:** the Cloudflare Origin CA certificate in `infra/deployment/certs/` is valid for 15 years. To replace it: create a new one in SSL/TLS › Origin Server, overwrite the two files, then `$C restart caddy`.

## Troubleshooting

| Symptom | Check |
|---|---|
| Site loads, products don't | `curl https://api.onetruedose.com/healthz`; `$C ps`; browser console for a CORS error (`CORS_ALLOWED_ORIGINS` must be exactly `https://onetruedose.com`) |
| 502/530 from Cloudflare on `api.` | Free tier: `$C logs cloudflared` (token, tunnel public hostname → `http://api:8080`). Paid: `$C logs caddy`, certificate files, firewall allows Cloudflare ranges |
| API keeps restarting | `$C logs api`. An "invalid configuration" line names the missing or unsafe variable |
| API waits for ClamAV | On first start ClamAV downloads its signatures (3–5 min). `$C logs clamav` |
| Images broken | `curl -I https://api.onetruedose.com/files/products/<…>.webp`; image URLs in the DB must start with `https://api.onetruedose.com/files` |
| Stale catalogue after an admin edit | Edge cache: up to 5 min. Purge in Cloudflare › Caching › Purge (by URL or everything) |
| Disk filling | `docker system df`; `docker image prune` (logs are capped per container) |
| Oracle instance stopped or reclaimed | Restore the latest backup onto a new A1 instance, or move to the paid plan ([PRODUCTION_DEPLOYMENT.md](PRODUCTION_DEPLOYMENT.md) §B) |
| Backup failed | `journalctl -u medicart-backup -n 50`: R2 credentials, GPG key imported and trusted, disk space |

## Security routine

- **Monthly:** backup restore drill. `sudo apt list --upgradable` (security updates install automatically). Bump pinned images (`postgres`, `clamav`, `caddy`, `cloudflared`) in a reviewed commit.
- **On staff changes:** remove their account in the platform admin; rotate `SESSION_SECRET` if a privileged person leaves (this signs everyone out).
- **Never:** publish the PostgreSQL port, put `BOOTSTRAP_ADMIN_PASSWORD` in `.env`, or switch `FEATURE_ORDERING_ENABLED` on without the legal sign-off recorded in `markets`.

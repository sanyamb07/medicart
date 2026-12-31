# Rollback runbook: OneTrueDose site (Direction D release)

The previous production site is `907636e1f3a9e377d9552007a79288cabb176043` (`PREV`). This release changes only the site, so only the site needs rolling back. The API, database and server are unchanged.

**Roll back when:** the home page is unavailable; critical pages return errors; search, catalogue, quote or enquiry pages break; there are serious mobile rendering or hydration failures; or a security or privacy problem appears.

## Option A: Cloudflare dashboard (fastest, about a minute)

Cloudflare dashboard → Workers & Pages → **onetruedose** → Deployments → the deployment before this release (commit `907636e`, or the `…-files` step before it) → **Rollback**.

Then check:

```bash
curl -s "https://onetruedose.com/build-commit.txt?cb=$RANDOM"     # 907636e…
curl -s https://onetruedose.com/ | grep -c 'data-home-palette'    # 0  (classic home)
```

The nightly rebuild reads `/build-commit.txt`, so it rebuilds `907636e` (classic) from then on.

**Important:** master still holds the release commits after option A. A later deploy from master would bring Direction D back. Before the next deploy, either fix the problem or switch the home page off as in option C.

## Option B: Redeploy the previous commit

Use this if the dashboard is not available. It takes about 20 minutes and uses the same script as a deploy.

```bash
cd ~/otd-batch1
git worktree add --detach ~/otd-rollback 907636e1f3a9e377d9552007a79288cabb176043
ln -s /home/sanyam/medicart/apps/web/node_modules ~/otd-rollback/apps/web/node_modules
cd ~/otd-rollback
SKIP_INSTALL=1 SITE_INDEXING=index infra/scripts/deploy-frontend.sh
curl -s "https://onetruedose.com/build-commit.txt?cb=$RANDOM"     # 907636e…
git -C ~/otd-batch1 worktree remove ~/otd-rollback
```

`907636e`'s copy of `deploy-frontend.sh` does not know `VITE_HOME_VARIANT`, so it builds the classic home.

## Option C: Keep the rest of the release, go back to the classic home only

For a temporary build (until the next 03:00 rebuild), from `~/otd-release`:

```bash
VITE_HOME_VARIANT= SKIP_INSTALL=1 SITE_INDEXING=index infra/scripts/deploy-frontend.sh   # prints "→ home page: classic"
```

To make it permanent, commit `export VITE_HOME_VARIANT="${VITE_HOME_VARIANT-}"` (empty default) in `infra/scripts/deploy-frontend.sh`, push it to master with approval, and deploy. Otherwise the nightly rebuild brings Direction D back.

## API and database

- **API:** not deployed in this release, so nothing to roll back. If an API problem does turn up, `infra/scripts/rollback-api.sh deploy@192.129.191.217 tunnel` restores the image that ran before the last `deploy-api.sh`.
- **Database:** no migration in this release. Restore only for real data loss, following `docs/DATABASE_BACKUP_RESTORE.md`, from the `pre-REL-….dump` taken in deployment step 1 or the nightly encrypted backup. Never run a down migration. Restoring replaces data entered since the backup (enquiries), so it needs the owner's decision.

## After any rollback

Run the smoke tests in DEPLOYMENT_RUNBOOK.md §6 against the restored site. Record the cause and the time in `docs/deployment/PRODUCTION_DEPLOYMENT_REPORT.md`.

## 31 Dec 2026: rolled back

The owner asked for the site to go back to the original wording. Production was redeployed from `907636e` (option B), and `deploy-frontend.sh` defaults to the classic home again. **Do not deploy master as it is.** Besides Direction D, master (b9932db) adds wording that the original site did not have: page-header eyebrows, "Browse" in place of "Shop", and the business-enquiry "What happens next" panel. The owner's rule is that the original text is not changed. The nightly rebuild follows `/build-commit.txt` (907636e), so it keeps the original site.

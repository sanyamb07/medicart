# Deployment runbook: OneTrueDose site (Direction D release)

Use this only after the owner has approved the release commit by its hash **and** approved pushing it to GitHub master. Every command below is taken from the repository's own scripts (`infra/scripts/deploy-frontend.sh`, `infra/scripts/deploy-api.sh`, `infra/seo/audit.mjs`) or from `docs/PRODUCTION_RUNBOOK.md`.

This release is **frontend only**. The API, database, Docker Compose stack and tunnel are not touched: nothing under `services/` or `infra/deployment/` changes, and there is no migration.

| Name | Value |
|---|---|
| `REL` | release commit (proposed: `6537b5f`, full hash from `git rev-parse 6537b5f`) |
| `PREV` | live commit before the deploy: `907636e1f3a9e377d9552007a79288cabb176043` |
| VPS | `deploy@192.129.191.217`, `/opt/medicart`, compose project `otdprod` |
| Site | Cloudflare Pages project `onetruedose`, branch `main` |

## 0. Before starting

```bash
cd ~/otd-batch1
git fetch origin
git status --short                  # only apps/web/undefined/ (another session's folder) may appear
git rev-parse --short HEAD          # must be the approved REL
git merge-base --is-ancestor origin/master HEAD && echo "fast-forward OK"
curl -s https://onetruedose.com/build-commit.txt        # record: PREV
curl -s https://api.onetruedose.com/healthz; echo
curl -s https://api.onetruedose.com/readyz; echo        # {"status":"ready"}
cd apps/web && npx --yes wrangler@4 whoami | grep -q "associated with" && echo "Cloudflare sign-in OK"; cd ../..
```

- Ask the other active Claude sessions whether they are about to deploy, and wait for their answer (standing rule since 24 Dec).
- Do not write to the live catalogue while the site builds (product pages are built from it).

## 1. Database backup (precaution; no migration in this release)

Same command `deploy-api.sh` uses before an API deploy:

```bash
ssh deploy@192.129.191.217
d=/opt/medicart/backups/pre-REL-$(date -u +%Y%m%d-%H%M%S).dump      # put the short hash in place of REL
(umask 077; docker exec otdprod-db sh -c 'pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" -Fc' </dev/null > "$d")
ls -la "$d"                                                          # a few MB, not 0 bytes
docker exec -i otdprod-db pg_restore -l < "$d" | grep -c "TABLE DATA" # a count, not an error
exit
```

The encrypted off-site copy runs nightly (`medicart-backup.timer`, 03:15 UTC; the last run is shown by `systemctl show medicart-backup.service -p Result`).

## 2. Put the release on master (needs the owner's explicit yes)

```bash
cd ~/otd-batch1
git push origin REL:master          # fast-forward only; git refuses if master moved
git fetch origin && git rev-parse origin/master    # must equal REL
```

## 3. Clean release checkout

```bash
cd ~/otd-batch1
git worktree add --detach ~/otd-release origin/master
ln -s /home/sanyam/medicart/apps/web/node_modules ~/otd-release/apps/web/node_modules   # instead of npm ci
cd ~/otd-release
test "$(git rev-parse HEAD)" = "$(git rev-parse origin/master)" && echo "HEAD == origin/master"
git status --porcelain -- apps/web infra/scripts          # must print nothing
```

## 4. Build and gate (nothing is published)

```bash
cd ~/otd-release
SKIP_INSTALL=1 SITE_INDEXING=index infra/scripts/deploy-frontend.sh --build-only
#   must print "→ home page: counter" and "✓ built … (not deployed)"
cat apps/web/dist/build-commit.txt                         # = REL, no "-dirty"
grep -c 'data-home-palette' apps/web/dist/index.html       # 1  (Direction D)
grep -c 'localhost' apps/web/dist/index.html               # 0
node infra/seo/audit.mjs --dist apps/web/dist --out ~/.cache/onetruedose/seo-REL
#   must exit 0 (no P1). Rehearsal on 31 Dec: exit 0, P3 notes only
```

If the gate fails, stop. Nothing has changed in production.

## 5. Publish

```bash
cd ~/otd-release
SKIP_INSTALL=1 SITE_INDEXING=index infra/scripts/deploy-frontend.sh
```

The script builds again, uploads new files next to the live pages first, then the pages, and runs its own live checks. It finishes with `✗ live checks failed` if something is wrong. The rehearsal took about 20 minutes with 4 workers; the default is 12.

If the upload drops with ECONNRESET (known on this laptop), rerun **only** the upload, from `apps/web`:

```bash
cd ~/otd-release/apps/web
npx --yes wrangler@4 pages deploy dist --project-name onetruedose --branch main --commit-hash "$(git rev-parse --short HEAD)" --commit-dirty=true
```

No Cloudflare cache purge is needed: Pages switches deployments atomically. The script says when a purge is needed (a broken entry file only).

## 6. Smoke tests on the public site (read-only; send nothing)

```bash
curl -s "https://onetruedose.com/build-commit.txt?cb=$RANDOM"           # = REL
for p in / /products /products/abd-400mg-5 /quote /business-enquiry /enquiry /us /uk /au /guides /robots.txt /sitemap.xml; do
  printf "%-28s %s\n" "$p" "$(curl -s -o /dev/null -w '%{http_code}' "https://onetruedose.com$p")"; done   # all 200
curl -s https://onetruedose.com/ | grep -c 'data-home-palette'          # 1
curl -s https://onetruedose.com/ | grep -o '<link rel="canonical"[^>]*>'
curl -s https://onetruedose.com/ | grep -c 'application/ld+json'        # ≥ 1
curl -sI https://onetruedose.com/ | grep -i 'x-robots-tag'              # nothing (indexing on)
curl -s https://api.onetruedose.com/api/v1/support/config | grep -o '"address":"+919322570178"'
```

In a browser (phone width and desktop):

- The home page shows the emerald counter hero, "Medicine quotes, in one list." and real product cards.
- Search for "Metform" shows suggestions, and a product page opens.
- Add two medicines, change a quantity, remove one, then "Review and send your list" opens `/quote`. Do not press send.
- "Use the business enquiry form." opens `/business-enquiry` with the list pre-filled. Do not submit.
- WhatsApp links read `https://wa.me/919322570178`. Do not open them to send.
- The browser console shows no errors.

Live email alerts are on, so **do not submit any enquiry** on production. A controlled end-to-end enquiry test needs the owner's separate go-ahead and an agreed test address.

## 7. After deploying

```bash
ssh deploy@192.129.191.217 'cd /opt/medicart/infra/deployment && docker compose -p otdprod ps; docker logs otdprod-api --since 30m 2>&1 | grep -v "\"level\":\"INFO\"" | tail -20; df -h / | tail -1; free -m | sed -n 2p'
```

- Watch the next nightly rebuild (GitHub → Actions → Nightly site rebuild, 03:00 IST). It rebuilds REL with the counter home.
- Record the deploy in `docs/deployment/PRODUCTION_DEPLOYMENT_REPORT.md`.
- Remove the release checkout when you are done: `git -C ~/otd-batch1 worktree remove ~/otd-release`.

Rollback: [ROLLBACK_RUNBOOK.md](ROLLBACK_RUNBOOK.md).

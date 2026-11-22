# Database Backup and Restore

## What is backed up

`infra/scripts/backup-db.sh` runs daily at 03:15 UTC via the `medicart-backup.timer` systemd timer. It backs up:

1. **The database:** `pg_dump -Fc` of `medicart`, encrypted with GPG to `BACKUP_GPG_RECIPIENT`, uploaded to `r2://onetruedose-backups/db-backups/`.
2. **The files volume:** product images (and, later, uploads) as a tar.gz, encrypted the same way, uploaded to `files-backups/`.

Encryption happens **before** anything is written to disk or uploaded. The private key stays offline, so a stolen server or bucket cannot read the backups. The script refuses to run without a recipient.

Retention is `BACKUP_RETENTION_DAYS` (14), applied both locally (`/opt/medicart/backups`) and in R2. That's about 0.7 GB in R2, well inside the 10 GB free tier.

If no `aws` CLI is installed, the official multi-arch `amazon/aws-cli` container is used. The script reads `.env` literally and never executes it.

```bash
sudo systemctl start medicart-backup.service     # run one now
journalctl -u medicart-backup -n 30              # result
systemctl list-timers medicart-backup.timer      # next run
```

## Restore drill (monthly; never touches the live database)

Run it on any machine with Docker, the backup private key and the repo:

```bash
aws s3 cp s3://onetruedose-backups/db-backups/medicart-YYYYmmdd-HHMMSS.dump.gpg . --endpoint-url "$R2_ENDPOINT"
infra/scripts/restore-db.sh medicart-YYYYmmdd-HHMMSS.dump.gpg            # → database medicart_restore_drill
# compare the printed counts with production, then:
docker exec medicart-db psql -U medicart -d postgres -c "DROP DATABASE medicart_restore_drill"
```

`restore-db.sh` refuses to restore over `medicart`.

## Disaster recovery (new host or lost volume)

1. Bring up a host (`server-setup.sh`), copy `.env`, and run `deploy-api.sh <host> <edge> --sync-only`.
2. Start only the database:
   ```bash
   docker compose -f docker-compose.prod.yml --env-file ../../.env up -d db
   ```
3. Restore the latest dump into the empty `medicart` database:
   ```bash
   gpg --decrypt medicart-….dump.gpg | docker exec -i medicart-db pg_restore -U medicart -d medicart --no-owner --exit-on-error
   ```
4. Restore the files:
   ```bash
   gpg --decrypt files-….tar.gz.gpg | docker run --rm -i -v medicart_files:/f alpine:3.20 sh -c 'tar -xzf - -C /f && chown -R 10001:10001 /f'
   ```
5. Run `deploy-api.sh <host> <edge>` to start everything, then check `/healthz` and the product count.

## First load (empty production)

`infra/scripts/prepare-production-data.sh` builds `prod-seed/` from a development database, using a scratch copy. The development database is never modified. The script:

- removes all customers, orders, accounts, sessions, enquiries, analytics and test businesses;
- resets every market to Rx-off;
- rebases image URLs onto the production files URL;
- verifies that the catalogue is unchanged and that no development URL remains.

`infra/scripts/restore-catalogue.sh` loads the seed and **refuses if the database already has products**.

## Verified in the sandbox (22 Nov 2026)

| Check | Result |
|---|---|
| Backup without a GPG recipient | Refused |
| Backup run (S3-compatible stand-in for R2) | 4.2 MB encrypted dump + 43 MB encrypted files archive uploaded |
| Ciphertext | PGP RSA-encrypted session key; no readable table names |
| Restore drill from the downloaded copy | Products, images, listings, enquiries, staff and image-URL checksum identical to live |
| Files restore | 1,842 files, byte-identical (md5 of every file) |
| Restore over the live database | Refused |
| Catalogue load into a non-empty database | Refused |

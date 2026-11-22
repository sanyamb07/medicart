#!/usr/bin/env bash
# Nightly Postgres backup for the OneTrueDose production VPS.
#
# Dumps the `medicart` database from the running `medicart-db` container,
# compresses it, and uploads it to the same Cloudflare R2 bucket used for
# prescription storage (a separate prefix, so the two never collide) — R2
# has no egress fee, so pulling a backup back down to restore costs nothing.
# Old backups beyond RETENTION_DAYS are deleted, both locally and in R2.
#
# Scheduled by the systemd timer installed by infra/scripts/server-setup.sh
# (medicart-backup.timer, daily 03:15 UTC). Settings come from /opt/medicart/.env.
# The R2 credentials are AWS_ACCESS_KEY_ID / AWS_SECRET_ACCESS_KEY there (an R2
# token scoped to the backup bucket). If no `aws` CLI is installed, the
# official multi-arch amazon/aws-cli container is used instead.
#
# Also backs up the files volume (product images and, once enabled, uploads),
# encrypted the same way, under files-backups/.
set -euo pipefail
DB="${DB_CONTAINER:-medicart-db}"
FILES_VOLUME="${FILES_VOLUME:-medicart_files}"

ENV_FILE="${ENV_FILE:-$(cd "$(dirname "$0")/../.." && pwd)/.env}"
# Read KEY=VALUE lines literally — never `source` the file: values may contain
# spaces or shell metacharacters, and a secrets file must not be executed.
# Inline " # comments" and surrounding quotes are stripped (as Docker Compose
# does); variables already set in the environment win.
load_env() {
  local line key val
  while IFS= read -r line || [ -n "$line" ]; do
    case "$line" in ''|'#'*) continue ;; esac
    key="${line%%=*}"; val="${line#*=}"
    [[ "$key" =~ ^[A-Za-z_][A-Za-z0-9_]*$ ]] || continue
    val="$(printf '%s' "$val" | sed -E 's/[[:space:]]+#.*$//; s/[[:space:]]+$//')"
    case "$val" in \"*\") val="${val:1:${#val}-2}" ;; \'*\') val="${val:1:${#val}-2}" ;; esac
    [ -n "${!key+x}" ] || export "$key=$val"
  done < "$1"
}
if [ -f "$ENV_FILE" ]; then load_env "$ENV_FILE"; fi

RETENTION_DAYS="${BACKUP_RETENTION_DAYS:-14}"
BACKUP_DIR="${BACKUP_DIR:-/opt/medicart/backups}"
R2_BUCKET="${R2_BACKUP_BUCKET:?set R2_BACKUP_BUCKET, e.g. onetruedose-backups}"
R2_ENDPOINT="${R2_ENDPOINT:?set R2_ENDPOINT, e.g. https://<account-id>.r2.cloudflarestorage.com}"

# Backups contain customer, order and prescription data, so they are
# encrypted to a public key BEFORE they touch disk or leave the server. The
# private key is kept offline (not on this VPS), so a stolen server or bucket
# cannot read the backups. Generate once on a trusted machine:
#   gpg --quick-gen-key "OneTrueDose backups" rsa4096 encr never
#   gpg --armor --export "OneTrueDose backups" > backup-public.asc   # copy to VPS
# On the VPS: gpg --import backup-public.asc ; set BACKUP_GPG_RECIPIENT.
GPG_RECIPIENT="${BACKUP_GPG_RECIPIENT:?set BACKUP_GPG_RECIPIENT; unencrypted backups are refused}"

aws() {
  if type -P aws >/dev/null 2>&1; then  # PATH only: `command -v` would find this function
    command aws "$@"
  else
    docker run --rm -e AWS_ACCESS_KEY_ID -e AWS_SECRET_ACCESS_KEY -e AWS_DEFAULT_REGION=auto \
      -v "$BACKUP_DIR:$BACKUP_DIR" amazon/aws-cli:2.22.0 "$@"
  fi
}

timestamp="$(date -u +%Y%m%d-%H%M%S)"
filename="medicart-${timestamp}.dump.gpg"
mkdir -p "$BACKUP_DIR"

echo "[$(date -u +%FT%TZ)] starting backup -> $filename"

# Custom format (compressed, restorable selectively with pg_restore).
docker exec "$DB" pg_dump -U medicart -d medicart -Fc --no-owner --no-privileges \
  | gpg --batch --yes --trust-model always --encrypt --recipient "$GPG_RECIPIENT" --output "$BACKUP_DIR/$filename"

size=$(du -h "$BACKUP_DIR/$filename" | cut -f1)
echo "[$(date -u +%FT%TZ)] dump complete: $size"

aws s3 cp --only-show-errors "$BACKUP_DIR/$filename" "s3://${R2_BUCKET}/db-backups/$filename" \
  --endpoint-url "$R2_ENDPOINT"

echo "[$(date -u +%FT%TZ)] uploaded to r2://${R2_BUCKET}/db-backups/$filename"

# Files volume (product images; later, prescription uploads), same encryption.
files_name="files-${timestamp}.tar.gz.gpg"
docker run --rm -v "$FILES_VOLUME":/files:ro alpine:3.20 tar -C /files -czf - . \
  | gpg --batch --yes --trust-model always --encrypt --recipient "$GPG_RECIPIENT" --output "$BACKUP_DIR/$files_name"
aws s3 cp --only-show-errors "$BACKUP_DIR/$files_name" "s3://${R2_BUCKET}/files-backups/$files_name" --endpoint-url "$R2_ENDPOINT"
echo "[$(date -u +%FT%TZ)] files backup uploaded: $(du -h "$BACKUP_DIR/$files_name" | cut -f1)"

# Local retention: delete dumps older than RETENTION_DAYS.
find "$BACKUP_DIR" \( -name 'medicart-*.dump.gpg' -o -name 'files-*.tar.gz.gpg' \) -mtime "+${RETENTION_DAYS}" -delete

# Remote retention: same window, in R2.
cutoff_epoch=$(date -u -d "-${RETENTION_DAYS} days" +%s)
for prefix in db-backups files-backups; do
aws s3 ls "s3://${R2_BUCKET}/${prefix}/" --endpoint-url "$R2_ENDPOINT" | while read -r line; do
  obj_date=$(echo "$line" | awk '{print $1" "$2}')
  obj_key=$(echo "$line" | awk '{print $4}')
  [ -z "$obj_key" ] && continue
  obj_epoch=$(date -u -d "$obj_date" +%s 2>/dev/null || echo 0)
  if [ "$obj_epoch" -lt "$cutoff_epoch" ] && [ "$obj_epoch" -gt 0 ]; then
    echo "[$(date -u +%FT%TZ)] pruning old backup: $obj_key"
    aws s3 rm "s3://${R2_BUCKET}/${prefix}/$obj_key" --endpoint-url "$R2_ENDPOINT"
  fi
done
done

echo "[$(date -u +%FT%TZ)] backup complete"

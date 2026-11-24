#!/usr/bin/env bash
# Run this YOURSELF in a terminal (never paste secrets into a chat). It asks
# for the deployment credentials with hidden input, validates their format,
# and stores them in
#
#   ~/.config/onetruedose/deploy.env     (directory 700, file 600, outside the repo)
#
# Deployment tooling reads that file with infra/scripts/lib/env-file.sh
# (literal parsing, strict permission checks). Nothing here prints a secret.
#
#   infra/scripts/collect-deploy-secrets.sh            # ask for everything
#   infra/scripts/collect-deploy-secrets.sh cloudflare # only one group: hostinger|cloudflare|r2|resend|oracle
#
# Press Enter to keep a value that is already stored. Type "-" to clear one.
# When deployment is finished: rm ~/.config/onetruedose/deploy.env and revoke
# the Cloudflare token (it is only needed for deployment, not for running).
#
# Least privilege, by design:
#   Cloudflare API token  only: Account › Cloudflare Tunnel › Edit, Account ›
#                         Cloudflare Pages › Edit, and for zone onetruedose.com
#                         only: Zone › Read, DNS › Edit, Zone Settings › Edit,
#                         Cache Rules › Edit, Single Redirect › Edit.
#                         No R2, Workers, user or billing permissions.
#   R2 API token          Object Read & Write, bucket onetruedose-backups only.
#   Resend API key        "Sending access", domain notify.onetruedose.com only.
#                         (No full-access key: the domain is added in Resend's
#                         dashboard, and its public DNS records are added to
#                         Cloudflare with the Cloudflare token.)
set -euo pipefail

DIR="$HOME/.config/onetruedose"
FILE="$DIR/deploy.env"
GROUP="${1:-all}"
case "$GROUP" in all|hostinger|cloudflare|cloudflare-admin|r2|resend|oracle) ;; *) echo "usage: $0 [all|hostinger|cloudflare|cloudflare-admin|r2|resend|oracle]" >&2; exit 2 ;; esac

if [ ! -t 0 ] && [ "${COLLECT_ALLOW_NON_TTY:-0}" != 1 ]; then
  echo "Run this in an interactive terminal (secrets are typed with hidden input)." >&2
  exit 1
fi

umask 077
# The directory and file must be ours and private; refuse symlinks (another
# user could otherwise redirect where secrets are written).
for p in "$DIR" "$FILE"; do
  if [ -L "$p" ]; then echo "refusing: $p is a symlink" >&2; exit 1; fi
done
mkdir -p "$DIR"
[ "$(stat -c %u "$DIR")" = "$(id -u)" ] || { echo "refusing: $DIR is not owned by you" >&2; exit 1; }
chmod 700 "$DIR"
[ -e "$FILE" ] || : > "$FILE"
[ -f "$FILE" ] && [ "$(stat -c %u "$FILE")" = "$(id -u)" ] || { echo "refusing: $FILE is not your regular file" >&2; exit 1; }
chmod 600 "$FILE"

TMP=""
cleanup() { [ -n "$TMP" ] && rm -f "$TMP"; }
trap cleanup EXIT INT TERM

current() { local line; line="$(grep -E "^$1=" "$FILE" | tail -1 || true)"; printf '%s' "${line#*=}"; }

store() { # name value ("" deletes)
  TMP="$(mktemp "$DIR/.deploy.env.XXXXXX")"
  grep -vE "^$1=" "$FILE" > "$TMP" || true
  [ -n "$2" ] && printf '%s=%s\n' "$1" "$2" >> "$TMP"
  chmod 600 "$TMP"; mv -f "$TMP" "$FILE"; TMP=""
}

# ask NAME "prompt" secret(0/1) REGEX "format hint"
ask() {
  local name="$1" prompt="$2" secret="$3" re="$4" hint="$5" cur val tries=0
  cur="$(current "$name")"
  # A stored value that no longer validates (e.g. blank) is treated as unset.
  [[ "$cur" =~ $re ]] || cur=""
  while :; do
    if [ "$secret" = 1 ]; then
      IFS= read -r -s -p "$prompt${cur:+ [stored — Enter keeps it]}: " val; echo
    else
      IFS= read -r -p "$prompt${cur:+ [$cur]}: " val
    fi
    # trim surrounding whitespace (pasted tokens often carry a newline/space)
    val="${val#"${val%%[![:space:]]*}"}"; val="${val%"${val##*[![:space:]]}"}"
    if [ "$val" = "-" ]; then store "$name" ""; echo "  cleared $name"; return; fi
    if [ -z "$val" ]; then
      if [ -n "$cur" ]; then store "$name" "$cur"; echo "  kept $name"; return; fi
      echo "  skipped $name (not set)"; store "$name" ""; return
    fi
    if [[ "$val" =~ $re ]]; then store "$name" "$val"; echo "  saved $name (${#val} characters)"; return; fi
    tries=$((tries + 1))
    echo "  that doesn't look like $hint — try again (Enter to skip)"
    if [ $tries -ge 3 ]; then
      # keep a previously valid value; never leave an invalid one behind
      if [ -n "$cur" ]; then store "$name" "$cur"; echo "  kept the stored $name"; else store "$name" ""; echo "  skipped $name (not set)"; fi
      return
    fi
  done
}

if [ "$GROUP" = all ] || [ "$GROUP" = hostinger ]; then
cat <<'EOF'

── Hostinger (read-only inspection of your VPS / plans) ───────────────────
hPanel › profile icon › Account information › API › "New token":
  Expiration: 7 days (or the shortest offered). Revoke it after deployment.
The deployment tooling only ever sends GET requests with it (list plans and
VPS details); it never buys, changes or deletes anything.
EOF
ask HOSTINGER_API_TOKEN "Hostinger API token" 1 '^[A-Za-z0-9._|~-]{20,256}$' "a Hostinger API token"
fi

if [ "$GROUP" = all ] || [ "$GROUP" = cloudflare ]; then
cat <<'EOF'

── Cloudflare ─────────────────────────────────────────────────────────────
Dashboard › My Profile › API Tokens › Create Token › Custom token:
  Permissions:
    Account │ Cloudflare Tunnel │ Edit
    Account │ Cloudflare Pages  │ Edit
    Zone    │ Zone              │ Read
    Zone    │ DNS               │ Edit
    Zone    │ Zone Settings     │ Edit
    Zone    │ Cache Rules       │ Edit
    Zone    │ Single Redirect   │ Edit      (may be called "Dynamic URL Redirects")
  Account resources: Include › your account
  Zone resources:    Include › Specific zone › onetruedose.com
  Recommended: Client IP filtering = this computer's IP; TTL = 14 days.
The account ID is on the right-hand side of the domain's Overview page.
EOF
ask CLOUDFLARE_API_TOKEN  "Cloudflare API token" 1 '^[A-Za-z0-9_-]{40,60}$' "a Cloudflare API token (40+ letters/digits)"
ask CLOUDFLARE_ACCOUNT_ID "Cloudflare account ID" 0 '^[0-9a-f]{32}$' "a 32-character hex account ID"
fi

if [ "$GROUP" = cloudflare-admin ]; then
cat <<'EOF'

── Cloudflare: TEMPORARY token-admin token (one-time use) ─────────────────
Only used by infra/scripts/cf-token-grant.py to add Tunnel + Pages to the
OneTrueDose-Deployment token. That script deletes this admin token itself
when it finishes and removes it from this file.
My Profile › API Tokens › Create Token › Custom token:
  Name: OneTrueDose-TEMP-token-admin
  Permissions:  User │ API Tokens │ Edit      (nothing else)
  TTL: end date = tomorrow
EOF
ask CLOUDFLARE_TOKEN_ADMIN "Temporary Cloudflare token-admin token" 1 '^[A-Za-z0-9_-]{40,60}$' "a Cloudflare API token"
fi

if [ "$GROUP" = all ] || [ "$GROUP" = r2 ]; then
cat <<'EOF'

── Cloudflare R2 (encrypted backups) ──────────────────────────────────────
R2 › Create bucket: name "onetruedose-backups", location Automatic, Standard class.
R2 › Manage API tokens › Create Account API token:
  Permission: Object Read & Write · Specify bucket: onetruedose-backups only · TTL: forever
Copy the "Access Key ID" and "Secret Access Key" (S3 credentials).
EOF
ask R2_ACCESS_KEY_ID     "R2 Access Key ID" 0 '^[0-9a-f]{32}$' "a 32-character hex key ID"
ask R2_SECRET_ACCESS_KEY "R2 Secret Access Key" 1 '^[0-9a-f]{64}$' "a 64-character hex secret"
fi

if [ "$GROUP" = all ] || [ "$GROUP" = resend ]; then
cat <<'EOF'

── Resend (enquiry alert emails) ──────────────────────────────────────────
1. Domains › Add domain › notify.onetruedose.com (region of your choice).
   Its DNS records are public values; I add them to Cloudflare for you.
2. API Keys › Create API key: Permission "Sending access",
   Domain "notify.onetruedose.com". (Not Full access.)
EOF
ask RESEND_SMTP_KEY   "Resend sending-only API key" 1 '^re_[A-Za-z0-9_]{20,}$' "a Resend key (starts with re_)"
ask ENQUIRY_NOTIFY_TO "Inbox that should receive enquiry alerts" 0 '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' "an email address"
fi

if [ "$GROUP" = all ] || [ "$GROUP" = oracle ]; then
cat <<'EOF'

── Oracle Cloud VM ────────────────────────────────────────────────────────
After creating the instance (see docs/PRODUCTION_DEPLOYMENT.md, Step 1),
copy its Public IPv4 address from the instance page.
EOF
ask ORACLE_VM_IP   "Oracle VM public IPv4" 0 '^([0-9]{1,3}\.){3}[0-9]{1,3}$' "an IPv4 address"
ask ORACLE_SSH_USER "SSH user on the VM" 0 '^[a-z_][a-z0-9_-]{0,31}$' "a Linux user name (Ubuntu images: ubuntu)"
fi

echo
echo "Stored in $FILE (mode $(stat -c %a "$FILE")):"
for k in HOSTINGER_API_TOKEN CLOUDFLARE_API_TOKEN CLOUDFLARE_ACCOUNT_ID R2_ACCESS_KEY_ID R2_SECRET_ACCESS_KEY RESEND_SMTP_KEY ENQUIRY_NOTIFY_TO ORACLE_VM_IP ORACLE_SSH_USER; do
  if grep -qE "^$k=." "$FILE"; then echo "  ✓ $k"; else echo "  · $k (not set)"; fi
done
echo "Next: tell Claude \"secrets saved\" — it will verify them with infra/scripts/check-deploy-prereqs.sh"
echo "(the check prints only OK / missing / wrong scope, never a value)."

#!/usr/bin/env bash
# Run this YOURSELF in a terminal (not through a chat). It asks for the
# deployment credentials with hidden input and stores them in
#   ~/.config/onetruedose/deploy.env   (directory 700, file 600, outside the repo)
# so deployment tooling on this machine can use them without anyone ever
# typing or pasting a secret into a conversation. Re-run to change a value;
# press Enter to keep the current one. Delete the file when deployment is done
# (rm ~/.config/onetruedose/deploy.env) and revoke the tokens you no longer need.
set -euo pipefail
DIR="$HOME/.config/onetruedose"; FILE="$DIR/deploy.env"
umask 077; mkdir -p "$DIR"; chmod 700 "$DIR"; touch "$FILE"; chmod 600 "$FILE"

current() { grep -E "^$1=" "$FILE" 2>/dev/null | head -1 | cut -d= -f2- || true; }
ask() { # name, prompt, secret(0/1)
  local name="$1" prompt="$2" secret="$3" cur val
  cur="$(current "$name")"
  if [ "$secret" = 1 ]; then
    read -r -s -p "$prompt${cur:+ [set — Enter keeps it]}: " val; echo
  else
    read -r -p "$prompt${cur:+ [$cur]}: " val
  fi
  val="${val:-$cur}"
  grep -vE "^$name=" "$FILE" > "$FILE.tmp" || true
  [ -n "$val" ] && printf '%s=%s\n' "$name" "$val" >> "$FILE.tmp"
  mv "$FILE.tmp" "$FILE"; chmod 600 "$FILE"
}

cat <<'EOF'
OneTrueDose deployment credentials (input for secrets is hidden).

Cloudflare API token: My Profile › API Tokens › Create Token › Custom token, with
  Account › Cloudflare Tunnel › Edit
  Account › Cloudflare Pages › Edit
  Account › Workers R2 Storage › Edit
  Zone › Zone › Read · Zone › DNS › Edit · Zone › Zone Settings › Edit
  Zone › Cache Rules › Edit · Zone › Single Redirect › Edit (or "Dynamic URL Redirects")
  Zone resources: Include › Specific zone › onetruedose.com
EOF
ask CLOUDFLARE_API_TOKEN   "Cloudflare API token" 1
ask CLOUDFLARE_ACCOUNT_ID  "Cloudflare account ID (dashboard › right sidebar)" 0
echo
echo "R2 backup credentials: R2 › Manage API tokens › Create › Object Read & Write, bucket onetruedose-backups only."
echo "(Create the bucket 'onetruedose-backups' first, or leave these empty and I'll create the bucket and ask again.)"
ask R2_ACCESS_KEY_ID       "R2 Access Key ID" 0
ask R2_SECRET_ACCESS_KEY   "R2 Secret Access Key" 1
echo
echo "Resend: API Keys › Create › Full access (used here only to add notify.onetruedose.com and mint a sending-only key for the server)."
ask RESEND_API_KEY         "Resend API key" 1
ask ENQUIRY_NOTIFY_TO      "Inbox that should receive enquiry alerts" 0
echo
echo "Oracle VM (after you create it): its public IPv4."
ask ORACLE_VM_IP           "Oracle VM public IP" 0

echo
echo "Saved to $FILE (mode $(stat -c %a "$FILE")). Variables set:"
cut -d= -f1 "$FILE" | sed 's/^/  - /'

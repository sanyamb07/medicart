#!/usr/bin/env bash
# Repairs the Hostinger email records that Cloudflare's import got wrong,
# using the Cloudflare API token from ~/.config/onetruedose/deploy.env
# (needs Zone › DNS › Edit on onetruedose.com).
#
#   infra/scripts/fix-email-dns.sh            # dry run: shows what it WOULD change
#   infra/scripts/fix-email-dns.sh --apply    # makes the changes
#
# It touches ONLY these 7 records, and only to restore Hostinger's values:
#   hostingermail-a/b/c._domainkey, reach-a/b._domainkey  (DKIM, CNAME)
#   autodiscover, autoconfig                               (mail-app setup, CNAME)
# A proxied (orange-cloud) record is switched to DNS only; a missing record is
# created as DNS only. MX, SPF, DMARC and every other record are never read
# for writing. A record with a DIFFERENT target is reported, not changed.
# The original values were read from Hostinger's nameservers on 22 Nov 2026.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
. "$ROOT/infra/scripts/lib/env-file.sh"
load_env_file "$HOME/.config/onetruedose/deploy.env" --strict
: "${CLOUDFLARE_API_TOKEN:?CLOUDFLARE_API_TOKEN not set — run collect-deploy-secrets.sh cloudflare}"
DOMAIN=onetruedose.com
APPLY=0; [ "${1:-}" = "--apply" ] && APPLY=1

cf() { # METHOD PATH [JSON]
  # The header file (process substitution) must be created in the SAME command
  # as curl: one created earlier (e.g. while building an array) is already
  # closed when curl runs, and the request would go out without the token.
  local data=(); [ $# -ge 3 ] && data=(--data "$3")
  curl -sS -m 20 -X "$1" -H @<(printf 'Authorization: Bearer %s\n' "$CLOUDFLARE_API_TOKEN") \
    -H 'Content-Type: application/json' "${data[@]}" "${CF_API_BASE:-https://api.cloudflare.com/client/v4}$2"
}
py() { python3 -c "import json,sys; d=json.load(sys.stdin); $1"; }

ZONE_ID="$(cf GET "/zones?name=$DOMAIN" | py 'r=d.get("result") or []; print(r[0]["id"] if r else "")')"
[ -n "$ZONE_ID" ] || { echo "zone $DOMAIN not visible to this token"; exit 1; }
echo "zone $DOMAIN found. Mode: $([ $APPLY = 1 ] && echo APPLY || echo 'dry run (nothing changes; re-run with --apply)')"

changed=0
while read -r name target; do
  fqdn="$name.$DOMAIN"
  rec="$(cf GET "/zones/$ZONE_ID/dns_records?name=$fqdn" | py '
r=d.get("result") or []
print("|".join([r[0]["id"],r[0]["type"],r[0]["content"],str(r[0].get("proxied"))]) if r else "")')"
  if [ -z "$rec" ]; then
    echo "  $name: missing → create CNAME $target (DNS only)"
    if [ $APPLY = 1 ]; then
      out="$(cf POST "/zones/$ZONE_ID/dns_records" "{\"type\":\"CNAME\",\"name\":\"$fqdn\",\"content\":\"$target\",\"proxied\":false,\"ttl\":1,\"comment\":\"Hostinger email (restored)\"}" | py 'print("ok" if d.get("success") else d.get("errors"))')"
      echo "     → $out"; changed=$((changed+1))
    fi
    continue
  fi
  IFS='|' read -r id type content proxied <<<"$rec"
  if [ "$type" != CNAME ] || [ "${content%.}" != "$target" ]; then
    echo "  $name: is $type → $content (expected CNAME $target) — left unchanged, check manually"
  elif [ "$proxied" = True ]; then
    echo "  $name: proxied → set DNS only"
    if [ $APPLY = 1 ]; then
      out="$(cf PATCH "/zones/$ZONE_ID/dns_records/$id" '{"proxied":false}' | py 'print("ok" if d.get("success") else d.get("errors"))')"
      echo "     → $out"; changed=$((changed+1))
    fi
  else
    echo "  $name: already correct"
  fi
done <<'EOF'
hostingermail-a._domainkey hostingermail-a.dkim.mail.hostinger.com
hostingermail-b._domainkey hostingermail-b.dkim.mail.hostinger.com
hostingermail-c._domainkey hostingermail-c.dkim.mail.hostinger.com
reach-a._domainkey reach-a.dkim.reach.hostinger.com
reach-b._domainkey reach-b.dkim.reach.hostinger.com
autodiscover autodiscover.mail.hostinger.com
autoconfig autoconfig.mail.hostinger.com
EOF
echo "changed: $changed"
[ $APPLY = 1 ] && echo "Verify: infra/scripts/check-deploy-prereqs.sh (Domain and DNS section)"
exit 0

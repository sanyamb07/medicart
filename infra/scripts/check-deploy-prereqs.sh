#!/usr/bin/env bash
# Read-only pre-deployment check. Reports, for every external dependency,
# whether it exists, whether the stored credential works, and whether that
# credential is limited to what deployment needs. It changes nothing except
# one throwaway probe object in the backup bucket (written, then deleted).
#
#   infra/scripts/check-deploy-prereqs.sh
#
# Never prints a secret: credentials are read from
# ~/.config/onetruedose/deploy.env (strict permissions), passed to curl via
# a header file descriptor (not argv), and to containers by variable name.
set -uo pipefail
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
DOMAIN=onetruedose.com
BUCKET=onetruedose-backups
TUNNEL_NAME=onetruedose-api
PAGES_PROJECT=onetruedose
ENV_FILE="$HOME/.config/onetruedose/deploy.env"
KNOWN_HOSTS="$HOME/.config/onetruedose/known_hosts"   # keeps ~/.ssh/known_hosts untouched

. "$ROOT/infra/scripts/lib/env-file.sh"
ok=0; pend=0; fail=0; warn=0
OK()   { printf '  \033[32mOK\033[0m       %s\n' "$*"; ok=$((ok+1)); }
PEND() { printf '  \033[33mPENDING\033[0m  %s\n' "$*"; pend=$((pend+1)); }
FAIL() { printf '  \033[31mFAIL\033[0m     %s\n' "$*"; fail=$((fail+1)); }
WARN() { printf '  \033[35mWARN\033[0m     %s\n' "$*"; warn=$((warn+1)); }
hdr()  { printf '\n%s\n' "$*"; }
json() { python3 -c "import json,sys
try: d=json.load(sys.stdin)
except Exception: d={}
$1"; }

hdr "Local"
if [ -f "$ENV_FILE" ]; then
  if load_env_file "$ENV_FILE" --strict; then OK "deploy.env readable, mode $(stat -c %a "$ENV_FILE"), dir $(stat -c %a "$(dirname "$ENV_FILE")")"; else FAIL "deploy.env has unsafe permissions or ownership"; fi
else PEND "deploy.env not created yet (run infra/scripts/collect-deploy-secrets.sh)"; fi
[ -f "$HOME/.ssh/id_rsa.pub" ] || [ -f "$HOME/.ssh/id_ed25519.pub" ] && OK "SSH public key present for the Oracle VM" || PEND "no SSH key pair in ~/.ssh"
if gpg --list-secret-keys "OneTrueDose backups" >/dev/null 2>&1; then OK "backup GPG key pair present on this machine (private key stays here)"; else PEND "backup GPG key not generated yet"; fi
if [ -f "$ROOT/prod-seed/SHA256SUMS" ] && (cd "$ROOT/prod-seed" && sha256sum -c --quiet SHA256SUMS >/dev/null 2>&1); then OK "catalogue seed built and checksums verify"; else PEND "catalogue seed missing (infra/scripts/prepare-production-data.sh)"; fi

hdr "Hostinger (read-only)"
if [ -z "${HOSTINGER_API_TOKEN:-}" ]; then PEND "HOSTINGER_API_TOKEN not set (needed only to inspect your plans/VPS without a browser)"
else
  hg() { curl -sS -m 20 -H @<(printf 'Authorization: Bearer %s\n' "$HOSTINGER_API_TOKEN") -H 'Accept: application/json' -w '\n%{http_code}' "https://developers.hostinger.com$1" 2>/dev/null; }
  r="$(hg /api/billing/v1/subscriptions)"; c="$(printf '%s' "$r" | tail -1)"
  if [ "$c" = 200 ]; then
    OK "Hostinger API token works"
    printf '%s' "$r" | sed '$d' | json "
items=d if isinstance(d,list) else (d.get('data') or [])
if not items: print('    (no subscriptions listed)')
for s in items:
    print('    subscription:', s.get('name') or s.get('product_name') or s.get('id'), '| status:', s.get('status'), '| renews/expires:', s.get('expires_at') or s.get('next_billing_at') or '-')"
    r="$(hg /api/vps/v1/virtual-machines)"; c="$(printf '%s' "$r" | tail -1)"
    if [ "$c" = 200 ]; then
      vms="$(printf '%s' "$r" | sed '$d' | json "
items=d if isinstance(d,list) else (d.get('data') or [])
for v in items:
    ip=[a.get('address') for a in (v.get('ipv4') or []) if isinstance(a,dict)]
    tpl=(v.get('template') or {}).get('name') if isinstance(v.get('template'),dict) else v.get('template')
    print('    VPS', v.get('id'), '|', v.get('hostname'), '| plan', v.get('plan'), '| state', v.get('state'),
          '| CPUs', v.get('cpus'), '| RAM MB', v.get('memory'), '| disk MB', v.get('disk'), '| OS', tpl, '| IPv4', ','.join(ip) or '-')
print('COUNT', len(items))")"
      n="$(printf '%s\n' "$vms" | awk '/^COUNT/{print $2}')"; printf '%s\n' "$vms" | grep -v '^COUNT'
      [ "${n:-0}" -gt 0 ] && OK "$n Hostinger VPS found (details above)" || OK "no Hostinger VPS on this account: use the Oracle free tier"
    else WARN "VPS list not available (HTTP $c)"; fi
  else FAIL "Hostinger API rejected the token (HTTP $c)"; fi
fi

hdr "Domain and DNS (public)"
# Ask the .com registry directly: public resolvers may serve a cached answer for hours.
ns="$(dig +norecurse NS $DOMAIN @a.gtld-servers.net | awk '/AUTHORITY SECTION/{f=1;next} f&&$4=="NS"{print $5}' | sort | tr '\n' ' ')"
if echo "$ns" | grep -q 'ns.cloudflare.com'; then OK "registry delegates to Cloudflare ($ns)"
  stale=""; for r in 1.1.1.1 8.8.8.8 9.9.9.9 208.67.222.222; do dig +short NS $DOMAIN @$r | grep -q cloudflare || stale="$stale $r"; done
  [ -z "$stale" ] && OK "public resolvers agree" || PEND "some resolvers still cache the old nameservers:$stale (clears by itself)"
  CFNS="$(echo "$ns" | awk '{print $1}')"
  # Email records as Cloudflare serves them. A proxied (orange-cloud) CNAME
  # answers with Cloudflare IPs instead of the Hostinger target, which breaks DKIM.
  for spec in "hostingermail-a._domainkey hostingermail-a.dkim.mail.hostinger.com" "hostingermail-b._domainkey hostingermail-b.dkim.mail.hostinger.com" \
              "hostingermail-c._domainkey hostingermail-c.dkim.mail.hostinger.com" "reach-a._domainkey reach-a.dkim.reach.hostinger.com" \
              "reach-b._domainkey reach-b.dkim.reach.hostinger.com" "autodiscover autodiscover.mail.hostinger.com" "autoconfig autoconfig.mail.hostinger.com"; do
    set -- $spec; c="$(dig +short CNAME "$1.$DOMAIN" @"$CFNS")"; a="$(dig +short A "$1.$DOMAIN" @"$CFNS" | head -1)"
    if [ "$c" = "$2." ]; then OK "email record $1 → $2"
    elif [ -n "$a" ]; then FAIL "email record $1 is PROXIED (orange cloud): set it to DNS only"
    else FAIL "email record $1 is MISSING in Cloudflare (CNAME → $2, DNS only)"; fi
  done
  mx="$(dig +short MX $DOMAIN @"$CFNS" | sort | tr '\n' ' ')"; [ "$mx" = "10 mx2.hostinger.com. 5 mx1.hostinger.com. " ] && OK "MX → Hostinger mail" || FAIL "MX records differ: $mx"
  dig +short TXT $DOMAIN @"$CFNS" | grep -q 'v=spf1 include:_spf.mail.hostinger.com' && OK "SPF present" || FAIL "SPF missing"
  dig +short TXT _dmarc.$DOMAIN @"$CFNS" | grep -q 'v=DMARC1' && OK "DMARC present" || WARN "DMARC missing"
  edge="$(dig +short A $DOMAIN @"$CFNS" | head -1)"
  if [ -n "$edge" ] && curl -s -m 10 -o /dev/null --resolve "$DOMAIN:443:$edge" "https://$DOMAIN/cdn-cgi/trace"; then OK "Cloudflare edge HTTPS certificate is live"
  else PEND "Cloudflare edge certificate not issued yet (HTTPS handshake fails) — normal for a few hours after activation"; fi
else PEND "registry still delegates to $ns(Hostinger)"; fi

hdr "Cloudflare API token"
CF_OK=0; ZONE_ID=""
if [ -z "${CLOUDFLARE_API_TOKEN:-}" ]; then PEND "CLOUDFLARE_API_TOKEN not set"
else
  cf() { # path → prints body, then the HTTP status on the last line
    curl -sS -m 20 -H @<(printf 'Authorization: Bearer %s\n' "$CLOUDFLARE_API_TOKEN") -w '\n%{http_code}' "https://api.cloudflare.com/client/v4$1" 2>/dev/null; }
  code_of() { tail -1; }
  body_of() { sed '$d'; }
  r="$(cf /user/tokens/verify)"; st="$(printf '%s' "$r" | body_of | json 'print((d.get("result") or {}).get("status",""))')"
  exp="$(printf '%s' "$r" | body_of | json 'print((d.get("result") or {}).get("expires_on") or "no expiry")')"
  why="$(printf '%s' "$r" | body_of | json 'print("; ".join(e.get("message","") for e in (d.get("errors") or []))[:120])')"
  if [ "$st" = active ]; then OK "token is active (expires: $exp)"; CF_OK=1; else FAIL "token not valid (status: ${st:-unknown}${why:+; $why})"; fi
  if [ $CF_OK = 1 ]; then
    # /user/tokens/verify ignores the token's IP filter; real endpoints do not.
    probe="$(cf "/zones?per_page=1")"; pc="$(printf '%s' "$probe" | code_of)"
    perr="$(printf '%s' "$probe" | body_of | json 'print(";".join(str(e.get("code"))+" "+e.get("message","") for e in (d.get("errors") or [])))')"
    case "$perr" in
      *10502*) FAIL "Cloudflare is rate-limiting this token after repeated auth failures: wait ~10 min"; CF_OK=0 ;;
      *"Invalid access token"*) FAIL "token verifies but is refused for real requests: almost always its Client IP Address Filtering (remove it, or add every IP this machine uses)"; CF_OK=0 ;;
    esac
  fi
fi
if [ $CF_OK = 1 ]; then
  r="$(cf "/zones?per_page=50")"
  nzones="$(printf '%s' "$r" | body_of | json 'print(len(d.get("result") or []))')"
  zinfo="$(printf '%s' "$r" | body_of | json "
z=[z for z in (d.get('result') or []) if z.get('name')=='$DOMAIN']
print('|'.join([z[0]['id'],z[0]['status'],z[0]['plan']['name'],' '.join(z[0].get('name_servers') or [])]) if z else '')")"
  if [ -n "$zinfo" ]; then
    IFS='|' read -r ZONE_ID zst zplan zns <<<"$zinfo"
    OK "zone $DOMAIN exists in Cloudflare: status=$zst, plan=$zplan"
    [ "$zst" = active ] || PEND "zone not active yet — set these nameservers at Hostinger: $zns"
    [ "$nzones" = 1 ] && OK "token sees exactly 1 zone (restricted to $DOMAIN)" || WARN "token can see $nzones zones (restrict it to $DOMAIN only)"
  else PEND "zone $DOMAIN not added to this Cloudflare account yet (or token lacks Zone › Read)"; fi

  if [ -n "$ZONE_ID" ]; then
    r="$(cf "/zones/$ZONE_ID/dns_records?per_page=200")"; c="$(printf '%s' "$r" | code_of)"
    if [ "$c" = 200 ]; then
      have="$(printf '%s' "$r" | body_of | json "
rs=d.get('result') or []
def has(t,n,sub=''): return any(x['type']==t and x['name']==n and sub in str(x.get('content','')) for x in rs)
need=[('MX','$DOMAIN','mx1.hostinger.com'),('MX','$DOMAIN','mx2.hostinger.com'),('TXT','$DOMAIN','spf1'),
      ('CNAME','hostingermail-a._domainkey.$DOMAIN',''),('CNAME','hostingermail-b._domainkey.$DOMAIN',''),('CNAME','hostingermail-c._domainkey.$DOMAIN',''),
      ('CNAME','autodiscover.$DOMAIN',''),('CNAME','autoconfig.$DOMAIN','')]
miss=[f'{t} {n.replace(\".$DOMAIN\",\"\")}' for t,n,s in need if not has(t,n,s)]
print(len(rs),'|',', '.join(miss))")"
      IFS='|' read -r nrec missing <<<"$have"
      OK "DNS › Edit works (${nrec// /} records in the zone)"
      [ -z "${missing// /}" ] && OK "all Hostinger email records are present in Cloudflare (safe to switch nameservers)" || WARN "email records NOT yet in Cloudflare:${missing} — add them before switching nameservers"
    else FAIL "cannot read DNS records (HTTP $c) — token needs Zone › DNS › Edit"; fi
    c="$(cf "/zones/$ZONE_ID/settings/ssl" | code_of)"; [ "$c" = 200 ] && OK "Zone Settings access works" || FAIL "Zone Settings not accessible (HTTP $c)"
    for ph in http_request_cache_settings:"Cache Rules" http_request_dynamic_redirect:"Single Redirect"; do
      c="$(cf "/zones/$ZONE_ID/rulesets/phases/${ph%%:*}/entrypoint" | code_of)"
      case "$c" in 200|404) OK "${ph#*:} access works" ;; *) FAIL "${ph#*:} not accessible (HTTP $c)" ;; esac
    done
  fi

  if [ -z "${CLOUDFLARE_ACCOUNT_ID:-}" ]; then PEND "CLOUDFLARE_ACCOUNT_ID not set"
  else
    A="/accounts/$CLOUDFLARE_ACCOUNT_ID"
    r="$(cf "$A/cfd_tunnel?is_deleted=false&name=$TUNNEL_NAME")"; c="$(printf '%s' "$r" | code_of)"
    if [ "$c" = 200 ]; then n="$(printf '%s' "$r" | body_of | json 'print(len(d.get("result") or []))')"
      [ "$n" -gt 0 ] && OK "Tunnel '$TUNNEL_NAME' exists" || OK "Tunnel access works (tunnel '$TUNNEL_NAME' not created yet — deployment creates it)"
    else FAIL "Cloudflare Tunnel not accessible (HTTP $c) — needs Account › Cloudflare Tunnel › Edit"; fi
    c="$(cf "$A/pages/projects/$PAGES_PROJECT" | code_of)"
    case "$c" in 200) OK "Pages project '$PAGES_PROJECT' exists" ;; 404) OK "Pages access works (project created on first deploy)" ;; *) FAIL "Pages not accessible (HTTP $c) — needs Account › Cloudflare Pages › Edit" ;; esac
    # 401/403 = refused = what least privilege wants; only 200 means the token has the right.
    c="$(cf "$A/r2/buckets" | code_of)"; case "$c" in 401|403) OK "least privilege: token cannot manage R2" ;; 200) WARN "token can manage R2: not needed, remove Workers R2 Storage" ;; *) WARN "R2 probe answered HTTP $c" ;; esac
    c="$(cf "$A/workers/scripts" | code_of)"; case "$c" in 401|403) OK "least privilege: token cannot manage Workers" ;; 200) WARN "token can access Workers: not needed" ;; *) WARN "Workers probe answered HTTP $c" ;; esac
  fi
fi

hdr "Cloudflare R2 (backups)"
if [ -z "${R2_ACCESS_KEY_ID:-}" ] || [ -z "${R2_SECRET_ACCESS_KEY:-}" ] || [ -z "${CLOUDFLARE_ACCOUNT_ID:-}" ]; then PEND "R2 credentials or account ID not set"
else
  ep="https://$CLOUDFLARE_ACCOUNT_ID.r2.cloudflarestorage.com"
  awsr() { AWS_ACCESS_KEY_ID="$R2_ACCESS_KEY_ID" AWS_SECRET_ACCESS_KEY="$R2_SECRET_ACCESS_KEY" docker run --rm -i \
    -e AWS_ACCESS_KEY_ID -e AWS_SECRET_ACCESS_KEY -e AWS_DEFAULT_REGION=auto amazon/aws-cli:2.22.0 --endpoint-url "$ep" "$@" 2>&1; }
  if out="$(awsr s3api head-bucket --bucket "$BUCKET")"; then OK "bucket '$BUCKET' exists and the key can reach it"
    probe=".deploy-check-$(date +%s)"
    if printf 'probe' | awsr s3 cp - "s3://$BUCKET/$probe" >/dev/null && awsr s3 rm "s3://$BUCKET/$probe" >/dev/null; then OK "read/write works (probe object written and deleted)"; else FAIL "key cannot write to the bucket"; fi
    if awsr s3api list-buckets >/dev/null; then WARN "key can list all buckets — scope it to '$BUCKET' only"; else OK "least privilege: key cannot list other buckets"; fi
  else
    case "$out" in *404*|*NotFound*) PEND "bucket '$BUCKET' does not exist yet" ;; *403*|*Forbidden*|*AccessDenied*) FAIL "key not authorised for '$BUCKET'" ;; *"SSL validation failed"*|*handshake*) FAIL "R2 endpoint for this account ID doesn't answer — check CLOUDFLARE_ACCOUNT_ID" ;; *) FAIL "R2 check failed: $(printf '%s' "$out" | grep -oE '(InvalidAccessKeyId|SignatureDoesNotMatch|InvalidArgument|Unauthorized|Could not connect[^.]*|\(4[0-9][0-9]\)|\(5[0-9][0-9]\))' | head -1 || echo 'see aws-cli error')" ;; esac
  fi
fi

hdr "Resend (enquiry alerts)"
if [ -z "${RESEND_SMTP_KEY:-}" ]; then PEND "RESEND_SMTP_KEY not set"
else
  r="$(curl -sS -m 20 -w '\n%{http_code}' -H @<(printf 'Authorization: Bearer %s\n' "$RESEND_SMTP_KEY") https://api.resend.com/domains 2>/dev/null)"
  c="$(printf '%s' "$r" | tail -1)"; ename="$(printf '%s' "$r" | sed '$d' | json 'print(d.get("name",""))')"
  # A sending-only key is valid but refused here with name "restricted_api_key";
  # any other 401/403 means the key itself is wrong.
  case "$c:$ename" in
    200:*) WARN "this key has FULL access — create a Sending-access key for notify.$DOMAIN instead" ;;
    40[13]:restricted_api_key) OK "key is valid and sending-only (cannot manage the account)" ;;
    40[013]:*) FAIL "Resend rejected the key (${ename:-HTTP $c}) — revoked or mistyped?" ;;
    *) WARN "Resend API answered HTTP $c ${ename}" ;;
  esac
  if RESEND_SMTP_KEY="$RESEND_SMTP_KEY" python3 - <<'PY' 2>/dev/null
import os, smtplib, ssl
s = smtplib.SMTP("smtp.resend.com", 587, timeout=20)
s.starttls(context=ssl.create_default_context())
s.login("resend", os.environ["RESEND_SMTP_KEY"])
s.quit()
PY
  then OK "SMTP login to smtp.resend.com:587 (STARTTLS) works — no email sent"; else FAIL "SMTP login failed (key revoked or wrong?)"; fi
  dk="$(dig +short TXT resend._domainkey.notify.$DOMAIN @1.1.1.1 | head -1)"
  [ -n "$dk" ] && OK "notify.$DOMAIN DKIM record is published" || PEND "notify.$DOMAIN DNS records not published yet (added once the zone is in Cloudflare)"
fi
[ -n "${ENQUIRY_NOTIFY_TO:-}" ] && OK "alert inbox set" || PEND "ENQUIRY_NOTIFY_TO not set"

hdr "Oracle VM"
if [ -z "${ORACLE_VM_IP:-}" ]; then PEND "ORACLE_VM_IP not set (create the VM, then run collect-deploy-secrets.sh oracle)"
else
  U="${ORACLE_SSH_USER:-ubuntu}"
  SSH=(ssh -o BatchMode=yes -o ConnectTimeout=10 -o StrictHostKeyChecking=accept-new -o UserKnownHostsFile="$KNOWN_HOSTS" "$U@$ORACLE_VM_IP")
  if info="$("${SSH[@]}" 'echo "$(uname -m)|$(. /etc/os-release; echo $VERSION_ID)|$(nproc)|$(awk "/MemTotal/{printf \"%.1f\", \$2/1048576}" /proc/meminfo)|$(df -BG --output=size / | tail -1 | tr -d " G")|$(command -v docker >/dev/null && docker --version | cut -d" " -f3 | tr -d , || echo none)|$(ss -tlnH | awk "{print \$4}" | grep -vE "^(127\.|\[::1\]|127\.0\.0\.53)" | sed -E "s/.*://" | sort -un | tr "\n" " ")"' 2>/dev/null)"; then
    IFS='|' read -r arch osv cpus mem disk dock ports <<<"$info"
    OK "SSH works ($U@$ORACLE_VM_IP)"
    [ "$arch" = aarch64 ] && OK "architecture aarch64 (ARM64)" || WARN "architecture $arch (expected aarch64 for A1)"
    [ "$osv" = 24.04 ] && OK "Ubuntu 24.04" || WARN "Ubuntu $osv (expected 24.04)"
    OK "shape: $cpus vCPU, ${mem} GB RAM, ${disk} GB disk"
    awk "BEGIN{exit !($mem >= 3.5)}" || WARN "less than 4 GB RAM — ClamAV may not fit"
    [ "$dock" = none ] && PEND "Docker not installed yet (server-setup.sh installs it)" || OK "Docker $dock installed"
    [ "$(echo $ports)" = 22 ] && OK "only port 22 listens on public interfaces" || WARN "listening on public interfaces: $ports"
  else FAIL "cannot SSH to $U@$ORACLE_VM_IP with your key (check the IP, the VM's security list allows port 22 from your IP, and the public key)"; fi
  for p in 80 443 5432 8080 2000; do
    if timeout 4 bash -c "exec 3<>/dev/tcp/$ORACLE_VM_IP/$p" 2>/dev/null; then WARN "port $p is reachable from the internet"; else OK "port $p closed from the internet"; fi
  done
fi

printf '\nSummary: %d OK, %d pending, %d warnings, %d failed\n' $ok $pend $warn $fail
[ $fail -eq 0 ]

#!/usr/bin/env bash
# Exercises configure-cloudflare.py against the in-memory mock (cf_mock.py):
# dry runs must not write, --apply must converge, a second --apply must be a
# no-op, pre-existing rules and email records must survive, and the token
# must never appear in any output.
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"
SCRIPT="$HERE/../configure-cloudflare.py"
T="$(mktemp -d)"; trap 'kill $MOCK 2>/dev/null || true; rm -rf "$T"' EXIT
export CF_MOCK_TOKEN="cfut_$(openssl rand -hex 24)" CF_MOCK_ACCOUNT="$(openssl rand -hex 16)" CF_MOCK_LOG="$T/writes.log"
PORT=$(( 20000 + RANDOM % 20000 ))
python3 "$HERE/cf_mock.py" "$PORT" & MOCK=$!
mkdir -m 700 -p "$T/home/.config/onetruedose"
printf 'CLOUDFLARE_API_TOKEN=%s\nCLOUDFLARE_ACCOUNT_ID=%s\n' "$CF_MOCK_TOKEN" "$CF_MOCK_ACCOUNT" > "$T/home/.config/onetruedose/deploy.env"
chmod 600 "$T/home/.config/onetruedose/deploy.env"
for _ in $(seq 50); do curl -s "http://127.0.0.1:$PORT/" >/dev/null 2>&1 && break; sleep 0.1; done
run() { HOME="$T/home" CF_API_BASE="http://127.0.0.1:$PORT" python3 "$SCRIPT" "$@" 2>&1 | tee -a "$T/all.out"; }
fail() { echo "FAIL: $*"; exit 1; }
pass() { echo "PASS: $*"; }

: > "$CF_MOCK_LOG"
for s in settings redirect cache tunnel pages; do run "$s" >/dev/null; done
[ ! -s "$CF_MOCK_LOG" ] && pass "dry runs made no writes" || fail "dry run wrote: $(cat "$CF_MOCK_LOG")"

run settings --apply > "$T/settings-guard.out"
grep -q 'ssl: left unchanged: proxied email records' "$T/settings-guard.out" && ! grep -q 'settings/ssl' "$CF_MOCK_LOG" && pass "strict SSL withheld while email CNAMEs are proxied" || fail "ssl guard"
cp "$CF_MOCK_LOG" "$T/first-settings.log"
# simulate fix-email-dns.sh having made the DKIM record DNS only
python3 - "$PORT" <<'PY'
import json, sys, urllib.request, os
b = f"http://127.0.0.1:{sys.argv[1]}"; h = {"Authorization": "Bearer " + os.environ["CF_MOCK_TOKEN"]}
recs = json.load(urllib.request.urlopen(urllib.request.Request(b + "/zones/" + "z"*32 + "/dns_records", headers=h)))["result"]
for r in recs:
    if r["type"] == "CNAME" and r.get("proxied") and ("_domainkey" in r["name"] or r["name"].startswith(("autodiscover.", "autoconfig."))):
        req = urllib.request.Request(b + f"/zones/{'z'*32}/dns_records/{r['id']}", data=json.dumps({"proxied": False}).encode(),
                                     method="PATCH", headers=dict(h, **{"Content-Type": "application/json"}))
        urllib.request.urlopen(req)
PY
: > "$CF_MOCK_LOG"
for s in settings redirect cache tunnel pages; do run "$s" --apply >/dev/null; done
grep -q 'PATCH .*/settings/always_use_https {"value": "on"}' "$T/first-settings.log" && pass "Always Use HTTPS enabled" || fail "always_use_https"
grep -q 'PATCH .*/settings/ssl {"value": "strict"}' "$CF_MOCK_LOG" && pass "SSL Full (strict)" || fail "ssl"
grep -q 'POST .*/rulesets/rs-redirect/rules .*otd_www_to_apex' "$CF_MOCK_LOG" && pass "www redirect ADDED to existing ruleset (owner rule kept)" || fail "redirect"
grep -q 'PUT .*/http_request_cache_settings/entrypoint .*otd_api_catalogue' "$CF_MOCK_LOG" && pass "cache rules created" || fail "cache"
grep -q 'PUT .*/cfd_tunnel/.*/configurations .*api.onetruedose.com.*http://api:8080.*http_status:404' "$CF_MOCK_LOG" && pass "tunnel ingress api → api:8080, else 404" || fail "tunnel"
grep -q 'POST .*/pages/projects {"name": "onetruedose"' "$CF_MOCK_LOG" && pass "Pages project created" || fail "pages"
grep -qE 'dns_records' "$CF_MOCK_LOG" && fail "DNS touched before golive" || pass "no DNS writes outside golive-dns"

: > "$CF_MOCK_LOG"
for s in settings redirect cache tunnel pages; do run "$s" --apply >/dev/null; done
[ ! -s "$CF_MOCK_LOG" ] && pass "second --apply is a no-op (idempotent)" || fail "not idempotent: $(cat "$CF_MOCK_LOG")"

run status > "$T/status.out"
grep -q 'rule owner_rule' "$T/status.out" && fail "status lists unexpected" || true
grep -q 'rule otd_www_to_apex: present' "$T/status.out" && grep -q 'setting ssl = strict$' "$T/status.out" && pass "status reflects configuration" || fail "status"

: > "$CF_MOCK_LOG"; run golive-dns > "$T/golive-dry.out"
[ ! -s "$CF_MOCK_LOG" ] && pass "golive-dns dry run made no writes" || fail "golive dry run wrote"
grep -q 'onetruedose.com: remove A 2.57.91.91' "$T/golive-dry.out" && pass "golive preview shows parked A record replacement" || fail "golive preview"
run golive-dns --apply > "$T/golive.out"
grep -cE 'DELETE .*/dns_records/' "$CF_MOCK_LOG" | grep -qx 2 && pass "exactly 2 records removed (parked apex + www A)" || fail "unexpected deletes: $(grep DELETE "$CF_MOCK_LOG")"
grep -c 'POST .*/dns_records {"comment": "OneTrueDose go-live"' "$CF_MOCK_LOG" | grep -qx 3 && pass "3 CNAMEs added (apex, www → Pages; api → tunnel)" || fail "cnames"
before=$(grep -oE 'untouched: [0-9]+' "$T/golive-dry.out"); after=$(grep -oE 'untouched: [0-9]+' "$T/golive.out")
[ -n "$before" ] && [ "$before" = "$after" ] && ! grep -qE '"type": "(MX|TXT)"|_domainkey|autodiscover|autoconfig' "$CF_MOCK_LOG" && pass "email records unchanged by go-live ($after)" || fail "email records: $before vs $after"
: > "$CF_MOCK_LOG"; run golive-dns --apply >/dev/null
grep -q dns_records "$CF_MOCK_LOG" && fail "golive not idempotent" || pass "second golive-dns is a no-op"

grep -q "$CF_MOCK_TOKEN" "$T/all.out" "$T"/*.out && fail "TOKEN LEAKED into output" || pass "API token never printed"
grep -q "TUNNEL-SECRET" "$T"/*.out && fail "tunnel token printed" || pass "tunnel token never printed"
echo "all configure-cloudflare tests passed"

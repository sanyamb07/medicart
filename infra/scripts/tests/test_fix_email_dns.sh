#!/usr/bin/env bash
# fix-email-dns.sh against the mock zone in today's state: 5 proxied email
# CNAMEs, 2 missing Reach DKIM records, MX/SPF/DMARC present.
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"
T="$(mktemp -d)"; trap 'kill $MOCK 2>/dev/null || true; rm -rf "$T"' EXIT
export CF_MOCK_TOKEN="cfut_$(openssl rand -hex 24)" CF_MOCK_ACCOUNT="$(openssl rand -hex 16)" CF_MOCK_LOG="$T/writes.log"
PORT=$(( 20000 + RANDOM % 20000 ))
python3 "$HERE/cf_mock.py" "$PORT" & MOCK=$!
mkdir -m 700 -p "$T/home/.config/onetruedose"
printf 'CLOUDFLARE_API_TOKEN=%s\n' "$CF_MOCK_TOKEN" > "$T/home/.config/onetruedose/deploy.env"; chmod 600 "$T/home/.config/onetruedose/deploy.env"
for _ in $(seq 50); do curl -s "http://127.0.0.1:$PORT/" >/dev/null 2>&1 && break; sleep 0.1; done
run() { HOME="$T/home" CF_API_BASE="http://127.0.0.1:$PORT" bash "$HERE/../fix-email-dns.sh" "$@" 2>&1 | tee -a "$T/all.out"; }
fail() { echo "FAIL: $*"; exit 1; }; pass() { echo "PASS: $*"; }
: > "$CF_MOCK_LOG"; run > "$T/dry.out"
[ ! -s "$CF_MOCK_LOG" ] && pass "preview made no writes" || fail "preview wrote"
[ "$(grep -c 'proxied → set DNS only' "$T/dry.out")" = 5 ] && [ "$(grep -c 'missing → create CNAME' "$T/dry.out")" = 2 ] && pass "preview: 5 to un-proxy, 2 to create" || fail "preview content: $(cat "$T/dry.out")"
run --apply > "$T/apply.out"
[ "$(grep -c 'PATCH .*dns_records/.* {"proxied": false}' "$CF_MOCK_LOG")" = 5 ] && pass "5 records switched to DNS only" || fail "patches"
[ "$(grep -c 'POST .*dns_records .*reach-.\.dkim\.reach\.hostinger\.com.*"proxied": false' "$CF_MOCK_LOG")" = 2 ] && pass "2 Reach DKIM CNAMEs created, DNS only" || fail "creates"
grep -qE 'DELETE|"type": "(MX|TXT)"' "$CF_MOCK_LOG" && fail "touched MX/TXT or deleted something" || pass "no deletes; MX/SPF/DMARC untouched"
: > "$CF_MOCK_LOG"; run --apply > "$T/again.out"
[ ! -s "$CF_MOCK_LOG" ] && [ "$(grep -c 'already correct' "$T/again.out")" = 7 ] && pass "second run: all 7 already correct, no writes" || fail "not idempotent"
grep -q "$CF_MOCK_TOKEN" "$T/all.out" && fail "token leaked" || pass "token never printed"
echo "all fix-email-dns tests passed"

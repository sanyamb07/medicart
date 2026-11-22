#!/usr/bin/env python3
"""Configure Cloudflare for OneTrueDose, idempotently, through the API.

    infra/scripts/configure-cloudflare.py STEP [--apply]

Without --apply every step is a dry run: it reads the current state and
prints exactly what it would change. Steps (run in this order):

    status     read-only summary of the zone, settings, rules, tunnel, Pages, DNS
    settings   Always Use HTTPS, minimum TLS 1.2, automatic HTTPS rewrites,
               SSL mode Full (strict)
    redirect   301 www.onetruedose.com -> https://onetruedose.com (keeps path+query)
    cache      edge-cache anonymous catalogue JSON and product images; the API's
               own Cache-Control decides (private/no-store responses stay uncached)
    tunnel     create tunnel "onetruedose-api" and route api.onetruedose.com
               -> http://api:8080. Prints NO token; the server receives it via
               `tunnel-token-to-server`.
    pages      create the Pages project "onetruedose" (direct upload, no git)
    golive-dns [needs explicit owner approval] point onetruedose.com and www to
               Pages, api to the tunnel. Replaces the parked-page A records;
               never touches MX/TXT/email CNAMEs.

    tunnel-token-to-server HOST   write the tunnel token into HOST:/opt/medicart/.env
                                  over SSH stdin (never printed, never stored locally)

Credentials come from ~/.config/onetruedose/deploy.env (strict permissions),
read literally. The token is sent only in an HTTP header, never printed.
Set CF_API_BASE to point at a test server.
"""
import json, os, re, stat, subprocess, sys, urllib.error, urllib.request

DOMAIN = "onetruedose.com"
API_HOST = f"api.{DOMAIN}"
WWW = f"www.{DOMAIN}"
TUNNEL_NAME = "onetruedose-api"
TUNNEL_SERVICE = "http://api:8080"
PAGES_PROJECT = "onetruedose"
REDIRECT_REF = "otd_www_to_apex"
CACHE_REFS = ("otd_api_catalogue", "otd_api_files")
EMAIL_NAMES = {"hostingermail-a._domainkey", "hostingermail-b._domainkey", "hostingermail-c._domainkey",
               "reach-a._domainkey", "reach-b._domainkey", "autodiscover", "autoconfig", "_dmarc"}
BASE = os.environ.get("CF_API_BASE", "https://api.cloudflare.com/client/v4").rstrip("/")
ENV_FILE = os.path.expanduser("~/.config/onetruedose/deploy.env")


# ------------------------------------------------------------------ helpers
def load_env(path=ENV_FILE):
    """Literal KEY=VALUE reader with the same strict checks as lib/env-file.sh."""
    st = os.lstat(path)
    if stat.S_ISLNK(st.st_mode) or not stat.S_ISREG(st.st_mode):
        sys.exit(f"refusing {path}: not a regular file")
    if st.st_uid != os.getuid() or (st.st_mode & 0o077):
        sys.exit(f"refusing {path}: must be owned by you with mode 600")
    env = {}
    for line in open(path, encoding="utf-8"):
        line = line.rstrip("\n")
        if not line or line.startswith("#") or "=" not in line:
            continue
        k, v = line.split("=", 1)
        if re.fullmatch(r"[A-Za-z_][A-Za-z0-9_]*", k):
            v = re.sub(r"\s+#.*$", "", v).strip()
            if len(v) >= 2 and v[0] == v[-1] and v[0] in "\"'":
                v = v[1:-1]
            env[k] = v
    return env


class CF:
    def __init__(self, token):
        self._token = token

    def call(self, method, path, body=None, ok404=False):
        data = json.dumps(body).encode() if body is not None else None
        req = urllib.request.Request(BASE + path, data=data, method=method)
        req.add_header("Authorization", "Bearer " + self._token)
        req.add_header("Content-Type", "application/json")
        try:
            with urllib.request.urlopen(req, timeout=30) as r:
                return json.load(r)
        except urllib.error.HTTPError as e:
            try:
                payload = json.load(e)
            except Exception:
                payload = {}
            if ok404 and e.code == 404:
                return None
            msgs = "; ".join(x.get("message", "") for x in payload.get("errors") or []) or e.reason
            raise SystemExit(f"Cloudflare API {method} {path.split('?')[0]} → HTTP {e.code}: {msgs}")

    def result(self, method, path, body=None, ok404=False):
        r = self.call(method, path, body, ok404)
        return None if r is None else r.get("result")


def say(msg):
    print(msg, flush=True)


# ------------------------------------------------------------------ steps
def zone_id(cf):
    z = cf.result("GET", f"/zones?name={DOMAIN}") or []
    if not z:
        sys.exit(f"zone {DOMAIN} not visible to this token (needs Zone › Zone › Read)")
    return z[0]["id"], z[0]["status"]


DESIRED_SETTINGS = {"always_use_https": "on", "min_tls_version": "1.2",
                    "automatic_https_rewrites": "on", "ssl": "strict"}


def step_settings(cf, zid, apply):
    # Full (strict) makes Cloudflare verify the origin's certificate for every
    # PROXIED hostname. While Hostinger's autodiscover/autoconfig/DKIM CNAMEs
    # are (wrongly) proxied, strict mode would break them, so it waits until
    # fix-email-dns.sh has made them DNS only.
    proxied_email = [r["name"] for r in dns_records(cf, zid)
                     if r.get("proxied") and r["name"].split("." + DOMAIN)[0] in EMAIL_NAMES]
    for key, want in DESIRED_SETTINGS.items():
        if key == "ssl" and proxied_email:
            say(f"  ssl: left unchanged: proxied email records {', '.join(sorted(proxied_email))} "
                "would break under Full (strict). Run fix-email-dns.sh --apply first.")
            continue
        cur = (cf.result("GET", f"/zones/{zid}/settings/{key}") or {}).get("value")
        if cur == want:
            say(f"  {key}: already {want}")
            continue
        say(f"  {key}: {cur} → {want}")
        if apply:
            cf.result("PATCH", f"/zones/{zid}/settings/{key}", {"value": want})
            say("     done")


def upsert_rule(cf, zid, phase, ref, rule, apply):
    """Add or update one rule (identified by ref) in a zone phase, leaving any
    other rules in that phase untouched."""
    ep = cf.result("GET", f"/zones/{zid}/rulesets/phases/{phase}/entrypoint", ok404=True)
    rule = dict(rule, ref=ref)
    if ep is None:
        say(f"  {ref}: create ({phase} has no rules yet)")
        if apply:
            cf.result("PUT", f"/zones/{zid}/rulesets/phases/{phase}/entrypoint", {"rules": [rule]})
            say("     done")
        return
    existing = next((r for r in ep.get("rules") or [] if r.get("ref") == ref), None)
    if existing is None:
        say(f"  {ref}: add to existing {phase} ({len(ep.get('rules') or [])} other rule(s) kept)")
        if apply:
            cf.result("POST", f"/zones/{zid}/rulesets/{ep['id']}/rules", rule)
            say("     done")
        return
    same = all(existing.get(k) == v for k, v in rule.items())
    if same:
        say(f"  {ref}: already configured")
        return
    say(f"  {ref}: update")
    if apply:
        cf.result("PATCH", f"/zones/{zid}/rulesets/{ep['id']}/rules/{existing['id']}", rule)
        say("     done")


def step_redirect(cf, zid, apply):
    upsert_rule(cf, zid, "http_request_dynamic_redirect", REDIRECT_REF, {
        "description": "OneTrueDose: www → apex (301)",
        "expression": f'(http.host eq "{WWW}")',
        "action": "redirect",
        "action_parameters": {"from_value": {
            "status_code": 301,
            "target_url": {"expression": f'concat("https://{DOMAIN}", http.request.uri.path)'},
            "preserve_query_string": True}},
        "enabled": True,
    }, apply)


def step_cache(cf, zid, apply):
    catalogue = (f'(http.host eq "{API_HOST}" and http.request.method eq "GET" and '
                 '(starts_with(http.request.uri.path, "/api/v1/products") or http.request.uri.path in '
                 '{"/api/v1/categories" "/api/v1/brands" "/api/v1/markets" "/api/v1/storefront" "/api/v1/businesses"}))')
    files = f'(http.host eq "{API_HOST}" and starts_with(http.request.uri.path, "/files/products/"))'
    respect = {"cache": True, "edge_ttl": {"mode": "respect_origin"}, "browser_ttl": {"mode": "respect_origin"}}
    upsert_rule(cf, zid, "http_request_cache_settings", CACHE_REFS[0], {
        "description": "OneTrueDose: anonymous catalogue JSON (origin Cache-Control decides)",
        "expression": catalogue, "action": "set_cache_settings", "action_parameters": respect, "enabled": True}, apply)
    upsert_rule(cf, zid, "http_request_cache_settings", CACHE_REFS[1], {
        "description": "OneTrueDose: product images",
        "expression": files, "action": "set_cache_settings", "action_parameters": respect, "enabled": True}, apply)


def find_tunnel(cf, acct):
    t = cf.result("GET", f"/accounts/{acct}/cfd_tunnel?is_deleted=false&name={TUNNEL_NAME}") or []
    return t[0] if t else None


def step_tunnel(cf, acct, apply):
    t = find_tunnel(cf, acct)
    if t is None:
        say(f"  tunnel {TUNNEL_NAME}: create (remotely managed)")
        if not apply:
            say(f"  ingress: {API_HOST} → {TUNNEL_SERVICE}; everything else → 404")
            return
        t = cf.result("POST", f"/accounts/{acct}/cfd_tunnel", {"name": TUNNEL_NAME, "config_src": "cloudflare"})
        say(f"     created ({t['id']})")
    else:
        say(f"  tunnel {TUNNEL_NAME}: exists ({t['id']})")
    want = {"ingress": [{"hostname": API_HOST, "service": TUNNEL_SERVICE}, {"service": "http_status:404"}]}
    cur = cf.result("GET", f"/accounts/{acct}/cfd_tunnel/{t['id']}/configurations", ok404=True) or {}
    if (cur.get("config") or {}).get("ingress") == want["ingress"]:
        say("  ingress: already configured")
    else:
        say(f"  ingress: set {API_HOST} → {TUNNEL_SERVICE}; else 404")
        if apply:
            cf.result("PUT", f"/accounts/{acct}/cfd_tunnel/{t['id']}/configurations", {"config": want})
            say("     done")


def step_pages(cf, acct, apply):
    p = cf.result("GET", f"/accounts/{acct}/pages/projects/{PAGES_PROJECT}", ok404=True)
    if p:
        say(f"  Pages project {PAGES_PROJECT}: exists ({p.get('subdomain')})")
        return
    say(f"  Pages project {PAGES_PROJECT}: create (direct upload, production branch main)")
    if apply:
        p = cf.result("POST", f"/accounts/{acct}/pages/projects", {"name": PAGES_PROJECT, "production_branch": "main"})
        say(f"     created ({p.get('subdomain')})")


def dns_records(cf, zid):
    return cf.result("GET", f"/zones/{zid}/dns_records?per_page=500") or []


def step_golive_dns(cf, zid, acct, apply):
    t = find_tunnel(cf, acct)
    p = cf.result("GET", f"/accounts/{acct}/pages/projects/{PAGES_PROJECT}", ok404=True)
    if not t or not p:
        sys.exit("run `tunnel` and `pages` (with --apply) first")
    pages_host = p.get("subdomain") or f"{PAGES_PROJECT}.pages.dev"
    want = {DOMAIN: pages_host, WWW: pages_host, API_HOST: f"{t['id']}.cfargotunnel.com"}
    recs = dns_records(cf, zid)
    for name, target in want.items():
        same_name = [r for r in recs if r["name"] == name and r["type"] in ("A", "AAAA", "CNAME")]
        if len(same_name) == 1 and same_name[0]["type"] == "CNAME" and same_name[0]["content"] == target and same_name[0].get("proxied"):
            say(f"  {name}: already CNAME → {target} (proxied)")
            continue
        for r in same_name:
            say(f"  {name}: remove {r['type']} {r['content']} (proxied={r.get('proxied')})")
        say(f"  {name}: add CNAME → {target} (proxied)")
        if apply:
            for r in same_name:
                cf.result("DELETE", f"/zones/{zid}/dns_records/{r['id']}")
            cf.result("POST", f"/zones/{zid}/dns_records", {"type": "CNAME", "name": name, "content": target,
                                                            "proxied": True, "ttl": 1, "comment": "OneTrueDose go-live"})
            say("     done")
    for host in (DOMAIN, WWW):
        doms = cf.result("GET", f"/accounts/{acct}/pages/projects/{PAGES_PROJECT}/domains") or []
        if any(d.get("name") == host for d in doms):
            say(f"  Pages custom domain {host}: attached")
        else:
            say(f"  Pages custom domain {host}: attach")
            if apply:
                cf.result("POST", f"/accounts/{acct}/pages/projects/{PAGES_PROJECT}/domains", {"name": host})
                say("     done")
    # Safety: email records must be untouched.
    after = dns_records(cf, zid) if apply else recs
    email = [r for r in after if r["type"] in ("MX", "TXT") or r["name"].split("." + DOMAIN)[0] in EMAIL_NAMES]
    say(f"  email/TXT records present and untouched: {len(email)}")


def step_status(cf, zid, zstatus, acct):
    say(f"zone {DOMAIN}: {zstatus}")
    for key in DESIRED_SETTINGS:
        v = (cf.result("GET", f"/zones/{zid}/settings/{key}") or {}).get("value")
        say(f"  setting {key} = {v}{'' if v == DESIRED_SETTINGS[key] else f'  (want {DESIRED_SETTINGS[key]})'}")
    for phase, refs in (("http_request_dynamic_redirect", (REDIRECT_REF,)), ("http_request_cache_settings", CACHE_REFS)):
        ep = cf.result("GET", f"/zones/{zid}/rulesets/phases/{phase}/entrypoint", ok404=True) or {}
        have = {r.get("ref") for r in ep.get("rules") or []}
        for ref in refs:
            say(f"  rule {ref}: {'present' if ref in have else 'missing'}")
    t = find_tunnel(cf, acct)
    say(f"  tunnel {TUNNEL_NAME}: {t['id'] + ' (' + t.get('status', '?') + ')' if t else 'missing'}")
    p = cf.result("GET", f"/accounts/{acct}/pages/projects/{PAGES_PROJECT}", ok404=True)
    say(f"  pages {PAGES_PROJECT}: {p.get('subdomain') if p else 'missing'}")
    for r in dns_records(cf, zid):
        if r["name"] in (DOMAIN, WWW, API_HOST) and r["type"] in ("A", "AAAA", "CNAME"):
            say(f"  dns {r['name']} {r['type']} {r['content']} proxied={r.get('proxied')}")


def tunnel_token_to_server(cf, acct, host):
    t = find_tunnel(cf, acct)
    if not t:
        sys.exit("tunnel not created yet")
    token = cf.result("GET", f"/accounts/{acct}/cfd_tunnel/{t['id']}/token")
    # Sent over SSH stdin; replaced in place on the server; never echoed.
    script = ('set -eu; f=/opt/medicart/.env; IFS= read -r tok; umask 077; '
              'tmp=$(mktemp "$f.XXXXXX"); grep -v "^CLOUDFLARE_TUNNEL_TOKEN=" "$f" > "$tmp" || true; '
              'printf "CLOUDFLARE_TUNNEL_TOKEN=%s\\n" "$tok" >> "$tmp"; chmod 600 "$tmp"; mv "$tmp" "$f"; '
              'echo "tunnel token written to $f (mode $(stat -c %a "$f"))"')
    subprocess.run(["ssh", host, script], input=(token + "\n").encode(), check=True)


def main():
    args = [a for a in sys.argv[1:] if a != "--apply"]
    apply = "--apply" in sys.argv[1:]
    steps = ("status", "settings", "redirect", "cache", "tunnel", "pages", "golive-dns", "tunnel-token-to-server")
    if not args or args[0] not in steps:
        sys.exit(__doc__)
    env = load_env()
    token, acct = env.get("CLOUDFLARE_API_TOKEN", ""), env.get("CLOUDFLARE_ACCOUNT_ID", "")
    if not token:
        sys.exit("CLOUDFLARE_API_TOKEN not set: run infra/scripts/collect-deploy-secrets.sh cloudflare")
    if not re.fullmatch(r"[0-9a-f]{32}", acct):
        sys.exit("CLOUDFLARE_ACCOUNT_ID not set or invalid")
    cf = CF(token)
    zid, zstatus = zone_id(cf)
    step = args[0]
    if step != "status":
        say(f"{step}: {'APPLY' if apply else 'dry run (re-run with --apply to make these changes)'}")
    if step == "status":
        step_status(cf, zid, zstatus, acct)
    elif step == "settings":
        step_settings(cf, zid, apply)
    elif step == "redirect":
        step_redirect(cf, zid, apply)
    elif step == "cache":
        step_cache(cf, zid, apply)
    elif step == "tunnel":
        step_tunnel(cf, acct, apply)
    elif step == "pages":
        step_pages(cf, acct, apply)
    elif step == "golive-dns":
        step_golive_dns(cf, zid, acct, apply)
    elif step == "tunnel-token-to-server":
        if len(args) < 2:
            sys.exit("usage: tunnel-token-to-server user@host")
        tunnel_token_to_server(cf, acct, args[1])


if __name__ == "__main__":
    main()

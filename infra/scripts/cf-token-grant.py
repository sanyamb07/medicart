#!/usr/bin/env python3
"""One-time: add Account › Cloudflare Tunnel › Edit and Account › Cloudflare
Pages › Edit (this account only) to the OneTrueDose-Deployment token, and set
its expiry, using a TEMPORARY token-admin token. Then delete the admin token.

    infra/scripts/cf-token-grant.py            # dry run: shows the exact change
    infra/scripts/cf-token-grant.py --apply    # applies it, then revokes the admin token

Reads CLOUDFLARE_API_TOKEN (the deployment token), CLOUDFLARE_ACCOUNT_ID and
CLOUDFLARE_TOKEN_ADMIN from ~/.config/onetruedose/deploy.env. Never prints a
token value. Existing policies of the deployment token are kept unchanged;
no other token is modified.
"""
import importlib.util, json, os, re, sys, urllib.error, urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
spec = importlib.util.spec_from_file_location("cc", os.path.join(HERE, "configure-cloudflare.py"))
cc = importlib.util.module_from_spec(spec); spec.loader.exec_module(cc)
BASE = os.environ.get("CF_API_BASE", "https://api.cloudflare.com/client/v4").rstrip("/")
EXPIRES = "2026-12-06T23:59:59Z"
WANT_GROUPS = {  # API names of the dashboard's "Edit" levels
    "Cloudflare Tunnel Write": "Account › Cloudflare Tunnel › Edit",
    "Pages Write": "Account › Cloudflare Pages › Edit",
}


def call(token, method, path, body=None):
    req = urllib.request.Request(BASE + path, method=method,
                                 data=json.dumps(body).encode() if body is not None else None)
    req.add_header("Authorization", "Bearer " + token)
    req.add_header("Content-Type", "application/json")
    try:
        with urllib.request.urlopen(req, timeout=30) as r:
            return json.load(r).get("result")
    except urllib.error.HTTPError as e:
        try:
            msg = "; ".join(x.get("message", "") for x in json.load(e).get("errors") or [])
        except Exception:
            msg = e.reason
        sys.exit(f"Cloudflare API {method} {path.split('?')[0]} → HTTP {e.code}: {msg}")


def main():
    apply = "--apply" in sys.argv[1:]
    env = cc.load_env()
    dep, admin, acct = env.get("CLOUDFLARE_API_TOKEN"), env.get("CLOUDFLARE_TOKEN_ADMIN"), env.get("CLOUDFLARE_ACCOUNT_ID")
    if not (dep and admin and acct and re.fullmatch(r"[0-9a-f]{32}", acct)):
        sys.exit("need CLOUDFLARE_API_TOKEN, CLOUDFLARE_ACCOUNT_ID and CLOUDFLARE_TOKEN_ADMIN "
                 "(collect-deploy-secrets.sh cloudflare / cloudflare-admin)")

    dep_id = call(dep, "GET", "/user/tokens/verify")["id"]
    admin_id = call(admin, "GET", "/user/tokens/verify")["id"]
    if dep_id == admin_id:
        sys.exit("the admin token and the deployment token are the same token — refusing")
    tok = call(admin, "GET", f"/user/tokens/{dep_id}")
    print(f"deployment token: '{tok['name']}' (status {tok['status']}, expires {tok.get('expires_on') or 'never'})")

    groups = {g["name"]: g for g in call(admin, "GET", "/user/tokens/permission_groups") or []}
    missing = [n for n in WANT_GROUPS if n not in groups]
    if missing:
        sys.exit(f"permission groups not found by name: {missing}")
    account_res = f"com.cloudflare.api.account.{acct}"
    have = {(pg["id"], res) for p in tok["policies"] for pg in p["permission_groups"] for res in p["resources"]}
    to_add = [groups[n] for n in WANT_GROUPS if (groups[n]["id"], account_res) not in have]

    for n, label in WANT_GROUPS.items():
        state = "already granted" if groups[n] not in to_add else "ADD (this account only)"
        print(f"  {label}: {state}")
    exp_change = tok.get("expires_on") != EXPIRES
    print(f"  expiry: {tok.get('expires_on') or 'never'} → {EXPIRES}" if exp_change else f"  expiry: already {EXPIRES}")
    print(f"  existing policies kept unchanged: {len(tok['policies'])}")
    print("  admin token afterwards: DELETE (self-revoke) and remove from deploy.env")

    if not apply:
        print("dry run — nothing changed. Re-run with --apply.")
        return
    body = {k: tok[k] for k in ("name", "policies", "condition", "not_before") if tok.get(k) is not None}
    body["status"] = tok["status"]
    body["expires_on"] = EXPIRES
    if to_add:
        body["policies"] = tok["policies"] + [{
            "effect": "allow",
            "resources": {account_res: "*"},
            "permission_groups": [{"id": g["id"], "name": g["name"]} for g in to_add],
        }]
    call(admin, "PUT", f"/user/tokens/{dep_id}", body)
    after = call(admin, "GET", f"/user/tokens/{dep_id}")
    names = sorted({pg["name"] for p in after["policies"] for pg in p["permission_groups"]})
    print(f"updated: expires {after.get('expires_on')}; permission groups now: {', '.join(names)}")

    call(admin, "DELETE", f"/user/tokens/{admin_id}")
    print("admin token deleted (self-revoked)")
    path = cc.ENV_FILE
    lines = [l for l in open(path, encoding="utf-8") if not l.startswith("CLOUDFLARE_TOKEN_ADMIN=")]
    tmp = path + ".tmp"
    with open(os.open(tmp, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600), "w", encoding="utf-8") as f:
        f.writelines(lines)
    os.replace(tmp, path)
    print("CLOUDFLARE_TOKEN_ADMIN removed from deploy.env")


if __name__ == "__main__":
    main()

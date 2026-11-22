"""Minimal in-memory Cloudflare API v4 stand-in for testing configure-cloudflare.py.

Starts in the state onetruedose.com is in today: parked-page A records on the
apex and www, proxied email CNAMEs, MX/SPF/DMARC, an unrelated pre-existing
redirect rule, default zone settings, no tunnel, no Pages project.
Every request must carry the expected bearer token. Writes are logged to
the file in $CF_MOCK_LOG so the test can assert on them.
"""
import json, os, re, sys, uuid
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

TOKEN = os.environ["CF_MOCK_TOKEN"]
ACCT = os.environ["CF_MOCK_ACCOUNT"]
ZID = "z" * 32
D = "onetruedose.com"
LOG = os.environ["CF_MOCK_LOG"]


def rec(t, name, content, proxied=False):
    return {"id": uuid.uuid4().hex, "type": t, "name": name, "content": content, "proxied": proxied}


state = {
    "settings": {"always_use_https": "off", "min_tls_version": "1.0", "automatic_https_rewrites": "off", "ssl": "full"},
    "dns": [rec("A", D, "2.57.91.91", True), rec("A", "www." + D, "2.57.91.91", True),
            rec("MX", D, "mx1.hostinger.com"), rec("MX", D, "mx2.hostinger.com"),
            rec("TXT", D, "v=spf1 include:_spf.mail.hostinger.com ~all"), rec("TXT", "_dmarc." + D, "v=DMARC1; p=none"),
            rec("CNAME", "hostingermail-a._domainkey." + D, "hostingermail-a.dkim.mail.hostinger.com", True),
            rec("CNAME", "hostingermail-b._domainkey." + D, "hostingermail-b.dkim.mail.hostinger.com", True),
            rec("CNAME", "hostingermail-c._domainkey." + D, "hostingermail-c.dkim.mail.hostinger.com", True),
            rec("CNAME", "autodiscover." + D, "autodiscover.mail.hostinger.com", True),
            rec("CNAME", "autoconfig." + D, "autoconfig.mail.hostinger.com", True)],
    "rulesets": {"http_request_dynamic_redirect": {"id": "rs-redirect", "rules": [
        {"id": "r-owner", "ref": "owner_rule", "expression": '(http.host eq "old.example")', "action": "redirect"}]}},
    "tunnels": [], "tunnel_cfg": {}, "pages": {}, "pages_domains": {},
}


class H(BaseHTTPRequestHandler):
    def log_message(self, *a):
        pass

    def send(self, code, result=None, errors=None):
        body = json.dumps({"success": code < 400, "result": result, "errors": errors or []}).encode()
        self.send_response(code)
        self.send_header("Content-Type", "application/json")
        self.end_headers()
        self.wfile.write(body)

    def handle_any(self, method):
        if self.headers.get("Authorization") != "Bearer " + TOKEN:
            return self.send(403, errors=[{"message": "Invalid API Token"}])
        n = int(self.headers.get("Content-Length") or 0)
        body = json.loads(self.rfile.read(n)) if n else None
        path, _, q = self.path.partition("?")
        if method != "GET":
            with open(LOG, "a") as f:
                f.write(f"{method} {path} {json.dumps(body, sort_keys=True)}\n")
        s = state
        if path == "/zones" and method == "GET":
            return self.send(200, [{"id": ZID, "name": D, "status": "active"}] if f"name={D}" in q else [])
        m = re.fullmatch(rf"/zones/{ZID}/settings/(\w+)", path)
        if m:
            if method == "PATCH":
                s["settings"][m[1]] = body["value"]
            return self.send(200, {"id": m[1], "value": s["settings"][m[1]]})
        m = re.fullmatch(rf"/zones/{ZID}/rulesets/phases/(\w+)/entrypoint", path)
        if m:
            if method == "PUT":
                s["rulesets"][m[1]] = {"id": "rs-" + uuid.uuid4().hex[:6],
                                       "rules": [dict(r, id=uuid.uuid4().hex) for r in body["rules"]]}
            rs = s["rulesets"].get(m[1])
            return self.send(200, rs) if rs else self.send(404, errors=[{"message": "not found"}])
        m = re.fullmatch(rf"/zones/{ZID}/rulesets/([\w-]+)/rules(?:/(\w+))?", path)
        if m:
            rs = next(v for v in s["rulesets"].values() if v["id"] == m[1])
            if method == "POST":
                rs["rules"].append(dict(body, id=uuid.uuid4().hex))
            elif method == "PATCH":
                r = next(r for r in rs["rules"] if r["id"] == m[2])
                r.update(body)
            return self.send(200, rs)
        if path == f"/zones/{ZID}/dns_records":
            if method == "POST":
                s["dns"].append(rec(body["type"], body["name"], body["content"], body.get("proxied", False)))
            name = re.search(r"(?:^|&)name=([^&]+)", q)
            return self.send(200, [r for r in s["dns"] if not name or r["name"] == name[1]])
        m = re.fullmatch(rf"/zones/{ZID}/dns_records/(\w+)", path)
        if m and method == "DELETE":
            s["dns"] = [r for r in s["dns"] if r["id"] != m[1]]
            return self.send(200, {"id": m[1]})
        if m and method == "PATCH":
            r = next(r for r in s["dns"] if r["id"] == m[1])
            r.update(body)
            return self.send(200, r)
        A = f"/accounts/{ACCT}"
        if path == A + "/cfd_tunnel":
            if method == "POST":
                t = {"id": uuid.uuid4().hex, "name": body["name"], "status": "inactive"}
                s["tunnels"].append(t)
                return self.send(200, t)
            name = re.search(r"name=([\w-]+)", q)
            return self.send(200, [t for t in s["tunnels"] if not name or t["name"] == name[1]])
        m = re.fullmatch(rf"{A}/cfd_tunnel/(\w+)/(configurations|token)", path)
        if m:
            if m[2] == "token":
                return self.send(200, "TUNNEL-SECRET-" + m[1])
            if method == "PUT":
                s["tunnel_cfg"][m[1]] = body["config"]
            cfg = s["tunnel_cfg"].get(m[1])
            return self.send(200, {"config": cfg}) if cfg else self.send(404, errors=[{"message": "no config"}])
        if path == A + "/pages/projects" and method == "POST":
            s["pages"][body["name"]] = {"name": body["name"], "subdomain": body["name"] + ".pages.dev"}
            return self.send(200, s["pages"][body["name"]])
        m = re.fullmatch(rf"{A}/pages/projects/([\w-]+)(/domains)?", path)
        if m:
            if m[1] not in s["pages"]:
                return self.send(404, errors=[{"message": "project not found"}])
            if m[2]:
                doms = s["pages_domains"].setdefault(m[1], [])
                if method == "POST":
                    doms.append({"name": body["name"], "status": "pending"})
                return self.send(200, doms)
            return self.send(200, s["pages"][m[1]])
        return self.send(404, errors=[{"message": f"mock: unhandled {method} {path}"}])

    def do_GET(self): self.handle_any("GET")
    def do_POST(self): self.handle_any("POST")
    def do_PUT(self): self.handle_any("PUT")
    def do_PATCH(self): self.handle_any("PATCH")
    def do_DELETE(self): self.handle_any("DELETE")


if __name__ == "__main__":
    srv = ThreadingHTTPServer(("127.0.0.1", int(sys.argv[1])), H)
    srv.serve_forever()

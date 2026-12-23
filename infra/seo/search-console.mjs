#!/usr/bin/env node
// Google Search Console data: real clicks, impressions, CTR and position, and
// sitemap status, through the official Search Console API (read-only scope).
//
//   GSC_SERVICE_ACCOUNT_JSON='{...}' GSC_PROPERTY=sc-domain:onetruedose.com \
//     node infra/seo/search-console.mjs --out seo-out
//
// Setup (owner, once): Google Cloud → create a service account and a JSON key,
// enable "Google Search Console API"; Search Console → Settings → Users and
// permissions → add the service account's email with Restricted access.
//
// PRIVATE DATA: the output (gsc.json) must never be committed to a public
// repository or printed in public CI logs. The nightly workflow runs this
// only when the repository is private; otherwise run it locally.
//
// It never uses the Indexing API (Google allows that only for job postings
// and livestream pages), and it never claims a page is indexed: indexing
// status comes from Search Console's own reports and URL Inspection.
import { createSign } from "node:crypto";
import { writeFileSync, mkdirSync } from "node:fs";
import { join, resolve } from "node:path";

const arg = (k, d) => {
  const i = process.argv.indexOf(`--${k}`);
  return i > 0 ? process.argv[i + 1] : d;
};
const OUT = resolve(arg("out", "seo-out"));
const PROPERTY = process.env.GSC_PROPERTY ?? "sc-domain:onetruedose.com";
const SITE = arg("site", "https://onetruedose.com");
mkdirSync(OUT, { recursive: true });

const raw = process.env.GSC_SERVICE_ACCOUNT_JSON;
if (!raw) {
  writeFileSync(join(OUT, "gsc.json"), JSON.stringify({ connected: false, reason: "GSC_SERVICE_ACCOUNT_JSON not set" }));
  console.log("Search Console: not connected (no GSC_SERVICE_ACCOUNT_JSON)");
  process.exit(0);
}
const key = JSON.parse(raw);
const b64 = (x) => Buffer.from(typeof x === "string" ? x : JSON.stringify(x)).toString("base64url");

async function token() {
  const now = Math.floor(Date.now() / 1000);
  const unsigned = `${b64({ alg: "RS256", typ: "JWT" })}.${b64({ iss: key.client_email, scope: "https://www.googleapis.com/auth/webmasters.readonly", aud: "https://oauth2.googleapis.com/token", iat: now, exp: now + 3600 })}`;
  const sig = createSign("RSA-SHA256").update(unsigned).sign(key.private_key, "base64url");
  const r = await fetch("https://oauth2.googleapis.com/token", { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion: `${unsigned}.${sig}` }) });
  const d = await r.json();
  if (!r.ok) throw new Error(`token: ${d.error_description ?? d.error ?? r.status}`);
  return d.access_token;
}
const auth = { authorization: `Bearer ${await token()}` };
const enc = encodeURIComponent(PROPERTY);
async function api(path, body) {
  const r = await fetch(`https://searchconsole.googleapis.com/webmasters/v3/sites/${enc}${path}`, body ? { method: "POST", headers: { ...auth, "content-type": "application/json" }, body: JSON.stringify(body) } : { headers: auth });
  const d = await r.json();
  if (!r.ok) throw new Error(`${path}: ${d.error?.message ?? r.status}`);
  return d;
}

// Search Console data lags 2–3 days: compare the latest 28 days with the 28 before.
const day = (n) => new Date(Date.now() - n * 864e5).toISOString().slice(0, 10);
const [end, start, prevEnd, prevStart] = [day(3), day(30), day(31), day(58)];
const query = (dims, s, e, rowLimit = 1000) => api("/searchAnalytics/query", { startDate: s, endDate: e, dimensions: dims, rowLimit, dataState: "final" }).then((d) => d.rows ?? []);

const [pages, prevPages, queries, sitemaps] = await Promise.all([
  query(["page"], start, end, 5000), query(["page"], prevStart, prevEnd, 5000), query(["query"], start, end, 500), api("/sitemaps"),
]);
const sum = (rows) => rows.reduce((s, r) => ({ clicks: s.clicks + r.clicks, impressions: s.impressions + r.impressions }), { clicks: 0, impressions: 0 });
const total = sum(pages), prevTotal = sum(prevPages);
const prevBy = new Map(prevPages.map((r) => [r.keys[0], r]));
const brand = /one\s*true\s*dose|onetruedose/i;

const result = {
  connected: true, property: PROPERTY, period: { start, end }, previous: { start: prevStart, end: prevEnd },
  totals: { ...total, ctr: total.impressions ? total.clicks / total.impressions : 0, previous: prevTotal },
  brandedQueries: sum(queries.filter((r) => brand.test(r.keys[0]))), nonBrandedQueries: sum(queries.filter((r) => !brand.test(r.keys[0]))),
  pagesWithImpressions: pages.length,
  // Opportunities, from real data only:
  lowCtr: pages.filter((r) => r.impressions >= 100 && r.ctr < 0.01).sort((a, b) => b.impressions - a.impressions).slice(0, 25)
    .map((r) => ({ page: r.keys[0], impressions: r.impressions, clicks: r.clicks, ctr: r.ctr, position: r.position })),
  nearFirstPage: pages.filter((r) => r.position > 10 && r.position <= 20 && r.impressions >= 50).sort((a, b) => b.impressions - a.impressions).slice(0, 25)
    .map((r) => ({ page: r.keys[0], impressions: r.impressions, position: r.position })),
  declining: pages.map((r) => ({ page: r.keys[0], clicks: r.clicks, before: prevBy.get(r.keys[0])?.clicks ?? 0 }))
    .filter((r) => r.before >= 10 && r.clicks < r.before * 0.6).sort((a, b) => b.before - b.clicks - (a.before - a.clicks)).slice(0, 25),
  topQueries: queries.slice(0, 50).map((r) => ({ query: r.keys[0], clicks: r.clicks, impressions: r.impressions, ctr: r.ctr, position: r.position })),
  landingPages: pages.sort((a, b) => b.clicks - a.clicks).slice(0, 25).map((r) => ({ page: r.keys[0], clicks: r.clicks, impressions: r.impressions })),
  sitemaps: (sitemaps.sitemap ?? []).map((s) => ({ path: s.path, lastSubmitted: s.lastSubmitted, lastDownloaded: s.lastDownloaded, errors: Number(s.errors ?? 0), warnings: Number(s.warnings ?? 0),
    submitted: (s.contents ?? []).reduce((n, c) => n + Number(c.submitted ?? 0), 0) })),
  sitemapSubmitted: (sitemaps.sitemap ?? []).some((s) => s.path === `${SITE}/sitemap.xml`),
};
writeFileSync(join(OUT, "gsc.json"), JSON.stringify(result, null, 1));
console.log(`Search Console: ${total.clicks} clicks, ${total.impressions} impressions (${start} – ${end}); sitemap submitted: ${result.sitemapSubmitted}`);

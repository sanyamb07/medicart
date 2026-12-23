#!/usr/bin/env node
// Google Search Console monitoring through the official APIs (read-only).
//
//   GOOGLE_SEARCH_CONSOLE_CLIENT_EMAIL=… GOOGLE_SEARCH_CONSOLE_PRIVATE_KEY=… \
//   GOOGLE_SEARCH_CONSOLE_PROPERTY=sc-domain:onetruedose.com \
//     node infra/seo/search-console.mjs --out seo-out [--changed seo-out/audit.json]
//
// (GSC_SERVICE_ACCOUNT_JSON with the whole key file, and GSC_PROPERTY, also work.)
//
// What comes from where. Nothing is estimated:
//   Search Analytics API  clicks, impressions, CTR, position by day, page,
//                         query, device and country (data lags 2–3 days)
//   URL Inspection API    per-URL index status (verdict, coverage state, last
//                         crawl, Google's canonical), quota about 2,000 a day:
//                         new URLs first, then a rotating slice of products
//   Sitemaps API          submitted sitemaps, last read by Google, errors
// Google's page-indexing totals ("crawled – currently not indexed",
// "discovered – not indexed") exist only in the Search Console UI. No API
// gives them, so this reports the inspected sample and never a site-wide total.
// The Indexing API is never used (Google allows it only for jobs and livestreams).
//
// PRIVATE DATA. Writes:
//   gsc.json          full data: private, never commit to a public repository
//   gsc-private.md    readable report of the same: private
//   gsc-public.json   only which parts ran and whether they worked: safe to publish
// Each part fails on its own; the exit code is always 0 so monitoring can
// never stop a site rebuild.
import { createSign } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";

const arg = (k, d) => {
  const i = process.argv.indexOf(`--${k}`);
  return i > 0 ? process.argv[i + 1] : d;
};
const OUT = resolve(arg("out", "seo-out"));
const SITE = arg("site", "https://onetruedose.com");
const API = arg("api", "https://api.onetruedose.com");
const INSPECT = Number(arg("inspect", process.env.GSC_INSPECT_PER_RUN ?? 500));
const CHANGED = arg("changed");
// Overridable for tests only.
const GSC_BASE = process.env.GSC_API_BASE ?? "https://searchconsole.googleapis.com";
const TOKEN_URL = process.env.GSC_TOKEN_URL ?? "https://oauth2.googleapis.com/token";
mkdirSync(OUT, { recursive: true });

const env = process.env;
let creds = null;
if (env.GOOGLE_SEARCH_CONSOLE_CLIENT_EMAIL && env.GOOGLE_SEARCH_CONSOLE_PRIVATE_KEY)
  creds = { client_email: env.GOOGLE_SEARCH_CONSOLE_CLIENT_EMAIL, private_key: env.GOOGLE_SEARCH_CONSOLE_PRIVATE_KEY.replace(/\\n/g, "\n") };
else if (env.GSC_SERVICE_ACCOUNT_JSON) creds = JSON.parse(env.GSC_SERVICE_ACCOUNT_JSON);
const PROPERTY = env.GOOGLE_SEARCH_CONSOLE_PROPERTY || env.GSC_PROPERTY || "sc-domain:onetruedose.com";

const pub = { generatedAt: new Date().toISOString(), connected: false, parts: {} };
const savePublic = () => writeFileSync(join(OUT, "gsc-public.json"), JSON.stringify(pub, null, 1));
if (!creds) {
  pub.reason = "credentials not configured";
  savePublic();
  writeFileSync(join(OUT, "gsc.json"), JSON.stringify({ connected: false, reason: pub.reason }));
  console.log("Search Console: not connected (GOOGLE_SEARCH_CONSOLE_CLIENT_EMAIL / _PRIVATE_KEY not set)");
  process.exit(0);
}

const b64 = (x) => Buffer.from(typeof x === "string" ? x : JSON.stringify(x)).toString("base64url");
async function token() {
  const now = Math.floor(Date.now() / 1000);
  const unsigned = `${b64({ alg: "RS256", typ: "JWT" })}.${b64({ iss: creds.client_email, scope: "https://www.googleapis.com/auth/webmasters.readonly", aud: TOKEN_URL, iat: now, exp: now + 3600 })}`;
  const sig = createSign("RSA-SHA256").update(unsigned).sign(creds.private_key, "base64url");
  const r = await fetch(TOKEN_URL, { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion: `${unsigned}.${sig}` }) });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`token: ${d.error_description ?? d.error?.message ?? (typeof d.error === "string" ? d.error : r.status)}`);
  return d.access_token;
}

const data = { connected: true, property: PROPERTY, generatedAt: pub.generatedAt };
const part = async (name, fn) => {
  try {
    data[name] = await fn();
    pub.parts[name] = "ok";
  } catch (e) {
    pub.parts[name] = "failed";
    data[`${name}Error`] = e.message;
    console.log(`Search Console ${name}: failed (${e.message.slice(0, 200)})`);
  }
};

let auth;
try {
  auth = { authorization: `Bearer ${await token()}` };
  pub.connected = true;
} catch (e) {
  pub.reason = "sign-in failed";
  savePublic();
  writeFileSync(join(OUT, "gsc.json"), JSON.stringify({ connected: false, reason: e.message }));
  console.log(`Search Console: sign-in failed (${e.message})`);
  process.exit(0);
}
const enc = encodeURIComponent(PROPERTY);
async function call(path, body, base = `${GSC_BASE}/webmasters/v3/sites/${enc}`) {
  for (let attempt = 1; ; attempt++) {
    const r = await fetch(base + path, body ? { method: "POST", headers: { ...auth, "content-type": "application/json" }, body: JSON.stringify(body) } : { headers: auth });
    const d = await r.json().catch(() => ({}));
    if (r.ok) return d;
    if ((r.status === 429 || r.status >= 500) && attempt < 4) { await new Promise((ok) => setTimeout(ok, 3000 * attempt)); continue; }
    throw new Error(`${path}: ${d.error?.message ?? r.status}`);
  }
}

// ---------------------------------------------------------------- search analytics

const day = (n) => new Date(Date.now() - n * 864e5).toISOString().slice(0, 10);
const END = day(3); // the API's data lags 2–3 days
const query = async (dimensions, startDate, endDate, rowLimit = 5000) => {
  const rows = [];
  for (let startRow = 0; ; startRow += rowLimit) {
    const d = await call("/searchAnalytics/query", { startDate, endDate, dimensions, rowLimit, startRow, dataState: "final" });
    rows.push(...(d.rows ?? []));
    if (!d.rows || d.rows.length < rowLimit || rows.length >= 25000) return rows;
  }
};
const sum = (rows) => {
  const s = rows.reduce((a, r) => ({ clicks: a.clicks + r.clicks, impressions: a.impressions + r.impressions, pos: a.pos + r.position * r.impressions }), { clicks: 0, impressions: 0, pos: 0 });
  return { clicks: s.clicks, impressions: s.impressions, ctr: s.impressions ? s.clicks / s.impressions : 0, position: s.impressions ? s.pos / s.impressions : null };
};
const group = (url) => {
  const p = url.replace(/^https?:\/\/[^/]+/, "") || "/";
  if (p === "/") return "home";
  if (/^\/products\/(?!page\/)[^/]+$/.test(p)) return "product";
  if (p.startsWith("/category/")) return "category";
  if (p.startsWith("/manufacturer")) return "manufacturer";
  if (p.startsWith("/products")) return "listing";
  return "info";
};
const brand = /one\s*true\s*dose|onetruedose|1truedose/i;

await part("trends", async () => {
  const daily = (await query(["date"], day(93), END)).map((r) => ({ date: r.keys[0], clicks: r.clicks, impressions: r.impressions, ctr: r.ctr, position: r.position }));
  const window = (from, to) => sum(daily.filter((d) => d.date > day(from) && d.date <= day(to)).map((d) => ({ ...d })));
  return {
    daily,
    last7: window(10, 3), prev7: window(17, 10),
    last28: window(31, 3), prev28: window(59, 31),
    last90: sum(daily),
  };
});

let pagesNow = [], pagesBefore = [];
await part("pages", async () => {
  [pagesNow, pagesBefore] = await Promise.all([query(["page"], day(30), END), query(["page"], day(58), day(31))]);
  const before = new Map(pagesBefore.map((r) => [r.keys[0], r]));
  const rows = pagesNow.map((r) => ({ page: r.keys[0], group: group(r.keys[0]), clicks: r.clicks, impressions: r.impressions, ctr: r.ctr, position: r.position,
    clicksBefore: before.get(r.keys[0])?.clicks ?? 0, impressionsBefore: before.get(r.keys[0])?.impressions ?? 0 }));
  const byGroup = {};
  for (const g of ["home", "product", "category", "manufacturer", "listing", "info"]) {
    const rs = rows.filter((r) => r.group === g);
    byGroup[g] = { pages: rs.length, ...sum(rs.map((r) => ({ clicks: r.clicks, impressions: r.impressions, position: r.position }))),
      top: [...rs].sort((a, b) => b.clicks - a.clicks || b.impressions - a.impressions).slice(0, 15) };
  }
  return {
    period: { start: day(30), end: END }, previous: { start: day(58), end: day(31) },
    byGroup,
    productsWithImpressions: rows.filter((r) => r.group === "product").length,
    productsWithClicks: rows.filter((r) => r.group === "product" && r.clicks > 0).length,
    lowCtr: rows.filter((r) => r.impressions >= 100 && r.ctr < 0.01).sort((a, b) => b.impressions - a.impressions).slice(0, 30),
    nearFirstPage: rows.filter((r) => r.position > 10 && r.position <= 20 && r.impressions >= 50).sort((a, b) => b.impressions - a.impressions).slice(0, 30),
    declining: rows.filter((r) => r.impressionsBefore >= 50 && r.impressions < r.impressionsBefore * 0.6).sort((a, b) => b.impressionsBefore - b.impressions - (a.impressionsBefore - a.impressions)).slice(0, 30),
    gaining: rows.filter((r) => r.impressions >= 50 && r.impressions > Math.max(r.impressionsBefore, 1) * 1.5).sort((a, b) => b.impressions - b.impressionsBefore - (a.impressions - a.impressionsBefore)).slice(0, 30),
    lowVisibilityCategories: rows.filter((r) => ["category", "manufacturer"].includes(r.group) && r.impressions < 20).map((r) => r.page),
  };
});

await part("queries", async () => {
  const rows = await query(["query"], day(30), END, 1000);
  const branded = rows.filter((r) => brand.test(r.keys[0])), other = rows.filter((r) => !brand.test(r.keys[0]));
  return { branded: sum(branded), nonBranded: sum(other),
    top: rows.slice(0, 50).map((r) => ({ query: r.keys[0], clicks: r.clicks, impressions: r.impressions, ctr: r.ctr, position: r.position })),
    note: "Google withholds rare (anonymised) queries, so query totals are below page totals." };
});

await part("devices", async () => (await query(["device"], day(30), END)).map((r) => ({ device: r.keys[0], clicks: r.clicks, impressions: r.impressions, ctr: r.ctr, position: r.position })));
await part("countries", async () => (await query(["country"], day(30), END, 50)).slice(0, 15).map((r) => ({ country: r.keys[0], clicks: r.clicks, impressions: r.impressions, ctr: r.ctr, position: r.position })));

// ---------------------------------------------------------------- sitemaps

await part("sitemaps", async () => {
  const d = await call("/sitemaps");
  const list = (d.sitemap ?? []).map((s) => ({ path: s.path, lastSubmitted: s.lastSubmitted, lastDownloaded: s.lastDownloaded, isPending: s.isPending, errors: Number(s.errors ?? 0), warnings: Number(s.warnings ?? 0),
    submitted: (s.contents ?? []).reduce((n, c) => n + Number(c.submitted ?? 0), 0) }));
  return { list, mainSubmitted: list.some((s) => s.path === `${SITE}/sitemap.xml`) };
});

// ---------------------------------------------------------------- URL inspection (sample)

await part("inspection", async () => {
  const cat = await (await fetch(`${API}/api/v1/seo/urls`)).json().then((b) => b.data ?? b);
  const products = cat.products.filter((p) => p.status === "index").map((p) => `${SITE}/products/${p.slug}`).sort();
  const fixed = [`${SITE}/`, `${SITE}/products`, ...cat.categories.map((c) => `${SITE}/category/${c.slug}`)];
  let fresh = [];
  if (CHANGED && existsSync(CHANGED)) fresh = (JSON.parse(readFileSync(CHANGED, "utf8")).changes?.sitemapAdded ?? []);
  // Rotate through every product, a slice a night, with no stored state.
  const slices = Math.max(1, Math.ceil(products.length / INSPECT));
  const slice = Math.floor(Date.now() / 864e5) % slices;
  const rotating = products.slice(slice * INSPECT, (slice + 1) * INSPECT);
  const urls = [...new Set([...fresh, ...fixed, ...rotating])].slice(0, Math.min(1900, INSPECT + fresh.length + fixed.length));
  const results = [];
  for (let i = 0; i < urls.length; i += 5) {
    const batch = await Promise.all(urls.slice(i, i + 5).map(async (u) => {
      try {
        const d = await call("", { inspectionUrl: u, siteUrl: PROPERTY }, `${GSC_BASE}/v1/urlInspection/index:inspect`);
        const r = d.inspectionResult?.indexStatusResult ?? {};
        return { url: u, verdict: r.verdict, coverage: r.coverageState, robots: r.robotsTxtState, indexing: r.indexingState, lastCrawl: r.lastCrawlTime,
          googleCanonical: r.googleCanonical, userCanonical: r.userCanonical, fetch: r.pageFetchState };
      } catch (e) {
        return { url: u, error: e.message };
      }
    }));
    results.push(...batch);
    await new Promise((ok) => setTimeout(ok, 600)); // stay well under 600 requests a minute
  }
  const ok = results.filter((r) => !r.error);
  const count = (f) => ok.filter(f).length;
  const coverage = {};
  for (const r of ok) coverage[r.coverage ?? "unknown"] = (coverage[r.coverage ?? "unknown"] ?? 0) + 1;
  return {
    inspected: results.length, failed: results.length - ok.length, slice: `${slice + 1} of ${slices}`,
    indexed: count((r) => r.verdict === "PASS"), notIndexed: count((r) => r.verdict && r.verdict !== "PASS"), coverage,
    canonicalMismatch: ok.filter((r) => r.googleCanonical && r.userCanonical && r.googleCanonical !== r.userCanonical).map((r) => ({ url: r.url, google: r.googleCanonical })),
    newUrls: results.filter((r) => fresh.includes(r.url)),
    notIndexedUrls: ok.filter((r) => r.verdict && r.verdict !== "PASS").slice(0, 200).map((r) => ({ url: r.url, coverage: r.coverage, lastCrawl: r.lastCrawl })),
    note: "A sample, inspected one URL at a time. Site-wide indexing totals are only in the Search Console UI (Indexing → Pages).",
  };
});

// ---------------------------------------------------------------- output

writeFileSync(join(OUT, "gsc.json"), JSON.stringify(data, null, 1));
savePublic();

const n = (x) => (x == null ? "–" : Number(x).toLocaleString("en-IN"));
const pct = (x) => (x == null ? "–" : `${(x * 100).toFixed(1)}%`);
const pos = (x) => (x == null ? "–" : x.toFixed(1));
const line = (label, s) => `| ${label} | ${n(s?.clicks)} | ${n(s?.impressions)} | ${pct(s?.ctr)} | ${pos(s?.position)} |`;
const md = [`# Search Console report (PRIVATE: do not publish)`, ``, `Property ${PROPERTY}. Generated ${pub.generatedAt}. All numbers are Google's own; data lags 2–3 days.`, ``];
if (data.trends) md.push(`## Trends`, ``, `| Period | Clicks | Impressions | CTR | Avg. position |`, `|---|---|---|---|---|`,
  line("Last 7 days", data.trends.last7), line("7 days before", data.trends.prev7), line("Last 28 days", data.trends.last28), line("28 days before", data.trends.prev28), line("Last 90 days", data.trends.last90), ``);
if (data.pages) {
  md.push(`## By page type (last 28 days)`, ``, `| Type | Pages with impressions | Clicks | Impressions | CTR | Avg. position |`, `|---|---|---|---|---|---|`);
  for (const [g, s] of Object.entries(data.pages.byGroup)) md.push(`| ${g} | ${n(s.pages)} | ${n(s.clicks)} | ${n(s.impressions)} | ${pct(s.ctr)} | ${pos(s.position)} |`);
  md.push(``, `Products with impressions: ${n(data.pages.productsWithImpressions)}; with clicks: ${n(data.pages.productsWithClicks)}.`, ``);
  const list = (title, rows, f) => rows.length && md.push(`### ${title}`, ``, ...rows.slice(0, 15).map(f), ``);
  list("Top products", data.pages.byGroup.product.top, (r) => `- ${r.page}: ${n(r.clicks)} clicks, ${n(r.impressions)} impressions, position ${pos(r.position)}`);
  list("Impressions but CTR under 1%", data.pages.lowCtr, (r) => `- ${r.page}: ${n(r.impressions)} impressions, CTR ${pct(r.ctr)}, position ${pos(r.position)}`);
  list("Near the first page (positions 11–20)", data.pages.nearFirstPage, (r) => `- ${r.page}: position ${pos(r.position)}, ${n(r.impressions)} impressions`);
  list("Declining (impressions down 40% or more)", data.pages.declining, (r) => `- ${r.page}: ${n(r.impressionsBefore)} → ${n(r.impressions)} impressions`);
  list("Gaining", data.pages.gaining, (r) => `- ${r.page}: ${n(r.impressionsBefore)} → ${n(r.impressions)} impressions`);
}
if (data.queries) md.push(`## Queries (last 28 days)`, ``, `Branded: ${n(data.queries.branded.clicks)} clicks, ${n(data.queries.branded.impressions)} impressions. Other: ${n(data.queries.nonBranded.clicks)} clicks, ${n(data.queries.nonBranded.impressions)} impressions. ${data.queries.note}`, ``,
  ...data.queries.top.slice(0, 25).map((q) => `- "${q.query}": ${n(q.clicks)} clicks, ${n(q.impressions)} impressions, position ${pos(q.position)}`), ``);
if (data.devices) md.push(`## Devices`, ``, ...data.devices.map((d) => `- ${d.device}: ${n(d.clicks)} clicks, ${n(d.impressions)} impressions, CTR ${pct(d.ctr)}`), ``);
if (data.countries) md.push(`## Countries`, ``, ...data.countries.map((d) => `- ${d.country}: ${n(d.clicks)} clicks, ${n(d.impressions)} impressions`), ``);
if (data.sitemaps) md.push(`## Sitemaps`, ``, `Main sitemap submitted: ${data.sitemaps.mainSubmitted ? "yes" : "NO (submit https://onetruedose.com/sitemap.xml)"}`, ``,
  ...data.sitemaps.list.map((s) => `- ${s.path}: last read ${s.lastDownloaded ?? "never"}, ${s.errors} errors, ${s.warnings} warnings, ${n(s.submitted)} URLs`), ``);
if (data.inspection) {
  const i = data.inspection;
  md.push(`## URL inspection sample`, ``, `${n(i.inspected)} URLs inspected (rotation ${i.slice}, ${i.failed} failed): ${n(i.indexed)} indexed, ${n(i.notIndexed)} not indexed. ${i.note}`, ``,
    ...Object.entries(i.coverage).map(([k, v]) => `- ${k}: ${n(v)}`), ``);
  if (i.canonicalMismatch.length) md.push(`Google chose a different canonical for: ${i.canonicalMismatch.slice(0, 20).map((r) => `${r.url} → ${r.google}`).join("; ")}`, ``);
}
const failed = Object.entries(pub.parts).filter(([, v]) => v !== "ok").map(([k]) => k);
if (failed.length) md.push(`## Parts that failed`, ``, ...failed.map((k) => `- ${k}: ${data[`${k}Error`]}`), ``);
writeFileSync(join(OUT, "gsc-private.md"), md.join("\n"));
console.log(`Search Console: connected; parts ${Object.entries(pub.parts).map(([k, v]) => `${k} ${v}`).join(", ")}`);

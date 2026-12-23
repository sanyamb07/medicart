#!/usr/bin/env node
// Technical SEO monitor for the LIVE site, run every night (after a publish,
// or on its own when nothing changed) and by hand:
//
//   node infra/seo/live-check.mjs --out seo-out [--expect-commit SHA] [--changed seo-out/audit.json]
//
// Asks the way Googlebot does (its user agent) and checks: status codes,
// redirect chains and loops, X-Robots-Tag and meta robots, canonical and H1
// on key pages, a sample of product pages (every changed product plus a
// random sample), robots.txt, every sitemap file, a sample of sitemap URLs,
// links from the home page, real 404s, private pages kept out of search,
// response times, and that the live build is the expected commit.
// Writes live.json. Exit code 1 when a P1 problem is found.
import { readFileSync, writeFileSync, mkdirSync, existsSync } from "node:fs";
import { join, resolve } from "node:path";

const arg = (k, d) => {
  const i = process.argv.indexOf(`--${k}`);
  return i > 0 ? process.argv[i + 1] : d;
};
const OUT = resolve(arg("out", "seo-out"));
const SITE = arg("site", "https://onetruedose.com");
const API = arg("api", "https://api.onetruedose.com");
const EXPECT = arg("expect-commit");
const CHANGED = arg("changed");
const SAMPLE = Number(arg("sample", 25));
const SLOW_MS = Number(arg("slow-ms", 2500));
mkdirSync(OUT, { recursive: true });

const GOOGLEBOT = "Mozilla/5.0 (Linux; Android 6.0.1; Nexus 5X Build/MMB29P) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)";
const problems = [];
const flag = (priority, check, detail) => problems.push({ priority, check, detail });
const checked = new Map();

/** One request, no redirect following; returns status, headers, body (GET) and time. */
async function hit(url, { method = "GET", ua = GOOGLEBOT } = {}) {
  const t = Date.now();
  for (let attempt = 1; ; attempt++) {
    try {
      const r = await fetch(url, { method, redirect: "manual", headers: { "user-agent": ua, "accept-encoding": "gzip, br" }, signal: AbortSignal.timeout(30000) });
      const body = method === "GET" ? await r.text() : "";
      return { status: r.status, location: r.headers.get("location"), robotsHeader: r.headers.get("x-robots-tag") ?? "", type: r.headers.get("content-type") ?? "", body, ms: Date.now() - t };
    } catch (e) {
      if (attempt === 3) return { status: 0, error: e.message, body: "", ms: Date.now() - t };
      await new Promise((ok) => setTimeout(ok, 2000 * attempt));
    }
  }
}

/** Follow redirects by hand: flags chains (more than one hop) and loops. */
async function follow(url) {
  const seen = [url];
  let r = await hit(url);
  while (r.status >= 300 && r.status < 400 && r.location) {
    const next = new URL(r.location, seen.at(-1)).href;
    if (seen.includes(next)) { flag(1, "Redirect loop", seen.concat(next).join(" → ")); return { ...r, hops: seen.length }; }
    seen.push(next);
    if (seen.length > 6) { flag(1, "Redirect chain too long", seen.join(" → ")); break; }
    r = await hit(next);
  }
  if (seen.length > 2) flag(3, "Redirect chain (more than one hop)", seen.join(" → "));
  return { ...r, finalUrl: seen.at(-1), hops: seen.length - 1 };
}

const meta = (html, k) => new RegExp(`<meta (?:name|property)="${k}" content="([^"]*)"`).exec(html)?.[1] ?? "";
const canonical = (html) => /<link rel="canonical" href="([^"]*)"/.exec(html)?.[1] ?? "";
const h1s = (html) => [...html.matchAll(/<h1[^>]*>/g)].length;

/** A public page that should be indexable. */
async function page(path, { indexable = true } = {}) {
  const url = SITE + path;
  const r = await hit(url);
  checked.set(path, { status: r.status, ms: r.ms });
  if (r.status === 0) return flag(1, "Page unreachable", `${path}: ${r.error}`);
  if (r.status >= 500) return flag(1, "Server error (5xx)", `${path}: ${r.status}`);
  if (r.status >= 300 && r.status < 400) return flag(2, "Public page redirects", `${path} → ${r.location}`);
  if (r.status !== 200) return flag(1, "Public page not 200", `${path}: ${r.status}`);
  if (r.ms > SLOW_MS) flag(3, `Slow response (over ${SLOW_MS} ms)`, `${path}: ${r.ms} ms`);
  if (!/<meta name="viewport" content="[^"]*width=device-width/.test(r.body)) flag(2, "No mobile viewport", path);
  if (!indexable) return r;
  if (/noindex/i.test(r.robotsHeader)) flag(1, "Accidental noindex (X-Robots-Tag)", path);
  if (/noindex/i.test(meta(r.body, "robots"))) flag(1, "Accidental noindex (meta robots)", path);
  const c = canonical(r.body);
  if (!c) flag(1, "No canonical", path);
  else if (!c.startsWith(`${SITE}/`)) flag(1, "Canonical off-site", `${path} → ${c}`);
  if (h1s(r.body) !== 1) flag(2, "Not exactly one H1", `${path} (${h1s(r.body)})`);
  if (!/<title>[^<]+<\/title>/.test(r.body)) flag(2, "No title", path);
  if (!meta(r.body, "description")) flag(2, "No meta description", path);
  return r;
}

// ---------------------------------------------------------------- build version

const stamp = await hit(`${SITE}/build-commit.txt?cb=${Date.now()}`);
const liveCommit = stamp.status === 200 ? stamp.body.trim() : "";
if (!/^[0-9a-f]{40}$/.test(liveCommit)) flag(1, "Live build has no commit stamp", liveCommit || `HTTP ${stamp.status}`);
else if (EXPECT && liveCommit !== EXPECT) flag(1, "Live build is not the expected commit", `live ${liveCommit}, expected ${EXPECT}`);

// ---------------------------------------------------------------- catalogue and key pages

const cat = await (await fetch(`${API}/api/v1/seo/urls?_l=${Date.now()}`)).json().then((b) => b.data ?? b).catch(() => null);
if (!cat) flag(1, "API seo/urls unreachable", API);
const home = await page("/");
for (const p of ["/products", "/categories", "/about", "/enquiry"]) await page(p);
if (cat?.categories?.length) await page(`/category/${cat.categories[0].slug}`);
if (cat?.manufacturers?.length) await page(`/manufacturer/${cat.manufacturers[0].slug}`);
await page("/ai", { indexable: false });

// Products: everything that changed in this build, plus a random sample.
const indexableSlugs = (cat?.products ?? []).filter((p) => p.status === "index").map((p) => p.slug);
let changed = [];
if (CHANGED && existsSync(CHANGED)) {
  const ch = JSON.parse(readFileSync(CHANGED, "utf8")).changes;
  changed = (ch?.productsChanged ?? []).filter((u) => !(ch.removed ?? []).includes(u)).map((u) => u.slice(10));
}
const sample = [...indexableSlugs].sort(() => Math.random() - 0.5).slice(0, SAMPLE);
const productSet = [...new Set([...changed.slice(0, 200), ...sample])];
const status = new Map((cat?.products ?? []).map((p) => [p.slug, p.status]));
for (const slug of productSet) await page(`/products/${slug}`, { indexable: status.get(slug) === "index" });

// ---------------------------------------------------------------- errors, private pages, redirects

const missing = await hit(`${SITE}/no-such-page-${Date.now()}`);
if (missing.status !== 404) flag(1, "Unknown pages don't answer 404", `HTTP ${missing.status}`);
if (!/noindex/i.test(meta(missing.body, "robots")) && !/noindex/i.test(missing.robotsHeader)) flag(2, "404 page is not noindex", "");
const admin = await hit(`${SITE}/admin`);
if (admin.status === 200 && !/noindex/i.test(meta(admin.body, "robots"))) flag(1, "Private page indexable", "/admin");
const http = await follow(SITE.replace("https://", "http://") + "/");
if (http.finalUrl !== `${SITE}/`) flag(2, "http:// doesn't end at the https home page", `${http.finalUrl ?? ""} (HTTP ${http.status})`);
const www = await follow(SITE.replace("https://", "https://www.") + "/");
if (www.status && www.finalUrl && www.finalUrl !== `${SITE}/` && www.status === 200) flag(2, "www serves a duplicate of the site", www.finalUrl);

// ---------------------------------------------------------------- robots.txt

const robots = await hit(`${SITE}/robots.txt`);
if (robots.status !== 200) flag(1, "robots.txt not 200", `HTTP ${robots.status}`);
else {
  if (!robots.body.includes(`Sitemap: ${SITE}/sitemap.xml`)) flag(1, "robots.txt lacks the sitemap", "");
  const dis = [...robots.body.matchAll(/^Disallow:\s*(\S+)/gim)].map((m) => m[1]);
  for (const path of ["/", "/products/x", "/category/x", "/manufacturer/x", "/about", "/enquiry"])
    if (dis.some((d) => d !== "" && path.startsWith(d) && !d.endsWith("?"))) flag(1, "robots.txt blocks a public page", `${path} (Disallow ${dis.find((d) => path.startsWith(d))})`);
}

// ---------------------------------------------------------------- sitemaps

const locs = (xml) => [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1].replace(/&amp;/g, "&"));
const sm = await hit(`${SITE}/sitemap.xml`);
let sitemapUrls = [];
if (sm.status !== 200 || !sm.body.includes("<sitemapindex")) flag(1, "Sitemap index broken", `HTTP ${sm.status}`);
else
  for (const u of locs(sm.body)) {
    const r = await hit(u);
    if (r.status !== 200 || !r.body.trimEnd().endsWith("</urlset>")) { flag(1, "Sitemap file broken", `${u}: HTTP ${r.status}`); continue; }
    sitemapUrls.push(...locs(r.body));
  }
if (new Set(sitemapUrls).size !== sitemapUrls.length) flag(1, "Sitemaps list a URL twice", "");
const fromSitemap = [...sitemapUrls].sort(() => Math.random() - 0.5).slice(0, 20);
for (const u of fromSitemap) {
  const r = await hit(u, { method: "HEAD" });
  if (r.status !== 200) flag(1, "Sitemap URL not 200", `${u}: ${r.status}`);
  else if (/noindex/i.test(r.robotsHeader)) flag(1, "Sitemap URL is noindex", u);
}

// ---------------------------------------------------------------- links from the home page

const homeLinks = [...new Set([...(home?.body ?? "").matchAll(/<a [^>]*?href="(\/[^"#?]*)"/g)].map((m) => m[1]))].filter((p) => !checked.has(p)).slice(0, 60);
for (const p of homeLinks) {
  const r = await hit(SITE + p, { method: "HEAD" });
  if (r.status >= 400 || r.status === 0) flag(r.status >= 500 ? 1 : 2, "Broken link on the home page", `${p}: ${r.status}`);
}

// ---------------------------------------------------------------- output

const times = [...checked.values()].map((x) => x.ms).sort((a, b) => a - b);
const result = {
  generatedAt: new Date().toISOString(),
  site: SITE,
  liveCommit,
  pagesChecked: checked.size + homeLinks.length + fromSitemap.length,
  productsChecked: productSet.length,
  changedProductsChecked: Math.min(changed.length, 200),
  sitemapUrls: sitemapUrls.length,
  responseMs: times.length ? { median: times[times.length >> 1], p90: times[Math.floor(times.length * 0.9)], max: times.at(-1) } : null,
  p1: problems.filter((p) => p.priority === 1).length,
  problems,
};
writeFileSync(join(OUT, "live.json"), JSON.stringify(result, null, 1));
console.log(`Live check: ${result.pagesChecked} URLs (${result.productsChecked} products), ${result.sitemapUrls} sitemap URLs, live commit ${liveCommit.slice(0, 7) || "?"}, median ${result.responseMs?.median} ms`);
for (const p of problems) console.log(`  P${p.priority} ${p.check}: ${p.detail}`);
process.exit(result.p1 ? 1 : 0);

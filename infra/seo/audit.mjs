#!/usr/bin/env node
// SEO quality engine for a built site (apps/web/dist), run by the nightly
// workflow BEFORE anything is published, and by hand after any build:
//
//   node infra/seo/audit.mjs --dist apps/web/dist --out seo-out [--prev prev-state.json]
//
// Needs no database: the catalogue's facts come from the public API's
// /api/v1/seo/urls (which pages exist, which are indexable, their canonical
// and last change), everything else from the HTML itself.
//
// Every finding has a priority:
//   P1  indexing or canonical errors, broken sitemaps, partial output.
//       Any P1 makes the exit code 1 and the workflow publishes nothing.
//   P2  missing or duplicate titles and descriptions, missing H1.
//   P3  product content: manufacturer, photo, composition, thin pages.
//   P4  internal linking and other enhancements.
// P2–P4 are reported and tracked, never block, and are never "fixed" by
// inventing data: titles and descriptions are generated from catalogue data
// at build time, so a P3 data gap closes only when the catalogue is filled in.
//
// Writes to --out: audit.json (findings and counts) and state.json (per-URL
// hashes of the catalogue entry and of the generated SEO, for change
// detection against --prev on the next run).
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";

const arg = (k, d) => {
  const i = process.argv.indexOf(`--${k}`);
  return i > 0 ? process.argv[i + 1] : d;
};
const DIST = resolve(arg("dist", "apps/web/dist"));
const OUT = resolve(arg("out", "seo-out"));
const PREV = arg("prev");
const API = arg("api", process.env.API_URL ?? "https://api.onetruedose.com");
const THIN_WORDS = Number(arg("thin-words", 150));
mkdirSync(OUT, { recursive: true });

const sha = (s) => createHash("sha256").update(s).digest("hex").slice(0, 16);
const unesc = (s) => s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#x27;/g, "'").replace(/&#39;/g, "'").replace(/&amp;/g, "&");
const squash = (s) => (s ?? "").toLowerCase().replace(/[^a-z0-9]/g, "");
// Titles write dosage forms out (apps/web/src/lib/seoText.ts, searchName).
const LONG = { tab: "tablet", tabs: "tablet", tablets: "tablet", cap: "capsule", caps: "capsule", capsules: "capsule", inj: "injection", oint: "ointment", syp: "syrup", syr: "syrup", susp: "suspension" };
const spelled = (s) => squash((s ?? "").toLowerCase().replace(/\b[a-z]+(?![a-z])/g, (w) => LONG[w] ?? w));

// ---------------------------------------------------------------- findings

const RULES = {
  // P1: block publishing
  "page-missing": [1, "Indexable catalogue product has no page"],
  "unlisted-page": [1, "Page built for a product the catalogue doesn't list"],
  "canonical": [1, "Missing, multiple or off-site canonical URL"],
  "canonical-target": [1, "Canonical URL points at a page that doesn't exist"],
  "robots-mismatch": [1, "Indexability differs from the catalogue (index/noindex or canonical)"],
  "noindex-public": [1, "Public non-product page is noindex"],
  "ld-invalid": [1, "Structured data is not valid JSON"],
  "ld-product": [1, "Product page lacks Drug/Product structured data with name and URL"],
  "invented-fields": [1, "Structured data has ratings, reviews or codes we never publish"],
  "rx-offer": [1, "Prescription medicine shows a price or offer"],
  "template-leftover": [1, "Template leftovers (undefined, null, NaN) in title or description"],
  "sitemap": [1, "Sitemap invalid, duplicated, or listing a non-canonical, noindex or missing page"],
  "sitemap-missing-url": [1, "Indexable page missing from the sitemaps"],
  "robots-txt": [1, "robots.txt blocks public pages or lacks the sitemap"],
  "headers-noindex": [1, "_headers sends X-Robots-Tag: noindex for the whole site"],
  "private-shell": [1, "404 or app shell page is indexable"],
  "build-stamp": [1, "build-commit.txt missing or built from uncommitted changes"],
  "page-count-drop": [1, "Far fewer pages than the last published build (partial output?)"],
  "hreflang": [1, "Invalid, duplicated, broken or one-way hreflang alternate"],
  "claims": [1, "Unverified approval, licence, shipping or import claim (docs/INTERNATIONAL_ADVERTISING_COMPLIANCE.md)"],
  "broken-link": [1, "Link to a product, category or manufacturer page that doesn't exist"],
  // P2
  "title": [2, "Missing or multiple <title>"],
  "title-duplicate": [2, "Title shared by several indexable pages"],
  "title-length": [2, "Title longer than 70 characters"],
  "description": [2, "Missing or multiple meta description"],
  "description-duplicate": [2, "Description shared by several indexable pages"],
  "description-length": [2, "Description longer than 160 characters"],
  "h1": [2, "Missing or multiple H1"],
  "og": [2, "Open Graph / Twitter tags missing"],
  "link-unknown": [2, "Internal link to a path that is neither a built page, a file nor an app route"],
  "duplicate-content": [2, "Indexable pages with the same visible text"],
  // P3
  "manufacturer": [3, "Indexable product without manufacturer (catalogue data)"],
  "strength": [3, "Indexable product without strength (catalogue data)"],
  "photo": [3, "Indexable product without a real photo (catalogue data)"],
  "composition": [3, "Indexable product without composition (catalogue data)"],
  "thin": [3, `Thin product page (under ${THIN_WORDS} words of text)`],
  "img-alt": [3, "Image without alt text or size"],
  "h1-name": [3, "Product H1 or title doesn't start with the product name"],
  // P4
  "orphan": [4, "Indexable product not linked from any other page"],
  "depth": [4, "Indexable product more than 4 clicks from the home page"],
  "breadcrumbs": [4, "Page without BreadcrumbList"],
  "category-empty": [4, "Category or manufacturer page lists no products"],
};
const findings = new Map(Object.keys(RULES).map((k) => [k, []]));
const flag = (rule, detail) => findings.get(rule).push(detail);

// ---------------------------------------------------------------- catalogue (public API)

const res = await fetch(`${API}/api/v1/seo/urls?_a=${Date.now()}`);
if (!res.ok) throw new Error(`${API}/api/v1/seo/urls answered ${res.status}`);
const body = await res.json();
const cat = body.data ?? body;
const site = cat.siteUrl;
const catProducts = new Map(cat.products.map((p) => [p.slug, p]));

// ---------------------------------------------------------------- pages

const files = readdirSync(DIST, { recursive: true }).map(String).filter((f) => f.endsWith(".html") && !["404.html", "app-shell.html"].includes(f));
const pages = new Map();
for (const f of files) {
  const path = f === "index.html" ? "/" : `/${f.slice(0, -5)}`;
  const src = readFileSync(join(DIST, f), "utf8");
  const head = src.slice(0, src.indexOf("</head>"));
  const bodyHtml = src.slice(src.indexOf("<body"));
  const main = bodyHtml.slice(0, bodyHtml.indexOf('id="page-data"') > 0 ? bodyHtml.indexOf('id="page-data"') : undefined);
  const meta = (k) => [...head.matchAll(new RegExp(`<meta (?:name|property)="${k}" content="([^"]*)"`, "g"))].map((m) => unesc(m[1]));
  let ld = [];
  const ldSrc = /<script type="application\/ld\+json"[^>]*>(.*?)<\/script>/s.exec(head)?.[1];
  if (ldSrc) {
    try {
      ld = [JSON.parse(ldSrc)].flat();
    } catch {
      flag("ld-invalid", path);
    }
  }
  // The page's own product record (the app's embedded query data).
  let product = null;
  const pd = /<script[^>]*id="page-data"[^>]*>(.*?)<\/script>/s.exec(bodyHtml)?.[1];
  if (pd && path.startsWith("/products/")) {
    try {
      for (const q of JSON.parse(pd).queries ?? []) {
        const x = q?.state?.data?.data?.product;
        if (x && `/products/${x.slug}` === path) product = x;
      }
    } catch {}
  }
  const text = unesc(main.replace(/<script.*?<\/script>/gs, " ").replace(/<style.*?<\/style>/gs, " ").replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim();
  pages.set(path, {
    titles: [...head.matchAll(/<title>(.*?)<\/title>/gs)].map((m) => unesc(m[1]).trim()),
    descriptions: meta("description"),
    robots: meta("robots")[0] ?? "",
    og: meta("og:title").length && meta("og:url").length && meta("og:description").length && meta("twitter:card").length,
    canonicals: [...head.matchAll(/<link rel="canonical" href="([^"]*)"/g)].map((m) => unesc(m[1])),
    alternates: [...head.matchAll(/<link rel="alternate" hreflang="([^"]*)" href="([^"]*)"/g)].map((m) => [m[1], unesc(m[2])]),
    h1: [...main.matchAll(/<h1[^>]*>(.*?)<\/h1>/gs)].map((m) => unesc(m[1].replace(/<[^>]+>/g, "")).trim()),
    links: [...new Set([...main.matchAll(/<a [^>]*?href="([^"]*)"/g)].map((m) => unesc(m[1])))],
    imgs: [...main.matchAll(/<img [^>]*>/g)].map((m) => m[0]),
    words: text ? text.split(" ").length : 0,
    text,
    ld,
    product,
  });
}
const indexable = (path, p) => !p.robots.includes("noindex") && p.canonicals[0] === (path === "/" ? `${site}/` : site + path);

// ---------------------------------------------------------------- per-page checks

const isProduct = (path) => /^\/products\/(?!page\/)[^/]+$/.test(path);
for (const [path, p] of pages) {
  if (p.titles.length !== 1 || !p.titles[0]) flag("title", path);
  else if (p.titles[0].length > 70 && indexable(path, p)) flag("title-length", `${path} (${p.titles[0].length})`);
  if (p.descriptions.length !== 1 || !p.descriptions[0]) flag("description", path);
  else if (p.descriptions[0].length > 160) flag("description-length", `${path} (${p.descriptions[0].length})`);
  if (p.canonicals.length !== 1 || !p.canonicals[0].startsWith(`${site}/`)) flag("canonical", path);
  else {
    const to = p.canonicals[0].slice(site.length) || "/";
    if (!pages.has(to)) flag("canonical-target", `${path} → ${to}`);
  }
  if (p.h1.length !== 1 || !p.h1[0]) flag("h1", `${path} (${p.h1.length})`);
  if (!p.og) flag("og", path);
  if (/\b(undefined|null|NaN)\b|%SITE_/.test(`${p.titles[0]} ${p.descriptions[0]}`)) flag("template-leftover", path);
  for (const img of p.imgs) if (!/ alt="/.test(img) || !/ width="\d+"/.test(img) || !/ height="\d+"/.test(img)) { flag("img-alt", path); break; }
  // The main product photo must describe the product (not empty alt).
  if (isProduct(path) && p.product?.images?.length && !p.imgs.some((i) => / alt="[^"]{3,}"/.test(i))) flag("img-alt", `${path} (main photo has no alt text)`);
  if (p.ld.some((x) => /"(aggregateRating|review|gtin\w*|mpn)"/.test(JSON.stringify(x)))) flag("invented-fields", path);
  if (path !== "/" && indexable(path, p) && !p.ld.some((x) => x["@type"] === "BreadcrumbList")) flag("breadcrumbs", path);
  if (!isProduct(path) && p.robots.includes("noindex") && !/\/page\/\d+$/.test(path) && !["/ai"].includes(path)) flag("noindex-public", path);
}

// ---------------------------------------------------------------- products against the catalogue

const productPaths = [...pages.keys()].filter(isProduct);
for (const [slug, c] of catProducts) {
  const path = `/products/${slug}`;
  const p = pages.get(path);
  if (!p) {
    if (c.status === "index") flag("page-missing", slug);
    continue;
  }
  const hidden = !["index", "duplicate"].includes(c.status);
  if (hidden !== p.robots.includes("noindex")) flag("robots-mismatch", `${slug}: catalogue ${c.status}, page robots "${p.robots}"`);
  if (p.canonicals[0] && p.canonicals[0] !== `${site}/products/${c.canonicalSlug}`) flag("robots-mismatch", `${slug}: canonical ${p.canonicals[0]}`);
  const drug = p.ld.find((x) => ["Drug", "Product"].includes(x["@type"]));
  if (!drug || !drug.name || !drug.url) flag("ld-product", slug);
  if (drug?.offers && drug.prescriptionStatus) flag("rx-offer", slug);
  if (drug?.prescriptionStatus && /₹|\$\s?\d|\bprice\b|\bbuy\b|% off|discount/i.test(`${p.titles[0]} ${p.descriptions[0]}`)) flag("rx-offer", slug);
  if (c.status !== "index") continue;
  if (!p.product?.manufacturer && !p.product?.manufacturerInfo) flag("manufacturer", slug);
  if (!p.product?.strength) flag("strength", slug);
  if (!drug?.image) flag("photo", slug);
  if (!c.genericName || !squash(p.text).includes(squash(c.genericName))) flag("composition", slug);
  if (p.words < THIN_WORDS) flag("thin", `${slug} (${p.words})`);
  const name = drug?.name ?? "";
  if (name && (squash(p.h1[0]) !== squash(name) || !spelled(p.titles[0]).startsWith(spelled(name)))) flag("h1-name", slug);
}
for (const path of productPaths) if (!catProducts.has(path.slice(10))) flag("unlisted-page", path);

// Duplicates among indexable pages
for (const [rule, get] of [["title-duplicate", (p) => p.titles[0]], ["description-duplicate", (p) => p.descriptions[0]]]) {
  const seen = new Map();
  for (const [path, p] of pages) if (indexable(path, p) && get(p)) seen.set(get(p), [...(seen.get(get(p)) ?? []), path]);
  for (const [v, paths] of seen) if (paths.length > 1) flag(rule, `${paths.slice(0, 4).join(", ")}${paths.length > 4 ? ` +${paths.length - 4}` : ""}: "${v.slice(0, 80)}"`);
}

// Category and manufacturer pages list products
for (const [path, p] of pages)
  if (/^\/(category|manufacturer)\/[^/]+$/.test(path) && !p.links.some((h) => isProduct(h.split(/[?#]/)[0]))) flag("category-empty", path);

// ---------------------------------------------------------------- links, depth

const inbound = new Map();
for (const [path, p] of pages)
  for (const href of p.links) {
    const to = href.split(/[?#]/)[0];
    if (to !== path && pages.has(to)) inbound.set(to, (inbound.get(to) ?? 0) + 1);
  }
const depth = new Map([["/", 0]]);
for (const queue = ["/"]; queue.length; ) {
  const at = queue.shift();
  for (const href of pages.get(at).links) {
    const to = href.split(/[?#]/)[0];
    if (!href.includes("?") && pages.has(to) && !depth.has(to)) depth.set(to, depth.get(at) + 1), queue.push(to);
  }
}
const indexableProducts = [...catProducts.values()].filter((c) => c.status === "index" && pages.has(`/products/${c.slug}`));
for (const c of indexableProducts) {
  const path = `/products/${c.slug}`;
  if (!inbound.has(path)) flag("orphan", c.slug);
  if ((depth.get(path) ?? Infinity) > 4) flag("depth", `${c.slug} (${depth.get(path) ?? "unreachable"})`);
}
const depths = indexableProducts.map((c) => depth.get(`/products/${c.slug}`) ?? Infinity).sort((a, b) => a - b);

// ---------------------------------------------------------------- hreflang

// Each alternate: a valid code, at most once per page, an existing indexable
// page on this site, and pointing back (Google ignores one-way pairs). The
// page lists itself. x-default is allowed to point anywhere valid.
const LANG = /^(x-default|[a-z]{2}(-[A-Z]{2})?)$/;
for (const [path, p] of pages) {
  if (!p.alternates.length || !indexable(path, p)) continue;
  const self = p.canonicals[0];
  const codes = p.alternates.map(([l]) => l);
  if (new Set(codes).size !== codes.length) flag("hreflang", `${path}: a language listed twice`);
  if (!p.alternates.some(([l, u]) => l !== "x-default" && u === self)) flag("hreflang", `${path}: does not list itself`);
  for (const [lang, url] of p.alternates) {
    if (!LANG.test(lang)) { flag("hreflang", `${path}: bad code "${lang}"`); continue; }
    if (!url.startsWith(`${site}/`)) { flag("hreflang", `${path}: ${lang} → off-site ${url}`); continue; }
    const to = url.slice(site.length) || "/";
    const q = pages.get(to);
    if (!q || !indexable(to, q)) { flag("hreflang", `${path}: ${lang} → ${to} missing or not indexable`); continue; }
    if (lang !== "x-default" && url !== self && !q.alternates.some(([, u]) => u === self)) flag("hreflang", `${path}: ${lang} → ${to} doesn't link back`);
  }
}

// ---------------------------------------------------------------- claims we can't back up

// What the business has not verified must never be said (compliance brief,
// section 3). Quoted FDA label text may mention "an FDA-approved test".
const CLAIMS = [
  ["shipping abroad", /\b(ships?|shipping|deliver(?:y|s|ed|ing)?)\s+(?:is\s+)?(?:available\s+)?(?:worldwide|internationally|globally|to\s+(?:the\s+)?(?:usa?|united states|uk|united kingdom|great britain|britain|england|australia))\b/i],
  ["regulator approval", /\b(?:fda|mhra|tga|cdsco)[\s-]*(?:approved|registered|certified|licensed)\b(?!\s+(?:test|device|assay|companion|diagnostic|labeling|labelling))/i],
  ["legal to import", /\b(?:legal(?:ly)?|lawful(?:ly)?)\s+(?:to\s+)?(?:import|buy|order|purchase|ship)\b/i],
  ["GMP certification", /\b(?:who[\s-]*)?gmp[\s-]*(?:certified|approved)\b/i],
  ["guaranteed delivery", /\bguaranteed?\s+(?:delivery|customs|clearance)\b/i],
  ["licensed abroad", /\blicensed\s+(?:pharmacy\s+)?in\s+(?:the\s+)?(?:usa?|united states|uk|united kingdom|australia)\b/i],
];
const RX_ONLY = /\b(?:no prescription (?:needed|required)|without (?:a |any )?prescription)\b/i;
for (const [path, p] of pages) {
  const said = `${p.titles[0] ?? ""} ${p.descriptions[0] ?? ""} ${p.text}`;
  for (const [what, re] of CLAIMS) {
    const m = re.exec(said);
    if (m) flag("claims", `${path}: ${what}: "…${said.slice(Math.max(0, m.index - 40), m.index + m[0].length + 20).trim()}…"`);
  }
  const drug = p.ld.find((x) => ["Drug", "Product"].includes(x["@type"]));
  if (drug?.prescriptionStatus && RX_ONLY.test(said)) flag("claims", `${path}: prescription medicine said to need no prescription`);
}

// ---------------------------------------------------------------- internal links

// Catalogue links must reach a built page (P1). Other paths must be a built
// page, a file in dist, or a route the app draws in the browser (P2).
const appRoutesFile = join(DIST, "..", "src", "App.tsx");
const appRoutes = existsSync(appRoutesFile)
  ? [...readFileSync(appRoutesFile, "utf8").matchAll(/path="([^"*]+)"/g)].map((m) => new RegExp(`^${m[1].replace(/:[^/]+/g, "[^/]+")}/?$`))
  : null;
const brokenSeen = new Set();
for (const [path, p] of pages)
  for (const href of p.links) {
    if (!href.startsWith("/") || href.startsWith("//")) continue;
    const to = href.split(/[?#]/)[0].replace(/(.)\/$/, "$1");
    if (pages.has(to) || brokenSeen.has(to)) continue;
    if (/^\/(products|category|manufacturer)\/[^/]+(\/page\/\d+)?$/.test(to)) { brokenSeen.add(to); flag("broken-link", `${path} → ${to}`); continue; }
    if (existsSync(join(DIST, to)) || /^\/files\//.test(to)) continue;
    if (appRoutes && !appRoutes.some((r) => r.test(to))) { brokenSeen.add(to); flag("link-unknown", `${path} → ${to}`); }
  }

// ---------------------------------------------------------------- duplicate content

{
  const seen = new Map();
  for (const [path, p] of pages) {
    if (!indexable(path, p) || p.words < 50) continue;
    const k = sha(p.text);
    seen.set(k, [...(seen.get(k) ?? []), path]);
  }
  for (const paths of seen.values()) if (paths.length > 1) flag("duplicate-content", `${paths.slice(0, 4).join(", ")}${paths.length > 4 ? ` +${paths.length - 4}` : ""}`);
}

// ---------------------------------------------------------------- sitemaps, robots, headers, shells, stamp

const sitemapUrls = [];
const xmlOk = (xml, root) => xml.startsWith("<?xml") && xml.includes(`<${root} xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"`) && xml.trimEnd().endsWith(`</${root}>`) && !/&(?!amp;|lt;|gt;|quot;|apos;)/.test(xml);
const locs = (xml) => [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => unesc(m[1]));
if (!existsSync(join(DIST, "sitemap.xml"))) flag("sitemap", "sitemap.xml missing");
else {
  const index = readFileSync(join(DIST, "sitemap.xml"), "utf8");
  if (!xmlOk(index, "sitemapindex")) flag("sitemap", "sitemap.xml is not a valid sitemap index");
  for (const u of locs(index)) {
    const f = join(DIST, u.replace(`${site}/`, ""));
    if (!existsSync(f)) { flag("sitemap", `${u}: file not built`); continue; }
    const xml = readFileSync(f, "utf8");
    if (!xmlOk(xml, "urlset")) flag("sitemap", `${u}: not a valid urlset`);
    const n = locs(xml);
    if (n.length > 50000) flag("sitemap", `${u}: ${n.length} URLs (limit 50,000)`);
    for (const m of xml.matchAll(/<lastmod>([^<]+)<\/lastmod>/g)) if (!/^\d{4}-\d{2}-\d{2}/.test(m[1])) { flag("sitemap", `${u}: bad lastmod ${m[1]}`); break; }
    sitemapUrls.push(...n);
  }
  const set = new Set(sitemapUrls);
  if (set.size !== sitemapUrls.length) flag("sitemap", `${sitemapUrls.length - set.size} URL(s) listed twice`);
  for (const u of set) {
    const path = u.slice(site.length) || "/";
    const p = pages.get(path);
    if (!p) flag("sitemap", `${u}: no such page`);
    else if (!indexable(path, p)) flag("sitemap", `${u}: noindex or not self-canonical`);
  }
  for (const [path, p] of pages) if (indexable(path, p) && !set.has(path === "/" ? `${site}/` : site + path) && !/\/page\/\d+$/.test(path)) flag("sitemap-missing-url", path);
}
const robots = existsSync(join(DIST, "robots.txt")) ? readFileSync(join(DIST, "robots.txt"), "utf8") : "";
if (!robots) flag("robots-txt", "robots.txt missing");
else {
  if (!robots.includes(`Sitemap: ${site}/sitemap.xml`)) flag("robots-txt", "no Sitemap line");
  for (const l of robots.split("\n").map((x) => x.trim())) {
    const m = /^Disallow:\s*(\S+)/i.exec(l);
    if (m && ["/", "/products", "/products/", "/category", "/manufacturer", "/about", "/enquiry"].includes(m[1])) flag("robots-txt", `Disallow: ${m[1]}`);
  }
}
const headers = existsSync(join(DIST, "_headers")) ? readFileSync(join(DIST, "_headers"), "utf8") : "";
if (/X-Robots-Tag:\s*noindex/i.test(headers)) flag("headers-noindex", "_headers");
for (const f of ["404.html", "app-shell.html"]) if (!existsSync(join(DIST, f)) || !readFileSync(join(DIST, f), "utf8").includes('content="noindex, nofollow"')) flag("private-shell", f);
const stamp = existsSync(join(DIST, "build-commit.txt")) ? readFileSync(join(DIST, "build-commit.txt"), "utf8").trim() : "";
if (!/^[0-9a-f]{40}$/.test(stamp)) flag("build-stamp", stamp || "missing");

// ---------------------------------------------------------------- change detection

const prev = PREV && existsSync(PREV) ? JSON.parse(readFileSync(PREV, "utf8")) : null;
const state = { generatedAt: new Date().toISOString(), commit: stamp, pageCount: pages.size, sitemapUrls: [...new Set(sitemapUrls)].sort(), urls: {} };
for (const [path, p] of pages) {
  const c = isProduct(path) ? catProducts.get(path.slice(10)) : null;
  state.urls[path] = {
    data: c ? sha(JSON.stringify([c, ...(p.product ? ["name", "genericName", "strength", "dosageForm", "packSize", "manufacturer", "manufacturerInfo", "description", "keyUses", "storageInfo", "isActive", "images", "categories", "seo"].map((k) => p.product[k]) : [])])) : null,
    seo: sha(JSON.stringify([p.titles, p.descriptions, p.canonicals, p.robots, p.h1, p.ld, p.imgs.map((i) => /alt="([^"]*)"/.exec(i)?.[1])])),
  };
}
let changes = null;
if (prev?.urls) {
  const before = new Set(Object.keys(prev.urls)), after = new Set(Object.keys(state.urls));
  const added = [...after].filter((u) => !before.has(u)), removed = [...before].filter((u) => !after.has(u));
  const dataChanged = [...after].filter((u) => before.has(u) && state.urls[u].data !== prev.urls[u].data);
  const seoChanged = [...after].filter((u) => before.has(u) && state.urls[u].seo !== prev.urls[u].seo);
  const sm0 = new Set(prev.sitemapUrls ?? []), sm1 = new Set(state.sitemapUrls);
  changes = {
    since: prev.generatedAt, previousCommit: prev.commit,
    added, removed, dataChanged, seoChanged,
    productsChanged: [...new Set([...added, ...dataChanged, ...seoChanged, ...removed])].filter(isProduct),
    sitemapAdded: [...sm1].filter((u) => !sm0.has(u)), sitemapRemoved: [...sm0].filter((u) => !sm1.has(u)),
  };
  if (prev.pageCount && pages.size < prev.pageCount * 0.9) flag("page-count-drop", `${pages.size} pages, last published build had ${prev.pageCount}`);
}

// ---------------------------------------------------------------- output

const issues = Object.entries(RULES).map(([id, [priority, title]]) => ({ id, priority, title, count: findings.get(id).length, examples: findings.get(id).slice(0, 10) }));
const byP = (n) => issues.filter((i) => i.priority === n).reduce((s, i) => s + i.count, 0);
const totals = {
  pages: pages.size,
  productPages: productPaths.length,
  catalogueProducts: catProducts.size,
  indexableProducts: indexableProducts.length,
  indexablePages: [...pages].filter(([path, p]) => indexable(path, p)).length,
  sitemapUrls: new Set(sitemapUrls).size,
  productsWithFullMetadata: indexableProducts.filter((c) => {
    const p = pages.get(`/products/${c.slug}`);
    return p.titles.length === 1 && p.descriptions.length === 1 && p.canonicals.length === 1 && p.h1.length === 1;
  }).length,
  structuredDataPages: [...pages.values()].filter((p) => p.ld.length).length,
  maxDepth: depths.length ? depths[depths.length - 1] : null,
  medianDepth: depths.length ? depths[depths.length >> 1] : null,
  p1: byP(1), p2: byP(2), p3: byP(3), p4: byP(4),
};
writeFileSync(join(OUT, "audit.json"), JSON.stringify({ generatedAt: state.generatedAt, commit: stamp, site, totals, issues, changes }, null, 1));
writeFileSync(join(OUT, "state.json"), JSON.stringify(state));
console.log(`SEO audit: ${totals.pages} pages, ${totals.indexablePages} indexable, ${totals.sitemapUrls} in sitemaps. P1 ${totals.p1}, P2 ${totals.p2}, P3 ${totals.p3}, P4 ${totals.p4}`);
for (const i of issues.filter((x) => x.count)) console.log(`  P${i.priority} ${i.title}: ${i.count}\n      ${i.examples.slice(0, 3).join("\n      ")}`);
if (changes) console.log(`Changes since ${changes.since}: ${changes.productsChanged.length} products, sitemap +${changes.sitemapAdded.length} −${changes.sitemapRemoved.length}`);
if (totals.p1) console.log("✗ P1 issues: do not publish this build");
process.exit(totals.p1 ? 1 : 0);

#!/usr/bin/env node
// Turns the nightly results into docs/SEO_NIGHTLY_REPORT.md (this run),
// docs/SEO_BACKLOG.md (open work, ranked by impact, confidence and risk) and
// a GitHub job summary.
//
//   node infra/seo/report.mjs --in seo-out --out reports [--include-gsc]
//
// Reads from --in: audit.json (this build, or the last published build's when
// nothing was rebuilt), live.json, vitals.json, gsc.json (only with
// --include-gsc: Search Console data is private and the repository is public).
// Run facts come from the environment: RUN_STARTED (ISO), RUN_URL, LIVE_COMMIT,
// MASTER_COMMIT, REBUILD (yes/no), REBUILD_REASON, PUBLISHED (yes/no/blocked),
// AUDIT_FRESH (yes when audit.json is from this run).
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";

const arg = (k, d) => {
  const i = process.argv.indexOf(`--${k}`);
  return i > 0 ? process.argv[i + 1] : d;
};
const IN = resolve(arg("in", "seo-out"));
const OUT = resolve(arg("out", "reports"));
const withGsc = process.argv.includes("--include-gsc");
mkdirSync(OUT, { recursive: true });
const load = (f) => (existsSync(join(IN, f)) ? JSON.parse(readFileSync(join(IN, f), "utf8")) : null);
const audit = load("audit.json"), live = load("live.json"), vitals = load("vitals.json"), gsc = withGsc ? load("gsc.json") : null;
const E = process.env;

const ist = (d) => new Date(d).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "medium", timeStyle: "short" }) + " IST";
const started = E.RUN_STARTED ? new Date(E.RUN_STARTED) : new Date();
const minutes = ((Date.now() - started) / 60000).toFixed(1);
const n = (x) => (x == null ? "–" : Number(x).toLocaleString("en-IN"));
const short = (s) => (s ? s.slice(0, 7) : "–");

// What each finding means for the owner: who fixes it, and how risky the fix is.
const ACTION = {
  manufacturer: ["Human: add the manufacturer to each product in Admin → Products (from the pack or the maker's site, never guessed)", "high", "high", "low"],
  photo: ["Human: approve real pack photos (photo pipeline; maker sites first)", "high", "high", "low"],
  strength: ["Human: add the strength from the pack; pharmacist check where unsure", "medium", "high", "medium"],
  composition: ["Human: add the composition (pharmacist check)", "medium", "high", "medium"],
  thin: ["Human/editorial: reviewed product information (no invented medical claims)", "medium", "medium", "medium"],
  "title-length": ["Automatic once approved: shorten generated titles over 70 characters (code change → normal deploy)", "low", "high", "low"],
  "title-duplicate": ["Automatic once approved: add strength or pack size to duplicate titles (code change → normal deploy)", "medium", "high", "low"],
  "description-duplicate": ["Automatic once approved: vary generated descriptions with data already held (code change → normal deploy)", "medium", "high", "low"],
  orphan: ["Automatic: rebuild links (category, manufacturer, related products)", "medium", "high", "low"],
  depth: ["Automatic once approved: more listing links (code change)", "medium", "high", "low"],
  "img-alt": ["Code: give every image alt text and size", "low", "high", "low"],
  breadcrumbs: ["Code: add BreadcrumbList", "low", "high", "low"],
  "category-empty": ["Human: assign products to the category or retire it", "low", "medium", "low"],
  "h1-name": ["Code/data: product H1 and title must start with the product name", "medium", "medium", "low"],
};

const rows = [];
for (const i of audit?.issues ?? []) {
  if (!i.count) continue;
  const [action, impact, confidence, risk] = ACTION[i.id] ?? ["Blocks publishing: fix in code or data, then rebuild", "high", "high", "low"];
  rows.push({ priority: i.priority, title: i.title, count: i.count, action, impact, confidence, risk, examples: i.examples.slice(0, 5) });
}
for (const p of live?.problems ?? []) rows.push({ priority: p.priority, title: `Live: ${p.check}`, count: 1, action: "Check the live site; fix in code or Cloudflare settings", impact: p.priority === 1 ? "high" : "medium", confidence: "high", risk: "low", examples: [p.detail] });
for (const v of vitals?.results ?? []) {
  const poor = Object.entries({ ...(v.ratings ?? {}), ...(v.labRatings ?? {}) }).filter(([, r]) => r && r !== "good");
  if (poor.length) rows.push({ priority: 3, title: `Performance: ${v.path} ${poor.map(([k, r]) => `${k} ${r}`).join(", ")}`, count: 1,
    action: "Investigate with the Lighthouse report (largest element, network); measure again after any change", impact: "medium", confidence: v.field ? "high" : "medium", risk: "low",
    examples: [v.field ? `field (${v.fieldScope}): ${JSON.stringify(v.field)}` : `lab only (${v.source}): LCP ${Math.round(v.lab?.LCP ?? 0)} ms, CLS ${v.lab?.CLS?.toFixed(3)}, TBT ${Math.round(v.lab?.TBT ?? 0)} ms`] });
}
const score = { high: 3, medium: 2, low: 1 };
rows.sort((a, b) => a.priority - b.priority || score[b.impact] * score[b.confidence] / score[b.risk] - score[a.impact] * score[a.confidence] / score[a.risk] || b.count - a.count);

const t = audit?.totals ?? {};
const ch = audit?.changes;
const manual = rows.filter((r) => r.action.startsWith("Human")).reduce((s, r) => s + r.count, 0);
const blockers = rows.filter((r) => r.priority === 1);
const deploy = { yes: "Published", no: "Not published: nothing changed", blocked: "Blocked: a safety check failed, nothing published" }[E.PUBLISHED] ?? E.PUBLISHED ?? "–";

const md = [];
md.push(`# OneTrueDose nightly SEO report`, ``, `Generated by \`.github/workflows/site-rebuild.yml\` (see docs/CONTINUOUS_SEO_SYSTEM.md). Public pages only: Search Console data is never written here while the repository is public.`, ``);
md.push(`| | |`, `|---|---|`,
  `| Run | ${ist(started)}, ${minutes} min${E.RUN_URL ? ` ([log](${E.RUN_URL}))` : ""} |`,
  `| Live code | \`${short(E.LIVE_COMMIT ?? live?.liveCommit)}\` (master \`${short(E.MASTER_COMMIT)}\`; the nightly run rebuilds only the live commit) |`,
  `| Rebuild | ${E.REBUILD === "yes" ? `Yes: ${E.REBUILD_REASON ?? "catalogue or code changed"}` : "No: catalogue unchanged since the last published build"} |`,
  `| Deployment | ${deploy} |`,
  `| Product audit | ${E.AUDIT_FRESH === "yes" ? "This run's build" : audit ? `Last published build (${ist(audit.generatedAt)})` : "None yet"} |`, ``);
md.push(`## Summary`, ``,
  `| Measure | Value |`, `|---|---|`,
  `| Products in the catalogue | ${n(t.catalogueProducts)} |`,
  `| Product pages generated | ${n(t.productPages)} |`,
  `| Indexable products | ${n(t.indexableProducts)} |`,
  `| Indexable products with complete metadata (title, description, canonical, H1) | ${n(t.productsWithFullMetadata)} |`,
  `| Pages ready for indexing (indexable, self-canonical) | ${n(t.indexablePages)} of ${n(t.pages)} |`,
  `| Sitemap URLs | ${n(t.sitemapUrls)} |`,
  `| Pages with structured data | ${n(t.structuredDataPages)} |`,
  `| Clicks from home to a product | max ${t.maxDepth ?? "–"}, median ${t.medianDepth ?? "–"} |`,
  `| Changed products since last build | ${ch ? n(ch.productsChanged.length) : "– (no previous build to compare)"} |`,
  `| Products processed (pages generated) | ${E.REBUILD === "yes" ? n(t.productPages) : "0"} |`,
  `| Issues found (P1 / P2 / P3 / P4) | ${n(t.p1)} / ${n(t.p2)} / ${n(t.p3)} / ${n(t.p4)} |`,
  `| Fixed automatically this run | ${ch && E.PUBLISHED === "yes" ? `${n(ch.productsChanged.length)} changed product page(s) regenerated from catalogue data` : "0"} |`,
  `| Findings needing human review (catalogue data; one product can have several) | ${n(manual)} |`,
  `| Live checks | ${live ? `${n(live.pagesChecked)} URLs, ${live.p1} critical problem(s), median response ${live.responseMs?.median ?? "–"} ms` : "not run"} |`, ``);
if (ch) {
  md.push(`## Changes since the last build (${ist(ch.since)})`, ``,
    `- Pages added: ${ch.added.length}${ch.added.length ? ` (${ch.added.slice(0, 10).join(", ")}${ch.added.length > 10 ? ", …" : ""})` : ""}`,
    `- Pages removed: ${ch.removed.length}${ch.removed.length ? ` (${ch.removed.slice(0, 10).join(", ")}${ch.removed.length > 10 ? ", …" : ""})` : ""}`,
    `- Product data changed: ${ch.dataChanged.filter((u) => u.startsWith("/products/")).length}`,
    `- Generated SEO changed (title, description, canonical, robots, H1, structured data, image alt): ${ch.seoChanged.length}`,
    `- Sitemap: +${ch.sitemapAdded.length} −${ch.sitemapRemoved.length}${ch.sitemapAdded.length ? `. New: ${ch.sitemapAdded.slice(0, 10).join(", ")}${ch.sitemapAdded.length > 10 ? ", …" : ""}` : ""}`, ``);
  if (ch.sitemapAdded.length) md.push(`New URLs reach Google through the sitemap (already referenced from robots.txt). For important ones, the owner can use URL Inspection → Request indexing in Search Console. Being in the sitemap does not mean a page is indexed.`, ``);
}
md.push(`## Validation`, ``, `| Check | Result |`, `|---|---|`);
for (const i of (audit?.issues ?? []).filter((x) => x.priority <= 2)) md.push(`| P${i.priority} ${i.title} | ${i.count ? `✗ ${n(i.count)}` : "✓"} |`);
md.push(`| Live: Googlebot can fetch key pages, robots.txt, sitemaps, 404s, redirects | ${live ? (live.p1 ? `✗ ${live.p1} critical` : "✓") : "not run"} |`, ``);
md.push(`## Core Web Vitals (mobile)`, ``);
if (!vitals?.results?.length) md.push(`Not measured this run.`, ``);
else {
  md.push(`| Page | Source | LCP | INP | CLS | TBT (lab) |`, `|---|---|---|---|---|---|`);
  for (const v of vitals.results) {
    if (v.error) { md.push(`| ${v.path} | failed: ${v.error.slice(0, 80)} | | | | |`); continue; }
    const f = v.field, l = v.lab;
    md.push(`| ${v.path} | ${f ? `field (${v.fieldScope}, real users)` : `lab only (${v.source})`} | ${f?.LCP ? `${n(f.LCP)} ms` : `${n(Math.round(l.LCP))} ms (lab)`} ${v.ratings?.LCP ?? v.labRatings?.LCP ?? ""} | ${f?.INP ? `${n(f.INP)} ms ${v.ratings.INP}` : "no field data"} | ${f?.CLS != null ? `${f.CLS} ${v.ratings.CLS}` : `${l.CLS?.toFixed(3)} (lab) ${v.labRatings?.CLS}`} | ${n(Math.round(l.TBT))} ms ${v.labRatings?.TBT} |`);
  }
  md.push(``, `Field data appears once Chrome users have visited enough for Google's CrUX report. Lab numbers from a GitHub runner are a trend, not what visitors in India see.`, ``);
}
md.push(`## Search Console`, ``);
if (gsc?.connected) {
  md.push(`${gsc.period.start} – ${gsc.period.end}: ${n(gsc.totals.clicks)} clicks (previous 28 days ${n(gsc.totals.previous.clicks)}), ${n(gsc.totals.impressions)} impressions, CTR ${(gsc.totals.ctr * 100).toFixed(1)}%. Sitemap submitted: ${gsc.sitemapSubmitted ? "yes" : "no"}.`, ``);
  if (gsc.lowCtr.length) md.push(`Pages with impressions but few clicks: ${gsc.lowCtr.slice(0, 10).map((r) => `${r.page} (${r.impressions} impr., CTR ${(r.ctr * 100).toFixed(1)}%)`).join("; ")}`, ``);
  if (gsc.nearFirstPage.length) md.push(`Near the first page (position 11–20): ${gsc.nearFirstPage.slice(0, 10).map((r) => `${r.page} (${r.position.toFixed(1)})`).join("; ")}`, ``);
  if (gsc.declining.length) md.push(`Declining: ${gsc.declining.slice(0, 10).map((r) => `${r.page} (${r.before} → ${r.clicks} clicks)`).join("; ")}`, ``);
} else {
  const gp = load("gsc-public.json");
  if (gp?.connected) md.push(`Connected. Parts: ${Object.entries(gp.parts).map(([k, v]) => `${k} ${v}`).join(", ")}. The numbers are private and are not written here while the repository is public; with SEO_PRIVATE_REPORT_KEY set they are in this run's encrypted "search-console-private" artifact (docs/SEO_GROWTH_ENGINE.md explains how to open it).`, ``);
  else md.push(`Not connected${gp?.reason ? ` (${gp.reason})` : ""}. Setup: docs/SEO_GROWTH_ENGINE.md. Search Console numbers are never written here while the repository is public.`, ``);
}
md.push(`## Outstanding blockers`, ``, blockers.length ? blockers.map((b) => `- **${b.title}** (${b.count}): ${b.examples.slice(0, 3).join("; ")}`).join("\n") : "None.", ``);
md.push(`Top of the backlog: see docs/SEO_BACKLOG.md.`, ``);
writeFileSync(join(OUT, "SEO_NIGHTLY_REPORT.md"), md.join("\n"));

const bl = [`# OneTrueDose SEO backlog`, ``, `Regenerated every night from the audit, the live checks and Core Web Vitals (${ist(new Date())}). Ranked by priority, then impact × confidence ÷ risk. "Human" items need catalogue data or medical/regulatory review and are never filled in automatically. "Code" items reach the site only through a normal, approved deploy.`, ``,
  `| # | P | Issue | Count | Impact | Confidence | Risk | Who / how |`, `|---|---|---|---|---|---|---|---|`];
rows.forEach((r, i) => bl.push(`| ${i + 1} | P${r.priority} | ${r.title} | ${n(r.count)} | ${r.impact} | ${r.confidence} | ${r.risk} | ${r.action} |`));
bl.push(``, `## Examples`, ``);
for (const r of rows) bl.push(`- **${r.title}**: ${r.examples.join("; ")}`);
bl.push(``, `## Standing items (not measured automatically)`, ``,
  `- Search Console: verify the domain property and submit https://onetruedose.com/sitemap.xml (owner).`,
  `- Reviewed content section: original, sourced articles with a named, real reviewer before publishing (owner/editorial).`,
  `- Manufacturer pages: add a short, sourced description per manufacturer (human).`,
  `- Pharmacist check of the 62 products hidden for suspect strengths (human).`, ``);
writeFileSync(join(OUT, "SEO_BACKLOG.md"), bl.join("\n"));
writeFileSync(join(OUT, "summary.md"), md.slice(0, md.indexOf("## Validation")).join("\n"));
console.log(`Report: ${rows.length} backlog items, ${blockers.length} blockers`);

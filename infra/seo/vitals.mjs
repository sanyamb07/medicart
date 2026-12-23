#!/usr/bin/env node
// Core Web Vitals from Google's PageSpeed Insights API (mobile), nightly and
// by hand. Reports only what Google measured:
//   field data (real Chrome users, CrUX): LCP, INP, CLS at the 75th
//     percentile, for the page or else the whole origin, when Google has
//     enough visits; "no field data" otherwise;
//   lab data (one Lighthouse run on Google's servers): LCP, CLS, TBT
//     (INP can't be measured in a lab; TBT is its lab stand-in).
//
//   node infra/seo/vitals.mjs --out seo-out [--urls /,/products,...]
// PSI_API_KEY (optional, free from Google Cloud) gives the run its own quota;
// without it Google's shared keyless quota is often used up. When PSI fails,
// Lighthouse runs locally (CHROME_PATH or the system Chrome) for lab numbers
// from the machine running this (a GitHub runner in the US: slower network to
// India than real visitors, so treat its numbers as a trend, not a verdict).
// Never fails the run: a measuring problem is reported, not a site problem.
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { join, resolve } from "node:path";

const arg = (k, d) => {
  const i = process.argv.indexOf(`--${k}`);
  return i > 0 ? process.argv[i + 1] : d;
};
const OUT = resolve(arg("out", "seo-out"));
const SITE = arg("site", "https://onetruedose.com");
const paths = arg("urls", "/,/products").split(",");
mkdirSync(OUT, { recursive: true });

// Google's thresholds (web.dev/vitals): good / needs improvement / poor.
const LIMITS = { LCP: [2500, 4000], INP: [200, 500], CLS: [0.1, 0.25], TBT: [200, 600] };
const rate = (k, v) => (v == null ? null : v <= LIMITS[k][0] ? "good" : v <= LIMITS[k][1] ? "needs improvement" : "poor");

const field = (le) => {
  const m = le?.metrics;
  if (!m) return null;
  const get = (k) => m[k]?.percentile;
  const cls = get("CUMULATIVE_LAYOUT_SHIFT_SCORE");
  const r = { LCP: get("LARGEST_CONTENTFUL_PAINT_MS") ?? null, INP: get("INTERACTION_TO_NEXT_PAINT") ?? null, CLS: cls == null ? null : cls / 100 };
  return Object.values(r).some((v) => v != null) ? r : null;
};

const results = [];
for (const path of paths) {
  const url = SITE + path;
  const q = new URLSearchParams({ url, strategy: "mobile", category: "performance" });
  if (process.env.PSI_API_KEY) q.set("key", process.env.PSI_API_KEY);
  let entry = { path, url };
  try {
    const r = await fetch(`https://www.googleapis.com/pagespeedonline/v5/runPagespeed?${q}`, { signal: AbortSignal.timeout(120000) });
    const d = await r.json();
    if (!r.ok) throw new Error(d.error?.message ?? `HTTP ${r.status}`);
    const a = d.lighthouseResult?.audits ?? {};
    const lab = {
      LCP: a["largest-contentful-paint"]?.numericValue ?? null,
      CLS: a["cumulative-layout-shift"]?.numericValue ?? null,
      TBT: a["total-blocking-time"]?.numericValue ?? null,
      score: d.lighthouseResult?.categories?.performance?.score ?? null,
    };
    const pageField = field(d.loadingExperience);
    const originField = field(d.originLoadingExperience);
    entry = { ...entry, measuredAt: d.analysisUTCTimestamp, lab, field: pageField ?? originField, fieldScope: pageField ? "page" : originField ? "origin" : null };
    entry.ratings = Object.fromEntries(["LCP", "INP", "CLS"].map((k) => [k, rate(k, entry.field?.[k])]));
    entry.labRatings = { LCP: rate("LCP", lab.LCP), CLS: rate("CLS", lab.CLS), TBT: rate("TBT", lab.TBT) };
  } catch (e) {
    entry.psiError = e.message;
    try {
      const file = join(OUT, `lh-${paths.indexOf(path)}.json`);
      execFileSync("npx", ["--yes", "lighthouse@12", url, "--only-categories=performance", "--form-factor=mobile", "--output=json", `--output-path=${file}`, "--quiet",
        "--chrome-flags=--headless=new --no-sandbox"], { stdio: "ignore", timeout: 180000 });
      const d = JSON.parse(readFileSync(file, "utf8"));
      const a = d.audits;
      const lab = { LCP: a["largest-contentful-paint"]?.numericValue ?? null, CLS: a["cumulative-layout-shift"]?.numericValue ?? null, TBT: a["total-blocking-time"]?.numericValue ?? null, score: d.categories?.performance?.score ?? null };
      entry = { ...entry, measuredAt: d.fetchTime, source: "lighthouse (local)", lab, field: null, fieldScope: null, ratings: { LCP: null, INP: null, CLS: null },
        labRatings: { LCP: rate("LCP", lab.LCP), CLS: rate("CLS", lab.CLS), TBT: rate("TBT", lab.TBT) } };
    } catch (e2) {
      entry.error = `PSI: ${e.message}; local Lighthouse: ${e2.message.split("\n")[0]}`;
    }
  }
  if (!entry.source && !entry.error) entry.source = "pagespeed insights";
  results.push(entry);
  console.log(entry.error ? `${path}: PSI failed (${entry.error})` : `${path}: lab LCP ${Math.round(entry.lab.LCP)} ms, CLS ${entry.lab.CLS?.toFixed(3)}, TBT ${Math.round(entry.lab.TBT)} ms, score ${Math.round((entry.lab.score ?? 0) * 100)}; field ${entry.field ? JSON.stringify(entry.field) + ` (${entry.fieldScope})` : "none yet"}`);
}
writeFileSync(join(OUT, "vitals.json"), JSON.stringify({ generatedAt: new Date().toISOString(), strategy: "mobile", results }, null, 1));

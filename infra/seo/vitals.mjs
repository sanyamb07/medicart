#!/usr/bin/env node
// Core Web Vitals from Google's PageSpeed Insights API (mobile), nightly and
// by hand. Reports only what Google measured:
//   field data (real Chrome users, CrUX): LCP, INP, CLS at the 75th
//     percentile, for the page or else the whole origin, when Google has
//     enough visits; "no field data" otherwise;
//   lab data (one Lighthouse run on Google's servers, simulated throttling):
//     LCP, FCP, TTFB, CLS, TBT (INP can't be measured in a lab; TBT stands in).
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
const RUNS = Number(arg("runs", 3));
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
      FCP: a["first-contentful-paint"]?.numericValue ?? null,
      TTFB: a["server-response-time"]?.numericValue ?? null,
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
      // Real (devtools) throttling, median of RUNS runs. Lighthouse's default
      // "simulated" mode estimated product pages at 3.5-4 s when measured
      // loads with the same throttling took 1.4-1.7 s (23 December 2026).
      const runs = [];
      for (let r = 0; r < RUNS; r++) {
        const file = join(OUT, `lh-${paths.indexOf(path)}-${r}.json`);
        execFileSync("npx", ["--yes", "lighthouse@12", url, "--only-categories=performance", "--form-factor=mobile", "--throttling-method=devtools", "--output=json", `--output-path=${file}`, "--quiet",
          "--chrome-flags=--headless=new --no-sandbox"], { stdio: "ignore", timeout: 180000 });
        runs.push(JSON.parse(readFileSync(file, "utf8")));
      }
      const med = (f) => { const v = runs.map(f).filter((x) => x != null).sort((x, y) => x - y); return v.length ? v[v.length >> 1] : null; };
      const d = runs[0];
      const lab = { LCP: med((x) => x.audits["largest-contentful-paint"]?.numericValue), CLS: med((x) => x.audits["cumulative-layout-shift"]?.numericValue),
        TBT: med((x) => x.audits["total-blocking-time"]?.numericValue), FCP: med((x) => x.audits["first-contentful-paint"]?.numericValue),
        TTFB: med((x) => x.audits["server-response-time"]?.numericValue), score: med((x) => x.categories?.performance?.score) };
      entry = { ...entry, measuredAt: d.fetchTime, source: `lighthouse, devtools throttling, median of ${RUNS}`, lab, field: null, fieldScope: null, ratings: { LCP: null, INP: null, CLS: null },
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

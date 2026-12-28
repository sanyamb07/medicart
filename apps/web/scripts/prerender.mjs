// Turns the built app (dist/) into a site search engines can read: one HTML
// file per public page, the sitemaps, a real 404 page and the redirect rules.
//
//   npm run build && npm run prerender     (same VITE_* variables for both)
//
// What exists and what may be indexed comes from the API
// (/api/v1/seo/urls); the pages are the app's own React pages.
//
//   PRERENDER_API_URL   read the catalogue from here instead of
//                       VITE_API_BASE_URL (the pages still use the latter)
//   PRERENDER_WORKERS   parallel renderers (default: up to 4)
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { availableParallelism } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { isMainThread, parentPort, Worker, workerData } from "node:worker_threads";

const WEB = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const DIST = join(WEB, "dist");
const SSR = join(WEB, "dist-ssr");
const LISTING_PAGE = 24; // ProductListing's PAGE_SIZE

/** fetch with a few retries: one lost connection must not fail a 3,000-page build. */
async function get(url) {
  for (let attempt = 1; ; attempt++) {
    try {
      const res = await realFetch(url);
      if (res.status < 500 && res.status !== 429) return res;
      if (attempt === 4) return res;
    } catch (e) {
      if (attempt === 4) throw new Error(`${url}: ${e.cause?.message ?? e.message}`);
    }
    await new Promise((r) => setTimeout(r, 500 * attempt ** 2));
  }
}
const realFetch = globalThis.fetch;

// The trust topics: keep in step with src/lib/trust.ts (TRUST_TOPIC_SLUGS) and
// the API's pages sitemap (services/api/cmd/api/main.go).
const TRUST_TOPIC_SLUGS = ["how-it-works", "supplier-verification", "buyer-verification", "product-documentation",
  "regulatory-transparency", "data-protection", "international-enquiries"];
// The guides: keep in step with src/lib/guides.ts. The API's pages sitemap
// lists the first three; the longer ones go in the sitemap written here.
const GUIDE_SLUGS = ["reading-a-medicine-listing", "sourcing-checklist-for-licensed-buyers",
  "prescription-medicine-advertising-uk-australia"];
const LONG_GUIDE_SLUGS = ["check-who-gmp-status-india",
  "documents-to-request-indian-pharmaceutical-supplier",
  "evaluate-indian-pharmaceutical-supplier",
  "pharmaceutical-purchase-enquiry-template",
  "read-certificate-of-analysis-medicines"];

// The sourcing pages (pages/Sourcing.tsx); also in the sitemap written here.
const SOURCING = JSON.parse(await readFile(join(WEB, "src/content/sourcing.json"), "utf8")).map((p) => p.path);

// The ingredient pages (pages/Ingredient.tsx). The API does not know them, so
// their sitemap is written here.
const INGREDIENTS = JSON.parse(await readFile(join(WEB, "src/lib/ingredients.json"), "utf8"));

const fileFor = (path) => join(DIST, path === "/" ? "index.html" : `${path.slice(1)}.html`);

// Which source file draws an address, to preload its chunk with the page.
const pageSource = (path) =>
  path === "/" ? "Home" : path === "/categories" ? "Categories" : path === "/manufacturers" ? "Manufacturers"
  : ["/us", "/uk", "/au"].includes(path) ? "CountryPage"
  : SOURCING.includes(path) ? "Sourcing"
  : path === "/business-enquiry" ? "BusinessEnquiry" : path.startsWith("/trust/") ? "TrustTopic"
  : path === "/ingredients" ? "Ingredients" : path.startsWith("/ingredients/") ? "Ingredient"
  : path === "/guides" || path.startsWith("/guides/") ? "Guide"
  : /^\/products\/(?!page\/)/.test(path) ? "ProductDetail" : "ProductListing";

/** The page's chunk and the chunks it imports, minus what every page loads. */
function chunksOf(manifest, template, path) {
  const seen = new Set();
  const visit = (key) => {
    const c = manifest[key];
    if (!c) throw new Error(`${key} is not in the build manifest`);
    if (seen.has(c.file)) return;
    seen.add(c.file);
    (c.imports ?? []).forEach(visit);
  };
  const source = `src/pages/${pageSource(path)}.tsx`;
  // A small page can be folded into a shared chunk and lose its entry; then it
  // simply loads without a hint.
  if (!manifest[source] && !/Home|ProductListing|ProductDetail/.test(source)) return [];
  visit(source);
  return [...seen].filter((f) => !template.includes(f));
}

function page(template, { html, head, state }, chunks) {
  const preload = chunks.map((f) => `<link rel="modulepreload" crossorigin href="/${f}">\n  `).join("  ");
  const out = template
    .replace("</body>", () => `  ${preload}</body>`)
    .replace(/<title>.*?<\/title>\s*<meta name="description"[^>]*>/s, () => head)
    .replace('<div id="root"></div>', () => `<div id="root">${html}</div>\n    <script type="application/json" id="page-data">${state}</script>`);
  if (!out.includes('id="page-data"') || !out.includes('rel="canonical"')) throw new Error("dist/index.html no longer has the expected shape");
  return out;
}

if (!isMainThread) {
  const { template, manifest, publicApi, readApi, rev } = workerData;
  // Shared data (categories, storefront…) is asked for by every page: fetch
  // it once. The build id in the URL skips stale edge-cached copies.
  const cache = new Map();
  globalThis.fetch = async (url) => {
    const u = String(url).replace(publicApi, readApi);
    let hit = cache.get(u);
    if (!hit) {
      hit = get(`${u}${u.includes("?") ? "&" : "?"}_b=${rev}`).then(async (r) => ({ status: r.status, body: await r.text() }));
      if (!/\/products\/[^?]+$/.test(u)) cache.set(u, hit);
    }
    const { status, body } = await hit;
    return new Response(body, { status, headers: { "Content-Type": "application/json" } });
  };
  const { render } = await import(pathToFileURL(join(SSR, "entry-server.js")).href);
  parentPort.on("message", async (path) => {
    if (path === null) return parentPort.close();
    try {
      const file = fileFor(path);
      await mkdir(dirname(file), { recursive: true });
      const out = page(template, await render(path), chunksOf(manifest, template, path));
      await writeFile(file, out);
      parentPort.postMessage({ path, bytes: out.length });
    } catch (e) {
      parentPort.postMessage({ path, error: e.stack ?? String(e) });
    }
  });
  parentPort.postMessage({ ready: true });
} else {
  await main();
}

async function main() {
  const started = Date.now();
  const { build, loadEnv } = await import("vite");
  const env = loadEnv("production", WEB, "VITE_");
  const publicApi = env.VITE_API_BASE_URL ?? "http://localhost:8080";
  const readApi = process.env.PRERENDER_API_URL ?? publicApi;
  const site = env.VITE_SITE_URL?.replace(/\/$/, "");
  if (!site) throw new Error("VITE_SITE_URL must be set: canonical URLs are written into the pages");
  const rev = `${env.VITE_BUILD_REV ?? "dev"}-${started.toString(36)}`;

  const res = await get(`${readApi}/api/v1/seo/urls?_b=${rev}`);
  if (!res.ok) throw new Error(`${readApi}/api/v1/seo/urls answered ${res.status}: deploy the API (migration 22) before the site`);
  const urls = (await res.json()).data;
  if (urls.siteUrl !== site) throw new Error(`the API's PUBLIC_SITE_URL (${urls.siteUrl}) and VITE_SITE_URL (${site}) differ`);
  if (urls.products.length === 0) throw new Error("the API lists no products; refusing to build an empty site");

  // The untouched app shell. A second run reads the copy kept by the first.
  let template = await readFile(join(DIST, "index.html"), "utf8");
  if (template.includes('id="page-data"')) throw new Error("dist/ is already prerendered: run `npm run build` first");

  const manifest = JSON.parse(await readFile(join(DIST, ".vite/manifest.json"), "utf8"));

  await build({
    root: WEB,
    logLevel: "warn",
    build: { ssr: "src/entry-server.tsx", outDir: SSR, emptyOutDir: true, copyPublicDir: false, rollupOptions: { output: { entryFileNames: "entry-server.js" } } },
  });

  // An ingredient whose products have left the catalogue gets no page.
  const inUse = new Set(urls.products.filter((p) => p.status === "index").map((p) => p.genericName?.toLowerCase().trim()));
  const ingredients = INGREDIENTS.filter((i) => i.compositions.some((c) => inUse.has(c)));
  const paged = (base, n) => Array.from({ length: Math.max(1, Math.ceil(n / LISTING_PAGE)) }, (_, i) => (i ? `${base}/page/${i + 1}` : base));
  const paths = [
    "/",
    "/categories",
    "/about",
    "/enquiry", // the contact page
    "/trust",
    "/us", // business pages for the US, UK and Australia (pages/CountryPage.tsx)
    "/uk",
    "/au",
    "/business-enquiry", // pages/BusinessEnquiry.tsx
    ...TRUST_TOPIC_SLUGS.map((s) => `/trust/${s}`), // pages/TrustTopic.tsx
    "/guides", // pages/Guide.tsx
    ...GUIDE_SLUGS.map((s) => `/guides/${s}`),
    ...LONG_GUIDE_SLUGS.map((s) => `/guides/${s}`),
    ...SOURCING,
    "/ingredients",
    ...ingredients.map((i) => `/ingredients/${i.slug}`),
    "/manufacturers", // the footer links to it even while it is empty
    ...paged("/products", urls.products.length),
    ...urls.categories.flatMap((c) => paged(`/category/${c.slug}`, c.products)),
    ...urls.manufacturers.flatMap((m) => paged(`/manufacturer/${m.slug}`, m.products)),
    ...urls.products.map((p) => `/products/${p.slug}`),
  ];
  // One batch per composition: its products share the "other brands" query,
  // the slowest one, so the worker that gets the batch asks for it once.
  const composition = new Map(urls.products.map((p) => [`/products/${p.slug}`, p.genericName?.toLowerCase()]));
  const batches = new Map();
  for (const p of paths) {
    const key = composition.get(p) ?? p;
    batches.set(key, [...(batches.get(key) ?? []), p]);
  }

  const workers = Number(process.env.PRERENDER_WORKERS) || Math.min(4, Math.max(1, availableParallelism() - 1));
  const queue = [...batches.values()].sort((a, b) => b.length - a.length);
  let bytes = 0;
  const errors = [];
  await Promise.all(
    Array.from(
      { length: workers },
      () =>
        new Promise((done, fail) => {
          const w = new Worker(fileURLToPath(import.meta.url), { workerData: { template, manifest, publicApi, readApi, rev } });
          let batch = [];
          w.on("message", (m) => {
            if (m.error) errors.push(m.error);
            bytes += m.bytes ?? 0;
            if (!batch.length) batch = queue.shift() ?? [];
            // Give up early instead of printing the same failure 3,000 times.
            w.postMessage(errors.length < 5 && batch.length ? batch.shift() : null);
          });
          w.on("error", fail);
          w.on("exit", done);
        }),
    ),
  );
  if (errors.length) {
    console.error(errors.join("\n"));
    throw new Error(`prerender failed (${errors.length} pages shown above)`);
  }

  // App shell for pages that are not public. 404.html is the same shell sent
  // with status 404: a product added after this build still opens for
  // visitors, while addresses that never existed are a real "not found".
  const shell = template.replace("</head>", '  <meta name="robots" content="noindex, nofollow" />\n  </head>');
  await writeFile(join(DIST, "app-shell.html"), shell);
  await writeFile(join(DIST, "404.html"), shell);

  // Sitemaps are copied from the API and served from the site's own domain.
  await rm(join(DIST, "sitemaps"), { recursive: true, force: true });
  await mkdir(join(DIST, "sitemaps"), { recursive: true });
  const built = new Set(paths);
  let listed = 0;
  for (const name of ["sitemap.xml", ...urls.sitemaps.map((s) => `sitemaps/${s}`)]) {
    const r = await get(`${readApi}/${name}?_b=${rev}`);
    if (!r.ok) throw new Error(`${name}: ${r.status}`);
    const xml = await r.text();
    if (name !== "sitemap.xml") {
      for (const [, loc] of xml.matchAll(/<loc>([^<]+)<\/loc>/g)) {
        const path = loc.replace(site, "") || "/";
        if (!built.has(path)) throw new Error(`${name} lists ${loc}, which was not built (did the catalogue change during the build? run it again)`);
        listed++;
      }
    }
    await writeFile(join(DIST, name), name === "sitemap.xml"
      ? xml.replace("</sitemapindex>", ` <sitemap>\n  <loc>${site}/sitemaps/ingredients.xml</loc>\n </sitemap>\n</sitemapindex>`)
      : xml);
  }
  const own = [...SOURCING, "/ingredients", ...ingredients.map((i) => `/ingredients/${i.slug}`), ...LONG_GUIDE_SLUGS.map((s) => `/guides/${s}`)];
  listed += own.length;
  await writeFile(join(DIST, "sitemaps/ingredients.xml"),
    `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${own.map((p) => ` <url>\n  <loc>${site}${p}</loc>\n </url>`).join("\n")}\n</urlset>\n`);

  const MAX_RENAMES = 1800; // Cloudflare Pages allows 2,000 static rules
  if (urls.redirects.length > MAX_RENAMES) console.warn(`! only the first ${MAX_RENAMES} of ${urls.redirects.length} renamed products get a 301`);
  // Cloudflare can keep serving a removed page for 7 days; a redirect beats that cache.
  const live = new Set(urls.products.map((p) => p.slug));
  const withdrawn = (await readFile(join(WEB, "scripts/withdrawn-products.txt"), "utf8"))
    .split("\n").map((l) => l.trim()).filter((l) => l && !l.startsWith("#") && !live.has(l));
  const shellRoutes = [
    "/cart", "/checkout", "/track", "/login", "/account", "/wishlist", "/businesses", "/upload-prescription", "/quote", "/ai", "/compare", "/privacy", "/enquiry-status",
    "/admin", "/platform", "/affiliate", "/admin/*", "/platform/*", "/affiliate/*", "/orders/*", "/pay/*", "/help/*",
  ];
  await writeFile(
    join(DIST, "_redirects"),
    [
      ...urls.redirects.slice(0, MAX_RENAMES).map((r) => `/products/${r.from} /products/${r.to} 301`),
      ...withdrawn.map((slug) => `/products/${slug} /products 302`),
      "/category /categories 301",
      "/manufacturer /manufacturers 301",
      // Guessable addresses for help: the Trust & safety page has contact and reporting.
      "/help /trust 302",
      "/support /trust 302",
      "/products/page/1 /products 301",
      "/category/:slug/page/1 /category/:slug 301",
      "/manufacturer/:slug/page/1 /manufacturer/:slug 301",
      ...shellRoutes.map((r) => `${r} /app-shell 200`),
    ].join("\n") + "\n",
  );

  // Cloudflare Pages refuses more than 20,000 files in one deployment.
  if (paths.length > 19000) throw new Error(`${paths.length} pages: too many for one Cloudflare Pages deployment`);
  await rm(SSR, { recursive: true, force: true });
  await rm(join(DIST, ".vite"), { recursive: true, force: true });
  console.log(
    `✓ ${paths.length} pages (${urls.products.length} products, ${urls.categories.length} categories, ${urls.manufacturers.length} manufacturers), ` +
      `${listed} URLs in the sitemaps, ${(bytes / paths.length / 1024).toFixed(0)} KB average, ${((Date.now() - started) / 1000).toFixed(0)} s with ${workers} workers`,
  );
}

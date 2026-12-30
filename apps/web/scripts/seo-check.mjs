// Checks the prerendered site (dist/) against the product catalogue in
// PostgreSQL. Run after `npm run prerender`; exits 1 on any failure.
//
//   npm run seo:check                          uses the dev database container
//   SEO_CHECK_PSQL="psql $DATABASE_URL"        any other way to reach psql
//
// The facts come straight from SQL rather than the API, so a mistake shared
// by the API and the pages is still caught.
import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const DIST = resolve(dirname(fileURLToPath(import.meta.url)), "../dist");
const PSQL = (process.env.SEO_CHECK_PSQL ?? "docker exec -i medicart-db psql -U medicart -d medicart").split(" ");
const BUSINESS = "00000000-0000-0000-0000-000000000001";

const sql = (q) =>
  JSON.parse(execFileSync(PSQL[0], [...PSQL.slice(1), "-At", "-c", `SELECT COALESCE(json_agg(t), '[]') FROM (${q}) t`], { maxBuffer: 1 << 28 }).toString());

const problems = new Map();
const fail = (check, detail) => problems.set(check, [...(problems.get(check) ?? []), detail]);
const passed = [];
function check(name, fn) {
  fn();
  if (!problems.has(name)) passed.push(name);
}

const unesc = (s) => s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#x27;/g, "'").replace(/&amp;/g, "&");
const squash = (s) => (s ?? "").toLowerCase().replace(/[^a-z0-9]/g, "");
// Titles write dosage forms out: "Tab." in the catalogue is "Tablet" there.
const LONG = { tab: "tablet", tabs: "tablet", tablets: "tablet", cap: "capsule", caps: "capsule", capsules: "capsule", inj: "injection", oint: "ointment", syp: "syrup", syr: "syrup", susp: "suspension" };
const spelled = (s) => squash((s ?? "").toLowerCase().replace(/\b[a-z]+(?![a-z])/g, (w) => LONG[w] ?? w));

// ---------------------------------------------------------------- load every page

const files = readdirSync(DIST, { recursive: true }).map(String).filter((f) => f.endsWith(".html") && !["404.html", "app-shell.html"].includes(f));
const pages = new Map();
for (const f of files) {
  const src = readFileSync(join(DIST, f), "utf8");
  const [head, body] = [src.slice(0, src.indexOf("</head>")), src.slice(src.indexOf("<body"))];
  const main = body.slice(0, body.indexOf('id="page-data"'));
  const meta = (k) => {
    const all = [...head.matchAll(new RegExp(`<meta (?:name|property)="${k}" content="([^"]*)"`, "g"))];
    return { value: all[0] ? unesc(all[0][1]) : null, count: all.length };
  };
  let ld = null;
  try {
    ld = JSON.parse(/<script type="application\/ld\+json"[^>]*>(.*?)<\/script>/s.exec(head)?.[1] ?? "null");
  } catch {
    fail("Structured data is valid JSON", f);
  }
  pages.set(f === "index.html" ? "/" : `/${f.slice(0, -5)}`, {
    titles: [...head.matchAll(/<title>(.*?)<\/title>/gs)].map((m) => unesc(m[1])),
    description: meta("description"),
    robots: meta("robots").value,
    og: meta("og:title").value && meta("og:url").value && meta("og:description").value && meta("twitter:card").value,
    canonicals: [...head.matchAll(/<link rel="canonical" href="([^"]*)"/g)].map((m) => unesc(m[1])),
    h1: [...main.matchAll(/<h1[^>]*>(.*?)<\/h1>/gs)].map((m) => unesc(m[1].replace(/<[^>]+>/g, ""))),
    links: [...main.matchAll(/<a [^>]*?href="([^"]*)"/g)].map((m) => unesc(m[1])),
    imgs: [...main.matchAll(/<img [^>]*>/g)].map((m) => m[0]),
    text: unesc(main.replace(/<script.*?<\/script>/gs, " ").replace(/<[^>]+>/g, " ")).replace(/\s+/g, " "),
    ld: ld ? [ld].flat() : [],
  });
}
const site = new URL(pages.get("/").canonicals[0]).origin;

// ---------------------------------------------------------------- the catalogue, from SQL

const products = sql(`
  SELECT p.sku, p.slug, p.name, p.generic_name AS generic, p.dosage_form AS form, p.manufacturer_info AS maker,
         p.is_controlled_substance AS controlled, sl.requires_prescription AS rx, s.index_status AS status, s.canonical_slug AS canonical,
         EXISTS (SELECT 1 FROM customer_product_images i WHERE i.product_id = p.id AND i.display_order < 1000000) AS photo
    FROM storefront_listings sl JOIN products p ON p.id = sl.product_id
    JOIN seo_products s ON s.product_id = p.id AND s.business_id = sl.business_id
   WHERE sl.business_id = '${BUSINESS}'`);
const inactive = sql(`SELECT slug FROM products WHERE id NOT IN (SELECT product_id FROM storefront_listings WHERE business_id = '${BUSINESS}')`);
const indexable = products.filter((p) => p.status === "index");
const page = (p) => pages.get(`/products/${p.slug}`);
const drugOf = (p) => page(p)?.ld.find((x) => ["Drug", "Product"].includes(x["@type"]));

// ---------------------------------------------------------------- checks

check("Every listed product has a page", () => products.forEach((p) => page(p) || fail("Every listed product has a page", p.slug)));
check("Unlisted products have no page", () => inactive.forEach((p) => page(p) && fail("Unlisted products have no page", p.slug)));
check("Product slugs are unique", () => {
  if (new Set(products.map((p) => p.slug)).size !== products.length) fail("Product slugs are unique", "duplicates in storefront_listings");
});

for (const [path, p] of pages) {
  if (p.titles.length !== 1 || !p.titles[0]) fail("Every page has one title", path);
  if (p.description.count !== 1 || !p.description.value) fail("Every page has one meta description", path);
  if ((p.description.value ?? "").length > 160) fail("Descriptions are at most 160 characters", path);
  if (p.canonicals.length !== 1 || !p.canonicals[0].startsWith(`${site}/`)) fail("Every page has one canonical URL on the site", path);
  if (p.h1.length !== 1 || !p.h1[0].trim()) fail("Every page has one H1", `${path} (${p.h1.length})`);
  if (!p.og) fail("Open Graph and Twitter tags are present", path);
  if (/\b(undefined|null|NaN)\b|%SITE_/.test(p.titles[0] + p.description.value)) fail("No template leftovers", path);
  for (const img of p.imgs) if (!/ width="\d+"/.test(img) || !/ height="\d+"/.test(img) || !/ alt="/.test(img)) fail("Images have size and alt attributes", path);
  if (p.ld.some((x) => JSON.stringify(x).match(/"(aggregateRating|review|gtin\w*|mpn)"/))) fail("No invented ratings, reviews or codes", path);
  const c = p.canonicals[0]?.replace(site, "") || "/";
  if (!pages.has(c)) fail("Canonical URLs point at real pages", `${path} → ${c}`);
}
for (const n of ["Every page has one title", "Every page has one meta description", "Descriptions are at most 160 characters", "Every page has one canonical URL on the site",
  "Every page has one H1", "Open Graph and Twitter tags are present", "No template leftovers", "Images have size and alt attributes", "No invented ratings, reviews or codes",
  "Canonical URLs point at real pages", "Structured data is valid JSON"]) if (!problems.has(n)) passed.push(n);

const selfCanonical = [...pages].filter(([path, p]) => !p.robots && p.canonicals[0] === (path === "/" ? `${site}/` : site + path));
for (const [what, get] of [["Titles are unique across indexable pages", (p) => p.titles[0]], ["Descriptions are unique across indexable pages", (p) => p.description.value]])
  check(what, () => {
    const seen = new Map();
    for (const [path, p] of selfCanonical) seen.set(get(p), [...(seen.get(get(p)) ?? []), path]);
    for (const [v, paths] of seen) if (paths.length > 1) fail(what, `${paths.join(", ")}: ${v}`);
  });

check("Robots and canonical follow the catalogue", () => {
  for (const p of products) {
    const pg = page(p);
    if (!pg) continue;
    const hidden = !["index", "duplicate"].includes(p.status);
    if (hidden !== !!pg.robots?.includes("noindex")) fail("Robots and canonical follow the catalogue", `${p.slug} is ${p.status} but robots is ${pg.robots}`);
    if (pg.canonicals[0] !== `${site}/products/${p.canonical}`) fail("Robots and canonical follow the catalogue", `${p.slug}: ${pg.canonicals[0]}`);
  }
});
check("No accidental noindex outside products", () => {
  const makers = [...pages.keys()].some((p) => p.startsWith("/manufacturer/"));
  for (const [path, p] of pages) if (!/^\/products\/(?!page\/)/.test(path) && p.robots && (makers || path !== "/manufacturers")) fail("No accidental noindex outside products", path);
});

check("Pages state the catalogue's facts", () => {
  const N = "Pages state the catalogue's facts";
  for (const p of products) {
    const pg = page(p);
    if (!pg) continue;
    if (squash(pg.h1[0]) !== squash(p.name)) fail(N, `${p.slug}: H1 "${pg.h1[0]}"`);
    if (!spelled(pg.titles[0]).startsWith(spelled(p.name))) fail(N, `${p.slug}: title "${pg.titles[0]}"`);
    if (p.generic && !squash(pg.text).includes(squash(p.generic))) fail(N, `${p.slug}: composition missing from the HTML`);
    const d = drugOf(p);
    // The visible label may be hidden (SHOW_RX_LABEL off on the quotes-only
    // site); the structured data must still say prescription-only.
    if (p.rx && !/prescription-only|Rx required/i.test(pg.text) && d?.prescriptionStatus !== "https://schema.org/PrescriptionOnly")
      fail(N, `${p.slug}: does not say prescription-only`);
    if (!d || squash(d.name) !== squash(p.name) || d.sku !== p.sku) fail(N, `${p.slug}: structured data name or SKU`);
    else {
      if (d["@type"] === "Drug" && squash(d.nonProprietaryName) !== squash(p.generic)) fail(N, `${p.slug}: nonProprietaryName`);
      if ((d.prescriptionStatus !== undefined) !== (d["@type"] === "Drug" && p.rx)) fail(N, `${p.slug}: prescriptionStatus`);
      if (!!d.image !== p.photo) fail(N, `${p.slug}: image without an approved photo, or the reverse`);
    }
    if (!pg.ld.some((x) => x["@type"] === "BreadcrumbList")) fail(N, `${p.slug}: breadcrumbs`);
  }
});
check("Prescription medicines carry no price or offer", () => {
  for (const p of products.filter((x) => x.rx)) {
    const pg = page(p);
    if (!pg) continue;
    if (drugOf(p)?.offers || /price|buy|₹|\$|discount|% off/i.test(pg.titles[0] + pg.description.value)) fail("Prescription medicines carry no price or offer", p.slug);
  }
});

// ---------------------------------------------------------------- links and sitemaps

const redirects = readFileSync(join(DIST, "_redirects"), "utf8").trim().split("\n").map((l) => l.split(" "));
const rules = redirects.map(([from]) => new RegExp(`^${from.replace(/\*/g, ".*").replace(/:\w+/g, "[^/]+")}$`));
const inbound = new Map();
check("Internal links lead to real pages", () => {
  for (const [path, p] of pages)
    for (const href of new Set(p.links)) {
      if (!href.startsWith("/")) continue;
      const to = href.split(/[?#]/)[0];
      if (pages.has(to)) {
        if (to !== path) inbound.set(to, (inbound.get(to) ?? 0) + 1);
      } else if (!rules.some((r) => r.test(to)) && !existsSync(join(DIST, to))) fail("Internal links lead to real pages", `${path} → ${href}`);
    }
});
check("Every indexable product is linked from another page", () =>
  indexable.forEach((p) => inbound.has(`/products/${p.slug}`) || fail("Every indexable product is linked from another page", p.slug)));

const depth = new Map([["/", 0]]);
for (const queue = ["/"]; queue.length; ) {
  const at = queue.shift();
  for (const href of pages.get(at).links) {
    const to = href.split(/[?#]/)[0];
    if (!href.includes("?") && pages.has(to) && !depth.has(to)) depth.set(to, depth.get(at) + 1), queue.push(to);
  }
}
const depths = indexable.map((p) => depth.get(`/products/${p.slug}`) ?? Infinity);
check("Every indexable product can be reached from the home page", () => {
  indexable.forEach((p, i) => depths[i] === Infinity && fail("Every indexable product can be reached from the home page", p.slug));
});

const locs = (f) => [...readFileSync(join(DIST, f), "utf8").matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => unesc(m[1]));
let mapped = [];
check("Sitemaps list exactly the canonical, indexable pages", () => {
  const N = "Sitemaps list exactly the canonical, indexable pages";
  mapped = locs("sitemap.xml").flatMap((u) => locs(u.replace(`${site}/`, "")));
  const set = new Set(mapped);
  if (set.size !== mapped.length) fail(N, "a URL is listed twice");
  for (const u of set) {
    const path = u.replace(site, "") || "/";
    const p = pages.get(path);
    if (!p) fail(N, `${u}: no such page`);
    else if (p.robots) fail(N, `${u}: is noindex`);
    else if (p.canonicals[0] !== u) fail(N, `${u}: canonical is ${p.canonicals[0]}`);
  }
  for (const p of indexable) if (!set.has(`${site}/products/${p.slug}`)) fail(N, `${p.slug} is missing`);
  if (mapped.filter((u) => u.startsWith(`${site}/products/`)).length !== indexable.length) fail(N, "product count differs from the database");
});
check("Private pages use the noindex shell", () => {
  for (const f of ["404.html", "app-shell.html"]) if (!readFileSync(join(DIST, f), "utf8").includes('content="noindex, nofollow"')) fail("Private pages use the noindex shell", f);
});

// ---------------------------------------------------------------- report

const n = (f) => indexable.filter(f).length;
const words = indexable.map((p) => page(p)?.text.split(" ").length ?? 0).sort((a, b) => a - b);
console.log(
  [
    `Pages: ${pages.size}   Products listed: ${products.length}   Indexable: ${indexable.length}   Sitemap URLs: ${mapped.length}`,
    `Held out of search: ${["controlled", "unit_check", "duplicate", "demo"].map((s) => `${s} ${products.filter((p) => p.status === s).length}`).join(", ")}`,
    `Clicks from home to a product: at most ${Math.max(...depths)}, median ${[...depths].sort((a, b) => a - b)[depths.length >> 1]}`,
    `Words in a product page's HTML: median ${words[words.length >> 1]}, lowest ${words[0]}`,
    `Missing on indexable products: composition ${n((p) => !p.generic)}, manufacturer ${n((p) => !p.maker)}, real photo ${n((p) => !p.photo)}`,
    "",
    ...passed.map((c) => `✓ ${c}`),
    ...[...problems].map(([c, d]) => `✗ ${c}: ${d.length}\n    ${d.slice(0, 8).join("\n    ")}`),
  ].join("\n"),
);
process.exit(problems.size ? 1 : 0);

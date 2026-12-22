import { expect, test, type Page, type Route } from "@playwright/test";
import { API, noHorizontalScroll, watchErrors } from "./helpers";

// What keeps the site quick, as behaviour: how much is asked for, not how
// many milliseconds it took on this machine.

const slugs = async (page: Page, n: number) =>
  ((await (await page.request.get(`${API}/api/v1/products?pageSize=${n}`)).json()).data as { slug: string }[]).map((p) => p.slug);

function watchRequests(page: Page) {
  const seen: string[] = [];
  page.on("request", (r) => seen.push(r.url()));
  return seen;
}

test("a page load asks for each thing once and nothing from font servers", async ({ page }) => {
  const [slug] = await slugs(page, 1);
  for (const path of ["/", "/products", `/products/${slug}`]) {
    const seen = watchRequests(page);
    await page.goto(path);
    await page.waitForLoadState("networkidle");
    const api = seen.filter((u) => u.includes("/api/v1/") && !u.includes("/analytics/"));
    expect(api.filter((u, i) => api.indexOf(u) !== i), `${path}: asked for twice`).toEqual([]);
    expect(seen.filter((u) => /fonts\.(googleapis|gstatic)\.com/.test(u)), path).toEqual([]);
    page.removeAllListeners("request");
  }
  await expect.poll(() => page.evaluate(() => document.fonts.check("16px Inter") && [...document.fonts].some((f) => f.family.includes("Inter") && f.status === "loaded"))).toBe(true);
});

test("saved products arrive in one request, in the order they were saved", async ({ page }) => {
  const saved = (await slugs(page, 6)).reverse();
  await page.addInitScript((v) => localStorage.setItem("mc_wishlist", JSON.stringify(v)), [...saved, "no-longer-listed"]);
  const seen = watchRequests(page);
  await page.goto("/wishlist");
  const cards = page.locator('main h3 a[href^="/products/"]');
  await expect(cards).toHaveCount(saved.length);
  expect(await cards.evaluateAll((as) => as.map((a) => a.getAttribute("href")!.split("/").pop()))).toEqual(saved);
  expect(seen.filter((u) => /\/api\/v1\/products[?/]/.test(u))).toHaveLength(1);
  // Taking one out keeps the rest on screen.
  await page.locator("main button[aria-pressed=true]").first().click();
  await expect(cards).toHaveCount(saved.length - 1);
});

test("typing quickly only searches for what was meant", async ({ page, isMobile }) => {
  test.skip(isMobile, "same box as on desktop");
  const seen = watchRequests(page);
  await page.goto("/products");
  await page.getByRole("combobox").first().pressSequentially("paracetamol", { delay: 40 });
  await expect(page.getByRole("option").first()).toBeVisible();
  await page.waitForTimeout(400);
  expect(seen.filter((u) => u.includes("/products?q=") && u.includes("pageSize=12"))).toHaveLength(1);
});

test("a tab left open over a deploy reloads instead of breaking", async ({ page }) => {
  await page.route(/\/assets\/.*ProductDetail-.*\.js/, (r) => r.fulfill({ status: 404, contentType: "text/html", body: "gone" }));
  await page.goto("/products");
  await page.waitForLoadState("networkidle");
  await page.unroute(/\/assets\/.*ProductDetail-.*\.js/);
  await page.locator('h3 a[href^="/products/"]').first().click();
  await expect(page.locator("h1")).toBeVisible();
  await expect(page).toHaveURL(/\/products\/[^/]+$/);
});

test("a page whose file is gone when it is opened reloads once, even while files are fetched ahead", async ({ page }) => {
  // After a deploy the old file is gone. The background prefetch asks for it
  // first and is kept waiting; the visitor taps a product meanwhile; then the
  // file fails for both. The reload that follows gets the new site.
  let held: Route | undefined;
  let reloaded = false;
  page.on("request", (r) => {
    if (held && r.isNavigationRequest()) reloaded = true;
  });
  await page.route(/\/assets\/.*ProductDetail-.*\.js/, (r) => {
    if (reloaded) return r.continue();
    if (!held) {
      held = r;
      return;
    }
    return r.fulfill({ status: 404, contentType: "text/html", body: "gone" });
  });
  await page.goto("/products");
  await expect.poll(() => !!held, { timeout: 15_000 }).toBe(true);
  await page.locator('h3 a[href^="/products/"]').first().click();
  await held!.fulfill({ status: 404, contentType: "text/html", body: "gone" });
  await expect(page.locator("h1")).toBeVisible({ timeout: 15_000 });
  await expect(page).toHaveURL(/\/products\/[^/]+$/);
  expect(reloaded).toBe(true);
});

test("no sideways scrolling or errors from small phone to desktop", async ({ page, isMobile }) => {
  test.skip(isMobile, "sets its own sizes");
  test.setTimeout(90_000);
  const [slug] = await slugs(page, 1);
  // Only Cloudflare answers this address.
  await page.route("**/cdn-cgi/trace", (r) => r.fulfill({ contentType: "text/plain", body: "loc=GB\n" }));
  const errors = watchErrors(page);
  for (const width of [320, 360, 390, 430, 768, 1024, 1440])
    for (const path of ["/", "/products", `/products/${slug}`, "/quote"]) {
      await page.setViewportSize({ width, height: 800 });
      await page.goto(path);
      await expect(page.locator("h1").first(), `${path} at ${width}`).toBeVisible();
      await noHorizontalScroll(page);
    }
  expect(errors).toEqual([]);
});

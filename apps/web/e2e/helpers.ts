import { expect, type Page } from "@playwright/test";

export const API = process.env.E2E_API_URL ?? "http://localhost:8080";
export const ordersAllowed = process.env.E2E_ALLOW_ORDERS === "1";

/**
 * Tests that intercept API calls (page.route(`${API}/…`)) only work when the
 * site calls E2E_API_URL. When the site was built for another address the
 * intercepts silently miss, and the test then fails at a later assertion that
 * looks like an app bug. Fail first, with the reason.
 */
export async function expectSiteCallsApi(page: Page) {
  const seen = page.waitForRequest((r) => r.url().startsWith(`${API}/api/`), { timeout: 15_000 }).then(() => true, () => false);
  await page.goto("/enquiry");
  expect(await seen, `the site does not call E2E_API_URL (${API}); set E2E_API_URL to the API address the site was built with (VITE_API_BASE_URL)`).toBe(true);
}

interface ApiProduct {
  slug: string;
  name: string;
  inStock: boolean;
  availableQty: number;
  requiresPrescription: boolean;
  genericName: string | null;
}

/** True when ordering is off and every product is quoted (as in production):
 *  the API then refuses the cart. */
export async function quoteOnly(page: Page): Promise<boolean> {
  const status = (await page.request.get(`${API}/api/v1/cart`)).status();
  expect([200, 403], "GET /cart tells whether ordering is on").toContain(status);
  return status === 403;
}

/** The product page's buy button: "Add 10 tablets · $3.60" or "Add to cart". */
export const addToCart = (page: Page) =>
  page.locator("main button:visible", { hasText: /^\s*Add (to cart|\d+ .+\$[\d,.]+)\s*$/ }).first();

/** Finds a product from the live catalogue; a sellable, in-stock one when ordering is on. */
export async function findProduct(page: Page, opts: { rx: boolean }): Promise<ApiProduct> {
  const res = await page.request.get(`${API}/api/v1/products?pageSize=100&rxOnly=${opts.rx ? "true" : "false"}`);
  expect(res.ok()).toBeTruthy();
  const body = (await res.json()) as { data: ApiProduct[] };
  const quoted = await quoteOnly(page);
  const p = body.data.find((x) => (quoted || (x.inStock && x.availableQty >= 3)) && x.requiresPrescription === opts.rx);
  if (!p) throw new Error(`no ${quoted ? "listed" : "in-stock"} ${opts.rx ? "Rx" : "OTC"} product in the catalogue`);
  return p;
}

/** Collects page errors and console errors, ignoring the expected signed-out 401s. */
export function watchErrors(page: Page) {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => {
    if (m.type() === "error" && !/401|Unauthorized/.test(m.text())) errors.push(m.text());
  });
  return errors;
}

export async function noHorizontalScroll(page: Page) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow, "page scrolls horizontally").toBeLessThanOrEqual(1);
}

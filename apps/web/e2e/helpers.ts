import { expect, type Page } from "@playwright/test";

export const API = process.env.E2E_API_URL ?? "http://localhost:8080";
export const ordersAllowed = process.env.E2E_ALLOW_ORDERS === "1";

interface ApiProduct {
  slug: string;
  name: string;
  inStock: boolean;
  availableQty: number;
  requiresPrescription: boolean;
  genericName: string | null;
}

/** Finds a sellable, in-stock product from the live catalogue. */
export async function findProduct(page: Page, opts: { rx: boolean }): Promise<ApiProduct> {
  const res = await page.request.get(`${API}/api/v1/products?pageSize=100&rxOnly=${opts.rx ? "true" : "false"}`);
  expect(res.ok()).toBeTruthy();
  const body = (await res.json()) as { data: ApiProduct[] };
  const p = body.data.find((x) => x.inStock && x.availableQty >= 3 && x.requiresPrescription === opts.rx);
  if (!p) throw new Error(`no in-stock ${opts.rx ? "Rx" : "OTC"} product in the catalogue`);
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

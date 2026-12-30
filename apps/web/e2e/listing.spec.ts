import { expect, test } from "@playwright/test";
import { API, quoteOnly } from "./helpers";

test.beforeEach(async ({ page }) => test.skip(!(await quoteOnly(page)), "ordering is on"));

async function firstProduct(page: import("@playwright/test").Page) {
  const res = await page.request.get(`${API}/api/v1/products?pageSize=1`);
  return (await res.json()).data[0].slug as string;
}

test("a product page says what the listing confirms, and what it does not", async ({ page }) => {
  await page.goto(`/products/${await firstProduct(page)}`);
  const panel = page.locator("details", { hasText: "What this listing confirms" });
  await panel.locator("summary").click();
  await expect(panel).toContainText("Listed in the catalogue");
  // Never implied by a listing: approval in the buyer's country, stock or price.
  await expect(panel).toContainText("Approval in your country");
  await expect(panel).toContainText("Not checked by OneTrueDose");
  await expect(panel).toContainText("Confirmed only in the supplier's quotation");
});

test("a misspelt name with a form word finds nothing rather than unrelated products", async ({ page }) => {
  await page.goto("/products?q=" + encodeURIComponent("zzqxv tablets"));
  await expect(page.getByRole("heading", { name: /No matches for/ })).toBeVisible();
});

test("names that are only close are labelled as close matches", async ({ page }) => {
  const res = await page.request.get(`${API}/api/v1/products?pageSize=1`);
  const p = (await res.json()).data[0];
  // Answer a search for a name we don't list with a real product.
  await page.route(/\/api\/v1\/products\?.*q=notlistedbrand/, async (r) =>
    r.fulfill({
      headers: { "access-control-allow-origin": (await r.request().headerValue("origin")) ?? "*", "access-control-allow-credentials": "true" },
      json: { data: [p], meta: { page: 1, pageSize: 24, total: 1, totalPages: 1 } },
    }),
  );
  await page.goto("/products?q=notlistedbrand");
  await expect(page.getByRole("heading", { name: "Close matches for “notlistedbrand”" })).toBeVisible();
  await expect(page.getByRole("status").filter({ hasText: "couldn't find an exact match" })).toBeVisible();
});

test("on a phone the bottom bar steps aside while the page's own buttons show", async ({ page, isMobile }) => {
  test.skip(!isMobile, "phone layout only");
  await page.goto(`/products/${await firstProduct(page)}`);
  const bar = page.locator("div.fixed.bottom-0").filter({ hasText: /add to quote|on your list/i });
  await page.locator("#product-actions").scrollIntoViewIfNeeded();
  await expect(bar).toHaveAttribute("aria-hidden", "true");
  await page.mouse.wheel(0, 4000);
  await expect(bar).not.toHaveAttribute("aria-hidden", "true");
});

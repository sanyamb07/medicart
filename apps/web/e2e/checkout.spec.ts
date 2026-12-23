import { expect, test } from "@playwright/test";
import { addToCart, findProduct, ordersAllowed, quoteOnly, watchErrors } from "./helpers";

// These place real orders, so they only run against a disposable database.
test.skip(!ordersAllowed, "set E2E_ALLOW_ORDERS=1 against a disposable database");
test.beforeEach(async ({ page }) => test.skip(await quoteOnly(page), "ordering is off"));

async function fillDelivery(page: import("@playwright/test").Page) {
  await page.getByLabel("Full name").fill("E2E Test Customer");
  await page.getByLabel("Mobile number").fill("9876501234");
  await page.getByLabel("PIN code").fill("400001");
  await page.getByLabel("City").fill("Mumbai");
  await page.getByLabel("State").fill("Maharashtra");
  await page.getByLabel("House / flat, building, street").fill("1 Test Road");
}

test("guest checkout places an order and shows its reference", async ({ page }) => {
  const errors = watchErrors(page);
  const p = await findProduct(page, { rx: false });
  await page.goto(`/products/${p.slug}`);
  await Promise.all([
    page.waitForResponse((r) => r.url().includes("/api/v1/cart/items") && r.request().method() === "POST" && r.ok()),
    addToCart(page).click(),
  ]);
  await page.goto("/checkout");
  await fillDelivery(page);
  await page.locator("button:visible", { hasText: /Place order/ }).first().click();
  await expect(page).toHaveURL(/\/order|\/confirmation/);
  await expect(page.getByText(/MC-|order/i).first()).toBeVisible();
  expect(errors).toEqual([]);
});

test("a prescription-only medicine cannot be bought while Rx sales are off", async ({ page }) => {
  const p = await findProduct(page, { rx: true });
  await page.goto(`/products/${p.slug}`);
  await Promise.all([
    page.waitForResponse((r) => r.url().includes("/api/v1/cart/items") && r.request().method() === "POST" && r.ok()),
    addToCart(page).click(),
  ]);
  await page.goto("/checkout");
  await fillDelivery(page);
  const place = page.locator("button:visible", { hasText: /Place order/ }).first();
  if (await place.isEnabled()) {
    await place.click();
    await expect(page.getByText(/prescription/i).first()).toBeVisible();
    await expect(page).toHaveURL(/\/checkout/);
  }
});

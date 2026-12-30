import { expect, test, type Page } from "@playwright/test";
import { API, quoteOnly } from "./helpers";

test.beforeEach(async ({ page }) => test.skip(!(await quoteOnly(page)), "ordering is on"));

async function openForm(page: Page) {
  const res = await page.request.get(`${API}/api/v1/products?pageSize=20`);
  const p = (await res.json()).data.find((x: { quotable: boolean }) => x.quotable);
  await page.goto(`/products/${p.slug}`);
  const form = page.getByRole("form", { name: "Get price and availability" });
  await expect(form).toBeVisible();
  return form;
}

test("a visitor leaves an email, a country and permission, and gets a reference", async ({ page }) => {
  const form = await openForm(page);
  await form.getByLabel("Email or phone number").fill("buyer@example.com");
  await form.getByLabel("Your country").selectOption("IT");
  await expect(form).toContainText("Outside India we supply licensed businesses only");
  // Nothing is sent without permission.
  let sent = 0;
  page.on("request", (r) => { if (r.method() === "POST" && r.url().endsWith("/price-request")) sent++; });
  await form.getByRole("button", { name: "Get price" }).click();
  await expect(form).toBeVisible();
  expect(sent).toBe(0);
  await form.getByRole("checkbox").check();
  await form.getByRole("button", { name: "Get price" }).click();
  await expect(page.getByRole("status").filter({ hasText: "we have your request" })).toContainText(/buyer@example\.com.*QR-/);
  expect(sent).toBe(1);
});

test("a phone number typed as at home is sent with its country code", async ({ page }) => {
  const form = await openForm(page);
  await form.getByLabel("Your country").selectOption("GB");
  await form.getByLabel("Email or phone number").fill("07700 900123");
  await form.getByRole("checkbox").check();
  const req = page.waitForRequest((r) => r.method() === "POST" && r.url().endsWith("/price-request"));
  await form.getByRole("button", { name: "Get price" }).click();
  expect((await req).postDataJSON()).toMatchObject({ contact: "+447700900123", countryCode: "GB", consent: true });
  await expect(page.getByText("Thank you, we have your request")).toBeVisible();
});

test("a contact that can't be used is explained next to the field", async ({ page }) => {
  const form = await openForm(page);
  await form.getByLabel("Your country").selectOption("IN");
  await form.getByLabel("Email or phone number").fill("call me");
  await form.getByRole("checkbox").check();
  await form.getByRole("button", { name: "Get price" }).click();
  await expect(form.getByRole("alert")).toContainText("Enter an email address or a 10-digit mobile number.");
});

test("the quote and WhatsApp buttons stay above the price request", async ({ page }) => {
  const form = await openForm(page);
  const actions = page.locator("#product-actions");
  await expect(actions.getByRole("button", { name: /WhatsApp/ })).toBeVisible();
  expect((await actions.boundingBox())!.y).toBeLessThan((await form.boundingBox())!.y);
});

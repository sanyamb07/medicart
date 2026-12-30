import { expect, test, type Page } from "@playwright/test";
import { quoteOnly } from "./helpers";

// Quote buttons replace the cart when ordering is off, as in production.
test.beforeEach(async ({ page }) => test.skip(!(await quoteOnly(page)), "ordering is on"));

// Every enquiry must say who wants what: a name and a phone number, with the
// country code filled in from where the visitor is.
const from = (page: Page, loc: string) =>
  page.route("**/cdn-cgi/trace", (r) => r.fulfill({ contentType: "text/plain", body: `fl=1\nloc=${loc}\ntls=TLSv1.3\n` }));

// Nothing is stored: the API call is answered here and its body checked.
async function capture(page: Page, path: string) {
  const sent: Record<string, unknown>[] = [];
  await page.route(`**/api/v1/enquiries/${path}`, (r) => {
    if (r.request().method() !== "POST") return r.continue();
    sent.push(r.request().postDataJSON());
    return r.fulfill({
      status: 201,
      headers: { "access-control-allow-origin": new URL(page.url()).origin, "access-control-allow-credentials": "true" },
      json: { data: { reference: "QR-TEST0001", whatsappLink: "https://wa.me/910000000000?text=x" } },
    });
  });
  await page.route("https://wa.me/**", (r) => r.fulfill({ contentType: "text/html", body: "whatsapp" }));
  return sent;
}

async function openProduct(page: Page) {
  await page.goto("/products");
  await page.locator('h3 a[href^="/products/"]').first().click();
  await expect(page.locator("h1")).toBeVisible();
}

test("WhatsApp enquiry asks for name and number, with the visitor's country code", async ({ page }) => {
  await from(page, "GB");
  await openProduct(page);
  const sent = await capture(page, "whatsapp");
  await page.getByRole("button", { name: /on WhatsApp/ }).locator("visible=true").first().click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByTestId("dial-code")).toHaveText("+44");
  await dialog.getByRole("button", { name: "Continue to WhatsApp" }).click(); // empty: the browser stops it
  await expect(dialog).toBeVisible();
  expect(sent).toHaveLength(0);
  await dialog.getByRole("textbox", { name: "Name", exact: true }).fill("Asha Buyer");
  await dialog.getByLabel("Phone number").fill("07700 900123");
  await dialog.getByRole("button", { name: "Continue to WhatsApp" }).click();
  await page.waitForURL("https://wa.me/**");
  expect(sent[0]).toMatchObject({ name: "Asha Buyer", countryCode: "GB", mobile: "+447700900123" });
});

test("the buyer can change the country, and closing sends nothing", async ({ page }) => {
  await from(page, "US");
  await openProduct(page);
  const sent = await capture(page, "whatsapp");
  await page.getByRole("button", { name: /on WhatsApp/ }).locator("visible=true").first().click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByTestId("dial-code")).toHaveText("+1");
  await dialog.getByLabel("Country").selectOption("JP");
  await expect(dialog.getByTestId("dial-code")).toHaveText("+81");
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  expect(sent).toHaveLength(0);
});

test("quote form starts with the visitor's country code", async ({ page }) => {
  await from(page, "AU");
  await openProduct(page);
  const sent = await capture(page, "quote");
  await page.getByRole("button", { name: /add .*quote/i }).locator("visible=true").first().click();
  await page.goto("/quote");
  await expect(page.getByTestId("dial-code")).toHaveText("+61");
  // Outside India the quotes site deals with licensed businesses and asks who they are.
  const business = await page.getByLabel("Contact person").isVisible();
  await (business ? page.getByLabel("Contact person") : page.getByRole("textbox", { name: "Name", exact: true })).fill("Ben Buyer");
  if (business) {
    await page.getByLabel("Company name").fill("Synthetic Pharmacy Pty");
    await page.getByLabel("Type of business").selectOption("Pharmacy");
    await page.getByLabel("Licence or registration number").fill("TEST-123");
  }
  await page.getByLabel("Email").fill("ben@example.com");
  await page.getByLabel("Phone number").fill("0412 345 678");
  await page.getByRole("button", { name: "Send on WhatsApp" }).click();
  await page.getByRole("button", { name: "Send enquiry" }).click(); // the check-and-send step
  await page.waitForURL("https://wa.me/**");
  expect(sent[0]).toMatchObject({ countryCode: "AU", mobile: "+61412345678" });
  if (business) expect(JSON.stringify(sent[0])).toContain("Synthetic Pharmacy Pty (Pharmacy) · Licence or registration: TEST-123");
});

// The first send can reach the server although the buyer sees an error. An
// unchanged retry must reuse the key (no second enquiry); an edited list must
// not, or the server would keep the old list.
test("a retry keeps its key, and an edited list gets a new one", async ({ page }) => {
  await from(page, "IN");
  await openProduct(page);
  const keys: string[] = [];
  await page.route("**/api/v1/enquiries/quote", (r) => {
    if (r.request().method() !== "POST") return r.continue();
    keys.push(r.request().postDataJSON().idempotencyKey);
    return r.abort();
  });
  await page.getByRole("button", { name: /add .*quote/i }).locator("visible=true").first().click();
  await page.goto("/quote");
  await page.getByRole("textbox", { name: "Name", exact: true }).fill("Asha Buyer");
  await page.getByLabel("Email").fill("asha@example.com");
  await page.getByLabel("Phone number").fill("98123 45678");
  await page.getByRole("button", { name: "Send on WhatsApp" }).click();
  await page.getByRole("button", { name: "Send enquiry" }).click();
  await expect(page.getByRole("alert")).toBeVisible();
  await page.getByRole("button", { name: "Send enquiry" }).click();
  await expect.poll(() => keys.length).toBe(2);
  await page.getByLabel(/^Quantity of/).first().fill("999");
  await page.getByRole("button", { name: "Send enquiry" }).click();
  await expect.poll(() => keys.length).toBe(3);
  expect(keys[1]).toBe(keys[0]);
  expect(keys[2]).not.toBe(keys[0]);
});

test("an error in a field without its own message is still shown", async ({ page }) => {
  await from(page, "IN");
  await openProduct(page);
  await page.route("**/api/v1/enquiries/quote", (r) =>
    r.request().method() !== "POST"
      ? r.continue()
      : r.fulfill({
          status: 422,
          headers: { "access-control-allow-origin": new URL(page.url()).origin, "access-control-allow-credentials": "true" },
          json: { code: "validation_failed", message: "Some details need correcting.", fields: { notes: "Must be at most 1000 characters." } },
        }),
  );
  await page.getByRole("button", { name: /add .*quote/i }).locator("visible=true").first().click();
  await page.goto("/quote");
  await page.getByRole("textbox", { name: "Name", exact: true }).fill("Asha Buyer");
  await page.getByLabel("Email").fill("asha@example.com");
  await page.getByLabel("Phone number").fill("98123 45678");
  await page.getByRole("button", { name: "Send on WhatsApp" }).click();
  await page.getByRole("button", { name: "Send enquiry" }).click();
  await expect(page.getByRole("alert")).toContainText("Must be at most 1000 characters.");
});

test("a failed send says nothing was sent and keeps the details", async ({ page }) => {
  await from(page, "IN");
  await openProduct(page);
  await page.route("**/api/v1/enquiries/quote", (r) => (r.request().method() !== "POST" ? r.continue() : r.abort()));
  await page.getByRole("button", { name: /add .*quote/i }).locator("visible=true").first().click();
  await page.goto("/quote");
  await page.getByRole("textbox", { name: "Name", exact: true }).fill("Asha Buyer");
  await page.getByLabel("Email").fill("asha@example.com");
  await page.getByLabel("Phone number").fill("98123 45678");
  await page.getByRole("button", { name: "Send on WhatsApp" }).click();
  await page.getByRole("button", { name: "Send enquiry" }).click();
  const alert = page.getByRole("alert");
  await expect(alert).toContainText("nothing was sent");
  await expect(alert).toBeInViewport();
  await page.getByRole("button", { name: "Continue editing" }).click();
  await expect(page.getByRole("textbox", { name: "Name", exact: true })).toHaveValue("Asha Buyer");
});

test("a product removed from the quote list comes back with Undo", async ({ page }) => {
  await openProduct(page);
  await page.getByRole("button", { name: /add .*quote/i }).locator("visible=true").first().click();
  await page.goto("/quote");
  const qty = page.getByLabel(/^Quantity of/).first();
  await qty.fill("40");
  await page.getByRole("button", { name: /^Remove / }).first().click();
  await expect(page.getByLabel(/^Quantity of/)).toHaveCount(0);
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(page.getByLabel(/^Quantity of/).first()).toHaveValue("40");
});

test("a sent enquiry is kept on this device, and can be sent again", async ({ page }) => {
  await from(page, "GB");
  await openProduct(page);
  const name = (await page.locator("h1").innerText()).trim();
  const sent = await capture(page, "quote");
  await page.getByRole("button", { name: /add .*quote/i }).locator("visible=true").first().click();
  await page.goto("/quote");
  await page.getByLabel(/^Quantity of/).first().fill("60");
  // A buyer outside India gives business details.
  await page.getByRole("textbox", { name: "Contact person" }).fill("Asha Buyer");
  await page.getByRole("textbox", { name: "Business email" }).fill("asha@example.com");
  await page.getByLabel("Phone number").fill("7700 900123");
  await page.getByRole("textbox", { name: "Company name" }).fill("Example Pharmacy Ltd");
  await page.getByRole("textbox", { name: "Licence or registration number" }).fill("TEST-0001");
  await page.getByRole("combobox", { name: "Type of business" }).selectOption({ index: 1 });
  await page.getByRole("button", { name: "Send on WhatsApp" }).click();
  await page.getByRole("button", { name: "Send enquiry" }).click();
  await expect.poll(() => sent.length).toBe(1);
  // The site then opens WhatsApp; leaving earlier races with that.
  await page.waitForURL("https://wa.me/**");

  await page.goto("/enquiry-status");
  const past = page.getByRole("region", { name: "Sent from this device" });
  await expect(past).toContainText("QR-TEST0001");
  // Contact details are not kept on the device.
  const stored = await page.evaluate(() => localStorage.getItem("otd_sent_enquiries") ?? "");
  expect(stored).not.toContain("asha@example.com");
  expect(stored).not.toContain("Asha Buyer");

  await past.getByRole("button", { name: "Check status" }).click();
  await expect(page.getByLabel(/reference/i).first()).toHaveValue("QR-TEST0001");

  await past.getByRole("button", { name: "Enquire again" }).click();
  await expect(page).toHaveURL(/\/quote$/);
  await expect(page.getByLabel(/^Quantity of/).first()).toHaveValue("60");
  await expect(page.locator("main")).toContainText(new RegExp(name.split(" ")[0], "i"));
});

test("a manufacturer can be saved and appears on the Saved page", async ({ page }) => {
  await page.goto("/manufacturers");
  const link = page.locator('main a[href^="/manufacturer/"]').first();
  // The seed catalogue may have no manufacturers.
  const hasMakers = await link.waitFor({ timeout: 10_000 }).then(() => true, () => false);
  test.skip(!hasMakers, "no manufacturers in this catalogue");
  await link.click();
  await expect(page).toHaveURL(/\/manufacturer\/[^/]+/);
  const save = page.getByRole("button", { name: "Save manufacturer" });
  await expect(save).toBeVisible();
  // The heading changes from the last page's once the maker's details arrive.
  await expect(page.locator("h1")).not.toHaveText(/^(All products|Manufacturers)$/);
  const maker = (await page.locator("h1").innerText()).trim();
  await save.click();
  await expect(page.getByRole("button", { name: "Saved", exact: true })).toHaveAttribute("aria-pressed", "true");
  await page.goto("/wishlist");
  await expect(page.getByRole("region", { name: /Manufacturers/ })).toContainText(maker);
});

import { expect, test, type Page } from "@playwright/test";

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
  await page.getByRole("button", { name: /on WhatsApp$/ }).locator("visible=true").first().click();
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
  await page.getByRole("button", { name: /on WhatsApp$/ }).locator("visible=true").first().click();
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
  await page.getByRole("textbox", { name: "Name", exact: true }).fill("Ben Buyer");
  await page.getByLabel("Email").fill("ben@example.com");
  await page.getByLabel("Phone number").fill("0412 345 678");
  await page.getByRole("button", { name: "Send on WhatsApp" }).click();
  await page.waitForURL("https://wa.me/**");
  expect(sent[0]).toMatchObject({ countryCode: "AU", mobile: "+61412345678" });
});

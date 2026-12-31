import { expect, test, type Page } from "@playwright/test";
import { API, expectSiteCallsApi, findProduct, ordersAllowed, quoteOnly } from "./helpers";

// WhatsApp's business policy does not allow dealing in medicines there, so
// what opens in WhatsApp is a name and an enquiry reference. The API's own
// message is read here, not a mocked one.
test.beforeEach(async ({ page }) => {
  test.skip(!ordersAllowed, "stores enquiries: throwaway API only");
  test.skip(!(await quoteOnly(page)), "ordering is on");
  await page.route("**/cdn-cgi/trace", (r) => r.fulfill({ contentType: "text/plain", body: "loc=IN\n" }));
  await page.route("https://wa.me/**", (r) => r.fulfill({ contentType: "text/html", body: "whatsapp" }));
});

const MESSAGE = /^Hello \S.*, my name is Asha Buyer\. I have sent an enquiry on your website\. My reference is (QR-[A-Z0-9]{8})\. Please tell me the next step\.$/;
const opened = async (page: Page) => {
  await page.waitForURL("https://wa.me/**");
  return new URL(page.url()).searchParams.get("text") ?? "";
};

test("the product button sends a reference, not the medicine", async ({ page }) => {
  const p = await findProduct(page, { rx: true });
  await page.goto(`/products/${p.slug}`);
  await page.getByRole("button", { name: /WhatsApp/ }).locator("visible=true").first().click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByText("your name and enquiry reference only")).toBeVisible();
  await dialog.getByRole("textbox", { name: "Name", exact: true }).fill("Asha Buyer");
  await dialog.getByLabel("Phone number").fill("98123 45678");
  await dialog.getByRole("button", { name: "Continue to WhatsApp" }).click();
  const text = await opened(page);
  expect(text).toMatch(MESSAGE);
  expect(text.toLowerCase()).not.toContain(p.name.toLowerCase());
});

test("a quote list sends a reference by WhatsApp and the whole list by text", async ({ page }) => {
  await expectSiteCallsApi(page);
  const p = await findProduct(page, { rx: false });
  await page.goto(`/products/${p.slug}`);
  await page.getByRole("button", { name: /add .*quote/i }).locator("visible=true").first().click();
  await page.goto("/quote");
  await page.getByRole("textbox", { name: "Name", exact: true }).fill("Asha Buyer");
  await page.getByLabel("Email").fill("asha@example.com");
  await page.getByLabel("Phone number").fill("98123 45678");
  await page.getByRole("button", { name: "Send on WhatsApp" }).click();
  // The reply is read on its way in: the page leaves for WhatsApp at once.
  let sms = "";
  await page.route(`${API}/api/v1/enquiries/quote`, async (r) => {
    if (r.request().method() !== "POST") return r.continue();
    const response = await r.fetch();
    sms = decodeURIComponent(((await response.json()) as { data: { smsLink: string } }).data.smsLink);
    await r.fulfill({ response });
  });
  await page.getByRole("button", { name: "Send enquiry" }).click();
  const text = await opened(page);
  expect(text).toMatch(MESSAGE);
  expect(text.toLowerCase()).not.toContain(p.name.toLowerCase());
  expect(sms).toContain(p.name);
});

test("the assistant does not copy the visitor's words into WhatsApp", async ({ page }) => {
  await page.goto("/");
  const launcher = page.locator("button[aria-haspopup=dialog]").filter({ hasText: "Ask OneTrueDose AI" }).or(page.locator("button.fixed[aria-label=\"Ask OneTrueDose AI\"]")).first();
  await page.waitForTimeout(1000);
  test.skip(!(await launcher.isVisible()), "this site has no assistant chat");
  await launcher.click();
  const chat = page.getByRole("dialog", { name: /assistant/ });
  await chat.getByRole("textbox").fill("I have a rash after metformin");
  await chat.getByRole("button", { name: "Send", exact: true }).click();
  await expect(chat.getByText("I have a rash after metformin")).toBeVisible();
  await expect(chat.getByRole("textbox")).toBeEnabled();
  await chat.getByRole("button", { name: "Talk to a human" }).last().click();
  const wa = chat.getByRole("link", { name: "WhatsApp" });
  await expect(wa).toHaveAttribute("href", /^https:\/\/wa\.me\/\d+\?text=Hello%2C%20I%20need%20help%20with%20OneTrueDose\.$/);
  await expect(chat.getByRole("link", { name: /Text message/ })).toHaveAttribute("href", /metformin/);
});

import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { API, expectSiteCallsApi, ordersAllowed, quoteOnly } from "./helpers";

// The contact page keeps businesses and individuals apart, and staff follow up
// WhatsApp contacts in the admin area.
test.beforeEach(async ({ page }) => {
  test.skip(!(await quoteOnly(page)), "quotes-only site");
});

test("each contact choice opens WhatsApp with its own message and is counted apart", async ({ page }) => {
  await expectSiteCallsApi(page);
  const events: { event: string; properties: Record<string, unknown> }[] = [];
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "webdriver", { get: () => false }); // this test plays a real visitor
    navigator.sendBeacon = () => false; // then it uses fetch, whose body the test can read
    localStorage.setItem("otd_analytics_consent", "granted");
  });
  await page.route(`${API}/api/v1/analytics/events`, (r) => {
    events.push(...(r.request().postDataJSON() as { events: typeof events }).events);
    return r.fulfill({ status: 200, contentType: "application/json", body: "{}" });
  });
  await page.context().route("https://wa.me/**", (r) => r.fulfill({ contentType: "text/html", body: "whatsapp" }));
  await page.goto("/enquiry?utm_campaign=whatsapp_profile");
  const area = page.getByRole("region", { name: "Choose how to contact us" });
  for (const [name, text] of [["Business help on WhatsApp", /^Hello \S+\. I represent a business .*\(Website: business\)$/], ["Website help on WhatsApp", /^Hello \S+\. I need help .*\(Website: support\)$/]] as const) {
    const popup = page.waitForEvent("popup");
    await area.getByRole("link", { name }).click();
    const url = new URL((await popup).url());
    expect(url.pathname).toMatch(/^\/\d{7,15}$/);
    expect(url.searchParams.get("text")).toMatch(text);
  }
  await expect.poll(() => events.filter((e) => e.event === "contact_link_opened").map((e) => e.properties.audience)).toEqual(["business", "individual"]);
  expect(events.find((e) => e.event === "contact_link_opened")!.properties).toMatchObject({ kind: "whatsapp", page: "enquiry", campaign: "whatsapp_profile" });
  await area.getByRole("link", { name: "Send a business enquiry" }).click();
  await expect(page).toHaveURL(/\/business-enquiry$/);
});

test("without WhatsApp the contact page still offers the forms, fits a phone and is accessible", async ({ page }) => {
  await expectSiteCallsApi(page);
  await page.setViewportSize({ width: 360, height: 740 });
  const check = async () => {
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
    const axe = await new AxeBuilder({ page }).include("main").withTags(["wcag2a", "wcag2aa"]).analyze();
    expect(axe.violations.map((v) => v.id)).toEqual([]);
  };
  await page.goto("/enquiry");
  await expect(page.getByRole("link", { name: "Business help on WhatsApp" })).toBeVisible();
  await check();
  await page.route(`${API}/api/v1/support/config`, (r) => r.fulfill({ status: 500, body: "{}" }));
  await page.goto("/enquiry");
  await expect(page.getByRole("main").getByRole("link", { name: "Send a business enquiry" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Send enquiry" })).toBeVisible();
  await expect(page.getByRole("main").getByRole("link", { name: /on WhatsApp/ })).toHaveCount(0);
  await check();
});

test("staff add a contact, and a quotation waits for the company check", async ({ page }) => {
  test.skip(!ordersAllowed || !process.env.E2E_ADMIN_EMAIL, "stores a contact as staff: throwaway API with a seeded admin only");
  await page.goto("/admin");
  await page.getByLabel(/email/i).fill(process.env.E2E_ADMIN_EMAIL!);
  await page.getByLabel(/password/i).fill(process.env.E2E_ADMIN_PASSWORD!);
  await page.getByRole("button", { name: /sign in|log in/i }).click();
  await page.waitForURL(/\/admin\/.+/);
  await page.goto("/admin/whatsapp");
  await page.getByRole("button", { name: "Add a contact" }).click();
  const company = `Example Wholesale ${Date.now()}`;
  const form = page.getByRole("form", { name: "Add a contact" });
  await form.getByRole("textbox", { name: "Company" }).fill(company);
  await form.getByRole("textbox", { name: "Person" }).fill("Test Buyer");
  await form.getByRole("textbox", { name: /^WhatsApp number/ }).fill("+44 20 7946 0000");
  await form.getByRole("combobox", { name: "Country" }).selectOption("GB");
  await form.getByRole("combobox", { name: "How they found us" }).selectOption("instagram");
  await form.getByRole("button", { name: "Save" }).click();
  const row = page.getByRole("listitem").filter({ hasText: company });
  await expect(row).toContainText("New");
  await row.getByRole("button", { name: "Edit" }).click();
  await row.getByRole("combobox", { name: "Status" }).selectOption("QUOTATION_SENT");
  await row.getByRole("button", { name: "Save" }).click();
  await expect(row.getByRole("alert")).toHaveText("Mark the company Verified before a quotation.");
  await row.getByRole("combobox", { name: "Status" }).selectOption("VERIFIED");
  await row.getByRole("textbox", { name: /^Notes/ }).fill("Licence seen on the regulator's register");
  await row.getByRole("checkbox", { name: "Asked us not to message again" }).check();
  await row.getByRole("button", { name: "Save" }).click();
  await expect(row).toContainText("Company verified");
  await expect(row).toContainText("Do not message");
  await expect(page.getByRole("region", { name: "Monthly report" })).toContainText("Instagram");
  const axe = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze();
  expect(axe.violations.map((v) => v.id)).toEqual([]);
});

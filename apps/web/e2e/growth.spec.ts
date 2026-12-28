import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { findProduct } from "./helpers";

// The licensed buyer's way in: sourcing pages → business form, and the quote
// list copied into that form.
const QUOTES = process.env.VITE_MARKETPLACE === "true";
const PAGES = ["/pharmaceutical-suppliers-india", "/source-generic-medicines-india", "/wholesale-medicine-procurement"];

test.describe("licensed buyers", () => {
  test.skip(!QUOTES, "quotes-only site");

  for (const path of PAGES)
    test(`${path} fits a phone, is accessible and leads to the form`, async ({ page }) => {
      await page.setViewportSize({ width: 360, height: 740 });
      await page.goto(path);
      await expect(page.locator("h1")).toHaveCount(1);
      await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", new RegExp(`${path}$`));
      expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
      const first = page.getByRole("main").getByRole("link", { name: "Send a business enquiry" }).first();
      expect((await first.boundingBox())!.y).toBeLessThan(740);
      const axe = await new AxeBuilder({ page }).include("main").withTags(["wcag2a", "wcag2aa"]).analyze();
      expect(axe.violations.map((v) => v.id)).toEqual([]);
      await first.click();
      await expect(page).toHaveURL(/\/business-enquiry$/);
    });

  test("an ingredient page fills in the product", async ({ page }) => {
    await page.goto("/ingredients");
    const card = page.getByRole("main").locator('a[href^="/ingredients/"]').first();
    const name = (await card.innerText()).trim();
    await card.click();
    await page.getByRole("main").getByRole("link", { name: "Send a business enquiry" }).click();
    await expect(page.getByLabel("Products of interest")).toHaveValue(name);
  });

  test("a product on the list and from its own page is written once", async ({ page }) => {
    const p = await findProduct(page, { rx: true });
    await page.goto(`/products/${p.slug}`);
    await page.getByRole("button", { name: /^Add to quote: / }).locator("visible=true").first().click();
    await page.getByRole("main").getByRole("link", { name: "Send a business enquiry" }).click();
    const box = page.getByLabel("Products of interest");
    const before = await box.inputValue();
    expect(before).not.toBe("");
    await page.getByRole("button", { name: "Copy it into this form" }).click();
    await expect(page.getByLabel("Expected order quantity")).not.toHaveValue("");
    await expect(box).toHaveValue(before);
  });

  test("the quote list is copied in, without controlled medicines, and one submission is counted once", async ({ page }) => {
    test.skip(process.env.E2E_ALLOW_ORDERS !== "1", "stores an enquiry: disposable database only");
    const events: { event: string; properties: Record<string, unknown> }[] = [];
    let posts = 0;
    await page.addInitScript(() => {
      Object.defineProperty(navigator, "webdriver", { get: () => false }); // this test plays a real visitor
      navigator.sendBeacon = () => false; // then it uses fetch, whose body the test can read
      localStorage.setItem("otd_analytics_consent", "granted");
      localStorage.setItem("otd_quote_list", JSON.stringify([
        { slug: "a", name: "TEST ONE 5MG", dosageForm: "TABLET", rx: true, controlled: false, qty: 500 },
        { slug: "b", name: "TEST CONTROLLED", dosageForm: "TABLET", rx: true, controlled: true, qty: 10 },
      ]));
    });
    await page.route("**/api/v1/analytics/events", async (r) => {
      events.push(...JSON.parse(r.request().postData() ?? "{}").events);
      await r.fulfill({ status: 200, json: { data: {} } });
    });
    page.on("request", (r) => {
      if (r.method() === "POST" && r.url().endsWith("/api/v1/business-enquiries")) posts++;
    });
    await page.goto("/business-enquiry");
    await page.getByRole("button", { name: "Copy it into this form" }).click();
    await expect(page.getByLabel("Products of interest")).toHaveValue(/^Test One 5mg$/i);
    await expect(page.getByLabel("Expected order quantity")).toHaveValue(/: 500$/);
    await page.getByLabel("Company legal name").fill("Example Ltd");
    await page.getByLabel("Country of registration").selectOption("KE");
    await page.getByLabel("Company registration number").fill("123");
    await page.getByLabel("Type of business").selectOption("importer");
    await page.getByLabel("Pharmaceutical licence details").fill("Test licence");
    await page.getByLabel("Full name").fill("Test Person");
    await page.getByLabel("Business email").fill("test@example.test");
    await page.getByLabel("Business phone, with country code").fill("+254700000000");
    await page.getByLabel("Destination market").selectOption("KE");
    await page.getByRole("button", { name: "Send business enquiry" }).dblclick();
    await expect(page.getByRole("heading", { name: "We have your business enquiry" })).toBeVisible();
    await expect.poll(() => events.filter((e) => e.event === "business_enquiry_submitted").length, { timeout: 8000 }).toBe(1);
    expect(posts).toBe(1);
    expect(events.filter((e) => e.event === "business_enquiry_started")).toHaveLength(1);
    expect(events.find((e) => e.event === "business_enquiry_submitted")!.properties).toMatchObject({ country: "KE", buyerType: "importer", landing: "business_enquiry", source: "direct" });
    expect(JSON.stringify(events)).not.toMatch(/Example Ltd|test@example|Test One/i);
  });
});

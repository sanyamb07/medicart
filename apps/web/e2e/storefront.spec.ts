import { expect, test } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { addToCart, API, findProduct, noHorizontalScroll, quoteOnly, watchErrors } from "./helpers";

test.describe("storefront (India, the only live market)", () => {
  test("home renders with products and no errors", async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto("/");
    const main = page.locator("main");
    // The quotes site's home leads to the catalogue and shows no products or prices.
    if (await quoteOnly(page)) {
      await expect(main.locator("a[href='/products']:visible").first()).toBeVisible();
      await expect(main.getByText(/[$₹]\s?\d/)).toHaveCount(0);
    } else {
      await expect(main.locator("a[href^='/products/']:visible").first()).toBeVisible();
      await expect(main.locator("text=/\\$[0-9]/ >> visible=true").first()).toBeVisible();
    }
    await noHorizontalScroll(page);
    expect(errors).toEqual([]);
  });

  test("search tolerates a typo", async ({ page }) => {
    const p = await findProduct(page, { rx: false });
    const word = p.name.split(/\s+/)[0].toLowerCase();
    test.skip(word.length < 5, "first word too short to misspell meaningfully");
    const typo = word.slice(0, 2) + word.slice(3); // drop one letter
    await page.goto(`/products?q=${encodeURIComponent(typo)}`);
    await expect(page.locator("main a[href^='/products/']").first()).toBeVisible();
  });

  test("product page: details, structured data, add to cart, remove with minus at qty 1", async ({ page }) => {
    test.skip(await quoteOnly(page), "ordering is off");
    const errors = watchErrors(page);
    const p = await findProduct(page, { rx: false });
    await page.goto(`/products/${p.slug}`);
    await expect(page.locator("h1").first()).toBeVisible();
    const ld = JSON.parse((await page.locator("#ld-json").textContent()) ?? "[]");
    const product = (Array.isArray(ld) ? ld : [ld]).find((x: { "@type": string }) => x["@type"] === "Product");
    expect(product.offers.priceCurrency).toBe("INR");

    await Promise.all([
      page.waitForResponse((r) => r.url().includes("/api/v1/cart/items") && r.request().method() === "POST" && r.ok()),
      addToCart(page).click(),
    ]);
    await page.goto("/cart");
    await expect(page.locator("main >> text=/" + p.name.split(" ")[0] + "/i >> visible=true").first()).toBeVisible();
    // Regression: at quantity 1 the minus button removes the line.
    await page.locator("main button:visible[aria-label^='Remove '], main button:visible[aria-label^='Decrease quantity']").first().click();
    await expect(page.getByRole("heading", { name: "Your cart is empty" })).toBeVisible();
    await noHorizontalScroll(page);
    expect(errors).toEqual([]);
  });

  test("compare page groups brands of one composition", async ({ page }) => {
    const p = await findProduct(page, { rx: false });
    test.skip(!p.genericName, "product has no composition");
    await page.goto(`/compare?salt=${encodeURIComponent(p.genericName!)}`);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await noHorizontalScroll(page);
  });

  test("private pages are not indexable; product pages are", async ({ page }) => {
    for (const path of (await quoteOnly(page)) ? ["/quote", "/wishlist"] : ["/cart", "/account", "/checkout"]) {
      await page.goto(path);
      await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
    }
    const p = await findProduct(page, { rx: false });
    await page.goto(`/products/${p.slug}`);
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", new RegExp(`/products/${p.slug}$`));
    // Seed and held-back listings are deliberately noindex; the API says which.
    const { seo } = (await (await page.request.get(`${API}/api/v1/products/${p.slug}`)).json()).data.product;
    await expect(page.locator('meta[name="robots"]')).toHaveCount(seo.indexable ? 0 : 1);
  });

  test("no serious accessibility violations on key pages", async ({ page }) => {
    const p = await findProduct(page, { rx: false });
    for (const path of ["/", `/products/${p.slug}`, (await quoteOnly(page)) ? "/quote" : "/cart", "/privacy"]) {
      await page.goto(path);
      const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze();
      const serious = results.violations.filter((v) => v.impact === "serious" || v.impact === "critical");
      expect(serious.map((v) => `${path}: ${v.id} (${v.nodes.length})`)).toEqual([]);
    }
  });
});

test.describe("country and privacy", () => {
  test("selector lists only live markets; suggestion banner is dismissible", async ({ browser, page: probe }) => {
    test.skip(await quoteOnly(probe), "the quote-only site has no country banner");
    const ctx = await browser.newContext({ locale: "en-GB" });
    const page = await ctx.newPage();
    await page.goto("/");
    const banner = page.getByRole("status").filter({ hasText: "United Kingdom" });
    await expect(banner).toBeVisible();
    await banner.getByRole("button", { name: "Dismiss" }).click();
    await page.reload();
    await expect(page.getByRole("status").filter({ hasText: "United Kingdom" })).toHaveCount(0);
    await page.getByRole("button", { name: /Change country/ }).click();
    const dialog = page.getByRole("dialog", { name: "Choose your country" });
    await expect(dialog.getByRole("listitem")).toHaveCount(1);
    await expect(dialog).toContainText("India");
    await ctx.close();
  });

  test("opting out of analytics stops analytics requests", async ({ page }) => {
    const p = await findProduct(page, { rx: false });
    let sent = 0;
    page.on("request", (r) => {
      if (r.url().includes("/analytics/events")) sent++;
    });
    await page.goto("/privacy");
    await page.getByRole("switch", { name: "Anonymous usage statistics" }).click();
    await expect(page.getByRole("switch", { name: "Anonymous usage statistics" })).toHaveAttribute("aria-checked", "false");
    await page.goto(`/products/${p.slug}`);
    await page.goto("/cart");
    await page.waitForTimeout(2500);
    expect(sent).toBe(0);
  });
});

test.describe("staff", () => {
  test("wrong password is refused without a session", async ({ page }) => {
    await page.goto("/admin");
    await page.getByLabel("Email").fill("nobody@example.test");
    await page.getByLabel("Password").fill("wrong-password-123");
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page.getByRole("alert")).toContainText(/incorrect/i);
    const me = await page.request.get(`${API}/api/v1/staff/me`);
    expect(me.status()).toBe(401);
  });
});

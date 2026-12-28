import { expect, test } from "@playwright/test";
import { API, watchErrors } from "./helpers";

// Head tags and URLs as the browser app maintains them. The prerendered HTML
// for the whole catalogue is checked by `npm run seo:check`.
test.describe("search engine basics", () => {
  const robots = 'meta[name="robots"]';
  const canonical = 'link[rel="canonical"]';

  test("category pages: own URL, intro, pages as links; old links redirect", async ({ page, request }) => {
    const cats = (await (await request.get(`${API}/api/v1/categories`)).json()).data;
    const c = cats.sort((a: { productCount: number }, b: { productCount: number }) => b.productCount - a.productCount)[0];
    test.skip(c.productCount <= 24, "needs a category with two pages");
    const errors = watchErrors(page);
    await page.goto(`/products?category=${c.slug}`);
    await expect(page).toHaveURL(new RegExp(`/category/${c.slug}$`));
    await expect(page.locator("h1")).toHaveText(c.name);
    await expect(page.locator(canonical)).toHaveAttribute("href", new RegExp(`/category/${c.slug}$`));
    await expect(page.locator(robots)).toHaveCount(0);

    await page.getByRole("link", { name: "Next page" }).click();
    await expect(page).toHaveURL(new RegExp(`/category/${c.slug}/page/2$`));
    await expect(page.locator(canonical)).toHaveAttribute("href", new RegExp(`/category/${c.slug}/page/2$`));
    await expect(page).toHaveTitle(/Page 2/);

    // Filtered and sorted views stay out of the index and point at the plain page.
    await page.goto(`/category/${c.slug}?sort=name_asc`);
    await expect(page.locator(robots)).toHaveAttribute("content", /noindex/);
    await expect(page.locator(canonical)).toHaveAttribute("href", new RegExp(`/category/${c.slug}$`));
    expect(errors).toEqual([]);
  });

  test("pages that do not exist are not indexable", async ({ page }) => {
    for (const path of ["/no-such-page", "/products/no-such-product", "/category/no-such-category", "/manufacturer/no-such-company", "/products/page/9999"]) {
      await page.goto(path);
      await expect(page.locator(robots), path).toHaveAttribute("content", /noindex/);
    }
  });

  test("moving from a hidden page to a product makes the product indexable again", async ({ page, request }) => {
    const urls = (await (await request.get(`${API}/api/v1/seo/urls`)).json()).data;
    const p = urls.products.find((x: { status: string }) => x.status === "index");
    test.skip(!p, "no indexable product in this database");
    await page.goto("/no-such-page");
    await expect(page.locator(robots)).toHaveAttribute("content", /noindex/);
    await page.evaluate((to) => { history.pushState({}, "", to); dispatchEvent(new PopStateEvent("popstate")); }, `/products/${p.slug}`);
    await expect(page.locator(canonical)).toHaveAttribute("href", new RegExp(`/products/${p.slug}$`));
    await expect(page.locator(robots)).toHaveCount(0);
  });
});

test("ingredient pages: products link to them, unknown ones are not indexable", async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto("/ingredients/finasteride");
  test.skip((await page.getByRole("heading", { name: "Products by form" }).count()) === 0, "needs the quotes-only site with finasteride listed");
  await expect(page.locator("h1")).toHaveText("Finasteride");
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", /\/ingredients\/finasteride$/);
  await page.locator("tbody a").first().click();
  await expect(page).toHaveURL(/\/products\//);
  await page.getByRole("link", { name: "Finasteride", exact: true }).first().click();
  await expect(page).toHaveURL(/\/ingredients\/finasteride$/);
  // Before the unknown page: its own 404 answer is logged as an error.
  expect(errors).toEqual([]);
  await page.goto("/ingredients/no-such-ingredient");
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
});

import { expect, test, type Page } from "@playwright/test";
import { deflateSync } from "node:zlib";

// Runs only against a disposable database: it approves, reorders and removes
// photos. E2E_PHOTO_PRODUCT is a product with one approved photo and three
// waiting for review; E2E_PLAIN_PRODUCT has none.
const { E2E_ADMIN_EMAIL: email, E2E_ADMIN_PASSWORD: password, E2E_PHOTO_PRODUCT: slug, E2E_PLAIN_PRODUCT: plain } = process.env;
test.skip(!email || !password || !slug || !plain, "needs a disposable database and its admin");
test.describe.configure({ mode: "serial" });
test.use({ actionTimeout: 8_000 });

const nameOf = async (page: Page, s: string) => {
  const res = await page.request.get(`${process.env.E2E_API_URL}/api/v1/products/${s}`);
  return (await res.json()).data.product.name as string;
};

async function openInAdmin(page: Page, s: string, photos: "some" | "none") {
  const name = await nameOf(page, s);
  await page.goto("/platform");
  await page.locator('input[type="email"]').fill(email!);
  await page.locator('input[type="password"]').fill(password!);
  await page.locator('button[type="submit"]').click();
  await page.waitForURL(/\/platform\/./);
  await page.goto("/platform/photos");
  await page.locator("label", { hasText: /^Photos/ }).locator("select").selectOption(photos);
  await page.getByLabel("Search products").fill(name);
  const row = page.getByTestId("photo-products").getByRole("row").filter({ hasText: name });
  await expect(row).toHaveCount(1);
  await row.first().getByRole("button", { name: "Open" }).click();
  return page.getByRole("dialog", { name: `Photos of ${name}` });
}

// A real PNG of flat noise, so the server's own checks run on it.
function png(w: number, h: number) {
  const crc = (b: Buffer) => {
    let c = ~0;
    for (const x of b) for (let k = (c ^= x, 0); k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
    return ~c >>> 0;
  };
  const chunk = (t: string, d: Buffer) => {
    const body = Buffer.concat([Buffer.from(t), d]);
    const o = Buffer.alloc(8);
    o.writeUInt32BE(d.length, 0);
    o.writeUInt32BE(crc(body), 4);
    return Buffer.concat([o.subarray(0, 4), body, o.subarray(4)]);
  };
  const head = Buffer.alloc(13);
  head.writeUInt32BE(w, 0);
  head.writeUInt32BE(h, 4);
  head[8] = 8;
  const raw = Buffer.alloc((w + 1) * h);
  for (let i = 0; i < raw.length; i++) raw[i] = i % (w + 1) ? (i * 7 + Date.now()) & 255 : 0;
  return Buffer.concat([Buffer.from("89504e470d0a1a0a", "hex"), chunk("IHDR", head), chunk("IDAT", deflateSync(raw)), chunk("IEND", Buffer.alloc(0))]);
}

test("staff approve, reorder and remove photos", async ({ page, isMobile }) => {
  test.skip(isMobile, "admin is used on a computer");
  const box = await openInAdmin(page, slug!, "some");
  await expect(box.getByText("Waiting for review")).toHaveCount(3);
  for (let left = 2; left >= 0; left--) {
    await box.getByRole("button", { name: "Approve" }).first().click();
    await expect(box.getByText("Waiting for review")).toHaveCount(left);
  }
  await expect(box.getByText("Main photo")).toHaveCount(1);
  const first = box.locator("figure").first();
  const main = await first.locator("img").getAttribute("src");
  await first.getByRole("button", { name: "Move later" }).click();
  await expect(first.locator("img")).not.toHaveAttribute("src", main!);
  await box.locator("figure").nth(1).getByRole("button", { name: "Move earlier" }).click();
  await expect(first.locator("img")).toHaveAttribute("src", main!);
});

test("staff add their own photo; customers see it only after approval", async ({ page, isMobile }) => {
  test.skip(isMobile, "admin is used on a computer");
  const box = await openInAdmin(page, plain!, "none");
  await box.getByText("Add a photo").click();
  await box.getByLabel(/^Photo of the real pack/).setInputFiles({ name: "p.png", mimeType: "image/png", buffer: png(400, 400) });
  await box.getByLabel(/^Brand and strength/).fill("Test pack");
  await box.getByRole("button", { name: "Save for review" }).click();
  await expect(box.getByRole("alert")).toContainText("at least 600");
  await box.getByLabel(/^Photo of the real pack/).setInputFiles({ name: "p.png", mimeType: "image/png", buffer: png(1100, 1100) });
  await box.getByRole("button", { name: "Save for review" }).click();
  await expect(box.getByText("Waiting for review")).toHaveCount(1);
  const count = async () => ((await (await page.request.get(`${process.env.E2E_API_URL}/api/v1/products/${plain}`)).json()).data.product.photos ?? []).length;
  expect(await count()).toBe(0);
  await box.getByRole("button", { name: "Approve" }).click();
  await expect(box.getByText("Main photo")).toBeVisible();
  expect(await count()).toBe(1);
  page.on("dialog", (d) => d.accept());
  await box.getByRole("button", { name: "Remove from site" }).click();
  await expect(box.getByText("Rejected")).toBeVisible();
  expect(await count()).toBe(0);
});

test("customers swipe, jump and enlarge the real photos", async ({ page, isMobile }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto(`/products/${slug}`);
  const count = page.getByTestId("photo-count");
  await expect(count).toHaveText("1 / 4");
  const thumbs = page.getByRole("group", { name: "Product photos" }).getByRole("button");
  await expect(thumbs).toHaveCount(4);
  await thumbs.nth(2).click();
  await expect(count).toHaveText("3 / 4");
  await page.getByRole("button", { name: /^Enlarge photo/ }).first().evaluate((el) => el.parentElement!.scrollTo({ left: 0 })); // a swipe back
  await expect(count).toHaveText("1 / 4");
  for (const img of await page.getByRole("group", { name: "Product photos" }).locator("img").all())
    await expect.poll(() => img.evaluate((i: HTMLImageElement) => i.naturalWidth)).toBeGreaterThan(100);
  await page.getByRole("button", { name: /^Enlarge photo/ }).first().click();
  const zoom = page.getByRole("dialog", { name: /front of pack/ });
  await expect(zoom).toBeVisible();
  await zoom.getByRole("button", { name: "Show photo at full size" }).click();
  await expect(zoom.getByRole("button", { name: "Fit photo to screen" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(zoom).toBeHidden();
  await expect(page.getByText("Pack pictures are for identification.")).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  expect(errors).toEqual([]);
  await page.evaluate(() => scrollTo(0, 0));
  await page.screenshot({ path: `${process.env.E2E_SHOTS ?? "test-results"}/gallery-${isMobile ? "phone" : "desktop"}.png` });
});

test("a product without photos says it shows an illustration", async ({ page }) => {
  await page.goto(`/products/${plain}`);
  await expect(page.locator("h1")).toBeVisible();
  await expect(page.getByTestId("photo-count")).toHaveCount(0);
  await expect(page.getByRole("button", { name: /^Enlarge photo/ })).toHaveCount(0);
  await expect(page.getByText(/illustration/i).first()).toBeVisible();
});

test("a photo that fails to load leaves a neutral picture, not a broken one", async ({ page }) => {
  await page.route(/\.webp(\?|$)/, (r) => r.abort());
  await page.goto(`/products/${slug}`);
  await expect(page.locator("h1")).toBeVisible();
  await expect(page.getByTestId("photo-count")).toHaveText("1 / 4");
  await expect.poll(() => page.getByRole("button", { name: /^Enlarge photo/ }).first().locator("img").count()).toBe(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
});

import { createRequire } from "node:module"; import fs from "node:fs"; const { chromium } = createRequire(process.env.WEB + "/")("@playwright/test");
const [, , D, ...L] = process.argv; const b = await chromium.launch({ executablePath: process.env.PW_CHROMIUM_PATH }); let bad = 0;
await Promise.all([["phone", 390, 780], ["desktop", 1366, 800]].map(async ([m, width, height]) => { const c = await b.newContext({ viewport: { width, height } });
  for (const s of L) { const [slug, n] = s.split("="); const p = await c.newPage(); const e = []; p.on("pageerror", (x) => e.push(x.message)); p.on("response", (r) => r.status() >= 400 && !(r.status() === 401 && r.url().endsWith("/auth/me")) && e.push(r.status() + " " + r.url()));
    await p.goto("https://onetruedose.com/products/" + slug, { waitUntil: "load" }); await p.waitForTimeout(3500);
    const zooms = await p.getByRole("button", { name: /^Enlarge photo/ }).count(); const th = p.getByRole("group", { name: "Product photos" }).getByRole("button"); const t = await th.count(); let last = "";
    if (t > 1) { await th.nth(t - 1).click(); await p.waitForTimeout(1200); last = await p.getByTestId("photo-count").innerText(); }
    if (zooms) { await p.getByRole("button", { name: /^Enlarge photo/ }).nth(Math.max(0, t - 1)).click(); await p.waitForFunction(() => document.querySelector("dialog[open] img")?.naturalWidth > 0, null, { timeout: 15000 }).catch(() => {}); }
    const z = await p.evaluate(() => { const i = document.querySelector("dialog[open] img"); return i ? i.naturalWidth : 0; }); if (zooms) { await p.keyboard.press("Escape"); await p.waitForTimeout(300); }
    const x = await p.evaluate(() => ({ broken: [...document.images].filter((i) => i.complete && !i.naturalWidth).length, wide: document.documentElement.scrollWidth - innerWidth, rx: /checkout|add to cart/i.test(document.body.innerText) }));
    const ok = zooms === +n && z > 200 && !x.broken && x.wide <= 0 && !e.length && !x.rx; if (!ok) bad++; console.log(ok ? "ok  " : "FAIL", m, slug, "photos", zooms, "/", n, last, "zoom", z, JSON.stringify(x), e.slice(0, 3).join(" | "));
    await p.evaluate(() => scrollTo(0, 0)); if (s === L[0]) await p.screenshot({ path: `${D}/gal-${m}.png` }); await p.close(); } }));
await b.close(); process.exit(bad ? 1 : 0);
